// Bound-constrained derivative-free optimizer (compass / pattern search). Drives the agentic
// inverse-design loop: propose parameters, evaluate the (penalized) objective, move toward the
// goal, shrink the step when stuck. Deterministic — this is the free, capped preview; the AI
// layer narrates the run and parses natural-language goals on top (metered, wallet-gated).

export interface Bound {
  min: number;
  max: number;
}

export interface OptStep {
  iter: number;
  objective: number;
  params: number[];
}

export interface OptResult {
  bestParams: number[];
  bestObjective: number;
  trajectory: OptStep[];
  iters: number;
  converged: boolean;
}

const clampToBounds = (p: number[], b: Bound[]) => p.map((v, i) => Math.max(b[i].min, Math.min(b[i].max, v)));

/**
 * Minimize `objective` over bounds from x0. Each iteration probes ±step along every axis
 * (step scaled to each axis's range); the best improving move is taken, else the step shrinks.
 */
export function patternSearch(
  objective: (p: number[]) => number,
  x0: number[],
  bounds: Bound[],
  opts: { maxIters?: number; step0?: number; tol?: number } = {},
): OptResult {
  const maxIters = opts.maxIters ?? 120;
  const tol = opts.tol ?? 1e-4;
  let step = opts.step0 ?? 0.25; // fraction of each axis range
  const ranges = bounds.map((b) => b.max - b.min || 1);

  let x = clampToBounds(x0.slice(), bounds);
  let fx = objective(x);
  const trajectory: OptStep[] = [{ iter: 0, objective: fx, params: x.slice() }];

  let iter = 0;
  while (iter < maxIters && step > tol) {
    iter++;
    let bestX = x;
    let bestF = fx;
    for (let d = 0; d < x.length; d++) {
      for (const sign of [1, -1]) {
        const cand = x.slice();
        cand[d] = Math.max(bounds[d].min, Math.min(bounds[d].max, cand[d] + sign * step * ranges[d]));
        const f = objective(cand);
        if (f < bestF) {
          bestF = f;
          bestX = cand;
        }
      }
    }
    if (bestF < fx - 1e-12) {
      x = bestX;
      fx = bestF;
    } else {
      step *= 0.5; // no improvement → refine
    }
    trajectory.push({ iter, objective: fx, params: x.slice() });
  }

  return { bestParams: x, bestObjective: fx, trajectory, iters: iter, converged: step <= tol };
}
