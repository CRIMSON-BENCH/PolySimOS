import { NextResponse } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { emailReceipt, emailSubscriptionWelcome, emailPaymentFailed, formatAmount, type ReceiptItem } from "@/lib/email";
import { getWallet } from "@crimson-bench/core/wallet";
import { tokensForGrantKey } from "@/lib/tokenPacks";

export const runtime = "nodejs";

const APP_ID = process.env.NEXT_PUBLIC_APP_ID || "poly";

// Stripe webhook handler. Configure the endpoint URL in your Stripe dashboard
// to https://<your-domain>/api/stripe-webhook and set STRIPE_WEBHOOK_SECRET.
//
// Persistence uses the SHARED operational project (schema v2, app_id-scoped):
//   • one-time purchases  → `purchases`     PK(user_id, product_id), stripe_session_id unique
//   • subscription/plan   → `entitlements`  PK(user_id, app_id): pro/plan/current_period_end/cancel
// Everything is keyed to the Clerk user id (carried from checkout via client_reference_id /
// metadata.user_id). See supabase/README.md.
export async function POST(req: Request) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) {
    return NextResponse.json({ received: false, error: "Webhook not configured." }, { status: 503 });
  }

  const sig = req.headers.get("stripe-signature");
  if (!sig) return NextResponse.json({ error: "Missing signature." }, { status: 400 });

  const body = await req.text();
  let event;
  try {
    event = stripe.webhooks.constructEvent(body, sig, secret);
  } catch (e) {
    return NextResponse.json({ error: `Webhook signature verification failed: ${(e as Error).message}` }, { status: 400 });
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const s = event.data.object as {
        id: string;
        mode?: string | null;
        client_reference_id?: string | null;
        metadata?: Record<string, string> | null;
        customer_details?: { email?: string | null; name?: string | null } | null;
        customer_email?: string | null;
        amount_total?: number | null;
        currency?: string | null;
      };
      // One-time purchases only. Subscription state is handled by the subscription.* events,
      // which carry status, current_period_end and cancel_at_period_end.
      if ((s.mode ?? "payment") === "payment") {
        const userId = s.client_reference_id ?? s.metadata?.user_id ?? null;
        const productId = s.metadata?.grantKey ?? null; // product:/solver:/multi:
        if (userId && productId) {
          await recordPurchase({ userId, productId, sessionId: s.id });
          // Token top-up: credit the shared wallet when a compute-token pack is purchased.
          // Idempotent on the Stripe session id, so a retried webhook never double-credits.
          const tokens = tokensForGrantKey(productId);
          if (tokens) await creditTokens({ userId, tokens, ref: s.id, reason: productId });
        }

        // Purchase receipt (transactional; carries PolySim's legal footer). Best-effort.
        const email = s.customer_details?.email ?? s.customer_email ?? s.metadata?.email ?? null;
        if (email) {
          await emailReceipt({
            to: email,
            name: s.customer_details?.name ?? undefined,
            orderId: s.id,
            items: await receiptItems(stripe, s.id, s.amount_total, s.currency),
            total: formatAmount(s.amount_total, s.currency),
            currency: (s.currency ?? "usd").toUpperCase(),
            idempotencyKey: event.id,
          });
        }
      }
      break;
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const sub = event.data.object as {
        status?: string;
        current_period_end?: number | null;
        cancel_at_period_end?: boolean | null;
        metadata?: Record<string, string> | null;
        customer?: string | null;
      };
      const userId = sub.metadata?.user_id ?? null;
      if (!userId) break;
      const deleted = event.type === "customer.subscription.deleted";
      const active = !deleted && (sub.status === "active" || sub.status === "trialing");
      const grantKey = sub.metadata?.grantKey ?? null; // plan:{slug}
      const plan = grantKey?.startsWith("plan:") ? grantKey.slice("plan:".length) : (sub.metadata?.slug ?? null);
      await recordEntitlement({
        userId,
        pro: active,
        plan: active ? plan : null,
        periodEnd: sub.current_period_end ?? null,
        cancelAtPeriodEnd: !!sub.cancel_at_period_end || deleted,
      });

      // Subscription welcome on the first activation only (transactional). Best-effort.
      if (event.type === "customer.subscription.created" && active) {
        const email = sub.metadata?.email ?? (await customerEmail(stripe, sub.customer));
        if (email) await emailSubscriptionWelcome({ to: email, idempotencyKey: event.id });
      }
      break;
    }
    case "invoice.payment_failed": {
      const inv = event.data.object as {
        customer_email?: string | null;
        customer_name?: string | null;
        amount_due?: number | null;
        currency?: string | null;
        hosted_invoice_url?: string | null;
        customer?: string | null;
      };
      const email = inv.customer_email ?? (await customerEmail(stripe, inv.customer));
      if (email) {
        await emailPaymentFailed({
          to: email,
          name: inv.customer_name ?? undefined,
          amount: formatAmount(inv.amount_due, inv.currency),
          updateUrl: inv.hosted_invoice_url ?? undefined,
          idempotencyKey: event.id,
        });
      }
      break;
    }
    default:
      break;
  }

  return NextResponse.json({ received: true });
}

