// Stats toolbox: histogram, linear regression, and a deterministic Gaussian generator.

export interface Histogram {
  centers: number[];
  counts: number[];
}

export function histogram(data: number[], bins = 20): Histogram {
  if (!data.length) return { centers: [], counts: [] };
  let lo = Infinity, hi = -Infinity;
  for (const v of data) { if (v < lo) lo = v; if (v > hi) hi = v; }
  if (lo === hi) { hi = lo + 1; }
  const w = (hi - lo) / bins;
  const counts = new Array(bins).fill(0);
  for (const v of data) {
    let k = Math.floor((v - lo) / w);
    if (k < 0) k = 0;
    if (k >= bins) k = bins - 1;
    counts[k]++;
  }
  const centers = Array.from({ length: bins }, (_, i) => lo + w * (i + 0.5));
  return { centers, counts };
}

export interface LinReg {
  slope: number;
  intercept: number;
  r2: number;
}

export function linreg(xs: number[], ys: number[]): LinReg {
  const n = Math.min(xs.length, ys.length);
  let sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sx += xs[i]; sy += ys[i]; sxx += xs[i] * xs[i]; sxy += xs[i] * ys[i]; syy += ys[i] * ys[i];
  }
  const d = n * sxx - sx * sx || 1;
  const slope = (n * sxy - sx * sy) / d;
  const intercept = (sy - slope * sx) / n;
  const ssTot = syy - (sy * sy) / n;
  const ssRes = syy - intercept * sy - slope * sxy;
  const r2 = ssTot === 0 ? 1 : 1 - ssRes / ssTot;
  return { slope, intercept, r2 };
}

/** Deterministic standard-normal samples (Box–Muller on a seeded LCG). */
export function randn(n: number, seed = 1): number[] {
  let s = (seed >>> 0) || 1;
  const rnd = () => { s = (1103515245 * s + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const u1 = rnd() + 1e-12, u2 = rnd();
    out.push(Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2));
  }
  return out;
}
