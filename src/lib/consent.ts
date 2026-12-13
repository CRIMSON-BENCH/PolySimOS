import { buildConsentRecord } from "@crimson-bench/core/legal";

// Per-purchase clickwrap consent. The checkout CTA shows acknowledgementText({context:"purchase"})
// (see components/PurchaseConsent); on checkout we record a versioned, timestamped acceptance to
// the shared `public.legal_consents` table BEFORE creating the Stripe session.
//
// Shared-table columns (match the other apps): id, user_id, app_id, version, kind, accepted_at,
// ip, user_agent, created_at. There is NO `context` or `ref` column — signup vs purchase is the
// `kind` column (kind='purchase' here), and the order tie lives on the `purchases` row
// (stripe_session_id) plus the session's consent_ref metadata, not on this table.
//
// Best-effort: a purchase must never fail because consent logging did. No-ops until Supabase is
// configured. Mirrors the signup consent writer in api/webhooks/clerk.

const APP_ID = process.env.NEXT_PUBLIC_APP_ID || "poly";

export async function recordPurchaseConsent(input: {
  userId: string;
  ref: string;
  ip?: string | null;
  userAgent?: string | null;
}): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim().replace(/^["']|["']$/g, "");
  if (!url || !key) return;

  const record = buildConsentRecord({
    userId: input.userId,
    context: "purchase",
    ref: input.ref,
    appId: APP_ID,
    ip: input.ip ?? undefined,
    userAgent: input.userAgent ?? undefined,
  });

  try {
    await fetch(`${url}/rest/v1/legal_consents`, {
      method: "POST",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        "content-type": "application/json",
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify({
        user_id: record.userId,
        app_id: record.appId ?? APP_ID,
        version: record.version,
        kind: record.context, // "purchase" → the existing `kind` column
        accepted_at: record.acceptedAt,
        ip: record.ip ?? null,
        user_agent: record.userAgent ?? null,
      }),
    });
  } catch {
    /* best-effort — the purchase already proceeded */
  }
}
