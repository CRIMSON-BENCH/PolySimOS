-- Legal consent records (BUILD-SPEC §3.6): the versioned, timestamped proof that every
-- account accepted the current Terms + Privacy. Written by src/app/api/webhooks/clerk
-- on user.created with the service-role key (bypasses RLS). This is the key CYA protection
-- that was skipped in round 1.
--
-- Run once in the Supabase SQL editor for the PolySim project.

create table if not exists public.legal_consent (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,              -- Clerk user id
  email text,
  version text not null,              -- LEGAL_VERSION accepted (from @crimson-bench/core/legal)
  accepted_at timestamptz not null,   -- server-stamped at signup
  ip text,
  user_agent text,
  app_id text not null default 'poly',
  created_at timestamptz not null default now(),
  unique (user_id, version)
);

create index if not exists legal_consent_user_idx on public.legal_consent (user_id);
create index if not exists legal_consent_email_idx on public.legal_consent (email);

-- Locked down: all writes go through the Clerk webhook using the service-role key.
alter table public.legal_consent enable row level security;
