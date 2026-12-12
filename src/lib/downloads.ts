// IP protection for paid downloadable assets (BUILD-SPEC §3.5 / §6.3) — the fix for
// the PolySim scrape scare. A paid asset is NEVER served to an anonymous user and its
// permanent Blob URL is NEVER exposed to the client. Flow:
//
//   POST /api/download  → auth (Clerk) + server-side entitlement check + rate limit +
//                         audit log → mint a short-lived (60s) HMAC-signed token →
//                         return { url: "/api/blob?token=...", expiresAt }
//   GET  /api/blob?token=… → verify HMAC + expiry + user → stream the PRIVATE blob
//                         server-side (the real Blob URL is read with BLOB_READ_WRITE_TOKEN
//                         and never leaves the server). Preview variant is watermarked.
//
// Entitlement model (owner-confirmed): per-product purchase OR any active plan tier
// unlocks the full asset; a signed-in FREE user may fetch a watermarked PREVIEW only.
//
// The ~30K public SEO/description pages stay crawlable — only the downloadable asset
// bytes are gated here.

import crypto from "node:crypto";
import { getAuthedUserId, getCurrentUser } from "@crimson-bench/core/auth";
import { catalogSupabaseEnv } from "./catalogEnv";

// Re-exported so API routes resolve the signed-in user id through this lib.
export { getAuthedUserId };

export const APP_ID = process.env.NEXT_PUBLIC_APP_ID || "poly";
export const SIGNED_URL_TTL_SECONDS = 60; // owner-confirmed 60s short-lived URLs

export type DownloadVariant = "full" | "preview";

// ---------------------------------------------------------------------------
// Signed tokens — our own HMAC, 60s TTL, bound to the user + product + variant.
// This is the "short-lived signed URL": the client gets a 60s token, not a Blob URL.
// ---------------------------------------------------------------------------

function signingSecret(): string | null {
  return process.env.DOWNLOAD_SIGNING_SECRET || null;
}

