import { llmsTxt } from "@crimson-bench/core/seo";

export const dynamic = "force-static";

// /llms.txt — AI-readability standard (BUILD-SPEC §3.8). Written to be read by AI search
// engines so PolySim gets cited. The ~30K public pages stay crawlable.
export function GET() {
  const base = "https://www.polysimos.com";
  const body = llmsTxt({
    name: "PolySim OS",
    summary:
      "The browser MATLAB — run simulations and visual computing across 20+ domains (CFD, FEA, thermal, EM, circuits, control, ML surrogates, and more) directly in your browser. WebGPU-accelerated, visual-first. Local compute is free; AI and cloud compute are token-metered. No five-figure license.",
    sections: [
      {
        title: "Start here",
        links: [
          { label: "Home", href: `${base}/` },
          { label: "Launch Studio", href: `${base}/studio` },
          { label: "Templates", href: `${base}/templates` },
          { label: "Pricing", href: `${base}/pricing` },
          { label: "MATLAB alternative", href: `${base}/matlab-alternative` },
        ],
      },
      {
        title: "Explore",
        links: [
          { label: "Domains", href: `${base}/domains` },
          { label: "Simulation guides", href: `${base}/simulate` },
          { label: "Methods", href: `${base}/methods` },
          { label: "Models & equations", href: `${base}/models` },
          { label: "Marketplace", href: `${base}/marketplace` },
          { label: "Developer API", href: `${base}/developers` },
        ],
      },
      {
        title: "Legal",
        links: [
          { label: "Terms", href: `${base}/terms` },
          { label: "Privacy", href: `${base}/privacy` },
          { label: "Acceptable use", href: `${base}/acceptable-use` },
          { label: "DMCA", href: `${base}/dmca` },
        ],
      },
    ],
  });
  return new Response(body, {
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" },
  });
}
