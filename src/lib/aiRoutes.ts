import { NextResponse } from "next/server";
import { meteredGenerate, AiNotConfiguredError, type ModelTier } from "@crimson-bench/core/ai";
import { InsufficientTokensError, WalletNotConfiguredError } from "@crimson-bench/core/wallet";
import { getAuthedUserId } from "@crimson-bench/core/auth";
import { isBlockedBot } from "./botid";

// Product AI is Claude, tiered and METERED against the token wallet (BUILD-SPEC §1/§3.3).
// House rule: there is NO free path to paid AI. Every call here requires a signed-in user
// (paid AI is never anonymous) and spends tokens via @crimson-bench/core (debit → run →
// settle). Free/deterministic features must not call this module at all.
//
// All 10 PolySim AI routes funnel through handleAi, so the Gemini→Claude swap lives here.

// Legacy model hints from the routes map onto Claude tiers (haiku/sonnet/opus).
const TIER_FOR: Record<"flash" | "pro", ModelTier> = {
  flash: "standard", // sonnet — the sensible default; paying user absorbs marginal cost
  pro: "premium", // opus — heavy generation (copilot, reports)
};

const APP_ID = process.env.NEXT_PUBLIC_APP_ID || "poly";
const MAX_INPUT = Number(process.env.AI_MAX_INPUT_CHARS ?? 8000);

// Cheap pre-auth burst guard (per serverless instance) to blunt unauthenticated floods
// before we even resolve the user. The hard spend control is the token wallet itself.
const BURST_PER_MIN = Number(process.env.AI_BURST_PER_MIN ?? 30);
const hits = new Map<string, number[]>();
function burstLimited(req: Request): boolean {
  const ip = (req.headers.get("x-forwarded-for")?.split(",")[0] ?? req.headers.get("x-real-ip") ?? "unknown").trim();
  const now = Date.now();
  const arr = (hits.get(ip) ?? []).filter((t) => now - t < 60_000);
  if (arr.length >= BURST_PER_MIN) return true;
  arr.push(now);
  hits.set(ip, arr);
  if (hits.size > 5000) hits.clear();
  return false;
}

function featureFromReq(req: Request): string {
  try {
    const seg = new URL(req.url).pathname.split("/").filter(Boolean);
    return seg[seg.length - 1] || "ai";
  } catch {
    return "ai";
  }
}

export interface AiBuild {
  prompt: string;
  model?: "flash" | "pro";
  tier?: ModelTier;
  json?: boolean;
  system?: string;
  feature?: string;
  maxTokens?: number;
}

/**
 * Shared handler for the metered Claude endpoints. Resolves the signed-in user, reserves
 * tokens, runs Claude, and settles — or refuses (401 anon / 402 no tokens / 503 unconfigured)
 * before any paid call. Response shape is unchanged from the Gemini version:
 *   json  → { ok:true, data:<parsed object> }
 *   text  → { ok:true, data:{ text } }
 */
export async function handleAi(req: Request, build: (input: Record<string, unknown>) => AiBuild) {
  if (await isBlockedBot()) return NextResponse.json({ error: "Request blocked." }, { status: 403 });
  if (burstLimited(req)) {
    return NextResponse.json({ error: "You're sending requests too quickly. Please wait a moment." }, { status: 429 });
  }

  // Paid AI is NEVER anonymous.
  const userId = await getAuthedUserId();
  if (!userId) {
    return NextResponse.json(
      { error: "Sign in to use AI features.", code: "auth_required" },
      { status: 401 },
    );
  }

  let input: Record<string, unknown>;
  let rawLen = 0;
  try {
    const text = await req.text();
    rawLen = text.length;
    input = JSON.parse(text || "{}");
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }
  if (rawLen > MAX_INPUT) return NextResponse.json({ error: "Input too large." }, { status: 413 });

  const spec = build(input);
  const tier: ModelTier = spec.tier ?? TIER_FOR[spec.model ?? "flash"];
  const json = spec.json ?? true;
  const feature = spec.feature ?? featureFromReq(req);

  try {
    const result = await meteredGenerate({
      userId,
      appId: APP_ID,
      feature,
      tier,
      prompt: spec.prompt,
      system: spec.system,
      json,
      maxTokens: spec.maxTokens,
    });

    if (!json) return NextResponse.json({ ok: true, data: { text: result.text }, tokensCharged: result.tokensCharged });

    let data = result.data as unknown;
    if (data === undefined) {
      try {
        data = JSON.parse(result.text);
      } catch {
        return NextResponse.json({ error: "AI returned malformed output. Please try again." }, { status: 502 });
      }
    }
    return NextResponse.json({ ok: true, data, tokensCharged: result.tokensCharged });
  } catch (e) {
    if (e instanceof InsufficientTokensError) {
      return NextResponse.json(
        {
          error: "You don't have enough tokens for this. Top up to continue.",
          code: "insufficient_tokens",
          balance: e.balance,
          needed: e.needed,
          upsellUrl: e.upsellUrl ?? "/pricing",
        },
        { status: 402 },
      );
    }
    if (e instanceof AiNotConfiguredError || e instanceof WalletNotConfiguredError) {
      return NextResponse.json(
        { error: "AI features aren't available right now.", code: "ai_unconfigured" },
        { status: 503 },
      );
    }
    return NextResponse.json({ error: (e as Error).message || "AI request failed." }, { status: 500 });
  }
}
