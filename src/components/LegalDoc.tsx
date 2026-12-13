import type { ReactNode } from "react";
import { PageShell, Prose } from "@/components/PageShell";
import { legalPage } from "@/lib/legal";

// Renders one shared legal page (from @crimson-bench/core/legal getLegalPages) into the
// standard PageShell. The source markdown is deliberately simple — "# "/"## " headings,
// "- " bullets, "**bold**", an italic "_Effective … · Version …_" line, "[text](url)" links
// and paragraphs — so this dependency-free renderer covers it exactly. The leading "# Title"
// line and the italic effective-date line are lifted into the PageShell title + lede.

function inline(text: string, kp: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) nodes.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) {
      nodes.push(<strong key={`${kp}-b${i}`} className="font-semibold text-slate-800 dark:text-slate-200">{tok.slice(2, -2)}</strong>);
    } else {
      const lm = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(tok);
      if (lm) nodes.push(<a key={`${kp}-a${i}`} href={lm[2]} className="text-cyan-600 hover:underline dark:text-cyan-400">{lm[1]}</a>);
    }
    last = m.index + tok.length;
    i++;
  }
  if (last < text.length) nodes.push(text.slice(last));
  return nodes;
}

function renderMarkdown(md: string): ReactNode[] {
  const lines = md.split("\n");
  const blocks: ReactNode[] = [];
  let para: string[] = [];
  let key = 0;
  const flush = () => {
    if (para.length) {
      blocks.push(<p key={`p${key++}`}>{inline(para.join(" "), `p${key}`)}</p>);
      para = [];
    }
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const t = line.trim();
    if (!t) { flush(); continue; }
    if (line.startsWith("## ")) { flush(); blocks.push(<h2 key={`h${key++}`} className="mt-10 text-xl font-bold text-slate-900 dark:text-slate-100">{inline(line.slice(3), `h${key}`)}</h2>); continue; }
    if (line.startsWith("### ")) { flush(); blocks.push(<h3 key={`h3${key++}`} className="mt-6 text-lg font-semibold text-slate-900 dark:text-slate-100">{inline(line.slice(4), `h3${key}`)}</h3>); continue; }
    if (line.startsWith("- ")) {
      flush();
      const items: string[] = [];
      while (i < lines.length && lines[i].startsWith("- ")) { items.push(lines[i].slice(2)); i++; }
      i--;
      blocks.push(
        <ul key={`ul${key++}`} className="ml-5 list-disc space-y-1">
          {items.map((it, j) => <li key={j}>{inline(it, `li${key}-${j}`)}</li>)}
        </ul>,
      );
      continue;
    }
    para.push(t);
  }
  flush();
  return blocks;
}

export function LegalDoc({ slug }: { slug: string }) {
  const page = legalPage(slug);
  const lines = page.markdown.split("\n");
  // Lift the first "_…_" italic line (effective date / version) into the lede, and drop the
  // leading "# Title" line (PageShell renders the title from page.title).
  const ledeLine = lines.find((l) => /^_.*_$/.test(l.trim()));
  const lede = ledeLine ? ledeLine.trim().replace(/^_|_$/g, "") : undefined;
  const body = lines
    .filter((l) => !l.startsWith("# ") && l.trim() !== (ledeLine?.trim() ?? "\u0000"))
    .join("\n");
  return (
    <PageShell
      crumbs={[{ name: "Home", path: "/" }, { name: page.title, path: `/${slug}` }]}
      title={page.title}
      lede={lede}
    >
      <Prose>{renderMarkdown(body)}</Prose>
    </PageShell>
  );
}
