"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { Plot } from "@/components/viz/Plot";
import { MarkdownMath } from "./MarkdownMath";
import { createKernel } from "@/lib/notebook/runtime";
import type { Cell, CellOutput, Notebook as NotebookDoc } from "@/lib/notebook/types";

let _uid = 0;
const newId = () => `c${Date.now().toString(36)}_${_uid++}`;

export function Notebook({ doc }: { doc: NotebookDoc }) {
  const [cells, setCells] = useState<Cell[]>(() => doc.cells.map((c) => ({ ...c })));
  const [outputs, setOutputs] = useState<Record<string, CellOutput[]>>({});
  const [editing, setEditing] = useState<Record<string, boolean>>(() => {
    // markdown cells start rendered; code cells are always "open"
    const e: Record<string, boolean> = {};
    for (const c of doc.cells) if (c.type === "markdown") e[c.id] = false;
    return e;
  });
  const kernelRef = useRef(createKernel());

  const setSource = useCallback((id: string, source: string) => {
    setCells((cs) => cs.map((c) => (c.id === id ? { ...c, source } : c)));
  }, []);

  const runCell = useCallback((id: string) => {
    const cell = cells.find((c) => c.id === id);
    if (!cell || cell.type !== "code") return;
    const out = kernelRef.current.runCell(cell.source);
    setOutputs((o) => ({ ...o, [id]: out }));
  }, [cells]);

  const runAll = useCallback(() => {
    kernelRef.current.reset();
    const next: Record<string, CellOutput[]> = {};
    for (const c of cells) if (c.type === "code") next[c.id] = kernelRef.current.runCell(c.source);
    setOutputs(next);
  }, [cells]);

  const resetKernel = useCallback(() => {
    kernelRef.current.reset();
    setOutputs({});
  }, []);

  const addCell = useCallback((type: Cell["type"], after?: string) => {
    const cell: Cell = { id: newId(), type, source: type === "code" ? "" : "Write **notes** with $math$ here." };
    setCells((cs) => {
      if (!after) return [...cs, cell];
      const idx = cs.findIndex((c) => c.id === after);
      const copy = [...cs];
      copy.splice(idx + 1, 0, cell);
      return copy;
    });
    if (type === "markdown") setEditing((e) => ({ ...e, [cell.id]: true }));
  }, []);

  const removeCell = useCallback((id: string) => {
    setCells((cs) => cs.filter((c) => c.id !== id));
    setOutputs((o) => { const n = { ...o }; delete n[id]; return n; });
  }, []);

  const move = useCallback((id: string, dir: -1 | 1) => {
    setCells((cs) => {
      const idx = cs.findIndex((c) => c.id === id);
      const j = idx + dir;
      if (idx < 0 || j < 0 || j >= cs.length) return cs;
      const copy = [...cs];
      [copy[idx], copy[j]] = [copy[j], copy[idx]];
      return copy;
    });
  }, []);

  return (
    <div className="space-y-3">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-[#0d0c1d]/90 p-2 backdrop-blur">
        <button onClick={runAll} className="rounded-md bg-gradient-to-r from-[#7c4dff] to-[#22d3ee] px-3 py-1 text-xs font-semibold text-white">▶▶ Run all</button>
        <button onClick={() => addCell("code")} className="rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:border-slate-500">+ Code</button>
        <button onClick={() => addCell("markdown")} className="rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:border-slate-500">+ Text</button>
        <button onClick={resetKernel} className="rounded-md border border-slate-700 px-2 py-1 text-xs text-slate-300 hover:border-slate-500">Reset kernel</button>
        <span className="ml-auto text-[11px] text-slate-500">{cells.length} cells · JS kernel</span>
      </div>

      {cells.map((cell) => (
        <CellView
          key={cell.id}
          cell={cell}
          outputs={outputs[cell.id]}
          editing={!!editing[cell.id]}
          onSource={(s) => setSource(cell.id, s)}
          onRun={() => runCell(cell.id)}
          onEdit={(v) => setEditing((e) => ({ ...e, [cell.id]: v }))}
          onAddBelow={(t) => addCell(t, cell.id)}
          onRemove={() => removeCell(cell.id)}
          onMove={(d) => move(cell.id, d)}
        />
      ))}
    </div>
  );
}

function CellView({
  cell, outputs, editing, onSource, onRun, onEdit, onAddBelow, onRemove, onMove,
}: {
  cell: Cell;
  outputs?: CellOutput[];
  editing: boolean;
  onSource: (s: string) => void;
  onRun: () => void;
  onEdit: (v: boolean) => void;
  onAddBelow: (t: Cell["type"]) => void;
  onRemove: () => void;
  onMove: (d: -1 | 1) => void;
}) {
  const taRef = useRef<HTMLTextAreaElement>(null);
  const autosize = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.max(40, el.scrollHeight) + "px";
  };

  const toolbar = (
    <div className="flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
      <button onClick={() => onMove(-1)} title="Move up" className="rounded px-1 text-xs text-slate-500 hover:text-white">↑</button>
      <button onClick={() => onMove(1)} title="Move down" className="rounded px-1 text-xs text-slate-500 hover:text-white">↓</button>
      <button onClick={() => onAddBelow("code")} title="Add code below" className="rounded px-1 text-xs text-slate-500 hover:text-white">+code</button>
      <button onClick={() => onAddBelow("markdown")} title="Add text below" className="rounded px-1 text-xs text-slate-500 hover:text-white">+text</button>
      <button onClick={onRemove} title="Delete" className="rounded px-1 text-xs text-slate-500 hover:text-red-400">✕</button>
    </div>
  );

  if (cell.type === "markdown") {
    return (
      <div className="group rounded-xl px-1">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            {editing ? (
              <textarea
                ref={(el) => { taRef.current = el; autosize(el); }}
                value={cell.source}
                onChange={(e) => { onSource(e.target.value); autosize(e.target); }}
                onBlur={() => onEdit(false)}
                autoFocus
                className="w-full resize-none rounded-lg border border-white/10 bg-[#0b0a1a] p-3 font-mono text-sm text-slate-200 outline-none focus:border-[#7c4dff]"
              />
            ) : (
              <div onDoubleClick={() => onEdit(true)} className="cursor-text rounded-lg px-2 py-1">
                <MarkdownMath source={cell.source || "_(empty text cell — double-click to edit)_"} />
              </div>
            )}
          </div>
          <div className="pt-1">{toolbar}</div>
        </div>
      </div>
    );
  }

  return (
    <div className="group rounded-xl border border-white/10 bg-[#0d0c1d]">
      <div className="flex items-center gap-2 border-b border-white/5 px-3 py-1.5">
        <button onClick={onRun} className="rounded bg-white/5 px-2 py-0.5 text-xs font-medium text-cyan-300 hover:bg-white/10">▶ Run</button>
        <span className="text-[10px] uppercase tracking-wide text-slate-600">code</span>
        <div className="ml-auto">{toolbar}</div>
      </div>
      <textarea
        ref={(el) => { taRef.current = el; autosize(el); }}
        value={cell.source}
        spellCheck={false}
        onChange={(e) => { onSource(e.target.value); autosize(e.target); }}
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey || e.shiftKey) && e.key === "Enter") { e.preventDefault(); onRun(); }
          if (e.key === "Tab") {
            e.preventDefault();
            const el = e.currentTarget;
            const s = el.selectionStart, en = el.selectionEnd;
            const v = el.value.slice(0, s) + "  " + el.value.slice(en);
            onSource(v);
            requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = s + 2; });
          }
        }}
        placeholder="// e.g.  x = linspace(0,10,400); plot(x, map(x, t => sin(t)*exp(-t/4)))   —   Shift+Enter to run"
        className="block w-full resize-none bg-transparent p-3 font-mono text-sm leading-relaxed text-slate-200 outline-none placeholder:text-slate-600"
      />
      {outputs && outputs.length > 0 && (
        <div className="space-y-2 border-t border-white/5 p-3">
          {outputs.map((o, i) => <OutputView key={i} out={o} />)}
        </div>
      )}
    </div>
  );
}

function OutputView({ out }: { out: CellOutput }) {
  if (out.kind === "plot") {
    return <Plot scene={out.scene} title={out.title} xlabel={out.xlabel} ylabel={out.ylabel} height={out.height ?? 300} backend="auto" />;
  }
  if (out.kind === "error") {
    return <pre className="overflow-x-auto rounded-md bg-red-950/40 p-2 font-mono text-xs text-red-300">⚠ {out.text}</pre>;
  }
  const isValue = out.kind === "value";
  return (
    <pre className={`overflow-x-auto whitespace-pre-wrap font-mono text-xs ${isValue ? "text-cyan-200" : "text-slate-300"}`}>
      {isValue ? "» " : ""}{out.text}
    </pre>
  );
}
