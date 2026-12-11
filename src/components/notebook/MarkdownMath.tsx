"use client";

import React from "react";
import katex from "katex";
import "katex/dist/katex.min.css";

// Lightweight Markdown + KaTeX renderer for notebook narrative cells. Supports headings,
// lists, fenced code, bold/italic/inline-code/links, and inline $…$ / block $$…$$ math.

function mathHtml(tex: string, display: boolean): string {
  try {
    return katex.renderToString(tex, { throwOnError: false, displayMode: display, output: "html" });
  } catch {
    return tex;
  }
}

type Pat = { re: RegExp; render: (m: RegExpExecArray, key: string) => React.ReactNode };

const PATTERNS: Pat[] = [
  { re: /\$([^$]+)\$/, render: (m, key) => <span key={key} dangerouslySetInnerHTML={{ __html: mathHtml(m[1], false) }} /> },
  { re: /`([^`]+)`/, render: (m, key) => <code key={key} className="rounded bg-white/10 px-1 py-0.5 text-[0.85em] text-cyan-300">{m[1]}</code> },
  { re: /\*\*([^*]+)\*\*/, render: (m, key) => <strong key={key}>{renderInline(m[1], key)}</strong> },
  { re: /\[([^\]]+)\]\(([^)]+)\)/, render: (m, key) => <a key={key} href={m[2]} className="text-cyan-400 underline hover:text-cyan-300">{m[1]}</a> },
  { re: /(?:\*|_)([^*_]+)(?:\*|_)/, render: (m, key) => <em key={key}>{m[1]}</em> },
];

function renderInline(text: string, keyBase = "i"): React.ReactNode[] {
  let earliest: RegExpExecArray | null = null;
  let pat: Pat | null = null;
  for (const p of PATTERNS) {
    const m = p.re.exec(text);
    if (m && (!earliest || m.index < earliest.index)) {
      earliest = m;
      pat = m ? p : pat;
    }
  }
  if (!earliest || !pat) return [text];
  const before = text.slice(0, earliest.index);
  const after = text.slice(earliest.index + earliest[0].length);
  return [...(before ? [before] : []), pat.render(earliest, `${keyBase}-m${earliest.index}`), ...renderInline(after, `${keyBase}-a${earliest.index}`)];
}

export function MarkdownMath({ source }: { source: string }) {
  const lines = source.split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim().startsWith("```")) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) buf.push(lines[i++]);
      i++; // closing fence
      blocks.push(<pre key={key++} className="my-3 overflow-x-auto rounded-lg border border-white/10 bg-black/40 p-3 text-xs text-slate-200"><code>{buf.join("\n")}</code></pre>);
      continue;
    }

    if (line.trim().startsWith("$$")) {
      const buf: string[] = [line.trim().replace(/^\$\$/, "").replace(/\$\$$/, "")];
      if (!line.trim().endsWith("$$") || line.trim() === "$$") {
        i++;
        while (i < lines.length && !lines[i].trim().endsWith("$$")) buf.push(lines[i++]);
        if (i < lines.length) buf.push(lines[i].replace(/\$\$$/, ""));
      }
      i++;
      blocks.push(<div key={key++} className="my-3 overflow-x-auto" dangerouslySetInnerHTML={{ __html: mathHtml(buf.join("\n").trim(), true) }} />);
      continue;
    }

    if (!line.trim()) { i++; continue; }

    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    if (h) {
      const level = h[1].length;
      const cls = level === 1 ? "mt-2 mb-3 text-2xl font-bold text-white" : level === 2 ? "mt-4 mb-2 text-xl font-semibold text-white" : "mt-3 mb-1 text-lg font-semibold text-white";
      blocks.push(React.createElement(`h${level}`, { key: key++, className: cls }, renderInline(h[2], `h${key}`)));
      i++;
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ""));
        i++;
      }
      blocks.push(<ul key={key++} className="my-2 list-disc space-y-1 pl-6 text-slate-300">{items.map((it, j) => <li key={j}>{renderInline(it, `l${key}-${j}`)}</li>)}</ul>);
      continue;
    }

    // paragraph (gather consecutive non-empty, non-special lines)
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,3})\s/.test(lines[i]) && !/^\s*[-*]\s+/.test(lines[i]) && !lines[i].trim().startsWith("```") && !lines[i].trim().startsWith("$$")) {
      para.push(lines[i]);
      i++;
    }
    blocks.push(<p key={key++} className="my-2 leading-relaxed text-slate-300">{renderInline(para.join(" "), `p${key}`)}</p>);
  }

  return <div className="nb-markdown">{blocks}</div>;
}
