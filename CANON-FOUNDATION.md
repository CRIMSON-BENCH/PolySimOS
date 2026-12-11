# PolySim OS — Canon / Foundation lane (V2)

What this branch (`v2-canon-foundation`) does, and the owner steps to take it live. Built to
BUILD-SPEC §1/§3/§6.3/§8. The live v1 is untouched until you deploy this.

## What changed

- **IP protection (MANDATORY, the scrape fix — BUILD-SPEC §3.5):** paid downloads are now
  gated. `POST /api/download` requires a signed-in Clerk user, checks entitlement
  **server-side** (Supabase `entitlements`, keyed to the user's email), rate-limits, writes a
  **download audit log**, and returns a **60-second HMAC-signed token** — never the Blob URL.
  `GET /api/blob?token=…` verifies the token, re-binds it to the signed-in user, and streams
  the asset **server-side** (the permanent Blob URL never reaches the browser). A signed-in
  but unentitled user gets a **watermarked preview** only; anonymous users get nothing.
  Per-product purchases **and** any active plan unlock the full asset.
- **Hardening:** production browser **source maps OFF**, `X-Powered-By` removed, baseline
  security headers, `no-store` + `DENY` framing on `/api/*`. **BotID** server checks on the
  AI + download + blob routes (resilient; fail-open to the hard gates).
- **Stripe bumped `^17` → `^22`** (canon / `@crimson-bench/core` peer).
- **AI: Gemini → Claude, metered.** All 10 AI routes funnel through `handleAi`, now backed by
  `@crimson-bench/core/ai.meteredGenerate` (wallet debit → run → settle), tiered
  (sonnet default / opus for heavy generation). **No free path to paid AI:** every AI call
  requires a signed-in user and token balance (401 if anon, 402 if out of tokens). `gemini.ts`
  and `@google/generative-ai` removed.
- **Consumes `@crimson-bench/core`:** brand tokens in the Tailwind v4 theme (+ PolySim accent
  `#7C4DFF→#22D3EE`), `PoweredByCrimsonBench` in the footer, `organizationLd`/`webApplicationLd`
  JSON-LD in the layout, `/llms.txt`, the AI/wallet/auth path, and the signup consent record
  (`buildConsentRecord` + `LEGAL_VERSION`).
- **Legal (§3.6):** the app already ships `/terms`, `/privacy`, `/cookies`, `/acceptable-use`,
  `/refund` (kept as-is — PolySim-tailored, styled); added the one missing base page, `/dmca`, in
  the same pattern. The PolySim rider ("not for safety-critical use") is surfaced app-wide via
  `disclaimer.ts` + Terms. The Clerk webhook now records a **versioned, timestamped consent row**
  on `user.created` — the §3.6 "key protection" that was skipped round 1.
- **Vercel Analytics + Speed Insights** were already wired (confirmed).

## Owner steps to go live

### 1. Vercel env vars (Project → Settings → Environment Variables)
Set these (see `.env.example` for the full list). **Secrets never go in chat or git.**

| Var | Why |
|---|---|
| `GITHUB_TOKEN` | A token with **`read:packages`** so `@crimson-bench/core` installs from GitHub Packages. **Required for the build.** |
| `ANTHROPIC_API_KEY` | Required before any live Claude call. Not set anywhere yet — **add it.** |
| `CB_TOKEN_WALLET_URL` (+ `CB_WALLET_SERVICE_TOKEN`) | The shared token wallet; AI refuses without it. |
| `BLOB_READ_WRITE_TOKEN` | Read the private catalog Blob store server-side. |
| `DOWNLOAD_SIGNING_SECRET` | Long random value; signs the 60s download tokens. Downloads are off until set. |
| `NEXT_PUBLIC_APP_ID=poly`, `NEXT_PUBLIC_SITE_URL` | Canon app identity. |
| `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Entitlement checks, audit log, consent records. |
| `CLERK_WEBHOOK_SECRET`, Stripe + Clerk keys | As today. |

### 2. Supabase — run the new SQL (SQL editor)
- `supabase/download_audit.sql` — the download audit log.
- `supabase/legal_consent.sql` — signup consent records.
- `supabase/entitlements.sql` already exists (written by the Stripe webhook).

### 3. Confirm the `product_files` column names
`src/lib/downloads.ts` resolves a product's Blob reference from the live `product_files`
table, trying `blob_url | download_url | url | file_url` (full), `pathname | blob_path | path |
key` (path), and `preview_url | sample_url | preview`. If the live columns differ, set
`PRODUCT_FILES_TABLE` / `PRODUCT_FILES_KEY_COLUMN` or add the matching column — no code change.
**Keep the catalog Blob store PRIVATE** so URLs are only ever read server-side.

### 4. Vercel dashboard — finish §3.5 hardening (dashboard-only)
- **Firewall:** rate-limit + bot rules on `/api/*`, `/api/download`, `/api/blob`.
- **BotID client:** for full strength, wrap `next.config` with `withBotId` and mount
  `<BotIdClient>` with the protected paths; server checks already run.
- **Deployment Protection:** turn ON for Preview deployments so staging isn't public.
- **Rotate** any keys that may have been exposed in the scrape incident.

### 5. Clerk
Enable "require legal acceptance" at signup, and point the Clerk webhook at
`/api/webhooks/clerk` (user.created/updated/deleted) so consent is recorded.

## Verification note
`@crimson-bench/core@0.1.0` is on GitHub Packages and needs `read:packages` to install; the
build/typecheck in this worktree used the locally built package (identical dist). The
committed `package.json` targets the registry `^0.1.0`; `package-lock.json` is intentionally
regenerated on the first authenticated `npm install` (it can't be produced here without the
token). After adding `GITHUB_TOKEN`, run `npm install && npm run build` to confirm + commit the
regenerated lockfile.
