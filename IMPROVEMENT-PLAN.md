# PolySim OS — Best-in-Class Rebuild: Improvement Plan

**Branch:** `claude/polysim-3d-xr-flagship` (off real `main` @ `aa455cb`)
**Author:** PolySim rebuild session · **Date:** 2026-12-18
**Mission:** Land the staged GPU 3D/WebGPU engine, make simulations *immersive* with a
WebXR VR / visionOS mode, deepen the interactive studios, and ship it to production —
without touching live Clerk auth, Stripe, the demo account, or token-gating.

PolySim is already the deepest interactive-simulation product on the web: ~373 live
solvers, a branded WebGPU→WebGL2→canvas2D viz engine, a notebook runtime, a Simulink-class
block builder, an agentic inverse-design loop, metered Claude AI (wallet-gated, no free
path to paid AI), a 356K-item gated catalog, REST + MCP distribution, and a vast SEO tree.
This pass makes the *visual* layer match that depth and gives PolySim a feature no graphing,
notebook, or CAS competitor has: **simulations you walk into.**

---

## Flagship (primary) — land + extend the GPU 3D engine, then add VR

### M1 — land the staged GPU 3D/WebGPU engine (react-three-fiber)
The engine is staged (uncommitted) in the sibling worktree `priceless-euler-3bf73b`. It is
clean, typed, and was verified (`tsc` 0 errors; `next build` compiled). It adds, with **no
deletions** and the 2D path untouched:

- **`src/lib/viz3d/`** — a declarative 3D data model mirroring the 2D `src/lib/viz`
  (`ScalarField3D`, `VectorField3D`, `ParticleSystem3D`, `Trajectory3D`, `Surface3D`,
  `Mesh3D`), colormap bridge (viridis/inferno/magma/poly → THREE linear space), capability
  detection (`detect3D`, `chooseBackend3D`, `immersiveVRSupported`), and an opt-in WebGPU
  renderer factory with WebGL2 fallback.
- **`src/components/viz/`** — `Scene3D` (branded r3f `<Canvas>`: studio camera, lights,
  grid, fog, orbit controls, backend badge, PNG/REC export preserved), `primitives3d`
  (instanced quiver, animatable particle clouds, scalar volumes, surface meshes, meshes,
  trajectories with a moving head, HTML axes), `Plot3D` (declarative sibling of 2D `<Plot>`),
  `Simulate3DShowcase` (real-time GPU wave-surface hero).
- **Wiring** — `/simulate` hero, SIR studio 2D/3D phase-space toggle, Three-phase 2D/3D
  phasor toggle, and a new `/studio/field-3d` ("3D Vector Field Lab": instanced quiver +
  thousands of tracer particles advected through selectable flow fields in real time).

**Action:** bring these files into this branch, add `three`/`@react-three/fiber`/
`@react-three/drei`/`@types/three` to `package.json`, add `transpilePackages` to
`next.config.ts`. No committed lockfile exists → Vercel installs fresh with the registry
token, so the dep work is version-resolution hygiene, not a lockfile edit.

### M2 — WebXR VR / visionOS mode (the signature feature)
The engine was built with an explicit VR seam: all world content is in one `<group>`,
camera/controls are modular, and `immersiveVRSupported()` already probes real immersive-vr
support (visionOS Safari, Quest, Android XR). M2 is additive — no primitive changes:

- Add `@react-three/xr` (^6).
- Wrap `Scene3D`'s canvas content in an XR store (`createXRStore`) + `<XROrigin>`.
- Add an **"Enter VR"** control in the existing `overlay` slot, shown only when
  `immersiveVRSupported()` resolves true (graceful, feature-detected — desktop users never
  see a dead button).
- Controller/gaze + grab act on the world `<group>`: orbit, scale, and step the sim in
  room scale. Hand/controller ray selects field presets.
- A dedicated **`/studio/xr` ("Immersive Lab")** route that stages the vector-field and
  particle scenes for headset viewing, with the VR entry and a clear on-screen explainer
  for 2D fallback.

### Flagship deepening — more interactive 3D studios
Reuse the engine across signature sims so 3D isn't a one-off:
- **3D N-body / gravity** (orbits as live `Trajectory3D` + particle cloud).
- **Lorenz / strange-attractor** in 3D (animated trajectory, the canonical "wow").
- Upgrade one existing GPU sim (`gpu-nbody` or `boids`) to render through the 3D engine so
  the swarm is a true 3D scene, not a 2D projection.

All 3D studios keep the 2D path as the default/fallback; the GPU scene is progressive
enhancement, so low-end and headless (SEO/SSR) paths are unaffected.

---

## Platforms

PolySim shines in 3D, so **VR is the primary platform bet**, but the pass lands across all:

- **Web / UX polish** — the `/simulate` hero, a 3D entry on the home and studio index, the
  backend badge, and the VR CTA land cohesively on the existing cinematic dark theme.
- **Native mobile feel** — haptics + gestures via `@crimson-bench/core` mobile kits
  (already wired cols 2+3 at `0391f09`); extend touch/`touchAction:none` + haptic taps to
  the 3D canvas and VR entry so phones feel native, not web.
- **VR / visionOS (WebXR)** — M2 above; the headline.
- **macOS (Tauri)** — `desktop/src-tauri` scaffold already exists; verify config + build
  script carry the new engine (web build is the Tauri frontend, so no Rust changes needed).
- **Android** — Capacitor config + `@capacitor/android` already present; confirm the web
  build is the shell and WebXR works through the Android WebView/Chrome.

---

## Guardrails (held throughout)

- **Token-gating intact:** every paid AI feature stays signed-in + wallet-metered through
  `@crimson-bench/core/ai` (401 anon, 402 out of tokens). The 3D/VR engine is 100%
  client-side deterministic compute — it never calls paid AI, so the free tier runs it free.
- **Real catalog & metrics:** no fabricated numbers, logos, testimonials, or counts.
- **Voice:** confident, plain, specific — no hedge/disclaimer meta-commentary (CLAUDE.md).
  The product's own operative legal terms stay.
- **Never break:** live Clerk auth (`clerk.polysimos.com`), Stripe, the demo account, the
  ~30K SEO routes, or the 2D viz path.

---

## Verify → Deploy (hard gate)

1. Restore `@crimson-bench/core` + copy three/r3f/drei into `node_modules` for local checks
   (no `npm install` in-worktree — it prunes private deps).
2. `tsc --noEmit` green on changed files; `next build` compiles.
3. Push branch → **Vercel PREVIEW** (authoritative build: real registry token, fresh install).
4. Smoke-test preview: home loads, `/sign-in` works with the demo login, `/simulate`,
   `/studio/field-3d`, `/studio/xr` render, no 500s.
5. **Only if all pass → merge to `main` (production)** and confirm `polysimos.com` live.
   If any check fails: do **not** merge; report to the mother (who watches deploys / rolls back).
