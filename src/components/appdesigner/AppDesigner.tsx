"use client";

import { useMemo, useState } from "react";
import { Plot } from "@/components/viz/Plot";
import { evalExpr } from "@/lib/engines/cas";
import type { Scene } from "@/lib/viz";

// App Designer — compose a mini-app from sliders + plotted expressions (BUILD-SPEC §6.3,
// "build mini-apps + dashboards from sims — App Designer-style"). Each curve is a CAS
// expression in x and the control variables; the plot recomputes live as the sliders move.
// Toggle Edit to add/rename controls and curves. No code required.

export interface AppControl {
  name: string;
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
}
export interface AppCurve {
  label: string;
  expr: string;
  color: string;
}
export interface AppSpec {
  title: string;
  description?: string;
  xMin: number;
  xMax: number;
  samples: number;
  controls: AppControl[];
  curves: AppCurve[];
}

const COLORS = ["#22d3ee", "#7c4dff", "#f472b6", "#34d399", "#fbbf24", "#60a5fa"];

export function AppDesigner({ initial }: { initial: AppSpec }) {
  const [spec, setSpec] = useState<AppSpec>(() => structuredClone(initial));
  const [vals, setVals] = useState<Record<string, number>>({});
  const [editing, setEditing] = useState(false);

  const effVals = useMemo(() => {
    const v: Record<string, number> = { pi: Math.PI, e: Math.E };
    for (const c of spec.controls) v[c.name] = vals[c.name] ?? c.default;
    return v;
  }, [spec.controls, vals]);

  const scene: Scene = useMemo(() => {
    const N = Math.max(2, Math.min(4000, spec.samples));
    const xs: number[] = [];
    for (let i = 0; i <= N; i++) xs.push(spec.xMin + ((spec.xMax - spec.xMin) * i) / N);
    const series = spec.curves.map((cv, idx) => {
      const ys = xs.map((xv) => {
        try {
          const y = evalExpr(cv.expr, { ...effVals, x: xv });
          return Number.isFinite(y) ? y : NaN;
        } catch {
          return NaN;
        }
      });
      return { xs, ys, label: cv.label || `curve ${idx + 1}`, color: cv.color || COLORS[idx % COLORS.length], width: 2 };
    });
    return { series };
  }, [spec, effVals]);

  const setControl = (i: number, patch: Partial<AppControl>) =>
    setSpec((s) => ({ ...s, controls: s.controls.map((c, j) => (j === i ? { ...c, ...patch } : c)) }));
  const setCurve = (i: number, patch: Partial<AppCurve>) =>
    setSpec((s) => ({ ...s, curves: s.curves.map((c, j) => (j === i ? { ...c, ...patch } : c)) }));

  return (
    <div className="rounded-2xl border border-white/10 bg-[#0d0c1d] p-4">
      <div className="mb-4 flex items-center gap-3">
        {editing ? (
          <input value={spec.title} onChange={(e) => setSpec((s) => ({ ...s, title: e.target.value }))} className="flex-1 rounded border border-slate-700 bg-[#0b0a1a] px-2 py-1 text-lg font-semibold text-white" />
        ) : (
          <h2 className="flex-1 text-lg font-semibold text-white">{spec.title}</h2>
        )}
        <button onClick={() => setEditing((v) => !v)} className={`rounded-md px-3 py-1 text-xs font-medium ${editing ? "bg-gradient-to-r from-[#7c4dff] to-[#22d3ee] text-white" : "border border-slate-700 text-slate-300 hover:border-slate-500"}`}>
          {editing ? "Done" : "Edit"}
        </button>
      </div>
      {spec.description && !editing && <p className="mb-3 text-sm text-slate-400">{spec.description}</p>}

      <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
        <Plot scene={scene} xlabel="x" ylabel="y" height={360} backend="auto" />

        <div className="space-y-3">
          {spec.controls.map((c, i) => (
            <div key={i}>
              {editing ? (
                <div className="space-y-1 rounded-lg border border-white/10 p-2">
                  <div className="flex gap-1">
                    <input value={c.name} onChange={(e) => setControl(i, { name: e.target.value })} placeholder="var" className="w-16 rounded border border-slate-700 bg-[#0b0a1a] px-1 py-0.5 text-xs text-slate-200" />
                    <input value={c.label} onChange={(e) => setControl(i, { label: e.target.value })} placeholder="label" className="flex-1 rounded border border-slate-700 bg-[#0b0a1a] px-1 py-0.5 text-xs text-slate-200" />
                    <button onClick={() => setSpec((s) => ({ ...s, controls: s.controls.filter((_, j) => j !== i) }))} className="text-xs text-slate-500 hover:text-red-400">✕</button>
                  </div>
                  <div className="flex gap-1 text-[10px] text-slate-500">
                    <input type="number" value={c.min} onChange={(e) => setControl(i, { min: +e.target.value })} className="w-14 rounded border border-slate-700 bg-[#0b0a1a] px-1 text-slate-200" title="min" />
                    <input type="number" value={c.max} onChange={(e) => setControl(i, { max: +e.target.value })} className="w-14 rounded border border-slate-700 bg-[#0b0a1a] px-1 text-slate-200" title="max" />
                    <input type="number" value={c.step} onChange={(e) => setControl(i, { step: +e.target.value })} className="w-14 rounded border border-slate-700 bg-[#0b0a1a] px-1 text-slate-200" title="step" />
                    <input type="number" value={c.default} onChange={(e) => setControl(i, { default: +e.target.value })} className="w-14 rounded border border-slate-700 bg-[#0b0a1a] px-1 text-slate-200" title="default" />
                  </div>
                </div>
              ) : (
                <label className="block">
                  <span className="flex justify-between text-xs text-slate-400">
                    <span>{c.label}</span>
                    <span className="tabular-nums text-slate-300">{(vals[c.name] ?? c.default).toFixed(2)}</span>
                  </span>
                  <input type="range" min={c.min} max={c.max} step={c.step} value={vals[c.name] ?? c.default} onChange={(e) => setVals((v) => ({ ...v, [c.name]: +e.target.value }))} className="mt-1 w-full accent-[#7c4dff]" />
                </label>
              )}
            </div>
          ))}
          {editing && (
            <button onClick={() => setSpec((s) => ({ ...s, controls: [...s.controls, { name: `p${s.controls.length + 1}`, label: `Param ${s.controls.length + 1}`, min: 0, max: 10, step: 0.1, default: 1 }] }))} className="w-full rounded-md border border-dashed border-slate-700 px-2 py-1 text-xs text-slate-400 hover:border-slate-500">
              + Add control
            </button>
          )}
        </div>
      </div>

      {editing && (
        <div className="mt-5 space-y-2 border-t border-white/10 pt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Curves — expressions in x and your control variables</p>
          {spec.curves.map((cv, i) => (
            <div key={i} className="flex items-center gap-2">
              <input value={cv.label} onChange={(e) => setCurve(i, { label: e.target.value })} placeholder="label" className="w-28 rounded border border-slate-700 bg-[#0b0a1a] px-2 py-1 text-xs text-slate-200" />
              <input value={cv.expr} onChange={(e) => setCurve(i, { expr: e.target.value })} placeholder="e.g. A*sin(2*pi*f*x)" className="flex-1 rounded border border-slate-700 bg-[#0b0a1a] px-2 py-1 font-mono text-xs text-slate-200" />
              <input type="color" value={cv.color} onChange={(e) => setCurve(i, { color: e.target.value })} className="h-7 w-8 rounded border border-slate-700 bg-transparent" />
              <button onClick={() => setSpec((s) => ({ ...s, curves: s.curves.filter((_, j) => j !== i) }))} className="text-xs text-slate-500 hover:text-red-400">✕</button>
            </div>
          ))}
          <div className="flex items-center gap-3">
            <button onClick={() => setSpec((s) => ({ ...s, curves: [...s.curves, { label: `curve ${s.curves.length + 1}`, expr: "sin(x)", color: COLORS[s.curves.length % COLORS.length] }] }))} className="rounded-md border border-dashed border-slate-700 px-2 py-1 text-xs text-slate-400 hover:border-slate-500">
              + Add curve
            </button>
            <label className="text-[11px] text-slate-500">x from
              <input type="number" value={spec.xMin} onChange={(e) => setSpec((s) => ({ ...s, xMin: +e.target.value }))} className="mx-1 w-16 rounded border border-slate-700 bg-[#0b0a1a] px-1 py-0.5 text-slate-200" />
              to
              <input type="number" value={spec.xMax} onChange={(e) => setSpec((s) => ({ ...s, xMax: +e.target.value }))} className="mx-1 w-16 rounded border border-slate-700 bg-[#0b0a1a] px-1 py-0.5 text-slate-200" />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
