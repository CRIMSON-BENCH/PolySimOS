import { slugify } from "./seo";

// Dedicated compute-token top-up packs (lib/products.ts). When one of these is purchased, the
// Stripe webhook credits the buyer's shared token wallet with these tokens via
// getWallet().credit(...). Keyed by product slug (slugify(name), matching products.ts); the
// purchase grant key is `product:<slug>`. Node-pack bundles that bundle bonus tokens are not
// auto-credited here — their primary grant is the node pack, not spendable tokens.
export const TOKEN_PACKS: Record<string, number> = {
  [slugify("Starter Token Pack")]: 300,
  [slugify("Compute Mega Pack")]: 6000,
};

const PRODUCT_PREFIX = "product:";

/** Tokens to credit for a purchase grant key, or null when it isn't a compute-token pack. */
export function tokensForGrantKey(grantKey: string | null | undefined): number | null {
  if (!grantKey || !grantKey.startsWith(PRODUCT_PREFIX)) return null;
  return TOKEN_PACKS[grantKey.slice(PRODUCT_PREFIX.length)] ?? null;
}
