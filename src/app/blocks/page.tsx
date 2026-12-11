import type { Metadata } from "next";
import { BlockCanvas } from "@/components/blocks/BlockCanvas";
import type { Diagram } from "@/lib/blocks/types";

export const metadata: Metadata = {
  title: "Block Builder — visual block diagrams",
  description:
    "PolySim's Simulink-class block builder: drag blocks, wire control loops and signal chains, and simulate them with a time-domain RK4 solver. Scope outputs plot live through the WebGPU viz engine.",
  alternates: { canonical: "/blocks" },
};

// Closed-loop P control of a 2nd-order plant: y''+2ζωn y'+ωn² y = ωn² u, u = k·(ref − y).
const DEMO: Diagram = {
  tEnd: 10,
  dt: 0.01,
  blocks: [
    { id: "ref", type: "step", x: 20, y: 110, params: { time: 1, initial: 0, final: 1 } },
    { id: "err", type: "sum", x: 180, y: 120, params: { signA: 1, signB: -1 } },
    { id: "ctrl", type: "gain", x: 330, y: 125, params: { k: 4 } },
    { id: "plant", type: "transfer", x: 470, y: 120, params: { wn: 3, zeta: 0.3 } },
    { id: "scope", type: "scope", x: 620, y: 125, params: {} },
  ],
  wires: [
    { id: "w1", from: { block: "ref", port: 0 }, to: { block: "err", port: 0 } },
    { id: "w2", from: { block: "err", port: 0 }, to: { block: "ctrl", port: 0 } },
    { id: "w3", from: { block: "ctrl", port: 0 }, to: { block: "plant", port: 0 } },
    { id: "w4", from: { block: "plant", port: 0 }, to: { block: "scope", port: 0 } },
    { id: "w5", from: { block: "plant", port: 0 }, to: { block: "err", port: 1 } },
  ],
};

export default function BlocksPage() {
  return (
    <main className="min-h-screen bg-[#0b0a1a] text-slate-100">
      <section className="mx-auto max-w-5xl px-4 py-14 md:py-20">
        <div className="mb-8 max-w-2xl">
          <span className="inline-block rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-slate-300">
            Block builder · drag, wire, simulate
          </span>
          <h1 className="mt-4 bg-gradient-to-r from-[#7c4dff] to-[#22d3ee] bg-clip-text text-4xl font-black tracking-tight text-transparent sm:text-5xl">
            Wire a system and run it
          </h1>
          <p className="mt-4 text-lg text-slate-400">
            A Simulink-class block diagram, in the browser. Drag blocks, connect ports, and press
            Run — a time-domain RK4 solver integrates the system (feedback loops included) and the
            scope plots the result live. The demo below is a closed-loop P controller on a
            second-order plant.
          </p>
        </div>
        <BlockCanvas initial={DEMO} />
      </section>
    </main>
  );
}
