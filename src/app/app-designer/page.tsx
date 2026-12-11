import type { Metadata } from "next";
import { AppDesigner, type AppSpec } from "@/components/appdesigner/AppDesigner";

export const metadata: Metadata = {
  title: "App Designer — build interactive mini-apps",
  description:
    "PolySim App Designer: compose sliders and plotted expressions into a live interactive mini-app — no code. Change controls and formulas inline; the plot recomputes instantly.",
  alternates: { canonical: "/app-designer" },
};

const DEMO: AppSpec = {
  title: "Signal explorer",
  description: "Move the sliders — the plot updates live. Click Edit to change the controls and the expressions.",
  xMin: 0,
  xMax: 10,
  samples: 500,
  controls: [
    { name: "A", label: "Amplitude A", min: 0.1, max: 2, step: 0.05, default: 1 },
    { name: "f", label: "Frequency f", min: 0.1, max: 3, step: 0.05, default: 0.8 },
    { name: "d", label: "Decay d", min: 0, max: 1, step: 0.02, default: 0.25 },
  ],
  curves: [
    { label: "signal", expr: "A*sin(2*pi*f*x)*exp(-d*x)", color: "#22d3ee" },
    { label: "envelope", expr: "A*exp(-d*x)", color: "#7c4dff" },
  ],
};

export default function AppDesignerPage() {
  return (
    <main className="min-h-screen bg-[#0b0a1a] text-slate-100">
      <section className="mx-auto max-w-5xl px-4 py-14 md:py-20">
        <div className="mb-8 max-w-2xl">
          <span className="inline-block rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-slate-300">
            App Designer · sliders + formulas, no code
          </span>
          <h1 className="mt-4 bg-gradient-to-r from-[#7c4dff] to-[#22d3ee] bg-clip-text text-4xl font-black tracking-tight text-transparent sm:text-5xl">
            Turn a formula into an app
          </h1>
          <p className="mt-4 text-lg text-slate-400">
            Bind sliders to variables, write expressions in terms of them, and get a live
            interactive app — the MATLAB App Designer idea, in the browser. Click Edit to add
            controls and curves; everything recomputes instantly through the viz engine.
          </p>
        </div>
        <AppDesigner initial={DEMO} />
      </section>
    </main>
  );
}
