// Public API: search the PolySim catalog (BUILD-SPEC §3.7/§3.9). Returns compact hits across the
// live 356K-item catalog + the seed set. GET reads query params (?q=&domain=&family=&limit=),
// POST reads the same shape as JSON. API-key auth, token-metered, rate-limited (60/min per key).
import { NextResponse } from "next/server";
import { resolveApiKey, apiRateLimited } from "@/lib/apiAuth";
import { isBlockedBot } from "@/lib/botid";
import { InsufficientTokensError } from "@crimson-bench/core/wallet";
import { meterAndRun } from "@/lib/apiMeter";
import { searchCatalog, type CatalogFamily, type CatalogSearchParams } from "@/lib/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COST = Number(process.env.CATALOG_API_COST ?? 1); // tokens per catalog query

const FAMILIES: CatalogFamily[] = ["tmpl", "crse", "swep"];

function coerceFamily(v: unknown): CatalogFamily | undefined {
  return typeof v === "string" && (FAMILIES as string[]).includes(v) ? (v as CatalogFamily) : undefined;
}

async function respond(userId: string, input: CatalogSearchParams) {
  try {
    const { data, tokensCharged } = await meterAndRun({
      userId,
      cost: COST,
      feature: "catalog-api",
      run: () => searchCatalog(input),
    });
    return NextResponse.json({ ok: true, count: data.length, results: data, tokensCharged });
  } catch (e) {
    if (e instanceof InsufficientTokensError) {
      return NextResponse.json(
        { error: "Insufficient tokens.", code: "insufficient_tokens", balance: e.balance, needed: e.needed, upsellUrl: "/pricing" },
        { status: 402 },
      );
    }
    return NextResponse.json({ error: (e as Error).message || "Catalog search failed." }, { status: 500 });
  }
}

async function gate(req: Request): Promise<{ userId: string } | NextResponse> {
  if (await isBlockedBot()) return NextResponse.json({ error: "Request blocked." }, { status: 403 });
  const id = await resolveApiKey(req);
  if (!id) return NextResponse.json({ error: "Missing or invalid API key.", code: "auth_required" }, { status: 401 });
  if (apiRateLimited(id.userId)) return NextResponse.json({ error: "Rate limit exceeded. Slow down.", code: "rate_limited" }, { status: 429 });
  return { userId: id.userId };
}

export async function GET(req: Request) {
  const g = await gate(req);
  if (g instanceof NextResponse) return g;
  const u = new URL(req.url);
  const limitRaw = u.searchParams.get("limit");
  return respond(g.userId, {
    q: u.searchParams.get("q") ?? undefined,
    domain: u.searchParams.get("domain") ?? undefined,
    family: coerceFamily(u.searchParams.get("family")),
    limit: limitRaw ? Number(limitRaw) : undefined,
  });
}

export async function POST(req: Request) {
  const g = await gate(req);
  if (g instanceof NextResponse) return g;
  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  return respond(g.userId, {
    q: typeof body.q === "string" ? body.q : undefined,
    domain: typeof body.domain === "string" ? body.domain : undefined,
    family: coerceFamily(body.family),
    limit: typeof body.limit === "number" ? body.limit : undefined,
  });
}
