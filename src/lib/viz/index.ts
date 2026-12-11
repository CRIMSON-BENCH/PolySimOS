// PolySim viz engine — public API. One branded, interactive plotting engine with three
// backends (WebGPU → WebGL2 → Canvas2D) and a shared 2D chrome/interaction layer.
export * from "./types";
export { themeFor, polyDark, polyLight, parseColor } from "./theme";
export { COLORMAPS, colormapByName, viridis, inferno, magma, poly } from "./colormaps";
export { autoBounds, makeScale, niceTicks, zoomBounds, plotArea, fmtTick } from "./scale";
export type { Scale, PlotArea } from "./scale";
export { capabilities, chooseOrder, createBackend } from "./renderer";
export type { BackendPref, Capabilities } from "./renderer";
export { drawChromeBack, drawLegend, drawHover } from "./chrome";
export type { ChromeOpts } from "./chrome";
export { sceneToSVG, compositePNG, downloadDataUrl, downloadText } from "./export";
