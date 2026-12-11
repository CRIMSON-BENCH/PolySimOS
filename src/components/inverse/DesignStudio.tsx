"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plot } from "@/components/viz/Plot";
import { PROBLEMS, problemById } from "@/lib/inverse/problems";
import { runInverseDesign, type InverseRun } from "@/lib/inverse/agent";
import { encodeShare, citation } from "@/lib/inverse/share";
import { AiDisclaimer } from "@/components/AiDisclaimer";

function fmt(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  const a = Math.abs(n);
  if (a !== 0 && (a >= 1e5 || a < 1e-3)) return n.toExponential(2);
  return (Math.round(n * 1000) / 1000).toString();
}

export function DesignStudio({
  initialProblemId,
  initialGoal,
  readOnly = false,
  compact = false,
}: {
  initialProblemId?: string;
  initialGoal?: Record<string, number>;
  readOnly?: boolean;
  compact?: boolean;
}) {
  const [problemId, setProblemId] = useState(initialProblemId ?? PROBLEMS[0].id);
  const problem = useMemo(() => problemById(problemId), [problemId]);
  const [goal, setGoal] = useState<Record<string, number>>(() => {
    const g: Record<string, number> = {};
    for (const f of problemById(initialProblemId ?? PROBLEMS[0].id).goal) g[f.key] = f.default;
    return { ...g, ...(initialGoal ?? {}) };
  });
  const [run, setRun] = useState<InverseRun | null>(null);
  const [aiText, setAiText] = useState<string | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [share, setShare] = useState<{ url: string; embed: string; cite: string } | null>(null);

  const doRun = useCallback(() => {
    setRun(runInverseDesign(problemId, goal));
    setAiText(null);
    setShare(null);
  }, [problemId, goal]);

  // Run once on mount (and when a shared state is injected).
  useEffect(() => {
    setRun(runInverseDesign(problemId, goal));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pickProblem = (id: string) => {
    setProblemId(id);
    const g: Record<string, number> = {};
    for (const f of problemById(id).goal) g[f.key] = f.default;
    setGoal(g);
    setRun(runInverseDesign(id, g));
    setAiText(null);
    setShare(null);
  };

  const makeShare = () => {
    const token = encodeShare({ problemId, goal, converged: run?.converged, title: problem.title });
    const origin = typeof window !== "undefined" ? window.location.origin : "https://www.polysimos.com";
    setShare({
      url: `${origin}/s?d=${token}`,
      embed: `<iframe src="${origin}/embed?d=${token}" width="640" height="440" style="border:0;border-radius:12px"></iframe>`,
      cite: citation(problem.title, token, origin),
    });
  };

  const explainAI = async () => {
    if (!run) return;
    setAiBusy(true);
    setAiText(null);
    try {
      const res = await fetch("/api/design/explain", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ problemId, goal, converged: run.converged, metrics: run.result.metrics, feasible: run.feasible }),
      });
      const j = await res.json();
      setAiText(res.ok ? j.text : j.error || "AI explanation unavailable.");
    } catch {
      setAiText("AI explanation unavailable.");
    } finally {
      setAiBusy(false);
    }
  };

  const card = "rounded-2xl border border-white/10 bg-[#0d0c1d] p-4";

  return (
    <div className="space-y-5">
      {!readOnly && (
        <div className={card}>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400">Design problem:</span>
            {PROBLEMS.map((p) => (
              <button key={p.id} onClick={() => pickProblem(p.id)} className={`rounded-md px-2.5 py-1 text-xs ${problemId === p.id ? "bg-gradient-to-r from-[#7c4dff] to-[#22d3ee] text-white" : "border border-slate-700 text-slate-300 hover:border-slate-500"}`}>{p.title}</button>
            ))}
          </div>
          <p className="mb-3 text-sm text-slate-400">{problem.description}</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {problem.goal.map((f) => (
              <label key={f.key} className="text-xs text-slate-400">
                {f.label} {f.unit ? `(${f.unit})` : ""}
                <input
                  type="number"
                  value={goal[f.key]}
                  step={f.step ?? 1}
                  onChange={(e) => setGoal((g) => ({ ...g, [f.key]: +e.target.value }))}
                  className="mt-1 w-full rounded border border-slate-700 bg-[#0b0a1a] px-2 py-1 text-slate-200"
                />
              </label>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={doRun} className="rounded-md bg-gradient-to-r from-[#7c4dff] to-[#22d3ee] px-4 py-1.5 text-sm font-semibold text-white">▶ Run inverse design</button>
            <button onClick={explainAI} disabled={aiBusy} className="rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-300 hover:border-slate-500 disabled:opacity-50">{aiBusy ? "Thinking…" : "Explain with AI"}</button>
            <button onClick={makeShare} className="rounded-md border border-slate-700 px-3 py-1.5 text-sm text-slate-300 hover:border-slate-500">Share + cite</button>
          </div>
        </div>
      )}

      {run && (
        <>
          <div className={card}>
            <div className="mb-2 flex items-center gap-2">
              <span className={`rounded px-2 py-0.5 text-[11px] font-semibold ${run.feasible ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300"}`}>
                {run.feasible ? "✓ feasible" : "⚠ constraints not fully met"}
              </span>
              <span className="text-[11px] text-slate-500">converged in {run.iters} iterations</span>
            </div>
            <p className="text-sm leading-relaxed text-slate-300">{run.explanation}</p>
            {aiText && (
              <div className="mt-3">
                <p className="rounded-lg border border-[#7c4dff]/30 bg-[#7c4dff]/5 p-3 text-sm leading-relaxed text-slate-200">{aiText}</p>
                <AiDisclaimer className="mt-2" />
              </div>
            )}
          </div>

          <div className={`grid gap-5 ${compact ? "" : "lg:grid-cols-2"}`}>
            <div className={card}>
              <h3 className="mb-2 text-sm font-semibold text-white">Convergence</h3>
              <Plot scene={run.convergenceScene} title="Objective vs iteration" xlabel="iteration" ylabel={problem.objectiveLabel} height={260} backend="auto" />
            </div>
            <div className={card}>
              <h3 className="mb-2 text-sm font-semibold text-white">{run.designScene.title}</h3>
              <Plot scene={run.designScene.scene} title={run.designScene.title} xlabel={run.designScene.xlabel} ylabel={run.designScene.ylabel} height={260} backend="auto" />
            </div>
          </div>

          <div className={card}>
            <h3 className="mb-2 text-sm font-semibold text-white">Converged design</h3>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
              {run.result.metrics.map((m) => (
                <div key={m.label} className="rounded-lg border border-white/10 bg-[#0b0a1a] p-2.5">
                  <div className="text-[11px] text-slate-500">{m.label}</div>
                  <div className="text-sm font-semibold text-cyan-300">{fmt(m.value)} <span className="text-[10px] font-normal text-slate-500">{m.unit}</span></div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {share && (
        <div className={card}>
          <h3 className="mb-2 text-sm font-semibold text-white">Shareable sim</h3>
          <label className="text-[11px] text-slate-500">Live link
            <input readOnly value={share.url} onFocus={(e) => e.currentTarget.select()} className="mt-1 w-full rounded border border-slate-700 bg-[#0b0a1a] px-2 py-1 font-mono text-xs text-cyan-300" />
          </label>
          <label className="mt-2 block text-[11px] text-slate-500">Embed
            <input readOnly value={share.embed} onFocus={(e) => e.currentTarget.select()} className="mt-1 w-full rounded border border-slate-700 bg-[#0b0a1a] px-2 py-1 font-mono text-xs text-slate-300" />
          </label>
          <label className="mt-2 block text-[11px] text-slate-500">Citation (DOI)
            <input readOnly value={share.cite} onFocus={(e) => e.currentTarget.select()} className="mt-1 w-full rounded border border-slate-700 bg-[#0b0a1a] px-2 py-1 font-mono text-xs text-slate-300" />
          </label>
        </div>
      )}
    </div>
  );
}
