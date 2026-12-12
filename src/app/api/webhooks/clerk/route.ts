import { NextResponse } from "next/server";
import { Webhook } from "svix";
import { buildConsentRecord, LEGAL_VERSION } from "@crimson-bench/core/legal";
import { emailAccountWelcome } from "@/lib/email";

export const runtime = "nodejs";

// Clerk user webhook (svix-signed). Point Clerk → Configure → Developers →
// Webhooks at https://<domain>/api/webhooks/clerk and subscribe to
// user.created / user.updated / user.deleted. Copy the signing secret from the
// endpoint's detail page into CLERK_WEBHOOK_SECRET.
//
// On user.created we record a versioned, timestamped legal-consent row (BUILD-SPEC §3.6):
// Clerk hosts signup (enable "require legal acceptance" in the Clerk dashboard), and this
// webhook is the durable, auditable record that every account accepted the current terms.
export async function POST(req: Request) {
  const secret = process.env.CLERK_WEBHOOK_SECRET;
  if (!secret) return NextResponse.json({ error: "not_configured" }, { status: 501 });

  const svixId = req.headers.get("svix-id");
  const svixTimestamp = req.headers.get("svix-timestamp");
  const svixSignature = req.headers.get("svix-signature");
  if (!svixId || !svixTimestamp || !svixSignature) {
    return NextResponse.json({ error: "missing_headers" }, { status: 400 });
  }

  const body = await req.text();
  const wh = new Webhook(secret);
  let evt: {
    type?: string;
    data?: {
      id?: string;
      email_addresses?: { id: string; email_address: string }[];
      primary_email_address_id?: string;
    };
  };
  try {
    evt = wh.verify(body, {
      "svix-id": svixId,
      "svix-timestamp": svixTimestamp,
      "svix-signature": svixSignature,
    }) as typeof evt;
  } catch {
    return NextResponse.json({ error: "invalid_signature" }, { status: 400 });
  }

  if (evt.type === "user.created" && evt.data?.id) {
    const userId = evt.data.id;
    const emails = evt.data.email_addresses;
    const email =
      emails?.find((e) => e.id === evt.data?.primary_email_address_id)?.email_address ??
      emails?.[0]?.email_address ??
      null;
    await recordConsent({
      userId,
      email,
      ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
      userAgent: req.headers.get("user-agent"),
    });
    // Account-welcome email (transactional; carries PolySim's legal footer). Best-effort;
    // idempotent on the Clerk user id so a webhook retry can't double-send.
    if (email) await emailAccountWelcome({ to: email, idempotencyKey: `welcome:${userId}` });
  }

  return NextResponse.json({ ok: true, type: evt.type ?? null, legalVersion: LEGAL_VERSION });
}

// Best-effort consent persistence. No-ops until Supabase is configured (payment/signup
// already succeeded); never block signup on logging.
async function recordConsent(input: { userId: string; email: string | null; ip: string | null; userAgent: string | null }) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim().replace(/^["']|["']$/g, "");
  if (!url || !key) return;
  const record = buildConsentRecord({
    userId: input.userId,
    ip: input.ip ?? undefined,
    userAgent: input.userAgent ?? undefined,
    appId: process.env.NEXT_PUBLIC_APP_ID || "poly",
  });
  try {
    // Shared operational table in project cgdzcmehbqlngrqcorxg (public, app_id-scoped).
    // Name is plural: `legal_consents` (schema v2). See supabase/README.md.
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
        email: input.email,
        version: record.version,
        accepted_at: record.acceptedAt,
        ip: record.ip ?? null,
        user_agent: record.userAgent ?? null,
        app_id: record.appId ?? "poly",
      }),
    });
  } catch {
    /* best-effort */
  }
}
