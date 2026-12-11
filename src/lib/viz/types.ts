// PolySim viz engine — shared, branded, interactive plotting (BUILD-SPEC §6.3: "the visual
// layer IS the product"). One engine, three backends (WebGPU → WebGL2 → Canvas2D), a unified
// 2D chrome/interaction layer. Data model is Series {xs, ys} — the same shape the node graph
// (src/lib/nodegraph) already uses, so studios and the graph's plot node can adopt this.

/** Canonical series shape — compatible with nodegraph `Series`. */
export type Series = { xs: number[]; ys: number[] };

export type SeriesKind = "line" | "scatter" | "area";

export interface PlotSeries {
  xs: ArrayLike<number>;
  ys: ArrayLike<number>;
  kind?: SeriesKind; // default "line"
  /** CSS color. Defaults to the theme palette by series index. */
  color?: string;
  width?: number; // line width in px (default 2)
  pointSize?: number; // scatter marker px (default 3)
  label?: string;
}

export interface Bounds {
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
}

/** t in [0,1] → [r,g,b] each 0..255. */
export type Colormap = (t: number) => [number, number, number];

export interface Heatmap {
  z: ArrayLike<number>; // row-major, length = cols * rows
  cols: number;
  rows: number;
  xmin: number;
  xmax: number;
  ymin: number;
  ymax: number;
  zmin?: number; // defaults to min(z)
  zmax?: number; // defaults to max(z)
  /** Colormap name: "viridis" | "inferno" | "magma" | "poly" (default "viridis"). */
  colormap?: string;
}

export interface Scene {
  series?: PlotSeries[];
  heatmap?: Heatmap;
  /** Explicit data bounds; if omitted the engine auto-fits from the data. */
  bounds?: Bounds;
}

export interface VizTheme {
  background: string;
  axis: string;
  grid: string;
  gridMinor: string;
  text: string;
  textMuted: string;
  /** Series colors (PolySim gradient-derived). */
  palette: string[];
  fontFamily: string;
}

export type BackendName = "webgpu" | "webgl2" | "canvas2d";

export interface Viewport {
  width: number; // CSS px
  height: number; // CSS px
  dpr: number; // devicePixelRatio
}

export interface PlotInsets {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** A backend renders DATA only. Axes/grid/legend/hover are the shared 2D chrome layer. */
export interface Renderer {
  readonly backend: BackendName;
  resize(v: Viewport): void;
  /** Draw the scene's data into the plot area defined by viewport + insets. */
  render(scene: Scene, bounds: Bounds, theme: VizTheme, insets: PlotInsets): void;
  dispose(): void;
}
