import type { Scene } from "@/lib/viz";
import { patternSearch, type OptResult, type Bound } from "./optimize";
import { problemById, type DesignProblem, type DesignResult, type DesignScene } from "./problems";

// The inverse-design agent: take a GOAL, drive the optimizer to build/run/read/iterate a design
// toward it, and report the converged design with a plain-language explanation built from the
// real computed numbers. (A richer natural-language narration runs through @crimson-bench/core/ai
// in /api/design/explain — metered + wallet-gated; this deterministic path is the free preview.)

const PENALTY = 1e7;

export interface InverseRun {
  problemId: string;
  converged: Record<string, number>;
  result: DesignResult;
  feasible: boolean;
  iters: number;
  convergenceScene: Scene;
  designScene: DesignScene;
  explanation: string;
  opt: OptResult;
}

export function runInverseDesign(problemId: string, goal: Record<string, number>): InverseRun {
  const problem = problemById(problemId);
  const keys = problem.params.map((p) => p.key);
  const bounds: Bound[] = problem.params.map((p) => ({ min: p.min, max: p.max }));
  const toObj = (vec: number[]) => Object.fromEntries(keys.map((k, i) => [k, vec[i]]));

  const penalized = (vec: number[]) => {
    const r = problem.evaluate(toObj(vec), goal);
    let pen = 0;
    for (const c of r.constraints) if (!c.ok) pen += PENALTY + PENALTY * Math.pow(c.value - c.limit, 2);
    return r.objective + pen;
  };

  const x0 = keys.map((k) => problem.start[k]);
  const opt = patternSearch(penalized, x0, bounds, { maxIters: 140 });
  const converged = toObj(opt.bestParams);
  const result = problem.evaluate(converged, goal);
  const feasible = result.constraints.every((c) => c.ok);

  // Convergence trace of the TRUE objective (re-evaluated, excluding penalty) per iteration.
  const its = opt.trajectory.map((s) => s.iter);
  const objs = opt.trajectory.map((s) => problem.evaluate(toObj(s.params), goal).objective);
  const convergenceScene: Scene = { series: [{ xs: its, ys: objs, color: "#22d3ee", width: 2, label: problem.objectiveLabel }] };

  return {
    problemId,
    converged,
    result,
    feasible,
    iters: opt.iters,
    convergenceScene,
    designScene: problem.scene(converged, goal),
    explanation: buildExplanation(problem, converged, result, feasible, opt.iters, goal),
    opt,
  };
}

function fmt(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  const a = Math.abs(n);
  if (a !== 0 && (a >= 1e5 || a < 1e-3)) return n.toExponential(2);
  return (Math.round(n * 1000) / 1000).toString();
}

function buildExplanation(
  problem: DesignProblem,
  converged: Record<string, number>,
  result: DesignResult,
  feasible: boolean,
  iters: number,
  goal: Record<string, number>,
): string {
  const params = problem.params.map((p) => `${p.label} = ${fmt(converged[p.key])} ${p.unit ?? ""}`.trim()).join(", ");
  const goalText = problem.goal.map((g) => `${g.label.toLowerCase()} ${fmt(goal[g.key])} ${g.unit ?? ""}`.trim()).join(", ");
  const obj = problem.objectiveLabel;
  const objVal = result.metrics[0] ? `${fmt(result.metrics[0].value)} ${result.metrics[0].unit ?? ""}`.trim() : fmt(result.objective);

  const cons = result.constraints
    .map((c) => `${c.label} ${fmt(c.value)}${c.unit ? " " + c.unit : ""} ${c.ok ? "≤" : ">"} limit ${fmt(c.limit)}${c.unit ? " " + c.unit : ""} (${c.ok ? "met" : "VIOLATED"})`)
    .join("; ");

  const verdict = feasible
    ? `The search converged in ${iters} iterations to a feasible design that minimizes ${obj}.`
    : `The search ran ${iters} iterations but could not satisfy every constraint within the parameter bounds — relax the goal or widen the bounds.`;

  return `${verdict} Goal: ${goalText}. Converged design: ${params}, giving ${obj.split(" ")[0]} = ${objVal}.${cons ? " Constraints: " + cons + "." : ""}`;
}
