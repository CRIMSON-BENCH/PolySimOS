// Shareable-sim encoding + citation/DOI (BUILD-SPEC §6.3: "shareable live sims + embeds +
// citable DOIs"). The design state is encoded into the share URL, so a shared sim is a live,
// re-runnable page (and an embeddable widget) with a stable id + citation — no infrastructure
// required for v1. NOTE: the DOI prefix is a placeholder; registering a real DataCite prefix and
// persisting short ids in Supabase is the owner's follow-up.

export interface ShareState {
  problemId: string;
  goal: Record<string, number>;
  converged?: Record<string, number>;
  title?: string;
}

export function encodeShare(s: ShareState): string {
  const json = JSON.stringify(s);
  const b64 = typeof btoa !== "undefined" ? btoa(json) : Buffer.from(json, "utf8").toString("base64");
  return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function decodeShare(token: string): ShareState | null {
  try {
    const b64 = token.replace(/-/g, "+").replace(/_/g, "/");
    const json = typeof atob !== "undefined" ? atob(b64) : Buffer.from(b64, "base64").toString("utf8");
    const s = JSON.parse(json);
    if (s && typeof s.problemId === "string" && s.goal && typeof s.goal === "object") return s as ShareState;
  } catch {
    /* invalid token */
  }
  return null;
}

/** Stable short id for a share (FNV-1a → base36), used in the citation + DOI. */
export function shareId(token: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < token.length; i++) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

/** Placeholder DOI until a DataCite prefix is registered. */
export function doiFor(id: string): string {
  return `10.0000/polysim.${id}`;
}

export function citation(title: string, token: string, origin = "https://www.polysimos.com"): string {
  const id = shareId(token);
  return `PolySim OS (2026). ${title} — interactive simulation. ${origin}/s?d=${token}. doi:${doiFor(id)}`;
}
