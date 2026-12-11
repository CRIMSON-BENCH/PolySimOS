import { BLOCK_DEFS } from "./defs";
import type { Diagram } from "./types";

// Fixed-step RK4 simulation of a block diagram. Dynamic blocks (integrator, transfer) carry
// ODE state and output purely from it; algebraic blocks (gain, sum, …) are resolved each
// evaluation by relaxation (a pure-algebraic cycle is reported as an algebraic loop).

export interface ScopeTrace {
  id: string;
  label: string;
  ts: number[];
  ys: number[];
}

export interface SimResult {
  time: number[];
  scopes: ScopeTrace[];
  error?: string;
}

export function simulate(diagram: Diagram): SimResult {
  const blocks = diagram.blocks;
  const stateBlocks = blocks.filter((b) => BLOCK_DEFS[b.type].stateSize > 0);

  const stateOffset: Record<string, number> = {};
  let nState = 0;
  for (const b of stateBlocks) {
    stateOffset[b.id] = nState;
    nState += BLOCK_DEFS[b.type].stateSize;
  }

  let state = new Array(nState).fill(0);
  for (const b of stateBlocks) {
    const def = BLOCK_DEFS[b.type];
    const s0 = def.init ? def.init(b.params) : new Array(def.stateSize).fill(0);
    for (let k = 0; k < def.stateSize; k++) state[stateOffset[b.id] + k] = s0[k];
  }

  // input port -> source {block, port}
  const inputSource: Record<string, ({ block: string; port: number } | undefined)[]> = {};
  for (const b of blocks) inputSource[b.id] = new Array(BLOCK_DEFS[b.type].inputs.length).fill(undefined);
  for (const w of diagram.wires) {
    const arr = inputSource[w.to.block];
    if (arr && w.to.port < arr.length) arr[w.to.port] = w.from;
  }

  function computeOutputs(st: number[], t: number): Record<string, number[]> {
    const outputs: Record<string, number[]> = {};
    const done = new Set<string>();
    for (const b of blocks) {
      const def = BLOCK_DEFS[b.type];
      if (def.outputFromState) {
        const s = st.slice(stateOffset[b.id], stateOffset[b.id] + def.stateSize);
        outputs[b.id] = def.out([], b.params, s, t);
        done.add(b.id);
      } else if (def.inputs.length === 0 && !def.sink) {
        outputs[b.id] = def.out([], b.params, [], t);
        done.add(b.id);
      }
    }
    let progress = true;
    while (progress) {
      progress = false;
      for (const b of blocks) {
        if (done.has(b.id)) continue;
        const def = BLOCK_DEFS[b.type];
        if (def.sink) { done.add(b.id); continue; }
        const srcs = inputSource[b.id];
        let ready = true;
        for (const s of srcs) if (s && !done.has(s.block)) { ready = false; break; }
        if (!ready) continue;
        const inputs = srcs.map((s) => (s ? outputs[s.block]?.[s.port] ?? 0 : 0));
        outputs[b.id] = def.out(inputs, b.params, [], t);
        done.add(b.id);
        progress = true;
      }
    }
    for (const b of blocks) {
      if (!done.has(b.id) && !BLOCK_DEFS[b.type].sink) {
        throw new Error(`Algebraic loop at "${b.type}" — put an integrator or transfer function in the loop.`);
      }
    }
    return outputs;
  }

  const inputValue = (outputs: Record<string, number[]>, blockId: string, port: number): number => {
    const s = inputSource[blockId]?.[port];
    return s ? outputs[s.block]?.[s.port] ?? 0 : 0;
  };

  function derivs(st: number[], t: number): number[] {
    const outputs = computeOutputs(st, t);
    const d = new Array(nState).fill(0);
    for (const b of stateBlocks) {
      const def = BLOCK_DEFS[b.type];
      const inputs = def.inputs.map((_, p) => inputValue(outputs, b.id, p));
      const s = st.slice(stateOffset[b.id], stateOffset[b.id] + def.stateSize);
      const dd = def.deriv ? def.deriv(inputs, b.params, s, t) : new Array(def.stateSize).fill(0);
      for (let k = 0; k < def.stateSize; k++) d[stateOffset[b.id] + k] = dd[k];
    }
    return d;
  }

  const scopeBlocks = blocks.filter((b) => BLOCK_DEFS[b.type].sink);
  const scopes: ScopeTrace[] = scopeBlocks.map((b, i) => ({ id: b.id, label: `Scope ${i + 1}`, ts: [], ys: [] }));
  const scopeIndex: Record<string, number> = {};
  scopeBlocks.forEach((b, i) => (scopeIndex[b.id] = i));

  const dt = Math.max(1e-4, diagram.dt || 0.01);
  const tEnd = Math.max(dt, diagram.tEnd || 10);
  const steps = Math.min(200000, Math.max(1, Math.round(tEnd / dt)));
  const time: number[] = [];

  try {
    for (let i = 0; i <= steps; i++) {
      const t = i * dt;
      const outputs = computeOutputs(state, t);
      time.push(t);
      for (const b of scopeBlocks) {
        const sc = scopes[scopeIndex[b.id]];
        sc.ts.push(t);
        sc.ys.push(inputValue(outputs, b.id, 0));
      }
      if (i === steps) break;
      if (nState > 0) {
        const k1 = derivs(state, t);
        const s2 = state.map((v, j) => v + (dt / 2) * k1[j]);
        const k2 = derivs(s2, t + dt / 2);
        const s3 = state.map((v, j) => v + (dt / 2) * k2[j]);
        const k3 = derivs(s3, t + dt / 2);
        const s4 = state.map((v, j) => v + dt * k3[j]);
        const k4 = derivs(s4, t + dt);
        state = state.map((v, j) => v + (dt / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]));
      }
    }
  } catch (e) {
    return { time, scopes, error: (e as Error).message };
  }
  return { time, scopes };
}
