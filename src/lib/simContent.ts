import data from "@/data/simContent.json";

// Generated per-topic content for the /simulate pages (SEO-CONTENT-PLAYBOOK §5/§6). The
// build-time pipeline (scripts/generate-sim-content.mjs) feeds each topic's REAL solver data to
// Claude and writes strong, unique content here. A /simulate page is indexed ONLY when it has
// generated content (the §5 unique data point); until then it renders a thin fallback and is
// noindex, so thin pages never drag the domain down.

export interface SimSection {
  heading: string;
  body: string;
}

export interface SimContent {
  /** Answer-first intro (1–2 sentences) — wins snippets + AI citations. */
  intro: string;
  /** The governing relationship / key equation, in words or TeX. */
  governing?: string;
  sections: SimSection[];
  faq: { q: string; a: string }[];
  updatedAt?: string;
}

const store = data as Record<string, SimContent>;

export function getSimContent(slug: string): SimContent | null {
  const c = store[slug];
  return c && c.intro ? c : null;
}

export function hasSimContent(slug: string): boolean {
  return !!getSimContent(slug);
}

export function simContentCount(): number {
  return Object.keys(store).length;
}
