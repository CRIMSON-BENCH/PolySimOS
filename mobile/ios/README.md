# PolySim iOS in-app purchases — `CbStoreKit` native plugin

PolySim's web app is a free companion on iOS today (App Store Guideline 3.1.1). This
lane turns on **real in-app purchases** for the shared token wallet (same ledger as
Stripe) via `@crimson-bench/core/mobile-iap` + a thin StoreKit 2 bridge.

> **Why this lives here and not in `ios/`:** the Capacitor native projects (`/ios`,
> `/android`, `/www`) are **git-ignored** in this repo — they're generated with
> `npx cap add ios` on the build machine. So the plugin **source** is tracked here;
> it must be **copied into the generated project** by whoever builds the iOS shell
> (the mobile-submissions session owns that native project).

## Install (in the generated iOS project)

1. Copy both files into the Capacitor app target:
   ```sh
   cp mobile/ios/CbStoreKitPlugin.swift mobile/ios/CbStoreKitPlugin.m ios/App/App/
   ```
2. In Xcode, make sure both files are members of the **App** target (Swift + the
   Objective-C `CAP_PLUGIN` registration macro), then `npx cap sync ios` and rebuild.
3. Add the **In-App Purchase** capability to the App target. StoreKit 2 needs iOS 15+.

The TS client (`@crimson-bench/core/mobile-iap`) auto-discovers the plugin by the
registered name **`CbStoreKit`** — no extra JS wiring. It renders real buy buttons
only under the Capacitor iOS shell; web + Android are unchanged.

## App Store Connect products (create with these exact ids)

Product-id convention (shared across all 7 apps): `com.polysimos.app.tokens.{small,medium,large}`
(consumables) and `com.polysimos.app.sub.{tier}` (auto-renewing subs). Prices are set
in ASC (store-localized); the **token grant per product** is set in the shared wallet
config (`cb-wallet` → `src/lib/iap/config.ts`), mirroring PolySim's current Stripe pricing:

| Product id | Type | Mirrors (Stripe) | Price | Wallet grant |
|---|---|---|---|---|
| `com.polysimos.app.tokens.small` | consumable | Starter Token Pack | $2.99 | 300 tokens |
| `com.polysimos.app.tokens.medium` | consumable | *(new — no web equivalent)* | $14.99 | 1,650 tokens *(proposed)* |
| `com.polysimos.app.tokens.large` | consumable | Compute Mega Pack | $49.99 | 6,000 tokens |
| `com.polysimos.app.sub.student` | auto-renew | Student | $4.99/mo | 500 tokens/mo + entitlement |
| `com.polysimos.app.sub.pro` | auto-renew | Pro Unlimited | $29.99/mo | Pro entitlement (grant TBD) |
| `com.polysimos.app.sub.team` | auto-renew | Team Starter | $129.99/mo | Team entitlement (grant TBD) |
| `com.polysimos.app.sub.lab` | auto-renew | Lab / Agency | $64.99/mo | Lab entitlement (grant TBD) |

Apple price points are the nearest `.99` tier to the web price. Confirm final amounts +
the per-sub token grants with the owner before creating the ASC products.

## Server notifications

Point **App Store Server Notifications V2** (ASC → this app) at the wallet:
`https://cb-wallet-crimson-bench1.vercel.app/api/iap/apple/notifications`
(renewals, refunds, revokes reconcile the wallet balance; see the wallet hand-over).

## Flow (StoreKit 2 → shared wallet)

1. `getProducts({ productIds })` → store-localized prices.
2. `purchase({ productId })` → native sheet → `{ status, productId, jws, transactionId }`
   where `jws = VerificationResult.jwsRepresentation` (the signed representation).
3. Client POSTs `{ appId:"poly", productId, signedTransactionInfo: jws }` with the
   Clerk user JWT to `/api/iap/apple/credit`.
4. `finish({ transactionId })` **only after HTTP 200** — otherwise StoreKit re-delivers.
5. `Transaction.updates` + `currentEntitlements` drain to the same endpoint (dedup by
   Apple `transactionId`). The wallet service token never ships in the binary.
