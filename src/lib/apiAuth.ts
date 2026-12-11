// API-key auth for Simulation-as-an-API (BUILD-SPEC §3.9). Programmatic clients send an API
// key (never a Clerk cookie); the key maps to a user so calls can be metered against the token
// wallet. Keys live in the SHARED `api_keys` table (schema v2, app_id-scoped): stored
// SHA-256-hashed, looked up by key_hash (the PK). An env fallback (SIM_API_KEYS="key:userId,...")
// covers local dev. No key → no access (never anonymous). See supabase/README.md.

import { createHash } from "node:crypto";

export interface ApiIdentity {
  userId: string;
  keyLabel?: string;
}

export function extractApiKey(req: Request): string {
  const header = req.headers.get("authorization");
  const bearer = header && /^bearer\s+/i.test(header) ? header.replace(/^bearer\s+/i, "") : "";
  return (req.headers.get("x-api-key") || bearer || "").trim();
}

export async function resolveApiKey(req: Request): Promise<ApiIdentity | null> {
  const key = extractApiKey(req);
  if (!key) return null;

  const env = process.env.SIM_API_KEYS;
  if (env) {
    for (const pair of env.split(",")) {
      const [k, uid] = pair.split(":");
      if (k?.trim() === key && uid?.trim()) return { userId: uid.trim(), keyLabel: "env" };
    }
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim().replace(/\/$/, "");
  const svc = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim().replace(/^["']|["']$/g, "");
  if (url && svc) {
    try {
      // Schema v2: keys are stored SHA-256-hashed. Hash the presented key and look it up by
      // key_hash (the PK), scoped to this app. Plaintext keys are never stored or queried.
      const appId = process.env.NEXT_PUBLIC_APP_ID || "poly";
      const keyHash = createHash("sha256").update(key).digest("hex");
      const res = await fetch(
        `${url}/rest/v1/api_keys?select=user_id,name&key_hash=eq.${keyHash}&app_id=eq.${appId}&active=eq.true&limit=1`,
        { headers: { apikey: svc, Authorization: `Bearer ${svc}` }, cache: "no-store" },
      );
      if (res.ok) {
        const rows = (await res.json()) as { user_id: string; name?: string }[];
        if (rows[0]?.user_id) return { userId: rows[0].user_id, keyLabel: rows[0].name };
      }
    } catch {
      /* fall through */
    }
  }
  return null;
}

// Best-effort per-key rate limiter (per serverless instance). Back with Vercel KV/Upstash for
// hard limits; Vercel Firewall + BotID are the first line of defence.
const RATE_PER_MIN = Number(process.env.SIM_API_RATE_PER_MIN ?? 60);
const hits = new Map<string, number[]>();

export function apiRateLimited(userId: string): boolean {
  const now = Date.now();
  const arr = (hits.get(userId) ?? []).filter((t) => now - t < 60_000);
  if (arr.length >= RATE_PER_MIN) return true;
  arr.push(now);
  hits.set(userId, arr);
  if (hits.size > 10000) hits.clear();
  return false;
}
