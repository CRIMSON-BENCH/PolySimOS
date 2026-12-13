import { NextResponse } from "next/server";
import { getStripe, siteBaseUrl } from "@/lib/stripe";
import { resolveSku } from "@/lib/pricing";
import { getProduct } from "@/lib/products";
import { createPolyCheckout } from "@/lib/checkout";
import { getAuthedUserId } from "@crimson-bench/core/auth";
import { CLICKWRAP_VERSION } from "@crimson-bench/core/legal";
import { recordPurchaseConsent } from "@/lib/consent";
import { randomUUID } from "node:crypto";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const stripe = getStripe();
  if (!stripe) {
    return NextResponse.json(
      { error: "Checkout isn't configured yet. Add STRIPE_SECRET_KEY to enable purchases." },
      { status: 503 }
    );
  }

  let slug: string;
  let cycle: "month" | "year" | undefined;
  let next: string | undefined;
  let email: string | undefined;
  try {
    ({ slug, cycle, next, email } = await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const sku = resolveSku(slug, cycle);
  if (!sku) {
    return NextResponse.json({ error: "Unknown or free product." }, { status: 400 });
  }

  const base = siteBaseUrl();
  const nextPath = next && next.startsWith("/") ? next : "/dashboard";
  const success = `${base}/unlocked?k=${encodeURIComponent(sku.grantKey)}&next=${encodeURIComponent(nextPath)}`;
  const referer = req.headers.get("referer");
  const cancel = referer && referer.startsWith(base) ? referer : `${base}${nextPath}`;

  // The Clerk user id keys `entitlements` (plan) / `purchases` (one-time) in the webhook.
  const userId = await getAuthedUserId().catch(() => null);

  // Portfolio family for the canonical catalog id (poly_{family}_{slug}).
  const kind = sku.metadata.kind;
  const innerSlug = sku.metadata.slug ?? slug;
  const family =
    kind === "solver-unlock" ? "solver" : kind === "multi-unlock" ? "multi" : getProduct(slug)?.category ?? "product";

  // Per-purchase clickwrap: the CTA shows the acknowledgement (<PurchaseConsent/>); clicking buy
  // is the acceptance. Record it to legal_consents before creating the session, and carry the ref
  // onto the session metadata so the acceptance ties to the resulting order.
  const consentRef = randomUUID();
  if (userId) {
    await recordPurchaseConsent({
      userId,
      ref: consentRef,
      ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
      userAgent: req.headers.get("user-agent"),
    });
  }

  try {
    const session = await createPolyCheckout(stripe, {
      slug: innerSlug,
      family,
      name: sku.name,
      description: sku.description,
      amountCents: sku.amount,
      mode: sku.mode,
      interval: sku.interval,
      grantKey: sku.grantKey,
      catalog: "product",
      seoSlug: innerSlug,
      userId,
      email,
      successUrl: success,
      cancelUrl: cancel,
      extraMetadata: { kind, slug: innerSlug, consent_ref: consentRef, consent_version: CLICKWRAP_VERSION, ...(sku.metadata.cycle ? { cycle: sku.metadata.cycle } : {}) },
    });
    return NextResponse.json({ url: session.url });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
