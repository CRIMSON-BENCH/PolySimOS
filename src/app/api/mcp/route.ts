// PolySim MCP server (BUILD-SPEC §3.9) — JSON-RPC 2.0 over Streamable HTTP, hosted at /api/mcp.
// API-key auth (the SAME keys + token wallet as the REST API) so it can be added as a Claude
// connector or used by any MCP client. Tools are in exact parity with /api/v1 — they call the same
// shared engine (@/lib/simApi) and catalog model, metered identically via @/lib/apiMeter. Minimal,
// dependency-free initialize / tools/list / tools/call.
import { NextResponse } from "next/server";
import { resolveApiKey, apiRateLimited } from "@/lib/apiAuth";
import { isBlockedBot } from "@/lib/botid";
import { InsufficientTokensError } from "@crimson-bench/core/wallet";
import { meterAndRun } from "@/lib/apiMeter";
import { SIM_OPS, runSimOp } from "@/lib/simApi";
import { searchCatalog, getCatalogItem, type CatalogFamily } from "@/lib/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const PROTOCOL_VERSION = "2025-06-18";
const SIM_COST = Number(process.env.SIM_API_COST ?? 5);
const CATALOG_COST = Number(process.env.CATALOG_API_COST ?? 1);
const FAMILIES: CatalogFamily[] = ["tmpl", "crse", "swep"];

const TOOLS = [
  {
    name: "simulate",
    description:
      "Run a PolySim simulation op and return the numeric result. Ops: expr (sample y=f(x) over [lo,hi]), step (2nd-order step response), bode (frequency response), fft (single-sided FFT magnitude), ode (RK4 integration of y'=f(y,t)). Metered against your token wallet.",
    inputSchema: {
      type: "object",
      properties: {
        op: { type: "string", enum: Object.keys(SIM_OPS), description: "Which simulation to run." },
        params: {
          type: "object",
          description:
            "Op parameters, e.g. {wn:3, zeta:0.3, tEnd:10} for step, {expr:'sin(x)*exp(-x/4)', lo:0, hi:12} for expr, {signal:[...], sampleRate:1000} for fft, {f:'-0.5*y', y0:1, tEnd:10} for ode.",
        },
      },
      required: ["op"],
    },
  },
  {
    name: "catalog_search",
    description:
      "Search the PolySim catalog (simulation templates, course problem sets, parameter-sweep study packs) by free text, domain (e.g. CFD/FEA/thermal/circuits), and family (tmpl/crse/swep). Returns compact hits. Metered against your token wallet.",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "Free-text query matched against title + domain." },
        domain: { type: "string", description: "Filter by domain, e.g. 'CFD'." },
        family: { type: "string", enum: FAMILIES, description: "tmpl (template), crse (course set), swep (sweep pack)." },
        limit: { type: "number", description: "Max results, 1–50 (default 20)." },
      },
    },
  },
  {
    name: "catalog_get",
    description:
      "Resolve one PolySim catalog item by slug — returns the full structure (who it's for, what's inside, outcomes, FAQ, price). Metered against your token wallet.",
    inputSchema: {
      type: "object",
      properties: { slug: { type: "string", description: "The catalog item slug." } },
      required: ["slug"],
    },
  },
];

type RpcReq = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> };

function result(id: RpcReq["id"], res: unknown) {
  return { jsonrpc: "2.0" as const, id: id ?? null, result: res };
}
function rpcError(id: RpcReq["id"], code: number, message: string) {
  return { jsonrpc: "2.0" as const, id: id ?? null, error: { code, message } };
}
function coerceFamily(v: unknown): CatalogFamily | undefined {
  return typeof v === "string" && (FAMILIES as string[]).includes(v) ? (v as CatalogFamily) : undefined;
}
function textResult(id: RpcReq["id"], payload: unknown) {
  return result(id, { content: [{ type: "text", text: JSON.stringify(payload, null, 2) }] });
}

