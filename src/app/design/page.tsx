import type { Metadata } from "next";
import { DesignStudio } from "@/components/inverse/DesignStudio";

export const metadata: Metadata = {
  title: "Inverse Design — state a goal, get the design",
  description:
    "Agentic inverse design in the browser: state a goal (e.g. a beam that holds 500 N under 2 mm deflection, minimize mass) and PolySim builds the sim, runs it, reads the result, and iterates the parameters to the goal. Free deterministic optimizer; AI narration optional.",
  alternates: { canonical: "/design" },
};

export default function DesignPage() {
  return (
    <main className="min-h-screen bg-[#0b0a1a] text-slate-100">
      <section className="mx-auto max-w-5xl px-4 py-14 md:py-20">
        <div className="mb-8 max-w-2xl">
          <span className="inline-block rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-slate-300">
            Inverse design · goal → build → run → iterate
          </span>
          <h1 className="mt-4 bg-gradient-to-r from-[#7c4dff] to-[#22d3ee] bg-clip-text text-4xl font-black tracking-tight text-transparent sm:text-5xl">
            State a goal. Get the design.
          </h1>
          <p className="mt-4 text-lg text-slate-400">
            Don&apos;t describe a simulation — describe the <em>outcome</em>. Set the goal and
            constraints, and the optimizer searches the design space, running the real physics each
            step until it converges. Watch it close in, then share the result as a live, citable sim.
          </p>
        </div>
        <DesignStudio />
      </section>
    </main>
  );
}
