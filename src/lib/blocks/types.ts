// PolySim visual block-diagram model (BUILD-SPEC §6.3: "Simulink-class visual block builder").
// A time-domain block diagram: typed blocks with in/out ports wired together, simulated with a
// fixed-step RK4 ODE solver. Dynamic blocks (integrator, transfer fn) hold state and output
// purely from it, which is what lets feedback loops resolve without algebraic loops.

export type BlockCategory = "Source" | "Math" | "Dynamics" | "Sink";

export type BlockType =
  | "step"
  | "sine"
  | "constant"
  | "gain"
  | "sum"
  | "product"
  | "saturation"
  | "integrator"
  | "transfer"
  | "scope";

export interface ParamSpec {
  key: string;
  label: string;
  default: number;
  min?: number;
  max?: number;
  step?: number;
}

export interface BlockDef {
  type: BlockType;
  title: string;
  category: BlockCategory;
  inputs: string[];
  outputs: string[];
  params: ParamSpec[];
  /** Number of continuous ODE states (integrator = 1, 2nd-order transfer = 2). */
  stateSize: number;
  /** True when the block's output depends ONLY on its state (breaks algebraic loops). */
  outputFromState?: boolean;
  /** True for a pure sink (scope): records its input, produces no output. */
  sink?: boolean;
  /** Output values, given resolved inputs + params + state + time. */
  out: (inputs: number[], p: Record<string, number>, state: number[], t: number) => number[];
  /** d(state)/dt for dynamic blocks. */
  deriv?: (inputs: number[], p: Record<string, number>, state: number[], t: number) => number[];
  /** Initial state. */
  init?: (p: Record<string, number>) => number[];
}

export interface Block {
  id: string;
  type: BlockType;
  x: number;
  y: number;
  params: Record<string, number>;
}

export interface Wire {
  id: string;
  from: { block: string; port: number };
  to: { block: string; port: number };
}

export interface Diagram {
  blocks: Block[];
  wires: Wire[];
  tEnd: number;
  dt: number;
}
