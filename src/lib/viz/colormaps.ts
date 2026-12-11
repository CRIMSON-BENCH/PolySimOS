import type { Colormap } from "./types";

// Perceptual-ish colormaps as control-point gradients, linearly interpolated.
// t in [0,1] → [r,g,b] 0..255.

function ramp(stops: [number, [number, number, number]][]): Colormap {
  return (t: number) => {
    const x = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
    for (let i = 1; i < stops.length; i++) {
      if (x <= stops[i][0]) {
        const [t0, c0] = stops[i - 1];
        const [t1, c1] = stops[i];
        const f = t1 === t0 ? 0 : (x - t0) / (t1 - t0);
        return [c0[0] + (c1[0] - c0[0]) * f, c0[1] + (c1[1] - c0[1]) * f, c0[2] + (c1[2] - c0[2]) * f];
      }
    }
    return stops[stops.length - 1][1];
  };
}

export const viridis = ramp([
  [0.0, [68, 1, 84]],
  [0.25, [59, 82, 139]],
  [0.5, [33, 145, 140]],
  [0.75, [94, 201, 98]],
  [1.0, [253, 231, 37]],
]);

export const inferno = ramp([
  [0.0, [0, 0, 4]],
  [0.25, [87, 16, 110]],
  [0.5, [188, 55, 84]],
  [0.75, [249, 142, 9]],
  [1.0, [252, 255, 164]],
]);

// PolySim brand colormap: deep base → violet → cyan.
export const poly = ramp([
  [0.0, [11, 10, 26]],
  [0.5, [124, 77, 255]],
  [1.0, [34, 211, 238]],
]);

export const magma = ramp([
  [0.0, [0, 0, 4]],
  [0.25, [81, 18, 124]],
  [0.5, [183, 55, 121]],
  [0.75, [252, 137, 97]],
  [1.0, [252, 253, 191]],
]);

export const COLORMAPS: Record<string, Colormap> = { viridis, inferno, magma, poly };

export function colormapByName(name?: string): Colormap {
  return (name && COLORMAPS[name]) || viridis;
}
