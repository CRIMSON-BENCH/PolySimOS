# PolySim XR — visionOS App Store submission

Everything to take the native Apple Vision Pro app to App Store Connect: the record
decision, the archive/sign/export commands, and every listing field. Copy-paste values
are in code blocks. Items only the owner can supply are marked **[OWNER]**.

- **App:** PolySim XR (native SwiftUI + RealityKit — *not* a webview wrap)
- **Bundle ID:** `com.polysimos.vision`
- **Team:** `JU96628V6R` (pinned in `project.pbxproj`; same Apple Developer account as the iOS app)
- **Version / Build:** `1.0` / `1`
- **Apple Developer account:** hirenode.io@gmail.com *(confirm this is the account)*

---

## Build-ready now (done in this branch)

- **M1–M4 complete**, Release build **`** BUILD SUCCEEDED **`** against `-sdk xrsimulator26.5`
  (universal arm64 + x86_64). Native frameworks linked (RealityKit, RealityView, SwiftUI,
  WebKit, AuthenticationServices) — it is a real Vision Pro app.
- **Clerk sign-in wired.** `Info.plist → ClerkPublishableKey` holds the **public**
  `clerk.polysimos.com` publishable key (validated 200 against the live Clerk Frontend API).
  Email+password and email-code sign-in work as soon as those strategies are enabled in the
  Clerk dashboard; Sign in with Apple additionally needs Apple configured in Clerk.
- **Wallet read wired to the canonical host.** `PolySimWalletURL = https://www.polysimos.com/api/wallet`
  (live, returns `{configured, signedIn, balance}`). It points at **www on purpose**: the apex
  308-redirects to www, and URLSession strips the `Authorization: Bearer` header across that
  cross-host redirect, which would silently read the wallet as signed-out. Do not revert to apex.
- **3.1.1 free-companion gating active.** The embedded web studio (`WebView`) appends
  `PolySimiOS PolySimVisionOS` to its user agent; the live site keys its companion gate on
  `/PolySimiOS/` (sets `data-app="ios"`, which hides all pricing / Stripe / upgrade UI). So the
  in-app studio shows no purchase UI and no external purchase links — a free experience.

---

## App-record decision — keep the separate `com.polysimos.vision` record

**Decision: ship PolySim XR as its own App Store Connect app record (`com.polysimos.vision`),
not as a visionOS platform on the existing `com.polysimos.app` iOS record.**

Why:
- **This build ships no IAP.** Sims are free + on-device; sign-in is optional; the wallet is a
  read-only balance display. The *only* unique advantage of folding into the `.app` record —
  reusing its IAP products — is therefore moot for v1.
- **Sign-in and wallet are already shared either way.** Both key off `clerk.polysimos.com` and a
  **userId-keyed** wallet, so a visionOS user and the iOS user are the same account and balance
  regardless of bundle id. The shared record buys nothing here.
- **Independence is worth more right now:** separate provisioning, StoreKit, and review cadence;
  a visionOS rejection can't touch the in-review iOS app, and the two listings can diverge.
- It's what's already built — no bundle-id churn, no reprovisioning.

**If the owner prefers the shared `.app` record** (e.g. to sell tokens on visionOS from day one
with the existing IAP products): change `PRODUCT_BUNDLE_IDENTIFIER` in
`visionos/PolySimXR.xcodeproj/project.pbxproj` (both configs) from `com.polysimos.vision` to
`com.polysimos.app`, then in App Store Connect add visionOS as a platform/destination on the
PolySim OS app record and attach the visionOS build. When visionOS later adds token IAP on the
*separate* record instead, add `com.polysimos.vision` products to the cb-wallet
`src/lib/iap/config.ts` product map.

---

## Archive → sign → export (owner)

