import { NextResponse } from "next/server";
import {
  getAuthedUser,
  getUserGrants,
  entitlementFor,
  resolveBlobRef,
  downloadRateLimited,
  auditDownload,
  signDownloadToken,
  clientIp,
  SIGNED_URL_TTL_SECONDS,
} from "@/lib/downloads";
import { isCatalogConfigured } from "@/lib/catalogEnv";
import { isBlockedBot } from "@/lib/botid";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Issue a short-lived (60s) signed download link for a paid catalog asset.
// Anonymous → 401. Entitled → full. Signed-in but unentitled → a watermarked preview
// link + an upsell. Never returns the asset's permanent Blob URL (BUILD-SPEC §3.5).
export async function POST(req: Request) {
  if (await isBlockedBot()) return NextResponse.json({ error: "Request blocked." }, { status: 403 });

  if (!process.env.DOWNLOAD_SIGNING_SECRET) {
    return NextResponse.json(
      { error: "Downloads are not configured yet.", code: "unavailable" },
      { status: 503 },
    );
  }

  let productId = "";
  try {
    const body = (await req.json()) as { productId?: string };
    productId = String(body.productId ?? "").trim();
  } catch {
    const u = new URL(req.url);
    productId = (u.searchParams.get("productId") ?? "").trim();
  }
  if (!productId) return NextResponse.json({ error: "Missing productId." }, { status: 400 });

  // 1) Auth — paid assets are NEVER anonymous.
  const user = await getAuthedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Sign in to download.", code: "auth_required" },
      { status: 401 },
    );
  }

  // 2) Rate limit (per-user + per-app ceiling).
  const gate = downloadRateLimited(user.userId);
  if (gate.blocked) return NextResponse.json({ error: gate.reason, code: "rate_limited" }, { status: 429 });

  // 3) Server-side entitlement (shared Supabase, keyed to the Clerk user id).
  const grants = await getUserGrants(user.userId);
  const decision = entitlementFor(productId, grants, { signedIn: true }); // "full" | "preview" | "none"
  const variant = decision === "full" ? "full" : "preview";

  // 4) Confirm the catalog has this asset (when the catalog project is configured).
  const ref = await resolveBlobRef(productId);
  if (ref === null && isCatalogConfigured()) {
    return NextResponse.json({ error: "Asset not found.", code: "not_found" }, { status: 404 });
  }

  // 5) Mint the 60s signed token + audit the issue.
  const signed = signDownloadToken({ userId: user.userId, productId, variant });
  if (!signed) {
    return NextResponse.json({ error: "Downloads are not configured yet.", code: "unavailable" }, { status: 503 });
  }
  await auditDownload({
    userId: user.userId,
    email: user.email,
    productId,
    variant,
    ip: clientIp(req),
    userAgent: req.headers.get("user-agent"),
    stage: "issued",
  });

  return NextResponse.json({
    ok: true,
    variant,
    url: `/api/blob?token=${encodeURIComponent(signed.token)}`,
    expiresAt: new Date(signed.exp * 1000).toISOString(),
    ttlSeconds: SIGNED_URL_TTL_SECONDS,
    ...(variant === "preview"
      ? { upsell: { reason: "This is a watermarked preview. Buy this asset or start a plan for the full download.", url: "/pricing" } }
      : {}),
  });
}
