import type { Metadata } from "next";
import { PlotDemo } from "@/components/viz/PlotDemo";

export const metadata: Metadata = {
  title: "WebGPU Plotting & Visualization Engine",
  description:
    "PolySim's interactive, WebGPU-accelerated plotting engine — 2D/3D plots, scatter, heatmaps, live sliders, pan/zoom, and PNG/SVG export. The visual layer is the product.",
  alternates: { canonical: "/plot" },
};

export default function PlotPage() {
  return (
    <main className="min-h-screen bg-[#0b0a1a] text-slate-100">
      <section className="mx-auto max-w-6xl px-4 py-14 md:py-20">
        <div className="mb-10 max-w-2xl">
          <span className="inline-block rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-slate-300">
            Viz engine · WebGPU + WebGL2 + Canvas2D
          </span>
          <h1 className="mt-4 bg-gradient-to-r from-[#7c4dff] to-[#22d3ee] bg-clip-text text-4xl font-black tracking-tight text-transparent sm:text-5xl">
            The visual layer is the product
          </h1>
          <p className="mt-4 text-lg text-slate-400">
            One interactive plotting engine across every PolySim simulation — WebGPU-accelerated,
            branded, and exportable. Drag to pan, scroll to zoom, and move the sliders: the plot
            updates live. The same engine drops into any studio and the node-graph plot node.
          </p>
        </div>
        <PlotDemo />
      </section>
    </main>
  );
}
