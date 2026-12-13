// Catalog model for the §3.7 product pages (sim templates · course problem sets · parameter-
// sweep study packs). The live 356K catalog lives in Supabase `product_files` + Vercel Blob;
// this resolves a catalog item for a page, filling the §3.7 structure (who-it's-for, what's-
// inside, outcomes, FAQ) deterministically from the item's REAL metadata (family, domain, title)
// — unique per item, so each page clears the SEO anti-thin gate (SEO-CONTENT-PLAYBOOK §5).

export type CatalogFamily = "tmpl" | "crse" | "swep";

export interface CatalogItem {
  slug: string;
  title: string;
  family: CatalogFamily;
  domain: string; // e.g. "CFD", "FEA", "thermal"
  price: number; // USD one-time
  summary: string;
  whoFor: string;
  inside: string[];
  outcomes: string[];
  faq: { q: string; a: string }[];
}

export const FAMILY_LABEL: Record<CatalogFamily, string> = {
  tmpl: "Simulation template",
  crse: "Course problem set",
  swep: "Parameter-sweep study pack",
};

/** The product's Stripe/entitlement grant key — matches the download gate's `product:{id}`. */
export const grantKeyFor = (slug: string) => `product:${slug}`;

interface CatalogBase {
  slug: string;
  title: string;
  family: CatalogFamily;
  domain: string;
  price: number;
}

/** Fill the §3.7 structure from real metadata — deterministic, specific per item. */
function build(base: CatalogBase): CatalogItem {
  const fam = FAMILY_LABEL[base.family];
  const inside: Record<CatalogFamily, string[]> = {
    tmpl: [
      `A ready-to-run ${base.domain} configuration for "${base.title}"`,
      "Documented parameters with sensible defaults and ranges",
      "A branded, exportable result chart (PNG + vector SVG)",
      "Runs locally in your browser — no install, no license",
    ],
    crse: [
      `Worked ${base.domain} problems for "${base.title}"`,
      "A runnable simulation config per problem",
      "AES-256-encrypted solutions with step-by-step explanations",
      "Printable problem + solution sheets",
    ],
    swep: [
      `A base ${base.domain} simulation swept across its key parameters`,
      "The full result set as downloadable data (CSV + JSON)",
      "A branded chart of the sweep",
      "A reproducible config you can re-run and extend",
    ],
  };
  const outcomes: Record<CatalogFamily, string[]> = {
    tmpl: ["Skip setup and start from a validated baseline", "Adapt the parameters to your own case in minutes"],
    crse: ["Practice with realistic, runnable problems", "Check your work against verified solutions"],
    swep: ["See how the design responds across the parameter space", "Pick an operating point backed by data"],
  };
  return {
    ...base,
    summary: `${fam}: "${base.title}" for ${base.domain}. Run it in the browser, adapt the parameters, and export the results.`,
    whoFor:
      base.family === "crse"
        ? `Students and instructors working through ${base.domain}.`
        : `Engineers, researchers, and students working in ${base.domain}.`,
    inside: inside[base.family],
    outcomes: outcomes[base.family],
    faq: [
      { q: "Do I need to install anything?", a: "No. PolySim runs in your browser; the files download after purchase." },
      { q: "Can I edit the parameters?", a: `Yes — the ${fam.toLowerCase()} is fully editable and re-runnable.` },
      { q: "Is this validated?", a: "The model uses standard closed-form or numerical methods; results are for research and education, not safety-critical use — validate before relying on them." },
      { q: "What's the license?", a: "A single-user license for your own work; see the Terms for details." },
    ],
  };
}

// A representative seed set — real pages now, and the SSG examples. The rest resolve from the
// live catalog by sku_id — the product_files primary key (same shape). Override the
// lookup column with PRODUCT_FILES_KEY_COLUMN if a deployment keys pages differently.
const SEEDS: CatalogBase[] = [
  { slug: "laminar-pipe-flow", title: "Laminar pipe flow", family: "tmpl", domain: "CFD", price: 7 },
  { slug: "cantilever-beam-fea", title: "Cantilever beam FEA", family: "tmpl", domain: "FEA", price: 7 },
  { slug: "heat-sink-thermal", title: "Heat-sink thermal", family: "tmpl", domain: "thermal", price: 7 },
  { slug: "rc-lowpass-problem-set", title: "RC low-pass filter", family: "crse", domain: "circuits", price: 9 },
  { slug: "second-order-step-sweep", title: "Second-order step response", family: "swep", domain: "control systems", price: 12 },
];

const SEED_MAP = new Map(SEEDS.map((s) => [s.slug, build(s)]));

export function catalogSeedSlugs(): string[] {
  return SEEDS.map((s) => s.slug);
}

export function catalogSeedItems(): CatalogItem[] {
  return SEEDS.map((s) => SEED_MAP.get(s.slug)!);
}

/** Resolve a catalog item: Supabase `product_files` when configured, else a seed. */
export async function getCatalogItem(slug: string): Promise<CatalogItem | null> {
  if (SEED_MAP.has(slug)) return SEED_MAP.get(slug)!;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim().replace(/^["']|["']$/g, "");
  const table = process.env.PRODUCT_FILES_TABLE || "product_files";
  const col = process.env.PRODUCT_FILES_KEY_COLUMN || "sku_id";
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/rest/v1/${encodeURIComponent(table)}?select=*&${encodeURIComponent(col)}=eq.${encodeURIComponent(slug)}&limit=1`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as Record<string, unknown>[];
    const row = rows[0];
    if (!row) return null;
    const s = (k: string) => (typeof row[k] === "string" ? (row[k] as string) : undefined);
    const n = (k: string) => (typeof row[k] === "number" ? (row[k] as number) : undefined);
    const famRaw = s("family") ?? "tmpl";
    const family: CatalogFamily = famRaw === "crse" || famRaw === "swep" ? famRaw : "tmpl";
    return build({
      slug,
      title: s("title") ?? s("name") ?? slug,
      family,
      domain: s("domain") ?? s("category") ?? "simulation",
      price: n("price") ?? (family === "swep" ? 12 : family === "crse" ? 9 : 7),
    });
  } catch {
    return null;
  }
}
