import type { BlockDef, BlockType } from "./types";

// The block library. Dynamic blocks (integrator, transfer) output purely from state so
// feedback loops resolve; algebraic blocks compute from their inputs.

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export const BLOCK_DEFS: Record<BlockType, BlockDef> = {
  step: {
    type: "step", title: "Step", category: "Source",
    inputs: [], outputs: ["out"], stateSize: 0,
    params: [
      { key: "time", label: "Step time", default: 1, min: 0, step: 0.1 },
      { key: "initial", label: "Initial", default: 0, step: 0.1 },
      { key: "final", label: "Final", default: 1, step: 0.1 },
    ],
    out: (_i, p, _s, t) => [t >= p.time ? p.final : p.initial],
  },
  sine: {
    type: "sine", title: "Sine", category: "Source",
    inputs: [], outputs: ["out"], stateSize: 0,
    params: [
      { key: "amp", label: "Amplitude", default: 1, step: 0.1 },
      { key: "freq", label: "Freq (Hz)", default: 0.3, min: 0, step: 0.05 },
      { key: "phase", label: "Phase", default: 0, step: 0.1 },
      { key: "bias", label: "Bias", default: 0, step: 0.1 },
    ],
    out: (_i, p, _s, t) => [p.bias + p.amp * Math.sin(2 * Math.PI * p.freq * t + p.phase)],
  },
  constant: {
    type: "constant", title: "Constant", category: "Source",
    inputs: [], outputs: ["out"], stateSize: 0,
    params: [{ key: "value", label: "Value", default: 1, step: 0.1 }],
    out: (_i, p) => [p.value],
  },
  gain: {
    type: "gain", title: "Gain", category: "Math",
    inputs: ["in"], outputs: ["out"], stateSize: 0,
    params: [{ key: "k", label: "Gain k", default: 1, step: 0.1 }],
    out: (i, p) => [p.k * (i[0] ?? 0)],
  },
  sum: {
    type: "sum", title: "Sum", category: "Math",
    inputs: ["a", "b"], outputs: ["out"], stateSize: 0,
    params: [
      { key: "signA", label: "Sign a (+1/-1)", default: 1, min: -1, max: 1, step: 2 },
      { key: "signB", label: "Sign b (+1/-1)", default: 1, min: -1, max: 1, step: 2 },
    ],
    out: (i, p) => [p.signA * (i[0] ?? 0) + p.signB * (i[1] ?? 0)],
  },
  product: {
    type: "product", title: "Product", category: "Math",
    inputs: ["a", "b"], outputs: ["out"], stateSize: 0,
    params: [],
    out: (i) => [(i[0] ?? 0) * (i[1] ?? 0)],
  },
  saturation: {
    type: "saturation", title: "Saturation", category: "Math",
    inputs: ["in"], outputs: ["out"], stateSize: 0,
    params: [
      { key: "lo", label: "Lower", default: -1, step: 0.1 },
      { key: "hi", label: "Upper", default: 1, step: 0.1 },
    ],
    out: (i, p) => [clamp(i[0] ?? 0, p.lo, p.hi)],
  },
  integrator: {
    type: "integrator", title: "Integrator (1/s)", category: "Dynamics",
    inputs: ["in"], outputs: ["out"], stateSize: 1, outputFromState: true,
    params: [{ key: "x0", label: "Initial", default: 0, step: 0.1 }],
    init: (p) => [p.x0],
    out: (_i, _p, s) => [s[0]],
    deriv: (i) => [i[0] ?? 0],
  },
  transfer: {
    type: "transfer", title: "2nd-order TF", category: "Dynamics",
    inputs: ["in"], outputs: ["out"], stateSize: 2, outputFromState: true,
    params: [
      { key: "wn", label: "ωn", default: 2, min: 0.1, step: 0.1 },
      { key: "zeta", label: "ζ", default: 0.5, min: 0, step: 0.05 },
    ],
    init: () => [0, 0],
    out: (_i, _p, s) => [s[0]],
    // Controllable canonical form of wn^2 / (s^2 + 2 zeta wn s + wn^2).
    deriv: (i, p, s) => [s[1], -p.wn * p.wn * s[0] - 2 * p.zeta * p.wn * s[1] + p.wn * p.wn * (i[0] ?? 0)],
  },
  scope: {
    type: "scope", title: "Scope", category: "Sink",
    inputs: ["in"], outputs: [], stateSize: 0, sink: true,
    params: [],
    out: () => [],
  },
};

export const PALETTE: { category: string; types: BlockType[] }[] = [
  { category: "Sources", types: ["step", "sine", "constant"] },
  { category: "Math", types: ["gain", "sum", "product", "saturation"] },
  { category: "Dynamics", types: ["integrator", "transfer"] },
  { category: "Sinks", types: ["scope"] },
];
