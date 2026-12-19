import * as THREE from "three";
import { colormapByName } from "@/lib/viz/colormaps";

// Bridge the 2D viz colormaps (t∈[0,1] → [r,g,b] 0..255) to Three.js. Colors are
// authored in sRGB (the brand ramp), so we convert to the renderer's linear working
// space once here — this keeps vertex colors and materials matching the 2D engine.

const _scratch = new THREE.Color();

function toLinear(r255: number, g255: number, b255: number): [number, number, number] {
  _scratch.setRGB(r255 / 255, g255 / 255, b255 / 255, THREE.SRGBColorSpace);
  return [_scratch.r, _scratch.g, _scratch.b];
}

/** A Three.Color (in the working/linear space) for a named colormap at t∈[0,1]. */
export function colorAt(name: string | undefined, t: number): THREE.Color {
  const [r, g, b] = colormapByName(name)(t);
  return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
}

/** Min/max over finite values. */
export function range(values: ArrayLike<number>): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (Number.isFinite(v)) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  if (!Number.isFinite(lo)) return [0, 1];
  return [lo, hi];
}

/** Build a linear-space rgb Float32Array (length 3n) from scalars via a colormap. */
export function scalarsToColors(
  scalars: ArrayLike<number>,
  colormap?: string,
  vmin?: number,
  vmax?: number,
): Float32Array {
  const cm = colormapByName(colormap);
  const n = scalars.length;
  let lo = vmin;
  let hi = vmax;
  if (lo === undefined || hi === undefined) {
    const [a, b] = range(scalars);
    lo = lo ?? a;
    hi = hi ?? b;
  }
  const span = hi - lo || 1;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const t = (scalars[i] - lo) / span;
    const [r, g, b] = cm(t);
    const [lr, lg, lb] = toLinear(r, g, b);
    out[i * 3] = lr;
    out[i * 3 + 1] = lg;
    out[i * 3 + 2] = lb;
  }
  return out;
}
