/* eslint-disable @typescript-eslint/no-explicit-any */
import * as LA from "@/lib/engines/linalg";
import * as MC from "@/lib/engines/matcore";
import * as CAS from "@/lib/engines/cas";
import * as SIG from "@/lib/toolbox/signal";
import * as CTL from "@/lib/toolbox/control";
import * as STAT from "@/lib/toolbox/stats";
import type { CellOutput } from "./types";

// The notebook kernel's std-lib — a MATLAB-like surface over the existing CAS +
// linear-algebra engines, plus print()/plot() that emit cell outputs. plot() renders
// through the viz engine (the visual layer is the product).

export function fmtNum(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (Number.isInteger(n)) return String(n);
  const a = Math.abs(n);
  if (a !== 0 && (a >= 1e6 || a < 1e-4)) return n.toExponential(4);
  return parseFloat(n.toPrecision(6)).toString();
}

export function formatValue(v: unknown): string {
  if (v === undefined) return "undefined";
  if (v === null) return "null";
  if (typeof v === "number") return fmtNum(v);
  if (typeof v === "string") return v;
  if (typeof v === "boolean") return String(v);
  if (Array.isArray(v)) {
    if (v.length && Array.isArray(v[0]) && (v[0] as unknown[]).every((x) => typeof x === "number")) {
      return LA.formatMatrix(v as number[][]);
    }
    if (v.every((x) => typeof x === "number")) {
      const nums = v as number[];
      if (nums.length <= 12) return "[" + nums.map(fmtNum).join(", ") + "]";
      return "[" + nums.slice(0, 10).map(fmtNum).join(", ") + `, … (${nums.length} items)]`;
    }
    return "[" + v.slice(0, 10).map(formatValue).join(", ") + (v.length > 10 ? ", …" : "") + "]";
  }
  if (typeof v === "function") return "[function]";
  if (typeof v === "object") {
    try {
      return JSON.stringify(v);
    } catch {
      return String(v);
    }
  }
  return String(v);
}

function clean<T extends Record<string, any>>(o: T): Partial<T> {
  const out: Record<string, any> = {};
  for (const k in o) if (o[k] !== undefined) out[k] = o[k];
  return out as Partial<T>;
}

function makePlot(a: any, b: any, c: any): CellOutput {
  let opts: any = {};
  let second = b;
  if (b && typeof b === "object" && !Array.isArray(b) && !("xs" in b)) {
    opts = b;
    second = undefined;
  }
  if (c && typeof c === "object") opts = c;

  const sOpts = clean({ kind: opts.kind, color: opts.color, width: opts.width, pointSize: opts.pointSize, label: opts.label });
  let scene: any;
  if (a && typeof a === "object" && "series" in a) scene = a;
  else if (a && typeof a === "object" && "xs" in a && "ys" in a) scene = { series: [{ xs: a.xs, ys: a.ys, ...sOpts }] };
  else if (Array.isArray(a) && Array.isArray(second)) scene = { series: [{ xs: a, ys: second, ...sOpts }] };
  else if (Array.isArray(a)) scene = { series: [{ xs: a.map((_: number, i: number) => i), ys: a, ...sOpts }] };
  else scene = { series: [] };

  return { kind: "plot", scene, title: opts.title, xlabel: opts.xlabel ?? "x", ylabel: opts.ylabel ?? "y", height: opts.height };
}

export function makeStdlib(emit: (o: CellOutput) => void): Record<string, any> {
  const api: Record<string, any> = {};

  // Math
  const mathNames = ["sin", "cos", "tan", "asin", "acos", "atan", "atan2", "sinh", "cosh", "tanh", "exp", "log", "log2", "log10", "sqrt", "cbrt", "pow", "abs", "floor", "ceil", "round", "trunc", "sign", "min", "max", "hypot", "random"];
  for (const k of mathNames) api[k] = (Math as any)[k];
  api.PI = Math.PI;
  api.E = Math.E;
  api.pi = Math.PI;
  api.e = Math.E;
  api.Inf = Infinity;

  // Array builders
  api.linspace = (a: number, b: number, n = 50) => {
    const o: number[] = [];
    const m = Math.max(1, n - 1);
    for (let i = 0; i < n; i++) o.push(a + ((b - a) * i) / m);
    return o;
  };
  api.range = (a: number, b?: number, step = 1) => {
    let lo = a, hi = b;
    if (hi === undefined) { hi = a; lo = 0; }
    const o: number[] = [];
    for (let x = lo; step > 0 ? x < hi : x > hi; x += step) o.push(x);
    return o;
  };
  api.zeros = (n: number) => new Array(Math.max(0, n | 0)).fill(0);
  api.ones = (n: number) => new Array(Math.max(0, n | 0)).fill(1);
  api.map = (arr: number[], fn: (x: number, i: number) => number) => arr.map(fn);

  // Reductions
  api.sum = (arr: number[]) => arr.reduce((s, x) => s + x, 0);
  api.mean = (arr: number[]) => (arr.length ? api.sum(arr) / arr.length : 0);
  api.std = (arr: number[]) => {
    const m = api.mean(arr);
    return Math.sqrt(api.mean(arr.map((x: number) => (x - m) ** 2)));
  };
  api.minOf = (arr: number[]) => Math.min(...arr);
  api.maxOf = (arr: number[]) => Math.max(...arr);

  // Linear algebra (engines/linalg)
  api.mul = LA.multiply;
  api.transpose = LA.transpose;
  api.eye = LA.identity;
  api.det = LA.determinant;
  api.solve = LA.solve;
  api.inv = LA.inverse;
  api.matrix = LA.parseMatrix;
  api.fmtMatrix = LA.formatMatrix;

  // Symbolic / CAS (engines/cas) — expressions are strings in a variable (default "x").
  api.evalAt = (expr: string, vars: Record<string, number> = {}) => CAS.evalExpr(expr, vars);
  api.diff = (expr: string, x = "x") => CAS.derivativeExprSafe(expr, x);
  api.integral = (expr: string, x = "x") => CAS.integrateExpr(expr, x);
  api.simplify = (expr: string) => CAS.simplifyExpr(expr);
  api.roots = (expr: string, lo: number, hi: number, x = "x") => CAS.solveRoot(expr, x, lo, hi);
  api.sample = (expr: string, lo: number, hi: number, n = 400, x = "x") => {
    const pts = CAS.sampleExpr(expr, x, lo, hi, n);
    return { xs: pts.map((p) => p.x), ys: pts.map((p) => p.y) };
  };

  // Matrix core (engines/matcore)
  api.trace = MC.trace;
  api.norm = MC.norm;
  api.dot = MC.dot;
  api.cross = MC.cross;
  api.diag = MC.diag;
  api.madd = MC.add;
  api.msub = MC.sub;
  api.mscale = MC.scale;
  api.eig = MC.eigSym;

  // Signal toolbox
  api.fft = SIG.fft;
  api.hann = SIG.hann;
  api.hamming = SIG.hamming;
  api.blackman = SIG.blackman;
  api.conv = SIG.conv;

  // Control toolbox
  api.stepResponse = CTL.stepResponse;
  api.bode = CTL.bode;
  api.poles = CTL.poles;

  // Stats toolbox
  api.histogram = STAT.histogram;
  api.linreg = STAT.linreg;
  api.randn = STAT.randn;

  // Output
  api.print = (...args: unknown[]) => emit({ kind: "text", text: args.map(formatValue).join(" ") });
  api.disp = api.print;
  api.plot = (a: any, b?: any, c?: any) => emit(makePlot(a, b, c));

  return api;
}
