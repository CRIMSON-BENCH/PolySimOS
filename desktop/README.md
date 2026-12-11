# PolySim OS — Desktop (Tauri v2)

A native desktop shell (macOS, Windows, Linux) that loads the live **polysimos.com** web app
in a system WebView. Tiny binary, native window + system tray, deep-link + OAuth callback
handling, and silent auto-update. The desktop app ships no app logic of its own — the web app
is the product; this is the native wrapper.

## Layout

```
desktop/
├── package.json              # Tauri CLI + plugin deps
├── build-dmg.sh              # one-shot macOS .dmg build (signed if env vars set)
├── frontend-placeholder/     # minimal splash; real UI is the live site
└── src-tauri/
    ├── tauri.conf.json       # bundle config, icons, updater, deep-link scheme
    ├── Cargo.toml            # Rust crate (bin: polysim)
    ├── entitlements.plist    # hardened-runtime entitlements for notarization
    ├── icons/                # app + tray icons (generated from src/app/icon.png)
    └── src/{main.rs,lib.rs}  # window, tray, polysim:// deep-links, auto-update
```

## Prerequisites

- Rust (stable) + Cargo — https://rustup.rs
- Node 18+ (for the Tauri CLI)
- macOS: Xcode command-line tools

## Develop

```bash
cd desktop
npm install
npm run dev        # opens a dev window pointed at polysimos.com
```

## Build

```bash
# macOS .dmg (unsigned local test if the APPLE_* env vars are unset)
./build-dmg.sh

# All default bundles for the current platform
npm run build
```

### Signed + notarized macOS build

Set these before `./build-dmg.sh` (the config already references the owner's Developer ID):

```
APPLE_SIGNING_IDENTITY="Developer ID Application: <Name> (<TEAMID>)"
APPLE_ID=<your@apple.id>
APPLE_PASSWORD=<app-specific password>
APPLE_TEAM_ID=<10-char team id>
```

### Windows / Linux

Run `npm run build` on the target OS (or in CI). Tauri emits `.msi`/`.exe` (NSIS) on Windows and
`.AppImage`/`.deb` on Linux using the same `src-tauri/` config.

## Deep links & OAuth

The app registers the `polysim://` scheme. `polysim://path?query` is rewritten to
`https://polysimos.com/path?query` and loaded in the main window — this is how Clerk OAuth
callbacks return to the desktop app.

## Auto-update

`src/lib.rs` checks `https://polysimos.com/api/desktop/update/{{target}}/{{arch}}/{{current_version}}`
on launch. Set the updater `pubkey` in `tauri.conf.json` and host signed update artifacts to
enable it; until then the check fails silently and the app runs normally.

## Icons

Generated from `src/app/icon.png` (the PolySim brand mark) with `@tauri-apps/cli icon`. The
source is 256×256; regenerate from a 1024×1024 master for crisper large icons:

```bash
npx @tauri-apps/cli icon path/to/polysim-1024.png --output desktop/src-tauri/icons
```

## Relationship to mobile

Mobile (iOS/Android) ships via **Capacitor** (`capacitor.config.ts` at the repo root), not Tauri
mobile. This `desktop/` tree is desktop-only.
