import { NextResponse } from "next/server";
import { resolveApiKey, apiRateLimited } from "@/lib/apiAuth";
import { isBlockedBot } from "@/lib/botid";
import { getWallet } from "@crimson-bench/core/wallet";
import { InsufficientTokensError, WalletNotConfiguredError } from "@crimson-bench/core/wallet";
import { SIM_OPS, runSimOp } from "@/lib/simApi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const APP_ID = process.env.NEXT_PUBLIC_APP_ID || "poly";
const COST = Number(process.env.SIM_API_COST ?? 5); // tokens per sim call

const OPS = SIM_OPS;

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
    const data = runSimOp(op, body);
    if (ref) charged = (await wallet.settle({ ref, actualTokens: COST })).charged;
    return NextResponse.json({ ok: true, op, data, tokensCharged: charged });
  } catch (e) {
    if (ref) await wallet.refund({ ref }).catch(() => {});
    return NextResponse.json({ error: (e as Error).message || "Simulation failed." }, { status: 400 });
  }
}