function b64url(buf: Buffer): string {
  return buf.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export interface SignedTokenClaims {
  userId: string;
  productId: string;
  variant: DownloadVariant;
  exp: number; // unix seconds
}

/** Mint a 60s signed download token. Returns null if DOWNLOAD_SIGNING_SECRET is unset. */
export function signDownloadToken(claims: Omit<SignedTokenClaims, "exp">, ttl = SIGNED_URL_TTL_SECONDS): { token: string; exp: number } | null {
  const secret = signingSecret();
  if (!secret) return null;
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const payload = `${claims.userId}.${claims.productId}.${claims.variant}.${exp}`;
  const sig = b64url(crypto.createHmac("sha256", secret).update(payload).digest());
  const token = b64url(Buffer.from(`${payload}.${sig}`, "utf8"));
  return { token, exp };
}

/** Verify a signed token. Returns the claims if valid + unexpired, else null. */
export function verifyDownloadToken(token: string): SignedTokenClaims | null {
  const secret = signingSecret();
  if (!secret) return null;
  let decoded: string;
  try {
    decoded = Buffer.from(token.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
  } catch {
    return null;
  }
  const parts = decoded.split(".");
  if (parts.length !== 5) return null;
  const [userId, productId, variant, expStr, sig] = parts;
  const payload = `${userId}.${productId}.${variant}.${expStr}`;
  const expected = b64url(crypto.createHmac("sha256", secret).update(payload).digest());
  // constant-time compare
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return null;
  if (variant !== "full" && variant !== "preview") return null;
  return { userId, productId, variant, exp };
}

// ---------------------------------------------------------------------------
// Entitlements — read the SHARED Supabase tables (schema v2, app_id-scoped),
// keyed to the signed-in Clerk user id. One-time ownership lives in `purchases`
// (product_id IS the grant key); subscription/plan state lives in `entitlements`
// PK(user_id, app_id). Never trust client/localStorage state for a paid download.
// ---------------------------------------------------------------------------

function supabaseEnv(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim().replace(/^["']|["']$/g, "");
  if (!url || !key) return null;
  return { url, key };
}

export interface AuthedUser {
  userId: string;
  email: string | null;
}

/** The signed-in Clerk user id + primary email, or null if anonymous. */
export async function getAuthedUser(): Promise<AuthedUser | null> {
  const userId = await getAuthedUserId();
  if (!userId) return null;
  let email: string | null = null;
  try {
    const u = await getCurrentUser();
    email = u?.primaryEmailAddress?.emailAddress ?? u?.emailAddresses?.[0]?.emailAddress ?? null;
  } catch {
    /* no request context */
  }
  return { userId, email };
}

/**
 * Active grant keys for a signed-in Clerk user (shared schema v2):
 *  - one-time purchases → `purchases.product_id` (already a grant key: product:/solver:/multi:)
 *  - an active plan      → `plan:{plan}` derived from the `entitlements` row (pro + not expired)
 * Both tables are app_id-scoped in the shared project. Empty if unconfigured/anonymous.
 */
export async function getUserGrants(userId: string | null): Promise<Set<string>> {
  const env = supabaseEnv();
  const grants = new Set<string>();
  if (!env || !userId) return grants;
  const headers = { apikey: env.key, Authorization: `Bearer ${env.key}` };
  const uid = encodeURIComponent(userId);
  try {
    // Owned one-time products (purchases.product_id is the grant key).
    const pres = await fetch(
      `${env.url}/rest/v1/purchases?select=product_id&app_id=eq.${APP_ID}&user_id=eq.${uid}`,
      { headers, cache: "no-store" },
    );
    if (pres.ok) {
      for (const r of (await pres.json()) as { product_id: string }[]) {
        if (r.product_id) grants.add(r.product_id);
      }
    }
    // Active subscription plan (entitlements is PK(user_id, app_id) in schema v2).
    const eres = await fetch(
      `${env.url}/rest/v1/entitlements?select=pro,plan,current_period_end&app_id=eq.${APP_ID}&user_id=eq.${uid}&limit=1`,
      { headers, cache: "no-store" },
    );
    if (eres.ok) {
      const row = ((await eres.json()) as { pro?: boolean; plan?: string | null; current_period_end?: string | null }[])[0];
      const notExpired = !row?.current_period_end || new Date(row.current_period_end).getTime() > Date.now();
      if (row?.pro && notExpired) grants.add(`plan:${row.plan ?? "pro"}`);
    }
  } catch {
    /* best-effort — use whatever we gathered */
  }
  return grants;
}

/** True if the user has an active paid plan (Student/Pro/Team/Lab/Enterprise). */
export function hasActivePlan(grants: Set<string>): boolean {
  for (const k of grants) if (k.startsWith("plan:")) return true;
  return false;
}

/**
 * Entitlement decision for a catalog product. Owner model:
 *  - per-product purchase (`product:{id}`) OR any active plan → "full" access;
 *  - signed-in but unentitled → "preview" (watermarked) only;
 *  - anonymous → "none".
 */
export function entitlementFor(
  productId: string,
  grants: Set<string>,
  opts: { signedIn: boolean },
): DownloadVariant | "none" {
  if (grants.has(`product:${productId}`) || hasActivePlan(grants)) return "full";
  if (opts.signedIn) return "preview";
  return "none";
}

// ---------------------------------------------------------------------------
// Blob resolution — map a product id/slug to its stored Blob reference. The 356K
// catalog ZIPs already live in Vercel Blob + a Supabase `product_files` table.
// Column names are resolved defensively (candidates below) so this works against
// the live table; override the table/key via env if they differ.
// ---------------------------------------------------------------------------

const FILES_TABLE = process.env.PRODUCT_FILES_TABLE || "product_files";
const FILES_KEY = process.env.PRODUCT_FILES_KEY_COLUMN || "slug";

export interface BlobRef {
  /** Permanent Blob URL (server-only). */
  url?: string;
  /** Blob pathname (server-only), if the table stores a path rather than a full URL. */
  pathname?: string;
  /** A separate watermarked preview/sample asset, if the catalog has one. */
  previewUrl?: string;
  filename?: string;
  contentType?: string;
}

function pickBlobRef(row: Record<string, unknown>): BlobRef {
  const s = (k: string) => (typeof row[k] === "string" ? (row[k] as string) : undefined);
  return {
    url: s("blob_url") ?? s("download_url") ?? s("url") ?? s("file_url"),
    pathname: s("pathname") ?? s("blob_path") ?? s("path") ?? s("key"),
    previewUrl: s("preview_url") ?? s("sample_url") ?? s("preview"),
    filename: s("filename") ?? s("file_name") ?? s("name"),
    contentType: s("content_type") ?? s("mime") ?? s("mime_type"),
  };
}

/** Resolve a product id/slug to its Blob reference via the catalog project's `product_files`. */
export async function resolveBlobRef(productId: string): Promise<BlobRef | null> {
  const env = catalogSupabaseEnv(); // dedicated catalog project (CATALOG_*), shared fallback
  if (!env) return null;
  try {
    const res = await fetch(
      `${env.url}/rest/v1/${encodeURIComponent(FILES_TABLE)}?select=*&${encodeURIComponent(FILES_KEY)}=eq.${encodeURIComponent(productId)}&limit=1`,
      { headers: { apikey: env.key, Authorization: `Bearer ${env.key}` }, cache: "no-store" },
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Record<string, unknown>[];
    if (!rows.length) return null;
    return pickBlobRef(rows[0]);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Rate limiting — best-effort in-memory per-user sliding window + per-app daily
// ceiling (per serverless instance). Back with Vercel KV/Upstash for hard limits;
// Vercel Firewall + BotID (wired on these routes) is the first line of defence.
// ---------------------------------------------------------------------------

const PER_HOUR = Number(process.env.DOWNLOAD_RATE_PER_HOUR ?? 20);
const APP_DAILY_CAP = Number(process.env.DOWNLOAD_APP_DAILY_CAP ?? 20000);
const userHits = new Map<string, number[]>();
let capDay = "";
let capCount = 0;

export function downloadRateLimited(userId: string): { blocked: boolean; reason?: string } {
  const today = new Date().toISOString().slice(0, 10);
  if (today !== capDay) { capDay = today; capCount = 0; }
  if (capCount >= APP_DAILY_CAP) return { blocked: true, reason: "Daily download limit reached for the app. Please try again tomorrow." };

  const now = Date.now();
  const arr = (userHits.get(userId) ?? []).filter((t) => now - t < 3_600_000);
  if (arr.length >= PER_HOUR) return { blocked: true, reason: "You're downloading too quickly. Please wait a little and try again." };
  arr.push(now);
  userHits.set(userId, arr);
  capCount++;
  if (userHits.size > 10000) userHits.clear();
  return { blocked: false };
}

// ---------------------------------------------------------------------------
// Download audit log — who downloaded what, when (BUILD-SPEC §3.5). Best-effort
// write to Supabase `download_audit`; no-ops safely until Supabase is configured.
// ---------------------------------------------------------------------------

export async function auditDownload(entry: {
  userId: string;
  email: string | null;
  productId: string;
  variant: DownloadVariant;
  ip: string;
  userAgent: string | null;
  stage: "issued" | "served";
}): Promise<void> {
  const env = supabaseEnv();
  if (!env) return;
  try {
    await fetch(`${env.url}/rest/v1/download_audit`, {
      method: "POST",
      headers: {
        apikey: env.key,
        Authorization: `Bearer ${env.key}`,
        "content-type": "application/json",
        // download_audit is a PolySim-specific operational table in the `poly` schema of
        // the shared project; PostgREST routes the insert there via Content-Profile.
        "Content-Profile": "poly",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        app_id: APP_ID,
        user_id: entry.userId,
        email: entry.email,
        product_id: entry.productId,
        variant: entry.variant,
        stage: entry.stage,
        ip: entry.ip,
        user_agent: entry.userAgent,
      }),
    });
  } catch {
    /* audit is best-effort — never block a legitimate download on logging */
  }
}

export function clientIp(req: Request): string {
  const xff = req.headers.get("x-forwarded-for");
  return (xff ? xff.split(",")[0].trim() : req.headers.get("x-real-ip")) || "unknown";
}
