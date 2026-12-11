# PolySim — Supabase / data model

PolySim uses **two** Supabase projects. Do not confuse them.

## 1. Shared operational project — ref `cgdzcmehbqlngrqcorxg`

Portfolio-wide operational store. The 6 operational tables **already exist** in the `public`
schema, app_id-scoped, schema v2 (hashed api_keys). **Do not create them** — read/write them with
`app_id = 'poly'` via the **service-role** key:

| table | PolySim code that uses it |
|---|---|
| `legal_consents` | `src/app/api/webhooks/clerk/route.ts` (consent on user.created) |
| `entitlements` | `src/app/api/stripe-webhook/route.ts` (write), `src/lib/downloads.ts` + `src/app/api/entitlements/route.ts` (read) |
| `api_keys` | `src/lib/apiAuth.ts` (Simulation-API key auth) |
| `leads` | `src/app/api/lead/route.ts` |
| `purchases` | Stripe checkout/webhook (one-time catalog buys) |
| `app_flags` | feature flags (as needed) |

Env (set in Vercel): `NEXT_PUBLIC_SUPABASE_URL` → the shared project's URL,
`SUPABASE_SERVICE_ROLE_KEY` → its service-role key, `NEXT_PUBLIC_APP_ID=poly`.

All PolySim code now stamps/filters `app_id = 'poly'` on these tables, so PolySim never reads or
writes another app's rows.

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

## Outstanding — confirm against the live shared schema v2

These need the exact schema v2 definitions / infra toggles before production use:

1. **`api_keys` are hashed.** `src/lib/apiAuth.ts` currently looks keys up by **plaintext**
   (`?key=eq.<key>`). Against schema v2 it must hash the presented key and query the hash column
   (e.g. `key_hash=eq.<sha256hex>`). Confirm the column name + hash algorithm, then update apiAuth.
   The env fallback (`SIM_API_KEYS`) keeps local/dev working meanwhile.
2. **Expose `poly`** to PostgREST (above) before `download_audit` writes land.
3. **Entitlements conflict target.** The Stripe webhook upserts on `(app_id, email, grant_key)`.
   Confirm the shared unique constraint matches (vs. a `user_id`-keyed one); adjust `onConflict` if
   the live constraint differs.
