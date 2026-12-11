import { NextResponse } from "next/server";
import { getAuthedUser, getUserGrants } from "@/lib/downloads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic"; // per-user, never cache

// Returns the signed-in user's account-level grant keys, derived from the SHARED operational
// tables (schema v2, app_id-scoped): `purchases` (one-time; product_id IS the grant key) and
// `entitlements` (plan state → `plan:{plan}`). This is what makes Pro / ownership follow a user
// across devices. Fully env-gated: with Supabase or Clerk unconfigured it returns an empty list
// and the app falls back to per-device unlocks. Keyed on the Clerk user id. See supabase/README.md.
export async function GET(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const configured = !!(url && key);
  const appId = process.env.NEXT_PUBLIC_APP_ID || "poly";

  // `?check=1` is a setup diagnostic: it reports whether the Supabase env vars are present and
  // whether the shared `entitlements` table is reachable, so the wiring can be confirmed without
  // making a purchase. It exposes no keys, no schema, and no rows.
  if (new URL(req.url).searchParams.get("check") === "1") {
    if (!configured) return NextResponse.json({ configured: false, table: "not-checked" });
    // Hit PostgREST directly: the raw HTTP status is unambiguous where the client library can
    // swallow the cause (401 = bad key, 404 = table missing, 200 = fine).
    const raw = key!;
    const k = raw.trim().replace(/^["']|["']$/g, ""); // tolerate stray quotes/whitespace from copy-paste
    const shape = {
      len: raw.length,
      hadWhitespace: raw !== raw.trim(),
      hadQuotes: /^["']|["']$/.test(raw.trim()),
      kind: k.startsWith("sb_secret_") ? "secret" : k.startsWith("sb_publishable_") ? "PUBLISHABLE (wrong key — need the secret one)" : k.startsWith("eyJ") ? "legacy-jwt" : "unrecognized",
      urlLooksRight: /^https:\/\/[a-z0-9]+\.supabase\.co\/?$/.test((url ?? "").trim()),
    };
    try {
      const res = await fetch(`${(url ?? "").trim().replace(/\/$/, "")}/rest/v1/entitlements?select=user_id&app_id=eq.${appId}&limit=1`, {
        headers: { apikey: k, Authorization: `Bearer ${k}` },
      });
      const body = (await res.text()).slice(0, 300);
      return NextResponse.json({
        configured: true,
        table: res.ok ? "ok" : "unreachable",
        httpStatus: res.status,
        ...(res.ok ? {} : { reason: body }),
        ...shape,
      });
    } catch (e) {
      return NextResponse.json({ configured: true, table: "unreachable", reason: (e as Error).message, ...shape });
    }
  }

  if (!configured) return NextResponse.json({ keys: [], configured });

  // Resolve the current Clerk user and read their grants from the shared tables (single source
  // of truth: the same gate the signed-URL download endpoint uses).
  const user = await getAuthedUser();
  if (!user) return NextResponse.json({ keys: [], configured });
  const keys = Array.from(await getUserGrants(user.userId));
  return NextResponse.json({ keys, configured });
}
