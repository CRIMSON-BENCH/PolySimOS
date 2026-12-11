"use client";

import { useMemo, useState } from "react";
import { Plot } from "./Plot";
import type { BackendPref, Scene } from "@/lib/viz";

function linspace(a: number, b: number, n: number): number[] {
  const out = new Array(n);
  for (let i = 0; i < n; i++) out[i] = a + ((b - a) * i) / (n - 1);
  return out;
}

function Slider({ label, value, min, max, step, onChange, fmt }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; fmt?: (v: number) => string }) {
  return (
    <label className="block">
      <span className="flex justify-between text-xs text-slate-400">
        <span>{label}</span>
        <span className="tabular-nums text-slate-300">{fmt ? fmt(value) : value}</span>
      </span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} className="mt-1 w-full accent-[#7c4dff]" />
    </label>
  );
}

const FUNCS = ["Damped sine", "Chirp", "Gaussian", "Lissajous"] as const;
type Fn = (typeof FUNCS)[number];

export function PlotDemo() {
  const [fn, setFn] = useState<Fn>("Damped sine");
  const [A, setA] = useState(1);
  const [f, setF] = useState(3);
  const [decay, setDecay] = useState(0.25);
  const [phase, setPhase] = useState(0);
  const [backend, setBackend] = useState<BackendPref>("auto");

  const [bigN, setBigN] = useState(60000);
  const [cmap, setCmap] = useState("viridis");
  const [kxy, setKxy] = useState(1.5);

  const mainScene: Scene = useMemo(() => {
    if (fn === "Lissajous") {
      const t = linspace(0, Math.PI * 2, 1200);
      const xs = t.map((tt) => Math.sin(A * tt + phase));
      const ys = t.map((tt) => Math.sin(f * tt));
      return { series: [{ xs, ys, kind: "scatter", pointSize: 2, label: "Lissajous", color: "#22d3ee" }] };
    }
    const xs = linspace(0, 10, 700);
    let ys: number[];
    if (fn === "Chirp") ys = xs.map((x) => A * Math.sin(f * x * x + phase));
    else if (fn === "Gaussian") ys = xs.map((x) => A * Math.exp(-((x - 5) ** 2) * (f * 0.08)));
    else ys = xs.map((x) => A * Math.sin(f * x + phase) * Math.exp(-decay * x));
    const series: Scene["series"] = [{ xs, ys, kind: "line", width: 2.5, label: fn, color: "#22d3ee" }];
    if (fn === "Damped sine") {
      const env = xs.map((x) => A * Math.exp(-decay * x));
      series.push({ xs, ys: env, kind: "line", width: 1.25, label: "envelope", color: "#7c4dff" });
    }
    return { series };
  }, [fn, A, f, decay, phase]);

  const bigScene: Scene = useMemo(() => {
    const xs = linspace(0, 100, bigN);
    const ys = xs.map((x) => Math.sin(x) + 0.3 * Math.sin(13 * x) + 0.15 * Math.sin(97 * x));
    return { series: [{ xs, ys, kind: "line", width: 1, label: `${bigN.toLocaleString()} points`, color: "#34d399" }] };
  }, [bigN]);

  const heatScene: Scene = useMemo(() => {
    const cols = 160, rows = 160;
    const z = new Float64Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = -3 + (6 * c) / (cols - 1);
        const y = -3 + (6 * r) / (rows - 1);
        z[r * cols + c] = Math.sin(kxy * x) * Math.cos(kxy * y) * Math.exp(-(x * x + y * y) / 12);
      }
    }
    return { heatmap: { z, cols, rows, xmin: -3, xmax: 3, ymin: -3, ymax: 3, colormap: cmap } };
  }, [cmap, kxy]);

  const scatterScene: Scene = useMemo(() => {
    const xs: number[] = [], ys: number[] = [];
    let seed = 42;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(2 * Math.PI * rnd());
    for (let i = 0; i < 1600; i++) {
      const cluster = i % 2;
      xs.push((cluster ? 2 : -2) + gauss());
      ys.push((cluster ? 1.5 : -1) + gauss());
    }
    return { series: [{ xs, ys, kind: "scatter", pointSize: 2.5, color: "#f472b6", label: "samples" }] };
  }, []);

  const card = "rounded-2xl border border-white/10 bg-[#0d0c1d] p-4";

  return (
    <div className="space-y-8">
      {/* Main interactive */}
      <div className={card}>
        <div className="grid gap-6 lg:grid-cols-[1fr_280px]">
          <Plot scene={mainScene} backend={backend} title={fn} xlabel="x" ylabel="f(x)" height={400} />
          <div className="space-y-3">
            <div>
              <span className="text-xs text-slate-400">Function</span>
              <div className="mt-1 grid grid-cols-2 gap-1.5">
                {FUNCS.map((o) => (
                  <button key={o} onClick={() => setFn(o)} className={`rounded-md px-2 py-1 text-xs ${fn === o ? "bg-gradient-to-r from-[#7c4dff] to-[#22d3ee] text-white" : "border border-slate-700 text-slate-300 hover:border-slate-500"}`}>{o}</button>
                ))}
              </div>
            </div>
            <Slider label="Amplitude A" value={A} min={0.1} max={2} step={0.05} onChange={setA} fmt={(v) => v.toFixed(2)} />
            <Slider label={fn === "Lissajous" ? "Ratio a" : "Frequency f"} value={f} min={0.5} max={12} step={0.1} onChange={setF} fmt={(v) => v.toFixed(1)} />
            {fn === "Damped sine" && <Slider label="Decay" value={decay} min={0} max={1} step={0.01} onChange={setDecay} fmt={(v) => v.toFixed(2)} />}
            <Slider label="Phase" value={phase} min={0} max={Math.PI * 2} step={0.05} onChange={setPhase} fmt={(v) => v.toFixed(2)} />
            <div>
              <span className="text-xs text-slate-400">Render backend</span>
              <select value={backend} onChange={(e) => setBackend(e.target.value as BackendPref)} className="mt-1 w-full rounded-md border border-slate-700 bg-[#0b0a1a] px-2 py-1 text-xs text-slate-200">
                <option value="auto">Auto</option>
                <option value="webgpu">WebGPU</option>
                <option value="webgl2">WebGL2</option>
                <option value="canvas2d">Canvas2D</option>
              </select>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">Drag to pan, scroll to zoom, double-click to reset. Export to PNG or vector SVG. The badge shows the live backend.</p>
            </div>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* High-density / GPU */}
        <div className={card}>
          <h3 className="mb-1 text-sm font-semibold text-white">High-density signal</h3>
          <p className="mb-3 text-xs text-slate-500">Auto-switches to the GPU backend past ~40k points.</p>
          <Plot scene={bigScene} backend="auto" xlabel="x" ylabel="signal" height={300} />
          <div className="mt-3">
            <Slider label="Points" value={bigN} min={2000} max={200000} step={2000} onChange={setBigN} fmt={(v) => v.toLocaleString()} />
          </div>
        </div>

        {/* Heatmap */}
        <div className={card}>
          <h3 className="mb-1 text-sm font-semibold text-white">Field heatmap</h3>
          <p className="mb-3 text-xs text-slate-500">sin(kx)·cos(ky)·Gaussian — colormapped.</p>
          <Plot scene={heatScene} backend="canvas2d" xlabel="x" ylabel="y" height={300} />
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="text-xs text-slate-400">
              Colormap
              <select value={cmap} onChange={(e) => setCmap(e.target.value)} className="mt-1 w-full rounded-md border border-slate-700 bg-[#0b0a1a] px-2 py-1 text-slate-200">
                <option value="viridis">viridis</option>
                <option value="inferno">inferno</option>
                <option value="magma">magma</option>
                <option value="poly">poly</option>
              </select>
            </label>
            <Slider label="Frequency k" value={kxy} min={0.5} max={4} step={0.1} onChange={setKxy} fmt={(v) => v.toFixed(1)} />
          </div>
        </div>

        {/* Scatter */}
        <div className={`${card} lg:col-span-2`}>
          <h3 className="mb-1 text-sm font-semibold text-white">Scatter — two clusters</h3>
          <p className="mb-3 text-xs text-slate-500">1,600 points. Pan, zoom, hover for values.</p>
          <Plot scene={scatterScene} backend="auto" xlabel="x₁" ylabel="x₂" height={320} />
        </div>
      </div>
    </div>
  );
}
