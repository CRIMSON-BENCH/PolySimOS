-- Download audit log (BUILD-SPEC §3.5): who downloaded what, when — to spot abuse and
-- act on scraped/leaked assets. Written by src/app/api/download (issue) and
-- src/app/api/blob (serve) with the service-role key, which bypasses RLS.
--
-- This is a PolySim-specific OPERATIONAL table, so it lives in a `poly` Postgres schema in
-- the SHARED operational project (ref cgdzcmehbqlngrqcorxg), alongside the app_id-scoped
-- shared tables in `public` (see README.md). Run once in that project's SQL editor.
--
-- IMPORTANT: for the REST writes to reach this schema, expose `poly` to PostgREST:
--   Supabase Dashboard → Project Settings → API → "Exposed schemas" → add `poly`.
-- The code sends the `Content-Profile: poly` header so PostgREST routes the insert here.

create schema if not exists poly;

create table if not exists poly.download_audit (
  id uuid primary key default gen_random_uuid(),
  app_id text not null default 'poly',
  user_id text not null,            -- Clerk user id
  email text,
  product_id text not null,         -- catalog id / slug of the asset
  variant text not null,            -- 'full' | 'preview'
  stage text not null,              -- 'issued' | 'served'
  ip text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index if not exists download_audit_user_idx on poly.download_audit (user_id, created_at desc);
create index if not exists download_audit_product_idx on poly.download_audit (product_id, created_at desc);
create index if not exists download_audit_ip_idx on poly.download_audit (ip, created_at desc);

-- Locked down: all access is via the Next.js API routes using the service-role key.
alter table poly.download_audit enable row level security;

-- NOTE on `product_files` (the live 356K-row catalog table this gate reads):
-- src/lib/downloads.ts resolves a product's Blob reference from `product_files`
-- (override table/key via PRODUCT_FILES_TABLE / PRODUCT_FILES_KEY_COLUMN). It reads the
-- first of these columns that exists: blob_url | download_url | url | file_url for the
-- full asset, pathname | blob_path | path | key for a path, and preview_url | sample_url
-- | preview for a watermarked preview. If the live column names differ, set the two env
-- vars or add the matching column — no code change needed. Keep the catalog Blob store
-- PRIVATE so URLs are only ever read server-side. The catalog lives in PolySim's own
-- catalog project, NOT the shared operational project.
