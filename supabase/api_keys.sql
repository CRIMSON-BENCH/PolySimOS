-- API keys for the Simulation API (BUILD-SPEC §3.9). Each key maps to a user so programmatic
-- calls (/api/v1/simulate) can be metered against the token wallet. Read by src/lib/apiAuth.ts
-- with the service-role key. Run once in the Supabase SQL editor.
--
-- NOTE: v1 stores the key directly for a straightforward lookup. For production, store a hash
-- (e.g. SHA-256) and look keys up by hash; issue keys through the account dashboard.

create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  user_id text not null,          -- Clerk user id (for wallet metering)
  label text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);

create index if not exists api_keys_user_idx on public.api_keys (user_id);

-- Locked down: resolved only server-side via the service-role key.
alter table public.api_keys enable row level security;
