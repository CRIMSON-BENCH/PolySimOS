# PolySim OS — SEO keyword / topic clusters (for owner approval)

Per `SEO-CONTENT-PLAYBOOK.md` §9: this is the cluster + pillar proposal. **Nothing is generated until you approve the clusters below.** The goal is a strong, rankable set first (playbook §5: "rather index 5,000 strong pages than 50,000 thin"), scaled over time. Every page maps to a real query and clears the §5 anti-thin gate because PolySim backs each one with a **real working simulation** — the unique data point no sibling page has.

## The wedge (where PolySim wins)
Incumbents are split and weak online: MATLAB is a costly desktop install, COMSOL/ANSYS are enterprise, Desmos is graphing-only, SimScale is CFD-only. The open intents are **"run this specific simulation in a browser, now, free"** and **"the online alternative to [expensive tool]"**. We own the long tail of specific simulations because we already have 390+ real solvers to attach to them.

## Pillars (hubs, 1,500+ words, link to every child)
| Pillar | Target intent | Notes |
|---|---|---|
| Online simulation (mothership) | "online simulation", "simulation software online" | Links to every domain + tool |
| Per-domain hubs (×~20) | "[domain] simulation online" | CFD, FEA, thermal, EM, acoustics, optics, quantum, molecular dynamics, circuits, control systems, chemical kinetics, FSI, astrodynamics, epidemiology, Monte-Carlo finance, agent-based/traffic, robotics/kinematics, signal processing, statistics/ML |
| MATLAB alternative | "MATLAB alternative online", "free MATLAB alternative" | High commercial intent |
| Scientific plotting online | "online graphing calculator", "plot a function online", "3D surface plot online" | Feeds the WebGPU viz engine + `/plot` |
| Inverse / optimal design | "inverse design online", "optimize [X] design" | The flagship wedge (`/design`) |

## Programmatic long-tail families (the volume)
Each family is one **archetype**; each page has a real sim or honest comparison as its unique substance.

| Cluster | Query pattern | Archetype | Unique data point | Proposed strong-set count |
|---|---|---|---|---|
| **Phenomenon simulators** | "simulate [phenomenon] online", "[phenomenon] simulation in browser" | Tool (free interactive) + token-AI upsell | The live sim + its parameters/results | ~300 (one per existing solver) |
| **Sim-type × field** | "[CFD/FEA/thermal/…] for [aerospace/mechanical/biomed/…]" | Category hub | A field-specific example sim + specs | ~200 (curated matrix) |
| **Course / textbook** | "[course] simulations", "[textbook] problem sets" | Category + catalog problem sets | A runnable config + worked solution | ~150 courses |
| **MATLAB function alternatives** | "[fft/ode45/fminsearch/…] online", "MATLAB [function] alternative" | Tool | A live equivalent (we have the engine) | ~120 functions |
| **Comparisons** | "[COMSOL/ANSYS/MATLAB/SimScale/Desmos] alternative", "MATLAB vs [X]" | Comparison | Honest, specific feature/price table | ~15 |
| **Glossary / terms** | "[term] definition", "what is [method]" | Glossary (DefinedTerm) | Real definition + a runnable example | ~300 |
| **How-to guides** | "how to simulate [X]", "how to solve [equation] numerically" | HowTo | Numbered real steps + a live demo | ~150 |

**Strong set ≈ 1,250 pages** to index first. The 356K catalog (templates/problem sets/sweeps) and field×course long-tail scale **under** these approved clusters once each wave passes §5.

## Recommended priority (generate first → last)
1. **Phenomenon simulators** — highest intent, lowest competition, and every page is backed by a solver we already have (instant §5 pass). Start here.
2. **MATLAB function alternatives** — high intent, incumbents weak online.
3. **Comparisons** — high commercial intent; "MATLAB/COMSOL alternative" converts.
4. **Course / textbook** — ties to the catalog problem sets (revenue).
5. **Glossary + How-to** — supporting authority + internal links.
6. Field×course and the 356K catalog long-tail — last, in waves.

## How each clears the §5 gate
- Real interactive sim or honest comparison on the page (the unique data point).
- Answer-first intro (wins snippets + AI citations), FAQ + JSON-LD, internal links up/across/down.
- `noindex` any page whose sim/data isn't ready yet; flesh out before indexing.
- Content generated with `@crimson-bench/core/ai` fed the **real** solver parameters/specs — never invented (playbook §6).

## Decisions I need from you
1. Which **pillars** to go deep on first (all 20 domains, or a focused 6–8?).
2. Which **competitors** to target in Comparisons (confirm: MATLAB, COMSOL, ANSYS, SimScale, Desmos — add/remove?).
3. Approve the **priority order** above (or re-rank).
4. Approve the **page-type counts** for wave 1 (phenomenon simulators ~300) so I can map the existing solvers → pages and bring you a sample for spot-check before indexing.
