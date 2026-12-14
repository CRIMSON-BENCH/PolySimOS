// Public API: GET /api/v1/catalog/{slug} — resolve one catalog item (full §3.7 structure: who-
// it's-for, what's-inside, outcomes, FAQ) from the live catalog or a seed. API-key auth, token-
// metered, rate-limited (60/min per key). 404 when the slug resolves to nothing.
import { NextResponse } from "next/server";
import { resolveApiKey, apiRateLimited } from "@/lib/apiAuth";
import { isBlockedBot } from "@/lib/botid";
import { InsufficientTokensError } from "@crimson-bench/core/wallet";
import { meterAndRun } from "@/lib/apiMeter";
import { getCatalogItem } from "@/lib/catalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COST = Number(process.env.CATALOG_API_COST ?? 1); // tokens per catalog lookup

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (await isBlockedBot()) return NextResponse.json({ error: "Request blocked." }, { status: 403 });
  const id = await resolveApiKey(req);
  if (!id) return NextResponse.json({ error: "Missing or invalid API key.", code: "auth_required" }, { status: 401 });
  if (apiRateLimited(id.userId)) return NextResponse.json({ error: "Rate limit exceeded. Slow down.", code: "rate_limited" }, { status: 429 });

  const { slug } = await params;
  try {
    const { data, tokensCharged } = await meterAndRun({
      userId: id.userId,
      cost: COST,
      feature: "catalog-api",
      run: () => getCatalogItem(slug),
    });
    if (!data) return NextResponse.json({ error: "Not found.", code: "not_found", slug }, { status: 404 });
    return NextResponse.json({ ok: true, item: data, tokensCharged });
  } catch (e) {
    if (e instanceof InsufficientTokensError) {
      return NextResponse.json(
        { error: "Insufficient tokens.", code: "insufficient_tokens", balance: e.balance, needed: e.needed, upsellUrl: "/pricing" },
        { status: 402 },
      );
    }
    return NextResponse.json({ error: (e as Error).message || "Lookup failed." }, { status: 500 });
  }
}
