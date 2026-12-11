import type { Bounds, Scene, Viewport, PlotInsets } from "./types";

// Data ↔ pixel transforms (CSS px), nice tick generation, and auto-bounds.
// The 2D chrome layer draws in CSS px (ctx scaled by dpr); GPU backends take
// viewport + insets + bounds and build their own device-px → clip transform.

export interface PlotArea {
  x0: number;
  y0: number;
  w: number;
  h: number;
}

export interface Scale {
  area: PlotArea;
  toPxX: (x: number) => number;
  toPxY: (y: number) => number;
  toDataX: (px: number) => number;
  toDataY: (py: number) => number;
}

export function plotArea(v: Viewport, insets: PlotInsets): PlotArea {
  return {
    x0: insets.left,
    y0: insets.top,
    w: Math.max(1, v.width - insets.left - insets.right),
    h: Math.max(1, v.height - insets.top - insets.bottom),
  };
}

export function makeScale(bounds: Bounds, v: Viewport, insets: PlotInsets): Scale {
  const area = plotArea(v, insets);
  const xspan = bounds.xmax - bounds.xmin || 1;
  const yspan = bounds.ymax - bounds.ymin || 1;
  return {
    area,
    toPxX: (x) => area.x0 + ((x - bounds.xmin) / xspan) * area.w,
    toPxY: (y) => area.y0 + ((bounds.ymax - y) / yspan) * area.h,
    toDataX: (px) => bounds.xmin + ((px - area.x0) / area.w) * xspan,
    toDataY: (py) => bounds.ymax - ((py - area.y0) / area.h) * yspan,
  };
}

/** "Nice" tick values across [min,max], ~target ticks. */
export function niceTicks(min: number, max: number, target = 6): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max) || min === max) {
    const c = Number.isFinite(min) ? min : 0;
    return [c];
  }
  const span = max - min;
  const raw = span / Math.max(1, target);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm >= 7.5 ? 10 : norm >= 3.5 ? 5 : norm >= 1.5 ? 2 : 1) * mag;
  const start = Math.ceil(min / step) * step;
  const out: number[] = [];
  for (let v = start; v <= max + step * 1e-6; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : v);
  return out;
}

export function tickStep(ticks: number[]): number {
  return ticks.length > 1 ? Math.abs(ticks[1] - ticks[0]) : 1;
}

export function fmtTick(v: number, step: number): string {
  if (v === 0) return "0";
  const a = Math.abs(v);
  if (a >= 1e5 || a < 1e-3) return v.toExponential(1).replace("e+", "e").replace("e-0", "e-");
  const decimals = step < 1 ? Math.min(6, Math.ceil(-Math.log10(step))) : 0;
  return v.toFixed(decimals);
}

/** Auto-fit bounds from a scene's series + heatmap, with a small y padding. */
export function autoBounds(scene: Scene): Bounds {
  let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
  const seen = (x: number, y: number) => {
    if (Number.isFinite(x)) {
      if (x < xmin) xmin = x;
      if (x > xmax) xmax = x;
    }
    if (Number.isFinite(y)) {
      if (y < ymin) ymin = y;
      if (y > ymax) ymax = y;
    }
  };
  for (const s of scene.series ?? []) {
    const n = Math.min(s.xs.length, s.ys.length);
    for (let i = 0; i < n; i++) seen(s.xs[i] as number, s.ys[i] as number);
  }
  if (scene.heatmap) {
    const h = scene.heatmap;
    seen(h.xmin, h.ymin);
    seen(h.xmax, h.ymax);
  }
  if (!Number.isFinite(xmin)) {
    xmin = 0; xmax = 1; ymin = 0; ymax = 1;
  }
  if (xmin === xmax) { xmin -= 0.5; xmax += 0.5; }
  if (ymin === ymax) { ymin -= 0.5; ymax += 0.5; }
  const pad = (ymax - ymin) * 0.06;
  return { xmin, xmax, ymin: ymin - pad, ymax: ymax + pad };
}

/** Zoom bounds around a data-space focus point by factor (×<1 zooms in). */
export function zoomBounds(b: Bounds, fx: number, fy: number, factor: number): Bounds {
  return {
    xmin: fx - (fx - b.xmin) * factor,
    xmax: fx + (b.xmax - fx) * factor,
    ymin: fy - (fy - b.ymin) * factor,
    ymax: fy + (b.ymax - fy) * factor,
  };
}
