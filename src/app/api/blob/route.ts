import { NextResponse } from "next/server";
import {
  verifyDownloadToken,
  resolveBlobRef,
  getAuthedUserId,
  auditDownload,
  getAuthedUser,
  clientIp,
} from "@/lib/downloads";
import { watermarkHeaders, fallbackTextPreview } from "@/lib/watermark";
import { isBlockedBot } from "@/lib/botid";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Serve a gated catalog asset for a valid, unexpired, user-bound token. The permanent
// Blob URL is read server-side (with BLOB_READ_WRITE_TOKEN) and NEVER sent to the client.
// Preview variant is watermarked. (BUILD-SPEC §3.5 — the scrape fix.)
export async function GET(req: Request) {
  if (await isBlockedBot()) return NextResponse.json({ error: "Request blocked." }, { status: 403 });

  const token = new URL(req.url).searchParams.get("token") ?? "";
  const claims = verifyDownloadToken(token);
  if (!claims) {
    return NextResponse.json({ error: "Invalid or expired download link." }, { status: 403 });
  }

  // Re-bind to the signed-in user so a shared/copied token is useless to anyone else.
  const currentUserId = await getAuthedUserId();
  if (!currentUserId || currentUserId !== claims.userId) {
    return NextResponse.json({ error: "This link is not valid for your session." }, { status: 403 });
  }

  const ref = await resolveBlobRef(claims.productId);

  // --- Preview variant: watermarked, never the full asset ---
  if (claims.variant === "preview") {
    const headers = new Headers(watermarkHeaders(claims.userId, claims.productId));
    if (ref?.previewUrl) {
      try {
        const upstream = await fetch(ref.previewUrl, { cache: "no-store" });
        if (upstream.ok && upstream.body) {
          headers.set("Content-Type", upstream.headers.get("content-type") ?? "application/octet-stream");
          headers.set("Content-Disposition", `attachment; filename="${claims.productId}-preview"`);
          await logServed(req, claims);
          return new Response(upstream.body, { status: 200, headers });
        }
      } catch {
        /* fall through to generated preview */
      }
    }
    // No dedicated preview asset → generated watermarked text preview.
    headers.set("Content-Type", "text/plain; charset=utf-8");
    headers.set("Content-Disposition", `attachment; filename="${claims.productId}-preview.txt"`);
    await logServed(req, claims);
    return new Response(fallbackTextPreview(claims.productId, claims.userId), { status: 200, headers });
  }

  // --- Full variant: entitled users only (the token already proves entitlement) ---
  if (!ref || (!ref.url && !ref.pathname)) {
    return NextResponse.json({ error: "Asset unavailable." }, { status: 404 });
  }

  try {
    const source = await resolveSourceUrl(ref);
    if (!source) return NextResponse.json({ error: "Asset unavailable." }, { status: 404 });
    // The private Blob store returns 403 for its URL without auth, so stream it server-side
    // with the store token (BLOB_READ_WRITE_TOKEN never leaves the server). Public blobs ignore it.
    const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
    const upstream = await fetch(source, {
      cache: "no-store",
      headers: blobToken ? { Authorization: `Bearer ${blobToken}` } : undefined,
    });
    if (!upstream.ok || !upstream.body) {
      return NextResponse.json({ error: "Asset unavailable." }, { status: 502 });
    }
    const headers = new Headers({
      "Content-Type": ref.contentType ?? upstream.headers.get("content-type") ?? "application/zip",
      "Content-Disposition": `attachment; filename="${ref.filename ?? claims.productId + ".zip"}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
    });
    const len = upstream.headers.get("content-length");
    if (len) headers.set("Content-Length", len);
    await logServed(req, claims);
    return new Response(upstream.body, { status: 200, headers });
  } catch {
    return NextResponse.json({ error: "Asset unavailable." }, { status: 502 });
  }
}

// Resolve a fetchable source URL for the blob, reading private blobs server-side only.
async function resolveSourceUrl(ref: { url?: string; pathname?: string }): Promise<string | null> {
  const blobToken = process.env.BLOB_READ_WRITE_TOKEN;
  const target = ref.url ?? ref.pathname;
  if (!target) return null;
  try {
    const { head } = (await import("@vercel/blob")) as {
      head: (u: string, opts?: { token?: string }) => Promise<{ url: string; downloadUrl?: string }>;
    };
    const meta = await head(target, blobToken ? { token: blobToken } : undefined);
    // Prefer the canonical URL; the GET handler streams it with the store token. The private
    // store's downloadUrl also 403s without auth, so a bare fetch of either needs the header.
    return meta.url ?? meta.downloadUrl;
  } catch {
    // Public store or head() unavailable → fall back to the stored URL directly.
    return ref.url ?? null;
  }
}

async function logServed(req: Request, claims: { userId: string; productId: string; variant: "full" | "preview" }) {
  const u = await getAuthedUser();
  await auditDownload({
    userId: claims.userId,
    email: u?.email ?? null,
    productId: claims.productId,
    variant: claims.variant,
    ip: clientIp(req),
    userAgent: req.headers.get("user-agent"),
    stage: "served",
  });
}