Pre-archive, one time (needed for the app **icon**, which is intentionally not in the compiled
target yet because `actool` can't render the vision idiom without the simulator runtime):

1. Xcode ▸ Settings ▸ Components ▸ install the **visionOS** simulator runtime
   (or `xcodebuild -downloadPlatform visionOS`).
2. Add `PolySimXR/Assets.xcassets` to the **PolySimXR** target and set
   `ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon` (the layered Vision Pro icon is already at
   `PolySimXR/Assets.xcassets/AppIcon.solidimagestack`).

Archive + export (device SDK; signing is automatic, team already pinned):

```bash
xcodebuild -project visionos/PolySimXR.xcodeproj -scheme PolySimXR \
  -configuration Release -destination 'generic/platform=visionOS' \
  -archivePath build/PolySimXR.xcarchive -allowProvisioningUpdates archive

xcodebuild -exportArchive -archivePath build/PolySimXR.xcarchive \
  -exportOptionsPlist visionos/exportOptions.plist -exportPath build/export
```

`-allowProvisioningUpdates` lets Xcode create the App Store distribution cert and a
`com.polysimos.vision` provisioning profile (visionOS) on the owner's account. `exportOptions.plist`
uses `destination=export` (writes a signed build locally — it does **not** upload). Upload via
**Transporter** or Xcode **Organizer ▸ Distribute App**. Or just open the project in Xcode,
select **Any visionOS Device**, **Product ▸ Archive**, then **Distribute App**.

Encryption compliance is already handled: `Info.plist` has `ITSAppUsesNonExemptEncryption = NO`.

---

## App Store Connect listing

**Create the app:** My Apps ▸ + ▸ New App ▸ Platform **visionOS**, Name `PolySim XR`, Primary
Language `English (U.S.)`, Bundle ID `com.polysimos.vision`, SKU `polysim-xr-001`.

**Name**
```
PolySim XR
```
**Subtitle** (30 char)
```
Simulations you walk around
```
**Promotional Text** (170 char — editable without review)
```
Real physics, computed natively and rendered in RealityKit — orbit a three-body figure-8 and a chaotic double pendulum in your space, on Apple Vision Pro. Free, runs on device.
```
**Description** (4000 char)
```
PolySim XR brings real science into your space. Physics is computed natively in Swift and rendered with RealityKit — not a video, not a web page in a window — so you can place a simulation on your desk, pinch to scale it, and walk around it on Apple Vision Pro.

Two flagship simulations, each solved live:
- Gravity (N-body): softened Newtonian gravity with symplectic velocity-Verlet integration. Presets include the exact Chenciner–Montgomery figure-8 three-body choreography, a central-star solar system, and a self-gravitating cluster — glowing bodies trailing comet tails.
- Double Pendulum: the textbook chaotic system, integrated with RK4 on the exact equations of motion, two rods and bobs swinging in mid-air with a fading trace.

Run either in a bounded volume on your desk, or step inside a full immersive space. A control window drives the simulation, its parameters, and play / pause / reset. Browse the wider catalog of hundreds of PolySim OS simulators in the same app.

Everything runs on your device and is free. Sign in (optional) to carry your PolySim account and Compute Token balance across the web, iOS, and Vision Pro.

PolySim XR is a simulation and modeling tool, not a certified engineering, scientific, or professional-advisory service. Results are for research, educational, and informational purposes only.
```
**Keywords** (100 char, no spaces)
```
visionpro,spatial,physics,simulation,chaos,nbody,pendulum,orbits,stem,science,education,immersive,realitykit
```
**Support URL**
```
https://www.polysimos.com/community
```
**Marketing URL**
```
https://www.polysimos.com
```
**Privacy Policy URL**
```
https://www.polysimos.com/privacy
```
**Category:** Primary **Education**, Secondary **Graphics & Design** *(or Developer Tools, to match the iOS listing)*
**Copyright**
```
© 2026 PolySim OS
```
**Age Rating:** answer None/No to every question → **4+**. Unrestricted Web Access: **No** (the
embedded studio is scoped to polysimos.com). Made for Kids: **No**.
**License Agreement:** Apple's Standard EULA.

### App Privacy (nutrition labels)

Optional Clerk sign-in and the embedded studio's analytics are the only data paths. For each,
**Used to Track you? → No** (no data brokers, no cross-app ad tracking; no ATT prompt, no IDFA).

| Data type | Collected? | Linked to identity? | Purpose |
|---|---|---|---|
| Contact Info → Email Address | Yes | Yes | App Functionality (account sign-in) |
| Identifiers → User ID | Yes | Yes | App Functionality (account, token balance) |
| Usage Data → Product Interaction | Yes | No | Analytics (embedded web studio) |
| Diagnostics → Crash/Performance Data | Yes | No | App Functionality, Analytics |

### Screenshots (owner captures — this machine can't run the visionOS sim)

**Apple Vision Pro: 3840 × 2160 px**, up to 10. Suggested shots: figure-8 N-body in a volume on a
desk; double pendulum in the immersive space; the control window; the catalog. App preview video
(optional): 3840 × 2160, ≤ 30 s.

### App Review Information

- **Sign-in required?** No — all simulators run free without an account.
- **Demo account** (optional): **[OWNER]** a throwaway polysimos.com account, only if the reviewer
  should see the signed-in token balance.
- **Notes:**
```
PolySim XR is a native visionOS app (SwiftUI + RealityKit). Physics is computed on-device in Swift and rendered as RealityKit entities in a volume and a full immersive space — it is not a web wrapper. All simulations are free and need no account.

To test:
1. Launch the app → the control window opens. Pick "Gravity (N-body)" or "Double Pendulum", tap "Present in space" → orbit by dragging, scale by pinching.
2. Open the Catalog window → "Spatial sims" → "Launch in space" for a flagship sim, or "Full catalog" for the embedded studio.

Optional sign-in (Catalog ▸ Account) uses Clerk only to display the account's Compute Token balance. There are no in-app purchases and no external purchase links; the embedded web studio runs in free-companion mode with all commerce UI hidden. ITSAppUsesNonExemptEncryption is NO. This is an education/simulation tool and does not provide certified professional advice.
```

---

## Residual items for owner / mother

1. **Confirm `/api/wallet` accepts the native Bearer.** The route delegates to
   `@crimson-bench/core getAuthedUserId()` (not vendored in this repo). If that wraps Clerk
   `auth()` — as the Clerk Next.js SDK does, and as the cb-wallet IAP endpoints already do
   (`iap-wallet-foundation-handover.md`) — it already resolves a native Clerk session JWT from the
   `Authorization: Bearer` header and no change is needed. If it turns out cookie-only, point
   `PolySimWalletURL` at the Bearer-capable cb-wallet read. (Everything else is wired; this is the
   one thing I can't verify without the private `@cb/core` source or a signed-in token.)
2. **Enable Clerk strategies** (email/password + email-code) and **configure Apple** for Sign in
   with Apple in the `clerk.polysimos.com` dashboard.
3. **Install the visionOS simulator runtime** (one click) → enables booted-sim screenshots and the
   app-icon compile (see Archive steps above).
4. **Create the visionOS App Store Connect record** for `com.polysimos.vision` (or decide the
   shared-record path above) and capture the Vision Pro screenshots.

*Optional follow-up (not required to submit):* generalize the site's companion gate from
`/PolySimiOS/` to also recognize `PolySimVisionOS` (a one-line change in `src/app/layout.tsx` +
`globals.css`) so the spatial studio is detected on its own token and can get tailored treatment.
Until then the deploy-free fix above (PolySimiOS in the visionOS UA) already satisfies 3.1.1.
