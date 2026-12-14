// Shared simulation-op engine for the public API (BUILD-SPEC §3.9). One source of truth for the
// op catalog + the deterministic solvers, imported by BOTH the REST route (/api/v1/simulate) and
// the MCP server (/api/mcp) so the two surfaces stay in exact parity. Pure compute over the CAS /
// control / signal toolbox — no auth, no metering here (callers gate + meter).
import { sampleExpr, evalExpr } from "@/lib/engines/cas";
import { stepResponse, bode } from "@/lib/toolbox/control";
import { fft } from "@/lib/toolbox/signal";

export const SIM_OPS = {
  expr: "Sample y=f(x) over [lo,hi]. Params: expr, var?, lo, hi, n?",
  step: "2nd-order step response. Params: wn, zeta, tEnd?, n?",
  bode: "Frequency response. Params: wn, zeta, wMin?, wMax?, n?",
  fft: "Single-sided FFT magnitude. Params: signal:number[], sampleRate?",
  ode: "Integrate y'=f(y,t) with RK4. Params: f, y0, tEnd, dt?",
} as const;

export type SimOp = keyof typeof SIM_OPS;

export function isSimOp(op: string): op is SimOp {
  return op in SIM_OPS;
}

function num(v: unknown, d: number): number {
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : d;
}

/** Run one simulation op against a loosely-typed param bag. Throws on bad input. */
export function runSimOp(op: string, b: Record<string, unknown>): unknown {
  if (op === "expr") {
    const expr = String(b.expr ?? "");
    if (!expr) throw new Error("`expr` is required.");
    const pts = sampleExpr(expr, String(b.var ?? "x"), num(b.lo, 0), num(b.hi, 10), Math.min(5000, Math.max(2, num(b.n, 400))));
    return { xs: pts.map((p) => p.x), ys: pts.map((p) => p.y) };
  }
  if (op === "step") {
    return stepResponse(num(b.wn, 2), num(b.zeta, 0.5), num(b.tEnd, 10), Math.min(5000, Math.max(2, num(b.n, 500))));
  }
  if (op === "bode") {
    return bode(num(b.wn, 2), num(b.zeta, 0.5), num(b.wMin, 0.01), num(b.wMax, 100), Math.min(2000, Math.max(2, num(b.n, 200))));
  }
  if (op === "fft") {
    const signal = Array.isArray(b.signal) ? (b.signal as unknown[]).map((x) => num(x, 0)) : [];
    if (signal.length < 2 || signal.length > 16384) throw new Error("`signal` must have 2–16384 numeric samples.");
    return fft(signal, b.sampleRate ? num(b.sampleRate, 0) : undefined);
  }
  if (op === "ode") {
    const f = String(b.f ?? "");
    if (!f) throw new Error("`f` (expression in y and t) is required.");
    const dt = Math.max(1e-4, num(b.dt, 0.01));
    const tEnd = Math.max(dt, num(b.tEnd, 10));
    const steps = Math.min(200000, Math.round(tEnd / dt));
    const ts: number[] = [],
      ys: number[] = [];
    let y = num(b.y0, 0);
    const dydt = (yy: number, tt: number) => evalExpr(f, { y: yy, t: tt });
    for (let i = 0; i <= steps; i++) {
      const t = i * dt;
      ts.push(t);
      ys.push(y);
      if (i === steps) break;
      const k1 = dydt(y, t);
      const k2 = dydt(y + (dt / 2) * k1, t + dt / 2);
      const k3 = dydt(y + (dt / 2) * k2, t + dt / 2);
      const k4 = dydt(y + dt * k3, t + dt);
      y += (dt / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    }
    return { ts, ys };
  }
  throw new Error(`Unknown op "${op}". Valid: ${Object.keys(SIM_OPS).join(", ")}.`);
}
