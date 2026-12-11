"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { Plot } from "@/components/viz/Plot";
import { BLOCK_DEFS, PALETTE } from "@/lib/blocks/defs";
import { simulate, type SimResult } from "@/lib/blocks/simulate";
import type { Block, BlockType, Diagram, Wire } from "@/lib/blocks/types";

const W = 140;
const HH = 26;
const PR = 22;

let _bid = 0;
const newId = (t: string) => `${t}_${Date.now().toString(36)}${_bid++}`;

function blockHeight(b: Block): number {
  const def = BLOCK_DEFS[b.type];
  const rows = Math.max(def.inputs.length, def.outputs.length, 1);
  return HH + rows * PR + 8;
}
const portY = (i: number) => HH + i * PR + PR / 2;

export function BlockCanvas({ initial }: { initial: Diagram }) {
  const [diagram, setDiagram] = useState<Diagram>(() => structuredClone(initial));
  const [selected, setSelected] = useState<string | null>(null);
  const [connecting, setConnecting] = useState<{ block: string; port: number } | null>(null);
  const [mouse, setMouse] = useState<{ x: number; y: number } | null>(null);
  const [result, setResult] = useState<SimResult | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ id: string; dx: number; dy: number } | null>(null);

  const byId = useMemo(() => Object.fromEntries(diagram.blocks.map((b) => [b.id, b])), [diagram.blocks]);

  const rel = (e: { clientX: number; clientY: number }) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const addBlock = (type: BlockType) => {
    const def = BLOCK_DEFS[type];
    const params: Record<string, number> = {};
    for (const p of def.params) params[p.key] = p.default;
    const b: Block = { id: newId(type), type, x: 60 + Math.random() * 40, y: 60 + Math.random() * 40, params };
    setDiagram((d) => ({ ...d, blocks: [...d.blocks, b] }));
    setSelected(b.id);
  };

  const removeBlock = (id: string) => {
    setDiagram((d) => ({ ...d, blocks: d.blocks.filter((b) => b.id !== id), wires: d.wires.filter((w) => w.from.block !== id && w.to.block !== id) }));
    if (selected === id) setSelected(null);
  };

  const removeWire = (id: string) => setDiagram((d) => ({ ...d, wires: d.wires.filter((w) => w.id !== id) }));

  const setParam = (id: string, key: string, value: number) =>
    setDiagram((d) => ({ ...d, blocks: d.blocks.map((b) => (b.id === id ? { ...b, params: { ...b.params, [key]: value } } : b)) }));

  const outPort = (blockId: string, port: number) => {
    if (connecting) setConnecting(null);
    setConnecting({ block: blockId, port });
  };
  const inPort = (blockId: string, port: number) => {
    if (!connecting) return;
    if (connecting.block === blockId) { setConnecting(null); return; }
    const wire: Wire = { id: `w_${Date.now().toString(36)}${_bid++}`, from: connecting, to: { block: blockId, port } };
    setDiagram((d) => ({ ...d, wires: [...d.wires.filter((w) => !(w.to.block === blockId && w.to.port === port)), wire] }));
    setConnecting(null);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const p = rel(e);
    if (dragRef.current) {
      const { id, dx, dy } = dragRef.current;
      setDiagram((d) => ({ ...d, blocks: d.blocks.map((b) => (b.id === id ? { ...b, x: p.x - dx, y: p.y - dy } : b)) }));
    } else if (connecting) {
      setMouse(p);
    }
  };
  const endDrag = () => { dragRef.current = null; };

  const run = useCallback(() => setResult(simulate(diagram)), [diagram]);
  const clearAll = () => { setDiagram((d) => ({ ...d, blocks: [], wires: [] })); setResult(null); setSelected(null); };
  const loadDemo = () => { setDiagram(structuredClone(initial)); setResult(null); setSelected(null); };

  const portPos = (blockId: string, side: "in" | "out", port: number) => {
    const b = byId[blockId];
    if (!b) return { x: 0, y: 0 };
    return { x: b.x + (side === "out" ? W : 0), y: b.y + portY(port) };
  };
  const wirePath = (from: { x: number; y: number }, to: { x: number; y: number }) => {
    const dx = Math.max(30, Math.abs(to.x - from.x) * 0.5);
    return `M ${from.x} ${from.y} C ${from.x + dx} ${from.y}, ${to.x - dx} ${to.y}, ${to.x} ${to.y}`;
  };

  const sel = selected ? byId[selected] : null;
  const selDef = sel ? BLOCK_DEFS[sel.type] : null;

  return (
    <div className="space-y-4">
      {/* Palette + controls */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-[#0d0c1d] p-2">
        <button onClick={run} className="rounded-md bg-gradient-to-r from-[#7c4dff] to-[#22d3ee] px-3 py-1 text-xs font-semibold text-white">▶ Run</button>
        <label className="flex items-center gap-1 text-[11px] text-slate-400">t&nbsp;end
          <input type="number" value={diagram.tEnd} min={0.1} step={1} onChange={(e) => setDiagram((d) => ({ ...d, tEnd: Math.max(0.1, +e.target.value) }))} className="w-14 rounded border border-slate-700 bg-[#0b0a1a] px-1 py-0.5 text-slate-200" />
        </label>
        <label className="flex items-center gap-1 text-[11px] text-slate-400">dt
          <input type="number" value={diagram.dt} min={0.001} step={0.005} onChange={(e) => setDiagram((d) => ({ ...d, dt: Math.max(0.001, +e.target.value) }))} className="w-16 rounded border border-slate-700 bg-[#0b0a1a] px-1 py-0.5 text-slate-200" />
        </label>
        <span className="mx-1 h-4 w-px bg-white/10" />
        {PALETTE.map((grp) => grp.types.map((t) => (
          <button key={t} onClick={() => addBlock(t)} className="rounded-md border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:border-slate-500" title={grp.category}>+ {BLOCK_DEFS[t].title}</button>
        )))}
        <span className="ml-auto flex gap-1.5">
          <button onClick={loadDemo} className="rounded-md border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:border-slate-500">Demo</button>
          <button onClick={clearAll} className="rounded-md border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:border-red-500/60">Clear</button>
        </span>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_220px]">
        {/* Canvas */}
        <div
          ref={canvasRef}
          onPointerMove={onPointerMove}
          onPointerUp={endDrag}
          onPointerLeave={endDrag}
          onClick={() => { setConnecting(null); setSelected(null); }}
          className="relative h-[480px] overflow-hidden rounded-xl border border-white/10"
          style={{ background: "#0b0a1a", backgroundImage: "radial-gradient(rgba(148,163,184,0.12) 1px, transparent 1px)", backgroundSize: "22px 22px", touchAction: "none" }}
        >
          <svg className="pointer-events-none absolute inset-0 h-full w-full">
            {diagram.wires.map((w) => {
              const f = portPos(w.from.block, "out", w.from.port);
              const t = portPos(w.to.block, "in", w.to.port);
              return <path key={w.id} d={wirePath(f, t)} fill="none" stroke="#22d3ee" strokeWidth={1.75} opacity={0.75} className="pointer-events-auto cursor-pointer" onClick={(e) => { e.stopPropagation(); removeWire(w.id); }} />;
            })}
            {connecting && mouse && (
              <path d={wirePath(portPos(connecting.block, "out", connecting.port), mouse)} fill="none" stroke="#7c4dff" strokeWidth={1.75} strokeDasharray="4 3" />
            )}
          </svg>

          {diagram.blocks.map((b) => {
            const def = BLOCK_DEFS[b.type];
            const h = blockHeight(b);
            return (
              <div
                key={b.id}
                onClick={(e) => { e.stopPropagation(); setSelected(b.id); }}
                className={`absolute rounded-lg border bg-[#141327] text-slate-200 shadow-lg ${selected === b.id ? "border-[#7c4dff]" : "border-white/15"}`}
                style={{ left: b.x, top: b.y, width: W, height: h }}
              >
                <div
                  onPointerDown={(e) => { e.stopPropagation(); const p = rel(e); dragRef.current = { id: b.id, dx: p.x - b.x, dy: p.y - b.y }; (e.target as Element).setPointerCapture?.(e.pointerId); }}
                  className="flex h-[26px] cursor-grab items-center justify-center rounded-t-lg bg-gradient-to-r from-[#7c4dff]/30 to-[#22d3ee]/20 text-[11px] font-semibold"
                >
                  {def.title}
                </div>
                {/* input ports */}
                {def.inputs.map((lbl, i) => (
                  <div key={`i${i}`} className="absolute flex items-center gap-1 text-[10px] text-slate-400" style={{ left: 8, top: portY(i) - 7 }}>
                    <button onPointerDown={(e) => { e.stopPropagation(); inPort(b.id, i); }} className="h-3 w-3 rounded-full border border-slate-400 bg-[#0b0a1a] hover:bg-[#22d3ee]" style={{ marginLeft: -14 }} title={`input ${lbl}`} />
                    {lbl}
                  </div>
                ))}
                {/* output ports */}
                {def.outputs.map((lbl, j) => (
                  <div key={`o${j}`} className="absolute flex items-center gap-1 text-[10px] text-slate-400" style={{ right: 8, top: portY(j) - 7 }}>
                    {lbl}
                    <button onPointerDown={(e) => { e.stopPropagation(); outPort(b.id, j); }} className="h-3 w-3 rounded-full border border-slate-400 bg-[#0b0a1a] hover:bg-[#7c4dff]" style={{ marginRight: -14 }} title={`output ${lbl}`} />
                  </div>
                ))}
              </div>
            );
          })}

          {connecting && <div className="pointer-events-none absolute left-2 top-2 rounded bg-black/60 px-2 py-1 text-[11px] text-slate-300">Click an input port to connect · click canvas to cancel</div>}
        </div>

        {/* Inspector */}
        <div className="rounded-xl border border-white/10 bg-[#0d0c1d] p-3">
          {sel && selDef ? (
            <>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-semibold text-white">{selDef.title}</span>
                <button onClick={() => removeBlock(sel.id)} className="text-[11px] text-slate-500 hover:text-red-400">delete</button>
              </div>
              {selDef.params.length === 0 && <p className="text-[11px] text-slate-500">No parameters.</p>}
              {selDef.params.map((p) => (
                <label key={p.key} className="mb-2 block text-[11px] text-slate-400">
                  {p.label}
                  <input
                    type="number"
                    value={sel.params[p.key]}
                    min={p.min}
                    max={p.max}
                    step={p.step ?? 0.1}
                    onChange={(e) => setParam(sel.id, p.key, +e.target.value)}
                    className="mt-0.5 w-full rounded border border-slate-700 bg-[#0b0a1a] px-2 py-1 text-slate-200"
                  />
                </label>
              ))}
            </>
          ) : (
            <p className="text-[11px] leading-relaxed text-slate-500">
              Click a block to edit its parameters. Drag the header to move. Click an <span className="text-[#7c4dff]">output</span> port then an <span className="text-[#22d3ee]">input</span> port to wire them; click a wire to delete it.
            </p>
          )}
        </div>
      </div>

      {/* Scope outputs */}
      {result && (
        <div className="space-y-4">
          {result.error && <p className="rounded-md bg-red-950/40 p-2 text-xs text-red-300">⚠ {result.error}</p>}
          {result.scopes.length === 0 && !result.error && <p className="text-xs text-slate-500">Add a Scope block and wire a signal into it to see output.</p>}
          {result.scopes.map((sc) => (
            <div key={sc.id} className="rounded-xl border border-white/10 bg-[#0d0c1d] p-4">
              <Plot
                scene={{ series: [{ xs: sc.ts, ys: sc.ys, color: "#22d3ee", width: 2, label: sc.label }] }}
                title={sc.label}
                xlabel="t"
                ylabel="signal"
                height={260}
                backend="auto"
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
