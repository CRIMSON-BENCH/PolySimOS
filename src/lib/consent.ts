import { buildConsentRecord } from "@crimson-bench/core/legal";

// Per-purchase clickwrap consent. The checkout CTA shows acknowledgementText({context:"purchase"})
// (see components/PurchaseConsent); on checkout we record a versioned, timestamped acceptance to
// the shared `legal_consents` table (schema v2, app_id-scoped) BEFORE creating the Stripe session,
// with a `ref` that is also carried onto the session metadata so the acceptance ties to the order.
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
        version: record.version,
        accepted_at: record.acceptedAt,
        context: record.context,
        ref: record.ref,
        ip: record.ip ?? null,
        user_agent: record.userAgent ?? null,
        app_id: record.appId ?? APP_ID,
      }),
    });
  } catch {
    /* best-effort — the purchase already proceeded */
  }
}
