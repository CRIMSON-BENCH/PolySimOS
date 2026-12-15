# App icon + splash — source assets

Brand sources for the Capacitor native app icon and launch splash. The generated
per-device PNGs land in the git-ignored `/ios` and `/android` projects, so these
**source** files are the tracked thing.

> ⚠️ **FLAG:** these are **SVG** brand sources I built to the PolySim brand
> (base `#0B0A1A` / splash bg `#020617`, gradient `#7C4DFF → #22D3EE`, the "P" mark).
> No 1024px brand PNG existed in the repo (only the Tauri desktop icons under
> `desktop/src-tauri/icons/`). `@capacitor/assets` needs **PNG**, so rasterize first:
> - `resources/icon.png` — 1024×1024 (from `icon.svg`)
> - `resources/splash.png` — 2732×2732 (from `splash.svg`)
> Swap in a designer-made icon here if preferred before generating.

## Generate (in the build env, after rasterizing)
```sh
# rasterize (any tool), e.g.:
#   rsvg-convert -w 1024 -h 1024 resources/icon.svg  -o resources/icon.png
#   rsvg-convert -w 2732 -h 2732 resources/splash.svg -o resources/splash.png
npx @capacitor/assets generate --iconBackgroundColor '#0B0A1A' \
  --splashBackgroundColor '#020617' --splashBackgroundColorDark '#020617'
npx cap sync
```
