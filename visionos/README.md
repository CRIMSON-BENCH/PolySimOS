# PolySim XR — native visionOS app

The strongest spatial case in the PolySim OS suite: **simulations you walk around.**
Real SwiftUI + RealityKit — physics computed natively in Swift and drawn with
RealityKit entities in a volume and a full ImmersiveSpace. This is a native Apple
Vision Pro app, **not** a webview wrap of the site.

![Native solver output](docs/solver-output.png)

*Correctness plot of the exact math shipped in the native solvers (figure-8 three-body
choreography + chaotic double-pendulum trace). Not a simulator screenshot — see
"Running it" below.*

---

## What's here (milestones M1–M4)

**M1 — Native app target.** Hand-authored Xcode project (`PolySimXR.xcodeproj`,
file-system-synchronized source group, Swift 5, visionOS 1.0+). Bundle id
**`com.polysimos.vision`** (see "Bundle id" below). Builds for the visionOS
Simulator SDK as a universal (arm64 + x86_64) app.

**M2 — The spatial hero.** Two flagship simulations, each computed natively and
rendered with RealityKit, that you orbit (drag) and scale (pinch) in space:

- **Gravity — N-body** (`NBodySimulation.swift`): softened Newtonian gravity,
  symplectic **velocity-Verlet** integration. Three presets:
  - **Figure-8** — the exact Chenciner–Montgomery three-body choreography.
  - **Solar** — a central star with planets on near-circular inclined orbits
    (`v = √(GM/r)`).
  - **Cluster** — a cloud of bodies swirling under their own gravity.
  Glowing emissive bodies + comet trails (ring-buffered).
- **Double Pendulum** (`DoublePendulumSimulation.swift`): the textbook chaotic
  system, solved live with **RK4** on the exact equations of motion; two rods +
  two bobs hanging in mid-air with a fading trace of the lower bob.

Both run in a bounded **volume** (`.windowStyle(.volumetric)`) you place on a desk,
or a full **ImmersiveSpace** (`.mixed`) you step inside. A control window drives the
sim picker, per-sim parameters (sliders + preset segments), and play / pause /
reset / recenter.

**M3 — Account + shared wallet.** Native Clerk sign-in and the shared Compute Token
balance:
- `ClerkAuth.swift` — a dependency-free client against Clerk's documented **Frontend
  API native contract** (`?_is_native=1`, device token in the `Authorization`
  header, `/v1/client/sign_ins` → `attempt_first_factor` → `/v1/client/sessions/{id}/tokens`).
  Email + password, email one-time code, and **Sign in with Apple** (native
  `SignInWithAppleButton`, required by App Store 4.8 alongside social login). No
  third-party SDK.
- `WalletService.swift` — reads the balance from the **same endpoint the web/iOS
  shells use**: `GET {site}/api/wallet` → `{ configured, signedIn, balance }`, with
  the Clerk session JWT as `Authorization: Bearer`. No wallet secret ships in the app.

**M4 — Catalog browser.** A windowed catalog (`CatalogView.swift`): native cards that
**launch a flagship sim into a volume**, plus the full PolySim OS web studio embedded
(`WebView` / WKWebView) for the hundreds of sims where a bespoke native screen isn't
essential.

---

## Bundle id

Chose **`com.polysimos.vision`** (not the Capacitor app's `com.polysimos.app`).

Rationale: this is genuinely separate *native* work, not the iPad-compatible build of
the iOS app. A distinct id keeps its provisioning, StoreKit config, and App Store
Connect record independent of the shipping Capacitor app. It does **not** affect the
wallet balance read (keyed by Clerk `userId`, not bundle id). If IAP is later added on
visionOS, add `com.polysimos.vision` to the cb-wallet `iap/config.ts` product map (or
reuse `com.polysimos.app`). Easy to switch in `project.pbxproj`
(`PRODUCT_BUNDLE_IDENTIFIER`) if the owner prefers the `.app` family.

---

## Building it

The Xcode project builds against the visionOS Simulator SDK today:

```bash
xcodebuild -project visionos/PolySimXR.xcodeproj -target PolySimXR \
  -sdk xrsimulator26.5 -configuration Debug \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO build
```

Both Debug and Release build clean (universal arm64 + x86_64). Or just open
`PolySimXR.xcodeproj` in Xcode and pick an Apple Vision Pro simulator.

## Running it (needs a one-time runtime install)

The visionOS **simulator runtime** is not installed on this build machine (only the
SDK is), so the app was build-verified against the SDK but not yet booted/screenshotted.
To run + screenshot:

1. Xcode → Settings → Components → install the **visionOS** simulator runtime
   (or `xcodebuild -downloadPlatform visionOS`), then boot an **Apple Vision Pro**
   simulator.
2. Open `PolySimXR.xcodeproj`, select the sim, Run.

Installing the runtime also re-enables the app **icon** asset catalog — see below.

---

## What the mother/owner needs to wire

Everything below is read from `PolySimXR/Info.plist` and has a safe default; the app
runs fully (signed-out, sims free and on-device) with none of it.

1. **Clerk publishable key** → `Info.plist` → `ClerkPublishableKey`. The PolySim
   instance is `clerk.polysimos.com` (`ClerkFrontendAPI`). It's stored in Vercel as
   `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` — a public key, safe to ship in a client.
   With it set, email/password + email-code sign-in work immediately (enable those
   strategies in the Clerk dashboard). Sign in with Apple additionally needs Apple
   configured in Clerk.
2. **Wallet Bearer**: confirm `https://polysimos.com/api/wallet` (which calls
   `getAuthedUserId()` server-side) accepts a **native Clerk session JWT** as
   `Authorization: Bearer` (the cb-wallet IAP endpoints already do — see
   `iap-wallet-foundation-handover.md`). If it's cookie-only, expose the same read
   via the cb-wallet service with Bearer, and point `PolySimWalletURL` at it.
3. **visionOS simulator runtime** (above) for booted-sim screenshots.
4. **App icon**: the full layered Vision Pro icon is in
   `PolySimXR/Assets.xcassets/AppIcon.solidimagestack` (kept out of the compiled
   target here because `actool` can't render the vision idiom without the runtime).
   Once the runtime is installed, add that `Assets.xcassets` to the target and set
   `ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon` — it compiles in Xcode.

Do **not** submit — the mother handles build / sign / upload.

---

## Layout

```
PolySimXR/Sources/
  PolySimXRApp.swift            @main — control / account / catalog windows,
                                volume window, ImmersiveSpace
  AppModel.swift                @Observable app state (sim, transform, auth, wallet)
  Theme.swift                   brand palette
  Simulation/
    Simulation.swift            protocol + render primitives + SimKind
    NBodySimulation.swift       velocity-Verlet gravity (3 presets)
    DoublePendulumSimulation.swift  RK4 chaotic pendulum
  Spatial/
    SimulationScene.swift       RealityKit entity bridge + per-frame loop
    SimulationRealityView.swift RealityView + orbit/zoom gestures
  Services/
    AppConfig.swift             Info.plist config
    ClerkAuth.swift             native Clerk FAPI client
    WalletService.swift         shared wallet balance read
  UI/
    ControlPanelView.swift      sim picker, params, playback, present-in-space
    CatalogView.swift           native cards + embedded web studio
    AccountView.swift           sign-in + token balance
    WebView.swift               WKWebView wrapper
```
