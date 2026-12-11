import type { Metadata } from "next";
import { DesignStudio } from "@/components/inverse/DesignStudio";
import { decodeShare } from "@/lib/inverse/share";
import { problemById } from "@/lib/inverse/problems";

type SP = { searchParams: Promise<{ d?: string }> };

// Chrome-less embeddable widget (ChromeGate hides nav/footer on /embed). noindex — the
// canonical, indexable version is /s?d=…
export async function generateMetadata({ searchParams }: SP): Promise<Metadata> {
  const { d } = await searchParams;
  const s = d ? decodeShare(d) : null;
  return {
    title: s ? `${problemById(s.problemId).title} — PolySim embed` : "PolySim embed",
    robots: { index: false, follow: false },
    ...(d ? { alternates: { canonical: `/s?d=${d}` } } : {}),
  };
}

export default async function EmbedPage({ searchParams }: SP) {
  const { d } = await searchParams;
  const s = d ? decodeShare(d) : null;

  if (!s) {
    return (
      <main className="min-h-screen bg-[#0b0a1a] p-4 text-slate-300">
        <p className="text-sm">Invalid embed link.</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#0b0a1a] p-4 text-slate-100">
      <DesignStudio initialProblemId={s.problemId} initialGoal={s.goal} readOnly compact />
      <a href={`/s?d=${d}`} target="_blank" rel="noopener" className="mt-3 inline-block text-[11px] text-slate-500 hover:text-cyan-400">Powered by PolySim OS ↗</a>
    </main>
  );
}
