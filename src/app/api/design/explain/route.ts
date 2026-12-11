import { NextResponse } from "next/server";
import { getAuthedUserId } from "@crimson-bench/core/auth";
import { meteredGenerate, AiNotConfiguredError } from "@crimson-bench/core/ai";
import { InsufficientTokensError, WalletNotConfiguredError } from "@crimson-bench/core/wallet";
import { isBlockedBot } from "@/lib/botid";
import { problemById } from "@/lib/inverse/problems";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// AI narration of an inverse-design result (BUILD-SPEC §6.3 agentic loop). Metered + wallet-gated
// via @crimson-bench/core/ai — the deterministic explanation in the Studio is the free preview.
// The prompt is fed ONLY the real computed numbers; the model is told not to invent values
// (SEO-CONTENT-PLAYBOOK §6: real data, never filler).
export async function POST(req: Request) {
  if (await isBlockedBot()) return NextResponse.json({ error: "Request blocked." }, { status: 403 });

  const userId = await getAuthedUserId();
  if (!userId) {
    return NextResponse.json(
      { error: "Sign in to get an AI explanation. The deterministic summary above is always free.", code: "auth_required" },
      { status: 401 },
    );
  }

  let body: { problemId?: string; goal?: unknown; converged?: unknown; metrics?: unknown; feasible?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid body." }, { status: 400 });
  }

  const problem = problemById(String(body.problemId ?? ""));
  const facts = JSON.stringify({
    goal: body.goal,
    converged: body.converged,
    metrics: body.metrics,
    feasible: body.feasible,
  });
  const system =
    "You are an engineering design assistant. Explain an inverse-design optimization result in 3–4 clear sentences for a practising engineer. Use ONLY the numbers provided — never invent or estimate any value. Be concrete and practical.";
  const prompt =
    `Design problem: ${problem.title}. ${problem.description}\n` +
    `Optimizer result (JSON, all real computed values): ${facts}\n` +
    `Explain what the optimizer converged to, whether it meets the stated goal and constraints, and give one practical takeaway.`;

  try {
    const r = await meteredGenerate({ userId, appId: "poly", feature: "inverse-explain", tier: "standard", system, prompt, maxTokens: 400 });
    return NextResponse.json({ ok: true, text: r.text, tokensCharged: r.tokensCharged });
  } catch (e) {
    if (e instanceof InsufficientTokensError) {
      return NextResponse.json({ error: "Not enough tokens for an AI explanation — top up to continue.", code: "insufficient_tokens", upsellUrl: "/pricing" }, { status: 402 });
    }
    if (e instanceof AiNotConfiguredError || e instanceof WalletNotConfiguredError) {
      return NextResponse.json({ error: "AI explanations aren't available yet. The deterministic summary above is always free.", code: "ai_unconfigured" }, { status: 503 });
    }
    return NextResponse.json({ error: (e as Error).message || "AI request failed." }, { status: 500 });
  }
}
