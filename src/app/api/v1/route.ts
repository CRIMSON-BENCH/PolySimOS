// Public API index: GET /api/v1 — lists the available endpoints + how to authenticate, so the
// REST surface is self-describing for developers and agents that probe the base path. No auth,
// no compute (BUILD-SPEC §3.9).
import { NextResponse } from "next/server";

export const dynamic = "force-static";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.polysimos.com";

export function GET() {
  return NextResponse.json({
    name: "PolySim API",
    version: "1",
    auth: {
      type: "bearer",
      description: "A PolySim API key (sk_…), created at /developers/api. Send as 'Authorization: Bearer <key>' or 'x-api-key'.",
    },
    docs_url: `${SITE}/developers/api`,
    openapi: `${SITE}/api/v1/openapi.json`,
    mcp: `${SITE}/api/mcp`,
    endpoints: [
      { method: "GET|POST", path: "/api/v1/simulate", summary: "Run a simulation op (expr/step/bode/fft/ode). GET lists the ops; POST runs one." },
      { method: "GET|POST", path: "/api/v1/catalog", summary: "Search the simulation catalog (templates · course problem sets · parameter-sweep packs)." },
      { method: "GET", path: "/api/v1/catalog/{slug}", summary: "Resolve one catalog item by slug (full §3.7 structure)." },
    ],
    notes:
      "All compute/catalog endpoints require an API key, are token-metered against the key owner's wallet (402 when unfunded), and are rate-limited to 60 req/min per key.",
  });
}
