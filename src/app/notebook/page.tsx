import type { Metadata } from "next";
import { Notebook } from "@/components/notebook/Notebook";
import type { Notebook as NotebookDoc } from "@/lib/notebook/types";

export const metadata: Metadata = {
  title: "Live Editor — Notebook",
  description:
    "PolySim's Live Editor: code, math, and live interactive plots in one shareable notebook. A browser REPL with a MATLAB-like std-lib, symbolic calculus, linear algebra, and the WebGPU viz engine.",
  alternates: { canonical: "/notebook" },
};

const DEFAULT_NOTEBOOK: NotebookDoc = {
  title: "Getting started",
  cells: [
    {
      id: "nb-1",
      type: "markdown",
      source: String.raw`# PolySim Live Editor

Code, math, and **live plots** in one document. Type in a code cell and press **Shift+Enter** to run — the workspace persists across cells, like the MATLAB Live Editor.

Plots use the same WebGPU engine as the rest of PolySim, so each one is interactive: drag to pan, scroll to zoom, export to PNG or SVG.

$$ x(t) = e^{-\zeta t}\cos(\omega t) $$`,
    },
    {
      id: "nb-2",
      type: "code",
      source: `// A damped oscillator, computed and plotted live.
t = linspace(0, 12, 500)
x = map(t, s => exp(-0.3 * s) * cos(3 * s))
env = map(t, s => exp(-0.3 * s))
plot({ series: [
  { xs: t, ys: x, label: "x(t)", color: "#22d3ee", width: 2.5 },
  { xs: t, ys: env, label: "envelope", color: "#7c4dff", width: 1.2 },
]}, { title: "Damped oscillator", xlabel: "t", ylabel: "x" })`,
    },
    {
      id: "nb-3",
      type: "markdown",
      source: String.raw`## Symbolic calculus

PolySim ships a small CAS: differentiate and integrate symbolically, find roots, and sample any expression $f(x)$ to plot it.`,
    },
    {
      id: "nb-4",
      type: "code",
      source: `f = "sin(x)*exp(-x/4)"
print("f'(x) =", diff(f))
print("integral f dx =", integral(f))
s = sample(f, 0, 12, 400)
d = sample(diff(f), 0, 12, 400)
plot({ series: [
  { xs: s.xs, ys: s.ys, label: "f(x)", color: "#22d3ee" },
  { xs: d.xs, ys: d.ys, label: "f'(x)", color: "#f472b6" },
]}, { title: "f and its derivative", xlabel: "x" })`,
    },
    {
      id: "nb-5",
      type: "markdown",
      source: String.raw`## Linear algebra

Solve $A\mathbf{x} = \mathbf{b}$ directly, with the determinant and inverse one call away.`,
    },
    {
      id: "nb-6",
      type: "code",
      source: `A = [[3, 2, -1], [2, -2, 4], [-1, 0.5, -1]]
b = [1, -2, 0]
print("solution x =", solve(A, b))
print("det(A) =", det(A))
print("inverse A =", inv(A))`,
    },
    {
      id: "nb-7",
      type: "markdown",
      source: `## Your turn

Add a cell with **+ Code**, assign variables, and call **plot(...)**. Everything you define stays in the workspace until you **Reset kernel**.

Available: builders (**linspace, range, zeros, ones, map, sum, mean, std**), math (**sin, cos, exp, log, sqrt, …**), linear algebra (**mul, inv, solve, det, transpose, eye**), and the CAS (**diff, integral, simplify, roots, sample**).`,
    },
  ],
};

export default function NotebookPage() {
  return (
    <main className="min-h-screen bg-[#0b0a1a] text-slate-100">
      <section className="mx-auto max-w-4xl px-4 py-14 md:py-20">
        <div className="mb-8">
          <span className="inline-block rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-slate-300">
            Live Editor · code + math + live plots
          </span>
          <h1 className="mt-4 bg-gradient-to-r from-[#7c4dff] to-[#22d3ee] bg-clip-text text-4xl font-black tracking-tight text-transparent sm:text-5xl">
            Notebooks that run in your browser
          </h1>
          <p className="mt-4 text-lg text-slate-400">
            A browser REPL with a MATLAB-like std-lib, symbolic calculus, and linear algebra —
            every result plotted live through the PolySim viz engine. No install, no license.
          </p>
        </div>
        <Notebook doc={DEFAULT_NOTEBOOK} />
      </section>
    </main>
  );
}
