"use client";

import { useState } from "react";
import Link from "next/link";
import { AiDisclaimer } from "@/components/AiDisclaimer";

// Per-solver AI tutor — metered Claude via /api/tutor (@crimson-bench/core/ai).
// The thing no desktop tool can do: ask the page to explain ITSELF, grounded in
// your exact current setup. useShareableNumbers mirrors the live parameters into
// the URL, so we read them here and hand them to the tutor — turning every one of
// the ~300 simulators into a result-aware, AI-taught lesson with zero per-sim code.
//
// Paid AI is never anonymous (canon house rule). Signed-out or out-of-tokens users
// see the tutor and a one-click path to unlock it — a free preview of the capability,
// not a free paid call.

type Gate = null | "auth" | "tokens" | "unconfigured";

// Read the live, shared parameter values the studio mirrored into the URL.
function currentParams(): string {
  try {
    const p = new URLSearchParams(window.location.search);
    const parts: string[] = [];
    for (const [k, v] of p.entries()) {
      if (v !== "" && !Number.isNaN(parseFloat(v))) parts.push(`${k}=${v}`);
    }
    return parts.join(", ").slice(0, 1000);
  } catch {
    return "";
  }
}

export function AiSolverAssist({ name, keyword }: { name: string; keyword: string }) {
  const [q, setQ] = useState("");
  const [a, setA] = useState("");
  const [gate, setGate] = useState<Gate>(null);
  const [upsell, setUpsell] = useState("/pricing");
  const [loading, setLoading] = useState(false);

  const suggestions = [
    "Explain my current results",
    "What should I change to see a bigger effect?",
    "Walk me through the math, step by step",
    "Where is this used in the real world?",
    "How would I solve this in Python?",
  ];

  async function ask(question: string) {
    if (!question.trim() || loading) return;
    setQ(question);
    setLoading(true);
    setA("");
    setGate(null);
    try {
      const res = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, keyword, params: currentParams(), question }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setA(data?.data?.text ?? "…");
      } else if (res.status === 401 || data?.code === "auth_required") {
        setGate("auth");
      } else if (res.status === 402 || data?.code === "insufficient_tokens") {
        setUpsell(typeof data?.upsellUrl === "string" ? data.upsellUrl : "/pricing");
        setGate("tokens");
      } else if (res.status === 503 || data?.code === "ai_unconfigured") {
        setGate("unconfigured");
      } else {
        setA(data?.error || "Something went wrong — please try again.");
      }
    } catch {
      setA("Something went wrong — please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mt-8 rounded-2xl border border-cyan-300/40 bg-gradient-to-br from-cyan-500/[0.07] via-transparent to-transparent p-5">
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-emerald-400 to-cyan-500 text-xs font-black text-white">✦</span>
        <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">AI tutor for this simulation</h2>
      </div>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
        Grounded in your exact setup — ask it to explain your current results, suggest what to change, or walk through the math step by step.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {suggestions.map((s) => (
          <button
            key={s}
            onClick={() => ask(s)}
            disabled={loading}
            className="rounded-full border border-slate-300 px-3 py-1 text-xs text-slate-600 transition hover:border-cyan-400 hover:text-cyan-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:text-cyan-300"
          >
            {s}
          </button>
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); ask(q); }} className="mt-3 flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label={`Ask the AI tutor about the ${name} simulation`}
          placeholder="Ask anything about this simulation…"
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
        <button disabled={loading} className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-cyan-700 disabled:opacity-60">
          {loading ? "Thinking…" : "Ask"}
        </button>
      </form>

      {gate === "auth" && (
        <div className="mt-3 rounded-lg border border-cyan-300/50 bg-cyan-50/70 p-3 text-sm text-slate-700 dark:border-cyan-500/30 dark:bg-cyan-950/30 dark:text-slate-200">
          <Link href="/sign-in" className="font-semibold text-cyan-700 underline dark:text-cyan-300">Sign in</Link>{" "}
          to ask the AI tutor about your exact setup. It&apos;s metered by Compute Tokens — new accounts start with a free balance.
        </div>
      )}
      {gate === "tokens" && (
        <div className="mt-3 rounded-lg border border-amber-300/50 bg-amber-50/70 p-3 text-sm text-slate-700 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-slate-200">
          You&apos;re out of Compute Tokens.{" "}
          <Link href={upsell} className="font-semibold text-amber-700 underline dark:text-amber-300">Top up</Link>{" "}
          to keep asking the AI tutor about your simulations.
        </div>
      )}
      {gate === "unconfigured" && (
        <div className="mt-3 rounded-lg border border-slate-200 bg-white/70 p-3 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400">
          The AI tutor isn&apos;t available right now. Please try again later.
        </div>
      )}
      {a && (
        <div className="mt-3">
          <div className="whitespace-pre-wrap rounded-lg border border-slate-200 bg-white/70 p-3 text-sm leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300">{a}</div>
          <AiDisclaimer className="mt-2" />
        </div>
      )}
    </section>
  );
}
