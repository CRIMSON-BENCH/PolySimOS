#!/usr/bin/env node
/**
 * Build-time SEO content generator for the /simulate phenomenon cluster.
 * SEO-CONTENT-PLAYBOOK §5 (anti-thin) + §6 (real data, owner credits, build time).
 *
 * For each simulatable topic it feeds Claude the topic's REAL registry data
 * (name, domain, one-line summary, whether a live studio exists) and asks for a
 * strong, topic-specific page: an answer-first intro, the governing relationship,
 * a few explanatory sections, and a real FAQ. The result is written to
 * src/data/simContent.json, keyed by topic slug. The /simulate/[topic] page
 * renders that content and flips from noindex to indexable once it exists (§5).
 *
 * This runs on the OWNER'S Anthropic credits at build time — it is NOT a free,
 * user-facing AI path, so it is exempt from the "free tools never call paid AI"
 * house rule. It never invents specific numbers or empirical claims; it explains
 * the standard, well-established physics/math of the named phenomenon.
 *
 * Usage:
 *   ANTHROPIC_API_KEY=... node --experimental-strip-types --import ./scripts/register-ts.mjs \
 *     scripts/generate-sim-content.mjs [--limit N] [--only a,b,c] [--force] [--dry] [--concurrency N]
 *
 * Flags:
 *   --limit N        Generate at most N topics this run (a sample wave for §9 spot-check).
 *   --only a,b,c     Only these topic slugs.
 *   --force          Regenerate topics that already have content.
 *   --dry            Call nothing; print what would be generated.
 *   --concurrency N  Parallel requests (default 3).
 *   --model ID       Override SEO_MODEL (default claude-sonnet-5-5).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve as resolvePath } from "node:path";
import { SIM_TOPICS } from "../src/lib/simulate.ts";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolvePath(__dirname, "..");
const STORE_PATH = resolvePath(ROOT, "src/data/simContent.json");

function parseArgs(argv) {
  const out = { limit: Infinity, only: null, force: false, dry: false, concurrency: 3, model: process.env.SEO_MODEL || "claude-sonnet-5-5" };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--force") out.force = true;
    else if (a === "--dry") out.dry = true;
    else if (a === "--limit") out.limit = parseInt(argv[++i], 10);
    else if (a === "--concurrency") out.concurrency = parseInt(argv[++i], 10);
    else if (a === "--model") out.model = argv[++i];
    else if (a === "--only") out.only = argv[++i].split(",").map((s) => s.trim()).filter(Boolean);
  }
  return out;
}

function readStore() {
  try {
    return JSON.parse(readFileSync(STORE_PATH, "utf8"));
  } catch {
    return {};
  }
}

function writeStore(store) {
  // Deterministic key order keeps diffs small and reviewable.
  const ordered = {};
  for (const k of Object.keys(store).sort()) ordered[k] = store[k];
  writeFileSync(STORE_PATH, JSON.stringify(ordered, null, 2) + "\n");
}

function buildPrompt(t) {
  return `You are writing the on-page content for a single page of PolySim OS, a browser-based scientific simulation platform ("online MATLAB"). This page targets the search intent "simulate ${t.name.toLowerCase()} online".

REAL DATA FOR THIS PAGE (use only this plus standard, textbook-level science — never invent specific numbers, dates, prices, benchmarks, citations, or empirical claims):
- Phenomenon: ${t.name}
- Domain: ${t.domainName}
- One-line summary (authoritative): ${t.summary}
- A live interactive simulator ${t.studio ? "EXISTS" : "does not yet exist"} for this phenomenon in PolySim.

Write strong, specific, genuinely useful content — the opposite of a thin templated page. Lead with the answer. Be concrete about the actual physics/math of ${t.name.toLowerCase()}. Do NOT pad, do NOT repeat the summary verbatim, do NOT make marketing claims or cite studies.

Return ONLY a JSON object (no markdown fence, no prose around it) with exactly this shape:
{
  "intro": "2-3 sentence answer-first paragraph that directly explains what simulating ${t.name.toLowerCase()} means and what PolySim does, suitable as a featured snippet.",
  "governing": "The governing equation(s) or core relationship in words or TeX (one line). Omit this field only if the phenomenon genuinely has no single governing relation.",
  "sections": [
    { "heading": "What ${t.name} models", "body": "1 substantive paragraph." },
    { "heading": "How the simulation works", "body": "1 substantive paragraph on the numerical method / parameters a user sets." },
    { "heading": "What you can explore", "body": "1 paragraph on the behaviours, edge cases, or sweeps worth trying." }
  ],
  "faq": [
    { "q": "A real question a student or engineer would ask about simulating ${t.name.toLowerCase()}", "a": "A specific, correct answer." },
    { "q": "Another real question", "a": "A specific, correct answer." },
    { "q": "A third real question", "a": "A specific, correct answer." }
  ]
}`;
}

function extractJson(text) {
  let s = text.trim();
  // Strip a ```json ... ``` fence if present.
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();
  // Fall back to the first {...} block.
  if (!s.startsWith("{")) {
    const i = s.indexOf("{");
    const j = s.lastIndexOf("}");
    if (i >= 0 && j > i) s = s.slice(i, j + 1);
  }
  return JSON.parse(s);
}

function validate(c) {
  if (!c || typeof c.intro !== "string" || !c.intro.trim()) throw new Error("missing intro");
  if (!Array.isArray(c.sections) || c.sections.length === 0) throw new Error("missing sections");
  for (const s of c.sections) if (!s || !s.heading || !s.body) throw new Error("bad section");
  if (!Array.isArray(c.faq) || c.faq.length === 0) throw new Error("missing faq");
  for (const f of c.faq) if (!f || !f.q || !f.a) throw new Error("bad faq");
  const out = {
    intro: c.intro.trim(),
    sections: c.sections.map((s) => ({ heading: String(s.heading).trim(), body: String(s.body).trim() })),
    faq: c.faq.map((f) => ({ q: String(f.q).trim(), a: String(f.a).trim() })),
    updatedAt: new Date().toISOString().slice(0, 10),
  };
  if (c.governing && String(c.governing).trim()) out.governing = String(c.governing).trim();
  return out;
}

async function callClaude(client, model, t, usage) {
  const maxRetries = 4;
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await client.messages.create({
        model,
        // Headroom so richer topics' full JSON (intro + several sections + FAQ +
        // governing) is never truncated mid-string; billed on actual output, not the cap.
        max_tokens: 4096,
        messages: [{ role: "user", content: buildPrompt(t) }],
      });
      if (res.usage) {
        usage.input += res.usage.input_tokens || 0;
        usage.output += res.usage.output_tokens || 0;
        usage.calls += 1;
      }
      const text = res.content.map((b) => (b.type === "text" ? b.text : "")).join("");
      return validate(extractJson(text));
    } catch (err) {
      const status = err?.status || err?.response?.status;
      const retryable = status === 429 || (status >= 500 && status < 600) || err?.name === "SyntaxError";
      if (!retryable || attempt >= maxRetries) throw err;
      const waitMs = Math.min(30000, 1000 * 2 ** attempt);
      await new Promise((r) => setTimeout(r, waitMs));
    }
  }
}

// Approx list prices (USD per 1M tokens) for a rough spend estimate; actual billing may differ.
const PRICES = {
  "claude-sonnet-5-5": { in: 3, out: 15 },
  "claude-opus-4-8": { in: 15, out: 75 },
  "claude-haiku-5-5": { in: 1, out: 5 },
};

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const store = readStore();

  let topics = SIM_TOPICS.slice();
  if (args.only) topics = topics.filter((t) => args.only.includes(t.slug));
  if (!args.force) topics = topics.filter((t) => !store[t.slug]?.intro);
  if (Number.isFinite(args.limit)) topics = topics.slice(0, args.limit);

  console.log(`[sim-content] ${SIM_TOPICS.length} topics total; ${topics.length} to generate (model=${args.model}, dry=${args.dry}).`);
  if (topics.length === 0) return;

  if (args.dry) {
    for (const t of topics) console.log(`  would generate: ${t.slug}  (${t.name} · ${t.domainName})`);
    return;
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("\n[sim-content] ANTHROPIC_API_KEY is not set. This generator runs on the owner's Anthropic credits (playbook §6).\nSet ANTHROPIC_API_KEY and re-run. Nothing was written.");
    process.exit(1);
  }

  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const client = new Anthropic();

  let done = 0;
  let failed = 0;
  const usage = { input: 0, output: 0, calls: 0 };
  const queue = topics.slice();
  async function worker() {
    for (;;) {
      const t = queue.shift();
      if (!t) return;
      try {
        const content = await callClaude(client, args.model, t, usage);
        store[t.slug] = content;
        writeStore(store); // incremental: progress survives a crash
        done++;
        console.log(`  ✓ ${t.slug} (${done}/${topics.length})`);
      } catch (err) {
        failed++;
        console.error(`  ✗ ${t.slug}: ${err?.message || err}`);
      }
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, args.concurrency) }, worker));

  const totalTok = usage.input + usage.output;
  console.log(`\n[sim-content] done: ${done} generated, ${failed} failed. Store: ${STORE_PATH}`);
  console.log(`[sim-content] token spend: ${usage.input} in + ${usage.output} out = ${totalTok} tokens across ${usage.calls} API responses.`);
  const price = PRICES[args.model];
  if (price) {
    const cost = (usage.input / 1e6) * price.in + (usage.output / 1e6) * price.out;
    console.log(`[sim-content] estimated cost ≈ $${cost.toFixed(4)} (approx list price for ${args.model}; actual billing may differ).`);
  }
  console.log("[sim-content] Spot-check a sample (playbook §9) before considering the cluster live.");
  if (failed) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
