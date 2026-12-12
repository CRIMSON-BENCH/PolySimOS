"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

export type Sim = { slug: string; name: string; desc: string; tag: string };

// Light synonym expansion so plain-English intent reaches the right simulator
// even when the user's words don't literally appear in a sim's name.
const SYNONYMS: Record<string, string[]> = {
  chaos: ["pendulum", "lorenz", "attractor", "bifurcation", "double"],
  chaotic: ["pendulum", "lorenz", "attractor", "double"],
  stock: ["option", "black-scholes", "portfolio", "monte", "value at risk"],
  stocks: ["option", "black-scholes", "portfolio"],
  options: ["black-scholes", "option payoff", "greeks", "binomial"],
  epidemic: ["sir", "epidemic", "network"],
  disease: ["sir", "epidemic"],
  orbit: ["kepler", "orbital", "n-body", "gravity", "lagrange"],
  orbits: ["kepler", "orbital", "n-body"],
  planet: ["kepler", "orbital", "exoplanet", "n-body"],
  flock: ["boids"],
  flocking: ["boids"],
  fluid: ["fluid", "cfd", "navier", "flow"],
  heat: ["heat", "thermal", "diffusion"],
  wave: ["wave", "interference", "standing", "doppler"],
  circuit: ["rlc", "op-amp", "transistor", "filter", "three-phase"],
  neural: ["neural-net", "perceptron", "neuron"],
  quantum: ["quantum", "orbital", "tunneling", "bloch", "stern-gerlach"],
  spring: ["cloth", "coupled-oscillators", "double-pendulum"],
  traffic: ["traffic"],
  population: ["lotka-volterra", "predator-prey", "logistic-growth"],
};

function scoreSim(s: Sim, words: string[]): number {
  const name = s.name.toLowerCase();
  const desc = s.desc.toLowerCase();
  const tag = s.tag.toLowerCase();
  const slug = s.slug.toLowerCase();
  let score = 0;
  for (const w of words) {
    if (w.length < 2) continue;
    if (slug.includes(w)) score += 4;
    if (name.includes(w)) score += 3;
    if (tag.includes(w)) score += 2;
    if (desc.includes(w)) score += 1;
  }
  return score;
}

function expand(query: string): string[] {
  const base = query
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const out = new Set(base);
  for (const w of base) for (const syn of SYNONYMS[w] ?? []) out.add(syn);
  return [...out];
}

function match(sims: Sim[], query: string, limit = 5): Sim[] {
  const words = expand(query);
  if (words.length === 0) return [];
  return sims
    .map((s) => ({ s, score: scoreSim(s, words) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.s);
}

// "Describe a simulation" → route straight to the best-matching live studio.
// Deterministic, instant, and free (no login, no AI tokens): the first-to-market
// natural-language entry into a runnable, interactive simulation. `sims` is passed
// from a server component so no page module is pulled into the client bundle.
export function DescribeSimBox({ sims, autoFocus = false }: { sims: Sim[]; autoFocus?: boolean }) {
  const [q, setQ] = useState("");
  const router = useRouter();
  const results = useMemo(() => match(sims, q), [sims, q]);

  const go = (slug?: string) => {
    const target = slug ?? results[0]?.slug;
    if (target) router.push(`/studio/${target}`);
    else if (q.trim()) router.push(`/studio?q=${encodeURIComponent(q.trim())}`);
    else router.push("/studio");
  };

  return (
    <div className="mx-auto mt-8 max-w-xl text-left">
      <form
        onSubmit={(e) => { e.preventDefault(); go(); }}
        className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white p-1.5 shadow-sm focus-within:border-cyan-400 focus-within:ring-2 focus-within:ring-cyan-400/30 dark:border-slate-700 dark:bg-slate-900"
      >
        <span className="pl-2 text-slate-400" aria-hidden>✦</span>
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoFocus={autoFocus}
          aria-label="Describe a simulation to run"
          placeholder="Describe a simulation — e.g. “chaotic double pendulum” or “option pricing”"
          className="min-w-0 flex-1 bg-transparent px-1 py-2 text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none dark:text-slate-100"
        />
        <button type="submit" className="shrink-0 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-cyan-700">
          Run it →
        </button>
      </form>
      {q.trim() && (
        <div className="mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white text-sm shadow-lg dark:border-slate-800 dark:bg-slate-900">
          {results.length > 0 ? (
            results.map((s) => (
              <button
                key={s.slug}
                onClick={() => go(s.slug)}
                className="flex w-full items-center justify-between gap-3 border-b border-slate-100 px-3 py-2 text-left transition last:border-0 hover:bg-cyan-50 dark:border-slate-800 dark:hover:bg-cyan-950/30"
              >
                <span>
                  <span className="font-semibold text-slate-800 dark:text-slate-100">{s.name}</span>
                  <span className="ml-2 text-xs text-slate-500">{s.tag}</span>
                </span>
                <span className="shrink-0 text-xs font-semibold text-cyan-600 dark:text-cyan-400">Open →</span>
              </button>
            ))
          ) : (
            <p className="px-3 py-2 text-slate-500">
              No direct match — press <span className="font-semibold">Run it</span> to browse all {sims.length} simulators.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
