"use client";

import { useAuth } from "@clerk/nextjs";
import { MobileTokenStore } from "@crimson-bench/core/mobile-iap";

/**
 * PolySim's in-app (Capacitor iOS) token & subscription store.
 *
 * Under the iOS shell this renders real StoreKit 2 buy buttons that credit the
 * shared token wallet (same `cb_wallet_ledger` as Stripe) through
 * `@crimson-bench/core/mobile-iap` → POST /api/iap/apple/credit. Off iOS (web +
 * Android) it renders `fallback` — here `null`, because those platforms already
 * see the full <PricingTiers /> (Stripe) on the pricing page, so there's nothing
 * extra to show and they stay unchanged.
 *
 * Needs the native `CbStoreKit` plugin in the iOS project (see mobile/ios/) and the
 * matching App Store Connect products:
 *   com.polysimos.app.tokens.{small,medium,large}
 *   com.polysimos.app.sub.{student,pro,team,lab}
 *
 * See side-session-notes iap-mobile-client-handover.md for the full contract.
 */
export function MobileTokenStorePoly({ className }: { className?: string }) {
  const { getToken } = useAuth();
  return (
    <MobileTokenStore
      appId="poly"
      getToken={getToken}
      fallback={null}
      onCredited={() => location.reload()}
      className={className}
    />
  );
}
