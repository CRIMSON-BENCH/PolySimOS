// Transactional email for PolySim OS, via the shared Crimson Bench email engine
// (`@crimson-bench/core/email` — ONE Resend key, per-app branding selected by appId).
//
// Server-only: the engine reads RESEND_API_KEY + node:crypto, so import this ONLY from route
// handlers / webhooks / crons (every PolySim API route sets `export const runtime = "nodejs"`).
// Never import it from a Client Component.
//
// Every email carries PolySim's operative legal footer automatically — the engine selects
// APP_BRANDS.poly.disclaimer from NEXT_PUBLIC_APP_ID, so the "not validated for safety-critical
// use" rider is on every send without the call-site having to pass it.
//
// When RESEND_API_KEY is unset the engine logs a simulated send instead of delivering, so these
// helpers are safe in dev/preview. All helpers are best-effort and never throw: the payment or
// signup has already succeeded by the time we email, so email must never break a webhook.

import { sendTransactional, type EmailSendResult } from "@crimson-bench/core/email";

const APP_ID = process.env.NEXT_PUBLIC_APP_ID || "poly";
const SITE = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.polysimos.com").replace(/\/$/, "");

/** Absolute URL on the PolySim site, for email CTAs (templates need absolute links). */
export function siteUrl(path = "/"): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${SITE}${path.startsWith("/") ? path : `/${path}`}`;
}

type SafeResult = EmailSendResult | { ok: false; error: string };

async function safe(label: string, run: () => Promise<EmailSendResult>): Promise<SafeResult> {
  try {
    return await run();
  } catch (e) {
    // eslint-disable-next-line no-console
    console.error(`[polysim:email:${label}]`, (e as Error).message);
    return { ok: false, error: (e as Error).message };
  }
}

export interface ReceiptItem {
  name: string;
  quantity?: number;
  amount: string; // formatted, e.g. "$29.00"
}

/** Purchase receipt — Stripe `checkout.session.completed` (one-time purchases). */
export function emailReceipt(args: {
  to: string;
  name?: string;
  orderId: string;
  items: ReceiptItem[];
  total: string;
  currency?: string;
  cardBrand?: string;
  last4?: string;
  invoiceUrl?: string;
  idempotencyKey?: string;
}): Promise<SafeResult> {
  const { to, idempotencyKey, ...data } = args;
  return safe("receipt", () =>
    sendTransactional({ to, appId: APP_ID, template: "receipt", data, idempotencyKey }),
  );
}

/** Subscription welcome — Stripe `customer.subscription.created` (active/trialing). */
export function emailSubscriptionWelcome(args: {
  to: string;
  name?: string;
  idempotencyKey?: string;
}): Promise<SafeResult> {
  return safe("subscription-welcome", () =>
    sendTransactional({
      to: args.to,
      appId: APP_ID,
      template: "welcome",
      data: {
        name: args.name,
        firstActionLabel: "Open your workspace",
        firstActionUrl: siteUrl("/dashboard"),
        dashboardUrl: siteUrl("/dashboard"),
      },
      idempotencyKey: args.idempotencyKey,
    }),
  );
}

/** Account welcome — Clerk `user.created` (first signup). */
export function emailAccountWelcome(args: {
  to: string;
  name?: string;
  idempotencyKey?: string;
}): Promise<SafeResult> {
  return safe("account-welcome", () =>
    sendTransactional({
      to: args.to,
      appId: APP_ID,
      template: "welcome",
      data: {
        name: args.name,
        firstActionLabel: "Run your first simulation",
        firstActionUrl: siteUrl("/studio"),
        dashboardUrl: siteUrl("/dashboard"),
      },
      idempotencyKey: args.idempotencyKey,
    }),
  );
}

/** "Your simulation/notebook is ready" — a saved setup or converted notebook. */
export function emailAssetReady(args: {
  to: string;
  name?: string;
  artifactLabel: string;
  resultUrl: string;
  summary?: string;
  idempotencyKey?: string;
}): Promise<SafeResult> {
  const { to, idempotencyKey, ...data } = args;
  return safe("asset-ready", () =>
    sendTransactional({ to, appId: APP_ID, template: "asset-ready", data, idempotencyKey }),
  );
}

/** Payment failed — Stripe `invoice.payment_failed`. */
export function emailPaymentFailed(args: {
  to: string;
  name?: string;
  amount: string;
  reason?: string;
  updateUrl?: string;
  pauseDateLabel?: string;
  idempotencyKey?: string;
}): Promise<SafeResult> {
  return safe("payment-failed", () =>
    sendTransactional({
      to: args.to,
      appId: APP_ID,
      template: "payment-failed",
      data: {
        name: args.name,
        amount: args.amount,
        reason: args.reason,
        updateUrl: args.updateUrl ?? siteUrl("/account/billing"),
        pauseDateLabel: args.pauseDateLabel,
      },
      idempotencyKey: args.idempotencyKey,
    }),
  );
}

/** Format a Stripe minor-unit amount (cents) into a currency string for email copy. */
export function formatAmount(minor: number | null | undefined, currency?: string | null): string {
  const cur = (currency || "usd").toUpperCase();
  const value = (minor ?? 0) / 100;
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: cur }).format(value);
  } catch {
    return `${value.toFixed(2)} ${cur}`;
  }
}