// --- email helpers (best-effort; a failed lookup just yields a leaner or skipped email). ---

/** Real line items for the receipt, from the session's Stripe line items. Falls back to a single
 *  line from the session total when they can't be fetched, so a receipt still sends. */
async function receiptItems(
  stripe: Stripe,
  sessionId: string,
  amountTotal: number | null | undefined,
  currency: string | null | undefined,
): Promise<ReceiptItem[]> {
  try {
    const li = await stripe.checkout.sessions.listLineItems(sessionId, { limit: 20 });
    const items: ReceiptItem[] = li.data.map((l) => ({
      name: l.description ?? "Item",
      quantity: l.quantity ?? 1,
      amount: formatAmount(l.amount_total ?? l.amount_subtotal ?? 0, l.currency ?? currency),
    }));
    if (items.length) return items;
  } catch {
    /* fall through to the single-line fallback */
  }
  return [{ name: "PolySim OS purchase", amount: formatAmount(amountTotal, currency) }];
}

/** Resolve a customer's email from a Stripe customer id (for events that don't inline it). */
async function customerEmail(stripe: Stripe, customer: string | null | undefined): Promise<string | null> {
  if (!customer) return null;
  try {
    const c = await stripe.customers.retrieve(customer);
    if (c && !(c as { deleted?: boolean }).deleted) {
      return (c as { email?: string | null }).email ?? null;
    }
  } catch {
    /* ignore — email just won't be sent */
  }
  return null;
}

// Credit purchased compute tokens to the buyer's shared wallet (CB_TOKEN_WALLET_URL).
// Best-effort: the purchase is already recorded, so a wallet hiccup must not fail the webhook.
// getWallet().credit is idempotent on `ref` (the Stripe session id).
async function creditTokens(args: { userId: string; tokens: number; ref: string; reason?: string }) {
  try {
    const wallet = getWallet(APP_ID);
    if (!wallet.configured) return;
    await wallet.credit(args);
  } catch {
    /* best-effort — token pack stays pending until a retry or manual reconcile */
  }
}

// --- shared-table writers (schema v2, app_id-scoped; project cgdzcmehbqlngrqcorxg). ---
// Best-effort: the payment already succeeded, so these never throw. Only columns confirmed in
// schema v2 are sent, so an unknown-column write can't 400 the whole row.

function supa(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim().replace(/^["']|["']$/g, "");
  return url && key ? { url, key } : null;
}

async function postRow(table: string, row: Record<string, unknown>) {
  const env = supa();
  if (!env) return;
  try {
    await fetch(`${env.url}/rest/v1/${table}`, {
      method: "POST",
      headers: {
        apikey: env.key,
        Authorization: `Bearer ${env.key}`,
        "content-type": "application/json",
        // Upsert on the table's primary key.
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(row),
    });
  } catch {
    /* best-effort — payment already succeeded */
  }
}

/** One-time product ownership → `purchases` PK(user_id, product_id). product_id is the grant key. */
function recordPurchase(p: { userId: string; productId: string; sessionId: string }) {
  return postRow("purchases", {
    app_id: APP_ID,
    user_id: p.userId,
    product_id: p.productId,
    stripe_session_id: p.sessionId,
  });
}

/** Subscription/plan state → `entitlements` PK(user_id, app_id). */
function recordEntitlement(e: { userId: string; pro: boolean; plan: string | null; periodEnd: number | null; cancelAtPeriodEnd: boolean }) {
  return postRow("entitlements", {
    app_id: APP_ID,
    user_id: e.userId,
    pro: e.pro,
    plan: e.plan,
    current_period_end: e.periodEnd ? new Date(e.periodEnd * 1000).toISOString() : null,
    cancel_at_period_end: e.cancelAtPeriodEnd,
  });
}
