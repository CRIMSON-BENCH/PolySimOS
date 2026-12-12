"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { parseDataset, columnStats, toPandasCode, type Dataset } from "@/lib/dataset";

const MAX_BYTES = 8 * 1024 * 1024; // 8 MB — this all runs in the browser tab

// Bring-your-own-data: import a CSV/TSV, preview it with inferred types + quick
// stats, then send it to the in-browser Python console as a pandas DataFrame.
// Everything is client-side — the file never leaves the browser.
export function DatasetImport({ onData }: { onData?: (ds: Dataset) => void }) {
  const [ds, setDs] = useState<Dataset | null>(null);
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [paste, setPaste] = useState("");
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const ingest = useCallback((text: string) => {
    setError("");
    if (text.length > MAX_BYTES) { setError("That file is larger than 8 MB — try a smaller sample."); return; }
    try {
      const parsed = parseDataset(text);
      if (parsed.columns.length === 0 || parsed.rows.length === 0) { setError("Couldn't find any rows — is this a CSV or TSV file?"); return; }
      setDs(parsed);
      onData?.(parsed);
    } catch {
      setError("Couldn't parse that file.");
    }
  }, [onData]);

  const readFile = (file: File) => {
    if (file.size > MAX_BYTES) { setError("That file is larger than 8 MB — try a smaller sample."); return; }
    const reader = new FileReader();
    reader.onload = () => ingest(String(reader.result ?? ""));
    reader.onerror = () => setError("Couldn't read that file.");
    reader.readAsText(file);
  };

  const stats = useMemo(() => (ds ? columnStats(ds) : []), [ds]);

  const openInConsole = () => {
    if (!ds) return;
    try { sessionStorage.setItem("polysim:pycode", toPandasCode(ds)); } catch { /* ignore */ }
    router.push("/console");
  };

  const copyCode = async () => {
    if (!ds) return;
    try { await navigator.clipboard.writeText(toPandasCode(ds)); setCopied(true); setTimeout(() => setCopied(false), 1600); } catch { /* ignore */ }
  };

  const downloadCsv = () => {
    if (!ds) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ds.rawDelimited], { type: "text/csv" }));
    a.download = "dataset.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <div>
      {/* Drop zone */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => { e.preventDefault(); setDragging(false); const f = e.dataTransfer.files?.[0]; if (f) readFile(f); }}
        className={`rounded-2xl border-2 border-dashed p-8 text-center transition ${dragging ? "border-cyan-400 bg-cyan-50/60 dark:bg-cyan-950/30" : "border-slate-300 dark:border-slate-700"}`}
      >
        <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">Drop a CSV or TSV file here</p>
        <p className="mt-1 text-xs text-slate-500">or</p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <button onClick={() => fileRef.current?.click()} className="rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-cyan-700">Choose a file</button>
          <button onClick={() => setPasteOpen((o) => !o)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-600 transition hover:border-cyan-400 hover:text-cyan-700 dark:border-slate-700 dark:text-slate-300">Paste data</button>
          <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) readFile(f); }} />
        </div>
        <p className="mt-3 text-xs text-slate-400">Everything runs in your browser — your data never leaves this device.</p>
      </div>

      {pasteOpen && (
        <div className="mt-3">
          <textarea
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
            rows={6}
            aria-label="Paste CSV or TSV data"
            placeholder={"x,y\n1,2.5\n2,3.1\n3,4.8"}
            className="w-full rounded-lg border border-slate-300 bg-white p-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <button onClick={() => ingest(paste)} className="mt-2 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-cyan-700">Parse pasted data</button>
        </div>
      )}

      {error && <p className="mt-3 rounded-lg border border-amber-300/50 bg-amber-50/70 p-2.5 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-950/30 dark:text-amber-200">{error}</p>}

      {ds && (
        <div className="mt-5">
          <div className="mb-2 flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{ds.rows.length.toLocaleString()} rows × {ds.columns.length} columns</span>
            <div className="flex flex-wrap gap-2">
              <button onClick={openInConsole} className="rounded-lg bg-cyan-600 px-3 py-1.5 text-sm font-semibold text-white transition hover:bg-cyan-700">▶ Open in Python console</button>
              <button onClick={copyCode} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-600 transition hover:border-cyan-400 hover:text-cyan-700 dark:border-slate-700 dark:text-slate-300">{copied ? "Copied ✓" : "Copy pandas code"}</button>
              <button onClick={downloadCsv} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-slate-600 transition hover:border-cyan-400 hover:text-cyan-700 dark:border-slate-700 dark:text-slate-300">⤓ CSV</button>
            </div>
          </div>

          {/* Preview table (first rows) */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-900">
                <tr>
                  {ds.columns.map((c, i) => (
                    <th key={i} className="whitespace-nowrap px-3 py-2 font-semibold text-slate-700 dark:text-slate-200">
                      {c}
                      <span className="ml-1.5 rounded bg-slate-200 px-1 py-0.5 text-[9px] font-medium uppercase text-slate-500 dark:bg-slate-800">{ds.types[i]}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ds.rows.slice(0, 12).map((r, ri) => (
                  <tr key={ri} className="border-t border-slate-100 dark:border-slate-800">
                    {r.map((v, ci) => (
                      <td key={ci} className="whitespace-nowrap px-3 py-1.5 font-mono text-slate-600 dark:text-slate-400">{typeof v === "number" ? (Math.round(v * 1e6) / 1e6) : String(v)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {ds.rows.length > 12 && <p className="mt-1 text-xs text-slate-400">Showing the first 12 of {ds.rows.length.toLocaleString()} rows.</p>}

          {/* Numeric column summary */}
          {stats.some((s) => s.type === "number") && (
            <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900">
                  <tr>
                    {["Column", "Count", "Missing", "Min", "Mean", "Max"].map((h) => (
                      <th key={h} className="px-3 py-2 font-semibold text-slate-700 dark:text-slate-200">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {stats.filter((s) => s.type === "number").map((s) => (
                    <tr key={s.name} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="px-3 py-1.5 font-semibold text-slate-700 dark:text-slate-300">{s.name}</td>
                      <td className="px-3 py-1.5 font-mono text-slate-600 dark:text-slate-400">{s.count}</td>
                      <td className="px-3 py-1.5 font-mono text-slate-600 dark:text-slate-400">{s.missing}</td>
                      <td className="px-3 py-1.5 font-mono text-slate-600 dark:text-slate-400">{fmt(s.min)}</td>
                      <td className="px-3 py-1.5 font-mono text-slate-600 dark:text-slate-400">{fmt(s.mean)}</td>
                      <td className="px-3 py-1.5 font-mono text-slate-600 dark:text-slate-400">{fmt(s.max)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function fmt(n?: number): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const a = Math.abs(n);
  if (a !== 0 && (a < 1e-3 || a >= 1e6)) return n.toExponential(2);
  return String(Math.round(n * 1e4) / 1e4);
}