async function callTool(id: RpcReq["id"], name: string, args: Record<string, unknown>, userId: string) {
  try {
    if (name === "simulate") {
      const op = String(args.op ?? "");
      if (!(op in SIM_OPS)) return rpcError(id, -32602, `Unknown op "${op}". Valid: ${Object.keys(SIM_OPS).join(", ")}.`);
      const params = (args.params as Record<string, unknown>) ?? {};
      const { data, tokensCharged } = await meterAndRun({ userId, cost: SIM_COST, feature: "sim-api", run: () => runSimOp(op, params) });
      return textResult(id, { ok: true, op, data, tokensCharged });
    }
    if (name === "catalog_search") {
      const { data, tokensCharged } = await meterAndRun({
        userId,
        cost: CATALOG_COST,
        feature: "catalog-api",
        run: () =>
          searchCatalog({
            q: typeof args.q === "string" ? args.q : undefined,
            domain: typeof args.domain === "string" ? args.domain : undefined,
            family: coerceFamily(args.family),
            limit: typeof args.limit === "number" ? args.limit : undefined,
          }),
      });
      return textResult(id, { ok: true, count: data.length, results: data, tokensCharged });
    }
    if (name === "catalog_get") {
      const slug = String(args.slug ?? "");
      if (!slug) return rpcError(id, -32602, "`slug` is required.");
      const { data, tokensCharged } = await meterAndRun({ userId, cost: CATALOG_COST, feature: "catalog-api", run: () => getCatalogItem(slug) });
      if (!data) return rpcError(id, -32004, `No catalog item for slug "${slug}".`);
      return textResult(id, { ok: true, item: data, tokensCharged });
    }
    return rpcError(id, -32601, `Unknown tool: ${name}`);
  } catch (err) {
    const msg = err instanceof InsufficientTokensError ? "insufficient_tokens" : err instanceof Error ? err.message : "tool_failed";
    return result(id, { content: [{ type: "text", text: msg }], isError: true });
  }
}

async function handle(req: RpcReq, userId: string) {
  switch (req.method) {
    case "initialize":
      return result(req.id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: "polysim", version: "1.0.0" },
      });
    case "tools/list":
      return result(req.id, { tools: TOOLS });
    case "tools/call": {
      const name = (req.params?.name as string) ?? "";
      const args = (req.params?.arguments as Record<string, unknown>) ?? {};
      return callTool(req.id, name, args, userId);
    }
    default:
      return rpcError(req.id, -32601, `Method not found: ${req.method}`);
  }
}

/** Discovery handshake for clients that GET the endpoint before opening the JSON-RPC stream. */
export function GET() {
  const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.polysimos.com";
  return NextResponse.json({
    name: "polysim",
    version: "1.0.0",
    protocolVersion: PROTOCOL_VERSION,
    transport: "streamable-http",
    tools: TOOLS.map((t) => t.name),
    auth: { type: "bearer", description: "A PolySim API key (sk_…), created at /developers/api. Send as 'Authorization: Bearer <key>'." },
    docs_url: `${SITE}/developers/api`,
  });
}

export async function POST(req: Request) {
  if (await isBlockedBot()) return NextResponse.json(rpcError(null, -32003, "Request blocked."), { status: 403 });
  const id = await resolveApiKey(req);
  if (!id) return NextResponse.json(rpcError(null, -32001, "Invalid or missing API key."), { status: 401 });
  if (apiRateLimited(id.userId)) {
    return NextResponse.json(rpcError(null, -32005, "rate_limited"), { status: 429 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(rpcError(null, -32700, "Parse error"), { status: 400 });
  }

  const reqs = Array.isArray(body) ? (body as RpcReq[]) : [body as RpcReq];
  // Notifications (no id, e.g. notifications/initialized) get no response body.
  const toAnswer = reqs.filter((r) => r && r.id !== undefined && r.id !== null);
  if (toAnswer.length === 0) return new Response(null, { status: 202 });

  const responses = await Promise.all(toAnswer.map((r) => handle(r, id.userId)));
  return NextResponse.json(Array.isArray(body) ? responses : responses[0]);
}
