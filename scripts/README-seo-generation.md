# SEO content generation — `/simulate` phenomenon cluster

Build-time generator that turns PolySim's real topic registry into strong, topic-specific
`/simulate/[topic]` pages. Follows `SEO-CONTENT-PLAYBOOK.md` §5 (anti-thin) and §6 (real data,
owner credits, build time). See `../SEO-CLUSTERS.md` for the approved cluster plan.

## What it does

For each of the 60 unique simulatable topics in `src/lib/simulate.ts`, it feeds Claude the
topic's **real** registry data (name, domain, authoritative one-line summary, whether a live
studio exists) and writes a page's worth of content to `src/data/simContent.json`:
answer-first intro, governing relationship, three explanatory sections, and a real FAQ.

The `/simulate/[topic]` page renders that content and **flips from `noindex` to indexable**
automatically once a topic has content (`src/lib/simContent.ts` → `hasSimContent`). Topics
without generated content stay `noindex` so thin pages never dilute the domain (§5).

It never invents specific numbers, prices, benchmarks, or citations — it explains the standard,
textbook-level science of the named phenomenon.

## Prerequisites

- `ANTHROPIC_API_KEY` in the environment — this runs on the **owner's Anthropic credits** (§6).
  It is a build-time pipeline, not a free user-facing AI path, so it is exempt from the
  "free tools never call paid AI" house rule.

## Run

```bash
# Sample wave for spot-check (§9): generate 10 topics
ANTHROPIC_API_KEY=sk-ant-... npm run seo:sim -- --limit 10

# Preview what would run, no API calls, no key needed
npm run seo:sim -- --dry

# Full cluster (all 60), then review a sample before shipping
ANTHROPIC_API_KEY=sk-ant-... npm run seo:sim

# Specific topics / regenerate existing
ANTHROPIC_API_KEY=sk-ant-... npm run seo:sim -- --only projectile-motion,rc-circuit --force
```

Flags: `--limit N`, `--only a,b,c`, `--force`, `--dry`, `--concurrency N` (default 3),
`--model ID` (default `claude-sonnet-5-5`, or set `SEO_MODEL`).

Progress is written incrementally to `src/data/simContent.json`, so a crash keeps what finished.

## The §9 loop

1. Run a sample wave (`--limit 10`).
2. Spot-check `src/data/simContent.json` and the rendered pages (`/simulate/<slug>`) for accuracy
   and depth.
3. If good, generate the rest; commit `src/data/simContent.json`. The pages index themselves.
4. If a topic reads thin or wrong, `--only <slug> --force` to regenerate, or hand-edit the JSON.

Commit `src/data/simContent.json` to version the generated content; the pages are static (SSG).
