"use client";

// Conversion funnel events for Vercel Analytics (signup → checkout → paid).
// <Analytics /> is mounted in the root layout; these thin wrappers give the three funnel
// stages stable, named custom events so conversion rates are visible in the Vercel dashboard.
// `track` is a no-op when Analytics isn't enabled (local dev / preview without the script),
// so these are safe to call anywhere on the client.

import { track } from "@vercel/analytics";

type Props = Record<string, string | number | boolean | null>;

/** A new account finished signing up (fired once per new user after the Clerk redirect). */
export function trackSignup(props?: Props): void {
  track("signup", props ?? undefined);
}

/** The user started Stripe Checkout (top of the paid funnel). */
export function trackCheckout(props?: Props): void {
  track("checkout_started", props ?? undefined);
}

/** The purchase completed (Stripe success redirect landed on /unlocked). */
export function trackPurchase(props?: Props): void {
  track("purchase", props ?? undefined);
}
