import type { Scene } from "@/lib/viz";

// Parametrized design problems for the inverse-design loop. Each problem exposes tunable
// parameters, a user goal, an objective to minimize, constraints, and a sim "scene" showing the
// design's behavior. All physics are real closed-form models — the AI narrates these numbers, it
// never invents them.

export interface DParam {
  key: string;
  label: string;
  min: number;
  max: number;
  unit?: string;
}
export interface DGoalField {
  key: string;
  label: string;
  default: number;
  unit?: string;
  step?: number;
}
export interface Constraint {
  label: string;
  value: number;
  limit: number;
  ok: boolean;
  unit?: string;
}
export interface DesignResult {
  objective: number;
  constraints: Constraint[];
  metrics: { label: string; value: number; unit?: string }[];
}
export interface DesignScene {
  scene: Scene;
  title: string;
  xlabel: string;
  ylabel: string;
}
export interface DesignProblem {
  id: string;
  title: string;
  description: string;
  objectiveLabel: string;
  params: DParam[];
  goal: DGoalField[];
  start: Record<string, number>;
  evaluate: (p: Record<string, number>, g: Record<string, number>) => DesignResult;
  scene: (p: Record<string, number>, g: Record<string, number>) => DesignScene;
}

const linspace = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));

// --- Cantilever beam: minimize mass s.t. tip deflection + stress limits ---
const E_AL = 69000; // N/mm^2 (aluminium)
const RHO_AL = 2.7e-3; // g/mm^3
const YIELD_AL = 240; // MPa

const cantilever: DesignProblem = {
  id: "cantilever",
  title: "Cantilever beam",
  description: "Size a rectangular aluminium cantilever to carry a tip load within a deflection limit, using the least material.",
  objectiveLabel: "mass (g)",
  params: [
    { key: "w", label: "Width w", min: 5, max: 60, unit: "mm" },
    { key: "h", label: "Height h", min: 5, max: 100, unit: "mm" },
  ],
  goal: [
    { key: "load", label: "Tip load", default: 500, unit: "N", step: 50 },
    { key: "maxDeflection", label: "Max deflection", default: 2, unit: "mm", step: 0.5 },
    { key: "length", label: "Length", default: 300, unit: "mm", step: 50 },
  ],
  start: { w: 20, h: 20 },
  evaluate: (p, g) => {
    const I = (p.w * Math.pow(p.h, 3)) / 12;
    const defl = (g.load * Math.pow(g.length, 3)) / (3 * E_AL * I);
    const mass = p.w * p.h * g.length * RHO_AL;
    const stress = (g.load * g.length * (p.h / 2)) / I;
    return {
      objective: mass,
      constraints: [
        { label: "tip deflection", value: defl, limit: g.maxDeflection, ok: defl <= g.maxDeflection + 1e-9, unit: "mm" },
        { label: "max stress", value: stress, limit: YIELD_AL, ok: stress <= YIELD_AL + 1e-9, unit: "MPa" },
      ],
      metrics: [
        { label: "mass", value: mass, unit: "g" },
        { label: "tip deflection", value: defl, unit: "mm" },
        { label: "max stress", value: stress, unit: "MPa" },
        { label: "width", value: p.w, unit: "mm" },
        { label: "height", value: p.h, unit: "mm" },
      ],
    };
  },
  scene: (p, g) => {
    const I = (p.w * Math.pow(p.h, 3)) / 12;
    const xs = linspace(0, g.length, 60);
    const ys = xs.map((x) => (g.load * x * x * (3 * g.length - x)) / (6 * E_AL * I));
    return {
      scene: { series: [{ xs, ys, color: "#22d3ee", width: 2.5, label: "deflection" }] },
      title: "Beam deflection under tip load",
      xlabel: "position (mm)",
      ylabel: "deflection (mm)",
    };
  },
};

// --- RC low-pass filter: hit a target cutoff frequency ---
const rcFilter: DesignProblem = {
  id: "rc-lowpass",
  title: "RC low-pass filter",
  description: "Choose R and C so a first-order RC low-pass lands on a target −3 dB cutoff frequency.",
  objectiveLabel: "cutoff error",
  params: [
    { key: "R", label: "Resistance R", min: 100, max: 10000, unit: "Ω" },
    { key: "C", label: "Capacitance C", min: 1e-7, max: 1e-5, unit: "F" },
  ],
  goal: [{ key: "cutoff", label: "Target cutoff", default: 1000, unit: "Hz", step: 100 }],
  start: { R: 1000, C: 1e-6 },
  evaluate: (p, g) => {
    const fc = 1 / (2 * Math.PI * p.R * p.C);
    const relErr = Math.abs(fc - g.cutoff) / g.cutoff;
    return {
      objective: relErr,
      constraints: [],
      metrics: [
        { label: "achieved cutoff", value: fc, unit: "Hz" },
        { label: "R", value: p.R, unit: "Ω" },
        { label: "C", value: p.C * 1e6, unit: "µF" },
      ],
    };
  },
  scene: (p) => {
    const wc = 1 / (p.R * p.C);
    const fHz = linspace(Math.log10(1), Math.log10(1e6), 120).map((l) => Math.pow(10, l));
    const ys = fHz.map((f) => 20 * Math.log10(1 / Math.sqrt(1 + Math.pow((2 * Math.PI * f) / wc, 2))));
    return {
      scene: { series: [{ xs: fHz, ys, color: "#7c4dff", width: 2.5, label: "|H| dB" }] },
      title: "RC low-pass magnitude response",
      xlabel: "frequency (Hz)",
      ylabel: "gain (dB)",
    };
  },
};

export const PROBLEMS: DesignProblem[] = [cantilever, rcFilter];
export const problemById = (id: string) => PROBLEMS.find((p) => p.id === id) ?? PROBLEMS[0];
