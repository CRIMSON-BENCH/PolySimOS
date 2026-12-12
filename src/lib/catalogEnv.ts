// The 356K catalog — `product_files` rows + the product ZIPs in Vercel Blob — resolves through this
// one seam. It can point at a dedicated catalog Supabase project (CATALOG_* env) if one is ever
// provisioned, but by default `product_files` is loaded into the app's own main Supabase (the same
// project that holds purchases, entitlements, legal_consents, download_audit), so the fallback path
// serves the catalog and CATALOG_* stays unset. The product ZIPs live in the app's existing Vercel
// Blob store. Operational reads/writes always use the shared env (lib/downloads supabaseEnv,
// api/webhooks, api/stripe-webhook) — this helper is ONLY for the catalog seam.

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
 * Catalog Supabase (the `product_files` table). Prefers a dedicated catalog project
 * (CATALOG_SUPABASE_URL + CATALOG_SUPABASE_KEY) when one is set, otherwise falls back to the app's
 * own main Supabase (NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY) — where `product_files`
 * is loaded directly, so no separate catalog project is required and CATALOG_SUPABASE_URL stays unset.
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
