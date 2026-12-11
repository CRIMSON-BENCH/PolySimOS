import type { Metadata } from "next";
import Link from "next/link";
import { DesignStudio } from "@/components/inverse/DesignStudio";
import { decodeShare, citation } from "@/lib/inverse/share";
import { problemById } from "@/lib/inverse/problems";

type SP = { searchParams: Promise<{ d?: string }> };

export async function generateMetadata({ searchParams }: SP): Promise<Metadata> {
  const { d } = await searchParams;
  const s = d ? decodeShare(d) : null;
  if (!s) return { title: "Shared simulation", robots: { index: false } };
  const p = problemById(s.problemId);
  return {
    title: `${p.title} — shared PolySim simulation`,
    description: `${p.description} A live, re-runnable, citable PolySim simulation.`,
    alternates: { canonical: `/s?d=${d}` },
  };
}

export default async function SharedPage({ searchParams }: SP) {
  const { d } = await searchParams;
  const s = d ? decodeShare(d) : null;

  if (!s) {
    return (
      <main className="min-h-screen bg-[#0b0a1a] text-slate-100">
        <section className="mx-auto max-w-3xl px-4 py-20 text-center">
          <h1 className="text-2xl font-bold">Invalid or missing share link</h1>
          <p className="mt-2 text-slate-400">That link didn&apos;t decode to a simulation.</p>
          <Link href="/design" className="mt-4 inline-block rounded-md bg-gradient-to-r from-[#7c4dff] to-[#22d3ee] px-4 py-2 text-sm font-semibold text-white">Open the Design Studio</Link>
        </section>
      </main>
    );
  }

  const p = problemById(s.problemId);
  const cite = d ? citation(p.title, d) : "";

  return (
    <main className="min-h-screen bg-[#0b0a1a] text-slate-100">
      <section className="mx-auto max-w-5xl px-4 py-12 md:py-16">
        <div className="mb-6">
          <span className="inline-block rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-slate-300">Shared simulation · live &amp; citable</span>
          <h1 className="mt-3 text-3xl font-black tracking-tight text-white sm:text-4xl">{p.title}</h1>
          <p className="mt-2 max-w-2xl text-slate-400">{p.description} This is a live PolySim simulation — tweak the goal to re-run it, or open it in the Design Studio.</p>
          <p className="mt-3 break-all rounded-lg border border-white/10 bg-[#0d0c1d] p-2.5 font-mono text-[11px] text-slate-400"><span className="text-slate-500">Cite: </span>{cite}</p>
          <Link href="/design" className="mt-3 inline-block text-sm text-cyan-400 underline hover:text-cyan-300">Open in the Design Studio →</Link>
        </div>
        <DesignStudio initialProblemId={s.problemId} initialGoal={s.goal} />
      </section>
    </main>
  );
}
