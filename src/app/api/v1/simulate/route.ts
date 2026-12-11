import { NextResponse } from "next/server";
import { resolveApiKey, apiRateLimited } from "@/lib/apiAuth";
import { isBlockedBot } from "@/lib/botid";
import { getWallet } from "@crimson-bench/core/wallet";
import { InsufficientTokensError, WalletNotConfiguredError } from "@crimson-bench/core/wallet";
import { sampleExpr, evalExpr } from "@/lib/engines/cas";
import { stepResponse, bode } from "@/lib/toolbox/control";
import { fft } from "@/lib/toolbox/signal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const APP_ID = process.env.NEXT_PUBLIC_APP_ID || "poly";
const COST = Number(process.env.SIM_API_COST ?? 5); // tokens per sim call

const OPS = {
  expr: "Sample y=f(x) over [lo,hi]. Params: expr, var?, lo, hi, n?",
  step: "2nd-order step response. Params: wn, zeta, tEnd?, n?",
  bode: "Frequency response. Params: wn, zeta, wMin?, wMax?, n?",
  fft: "Single-sided FFT magnitude. Params: signal:number[], sampleRate?",
  ode: "Integrate y'=f(y,t) with RK4. Params: f, y0, tEnd, dt?",
};

// GET → public API info (no compute, no auth).
export function GET() {
  return NextResponse.json({
    name: "PolySim Simulation API",
    version: "1",
    endpoint: "/api/v1/simulate",
    auth: "Send your API key as 'Authorization: Bearer <key>' or 'x-api-key'.",
    method: "POST",
    ops: OPS,
    example: { op: "step", wn: 3, zeta: 0.3, tEnd: 10 },
  });
}

export async function POST(req: Request) {
  if (await isBlockedBot()) return NextResponse.json({ error: "Request blocked." }, { status: 403 });

  const id = await resolveApiKey(req);
  if (!id) {
    return NextResponse.json({ error: "Missing or invalid API key.", code: "auth_required" }, { status: 401 });
  }
  if (apiRateLimited(id.userId)) {
    return NextResponse.json({ error: "Rate limit exceeded. Slow down.", code: "rate_limited" }, { status: 429 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const op = String(body.op ?? "");
  if (!(op in OPS)) {
    return NextResponse.json({ error: `Unknown op "${op}". Valid: ${Object.keys(OPS).join(", ")}.` }, { status: 400 });
  }

  // Meter cloud compute against the token wallet (local in-browser compute is free; the API is
  // metered — BUILD-SPEC §3.3/§3.9). No charge when the wallet service isn't configured.
  const wallet = getWallet(APP_ID);
  let ref: string | undefined;
  let charged = 0;
  if (wallet.configured) {
    try {
      const r = await wallet.debit({ userId: id.userId, estTokens: COST, feature: "sim-api" });
      ref = r.ref;
    } catch (e) {
      if (e instanceof InsufficientTokensError) {
        return NextResponse.json({ error: "Insufficient tokens.", code: "insufficient_tokens", balance: e.balance, needed: e.needed, upsellUrl: "/pricing" }, { status: 402 });
      }
      if (!(e instanceof WalletNotConfiguredError)) {
        return NextResponse.json({ error: "Metering unavailable." }, { status: 503 });
      }
    }
  }

  try {
    const data = runOp(op, body);
    if (ref) charged = (await wallet.settle({ ref, actualTokens: COST })).charged;
    return NextResponse.json({ ok: true, op, data, tokensCharged: charged });
  } catch (e) {
    if (ref) await wallet.refund({ ref }).catch(() => {});
    return NextResponse.json({ error: (e as Error).message || "Simulation failed." }, { status: 400 });
  }
}

function num(v: unknown, d: number): number {
  const n = typeof v === "number" ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : d;
}

function runOp(op: string, b: Record<string, unknown>): unknown {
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
    const ts: number[] = [], ys: number[] = [];
    let y = num(b.y0, 0);
    const dydt = (yy: number, tt: number) => evalExpr(f, { y: yy, t: tt });
    for (let i = 0; i <= steps; i++) {
      const t = i * dt;
      ts.push(t); ys.push(y);
      if (i === steps) break;
      const k1 = dydt(y, t);
      const k2 = dydt(y + (dt / 2) * k1, t + dt / 2);
      const k3 = dydt(y + (dt / 2) * k2, t + dt / 2);
      const k4 = dydt(y + dt * k3, t + dt);
      y += (dt / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    }
    return { ts, ys };
  }
  throw new Error("Unhandled op.");
}
