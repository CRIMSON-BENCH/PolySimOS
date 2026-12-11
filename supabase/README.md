# PolySim — Supabase / data model

PolySim uses **two** Supabase projects. Do not confuse them.

## 1. Shared operational project — ref `cgdzcmehbqlngrqcorxg`

Portfolio-wide operational store. The 6 operational tables **already exist** in the `public`
schema, **schema v2**, app_id-scoped. **Do not create them** — read/write them with `app_id = 'poly'`
via the **service-role** key. Authoritative v2 shapes (the columns PolySim code relies on):

| table | key | key columns (v2) | PolySim code |
|---|---|---|---|
| `entitlements` | PK(`user_id`, `app_id`) | `pro` bool, `plan` text, `current_period_end` timestamptz, `cancel_at_period_end` bool | write: `stripe-webhook` (subscription.* events); read: `downloads.ts` `getUserGrants`, `entitlements` route. **No `email`/`grant_key` column.** |
| `purchases` | PK(`user_id`, `product_id`), `stripe_session_id` unique | one-time ownership; `product_id` = the grant key (`product:`/`solver:`/`multi:`) | write: `stripe-webhook` (checkout.session.completed, mode=payment); read: `getUserGrants` |
| `api_keys` | PK `key_hash` | `key_prefix`, `name`, `user_id`, `app_id`, `active`, `last_used_at`, `created_at`. **SHA-256-hashed; no plaintext, no `id`/`revoked`.** | `src/lib/apiAuth.ts` (hashes the presented key, looks up by `key_hash`) |
| `legal_consents` | — | consent rows (plural name) | `webhooks/clerk` |
| `leads` | — | `app_id`, `email`, `source` | `lead` route |
| `app_flags` | — | feature flags | as needed |

`user_id` is the **Clerk user id** (text). Checkouts carry it via Stripe `client_reference_id`
+ `metadata.user_id` (and `subscription_data.metadata.user_id` for plans) so the webhook can key
rows to the buyer. All PolySim code stamps/filters `app_id = 'poly'`, so PolySim never reads or
writes another app's rows.

Env (set in Vercel): `NEXT_PUBLIC_SUPABASE_URL` → the shared project's URL,
`SUPABASE_SERVICE_ROLE_KEY` → its service-role key, `NEXT_PUBLIC_APP_ID=poly`.

### PolySim-specific operational tables → `poly` schema (same shared project)

Tables that are PolySim's own operational data live in a **`poly` Postgres schema** in this same
project, not `public`:

- `poly.download_audit` — see `download_audit.sql`. Run it in this project's SQL editor.
  **Expose the schema to the API:** Dashboard → Project Settings → API → *Exposed schemas* → add
  `poly`. The code sends `Content-Profile: poly` so the PostgREST insert routes there.

## 2. PolySim catalog project (unchanged)

PolySim's **sim/catalog/domain** data stays in its own project — do not move it:

- `scenarios` — see `scenarios.sql` (saved/shared sim scenarios).
- `product_files` — the live ~356K-row catalog that the download gate reads (see the note in
  `download_audit.sql`; column names overridable via `PRODUCT_FILES_TABLE` /
  `PRODUCT_FILES_KEY_COLUMN`).

## Deploy-time / pending

- **Expose `poly`** to PostgREST (above) and run `download_audit.sql` when PolySim deploys — the
  shared-infra owner runs the migration + exposes the schema at that point. `download_audit` writes
  are best-effort, so they simply no-op until then.
- Everything else (entitlements keyed on `(user_id, app_id)`, `purchases` for one-time ownership,
  api_keys SHA-256 `key_hash` lookup) is implemented in code against schema v2.
