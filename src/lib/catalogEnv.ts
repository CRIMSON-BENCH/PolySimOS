// The 356K catalog — `product_files` rows + the product ZIPs in Vercel Blob — lives in a SEPARATE
// Supabase project and Blob store from the shared OPERATIONAL project (purchases, entitlements,
// legal_consents, download_audit). Catalog reads and the private-asset Blob stream resolve through
// here against the dedicated CATALOG_* env, falling back to the shared project so local/dev and
// the seed catalog still work. Operational tables keep using the shared env (lib/downloads
// supabaseEnv, api/webhooks, api/stripe-webhook) — this helper is ONLY for the catalog seam.

export interface SupaEnv {
  url: string;
  key: string;
}

function clean(url: string | undefined, key: string | undefined): SupaEnv | null {
  const u = url?.trim().replace(/\/$/, "");
  const k = key?.trim().replace(/^["']|["']$/g, "");
  return u && k ? { url: u, key: k } : null;
}

/**
 * Catalog Supabase (the `product_files` table). Prefers the dedicated catalog project
 * (CATALOG_SUPABASE_URL + CATALOG_SUPABASE_KEY, e.g. project ref dvrfsqxxufnjuheunbev), and falls
 * back to the shared project so the seed catalog + dev keep resolving when it isn't set.
 */
export function catalogSupabaseEnv(): SupaEnv | null {
  return (
    clean(process.env.CATALOG_SUPABASE_URL, process.env.CATALOG_SUPABASE_KEY) ??
    clean(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
  );
}

/** True when a catalog Supabase is reachable (dedicated or shared fallback). */
export function isCatalogConfigured(): boolean {
  return catalogSupabaseEnv() !== null;
}

/**
 * Blob read token for the catalog's private product ZIPs. Prefers the dedicated catalog Blob
 * store token (CATALOG_BLOB_READ_WRITE_TOKEN), falling back to BLOB_READ_WRITE_TOKEN.
 */
export function catalogBlobToken(): string | undefined {
  return process.env.CATALOG_BLOB_READ_WRITE_TOKEN || process.env.BLOB_READ_WRITE_TOKEN || undefined;
}
