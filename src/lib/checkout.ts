import type Stripe from "stripe";
import {
  createCheckoutSession,
  catalogId,
  priceLookupKeys,
  productMetadata,
} from "@crimson-bench/core/stripe";
import { priceIdForSlug } from "./stripe";
import { APP_ID } from "./downloads";

// Canon Stripe checkout for PolySim, wired to the @crimson-bench/core contracts
// (BUILD-SPEC §3.4). One convention across all 7 portfolio apps:
//   product id  = poly_{family}_{slug}          (catalogId)
//   price keys  = <id>_m (monthly) / <id>_y (yearly, −20%)   (priceLookupKeys)
//   metadata    = app_id/family/catalog/seo_slug/license     (productMetadata)
//
// The checkout path auto-upgrades with the catalog lifecycle:
//   • Pre live-apply (no Stripe prices exist yet): fall back to dynamic
//     price_data so every SKU is purchasable today without pre-creating prices.
//   • Post live-apply (owner runs the bulk product/price creation with the
//     lookup keys above): a one-time SKU routes through @cb/core
//     createCheckoutSession — the portfolio-standard path — and subscriptions
//     use the resolved price while keeping subscription_data.metadata so the
//     renewal/cancel webhook can map the event back to the right user + plan.

/** Canonical portfolio product id for a PolySim SKU: `poly_{family}_{slug}`. */
export function polyCatalogId(family: string, slug: string): string {
  return catalogId({ appId: APP_ID, family, slug });
}

/**
 * Resolve a PRE-EXISTING Stripe price id for a SKU, or null if none exists yet.
 * Checks an explicit env override first (STRIPE_PRICE_<SLUG>), then the portfolio
 * lookup key `poly_{family}_{slug}_m|_y`. Returns null (→ dynamic fallback) when
 * the live Stripe catalog has not been applied.
 */
export async function resolveExistingPrice(
  stripe: Stripe,
  opts: { slug: string; family: string; cycle?: "month" | "year" },
): Promise<string | null> {
  const envPrice = priceIdForSlug(opts.slug);
  if (envPrice) return envPrice;
  const keys = priceLookupKeys(polyCatalogId(opts.family, opts.slug));
  const lookupKey = opts.cycle === "year" ? keys.yearly : keys.monthly;
  try {
    const prices = await stripe.prices.list({ lookup_keys: [lookupKey], active: true, limit: 1 });
    return prices.data[0]?.id ?? null;
  } catch {
    return null;
  }
}

export interface PolyCheckoutArgs {
  slug: string;
  family: string;
  name: string;
  description: string;
  amountCents: number;
  mode: "payment" | "subscription";
  interval?: "month" | "year";
  /** Entitlement key granted on success — the webhook writes this to purchases/entitlements. */
  grantKey: string;
  /** Which catalog this SKU belongs to (e.g. "sim", "product"). */
  catalog?: string;
  /** SEO slug for the product's public page; defaults to `slug`. */
  seoSlug?: string;
  license?: string;
  userId?: string | null;
  email?: string;
  successUrl: string;
  cancelUrl: string;
  extraMetadata?: Record<string, string>;
}

/** Canonical metadata + the grantKey/user_id the entitlement webhook keys on. */
function buildMetadata(a: PolyCheckoutArgs): Record<string, string> {
  return {
    ...productMetadata({
      appId: APP_ID,
      family: a.family,
      catalog: a.catalog ?? "product",
      seoSlug: a.seoSlug ?? a.slug,
      license: a.license ?? "single-user",
    }),
    grantKey: a.grantKey,
    ...(a.userId ? { user_id: a.userId } : {}),
    ...(a.email ? { email: a.email } : {}),
    ...(a.extraMetadata ?? {}),
  };
}

/**
 * Create a Stripe Checkout Session for a PolySim SKU against the @cb/core contract,
 * with a dynamic price_data fallback so it works before the live catalog is applied.
 */
export async function createPolyCheckout(
  stripe: Stripe,
  a: PolyCheckoutArgs,
): Promise<Stripe.Checkout.Session> {
  const metadata = buildMetadata(a);
  const price = await resolveExistingPrice(stripe, { slug: a.slug, family: a.family, cycle: a.interval });

  // Canon path — a real price exists and it's a one-time purchase.
  if (price && a.mode === "payment") {
    return createCheckoutSession(stripe, {
      mode: "payment",
      price,
      quantity: 1,
      successUrl: a.successUrl,
      cancelUrl: a.cancelUrl,
      clientReferenceId: a.userId ?? undefined,
      customerEmail: a.email,
      metadata,
      allowPromotionCodes: true,
    });
  }

  // Fallback — no price yet (dynamic price_data) OR a subscription (route in-house
  // so subscription_data.metadata is attached for renewal/cancel webhook events).
  const lineItem: Stripe.Checkout.SessionCreateParams.LineItem = price
    ? { price, quantity: 1 }
    : {
        quantity: 1,
        price_data: {
          currency: "usd",
          unit_amount: a.amountCents,
          product_data: { name: a.name, description: a.description },
          ...(a.mode === "subscription" ? { recurring: { interval: a.interval ?? "month" } } : {}),
        },
      };

  return stripe.checkout.sessions.create({
    mode: a.mode,
    line_items: [lineItem],
    success_url: a.successUrl,
    cancel_url: a.cancelUrl,
    metadata,
    ...(a.userId ? { client_reference_id: a.userId } : {}),
    ...(a.email ? { customer_email: a.email } : {}),
    ...(a.mode === "subscription" ? { subscription_data: { metadata } } : {}),
    allow_promotion_codes: true,
  });
}
