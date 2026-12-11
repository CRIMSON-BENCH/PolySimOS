// Preview watermarking (BUILD-SPEC §3.5). A signed-in but unentitled user may fetch only
// a PREVIEW, and every preview carries a visible notice + an invisible, per-user trace so a
// leaked preview is attributable. Full/paid assets are never watermarked here — they are
// only ever served to an entitled user.

import crypto from "node:crypto";

/** Short, non-reversible per-user trace (not the raw user id). */
export function traceId(userId: string, productId: string): string {
  const secret = process.env.DOWNLOAD_SIGNING_SECRET || "polysim";
  return crypto.createHmac("sha256", secret).update(`${userId}:${productId}`).digest("hex").slice(0, 16);
}

/** Response headers that mark a preview and embed the invisible trace. */
export function watermarkHeaders(userId: string, productId: string): Record<string, string> {
  return {
    "X-PolySim-Preview": "1",
    "X-PolySim-Trace": traceId(userId, productId),
    "X-Robots-Tag": "noindex, nofollow, noarchive",
  };
}

/** Zero-width invisible marker string encoding the trace (for text previews). */
export function invisibleMark(userId: string, productId: string): string {
  const t = traceId(userId, productId);
  // Encode hex nibbles as zero-width chars so the mark is invisible but recoverable.
  const map = ["​", "‌", "‍", "⁠"]; // 2 bits each
  let out = "";
  for (const ch of t) {
    const n = parseInt(ch, 16);
    out += map[(n >> 2) & 3] + map[n & 3];
  }
  return out;
}

/** Visible banner prepended to a text/markdown preview. */
export function previewBanner(productId: string): string {
  return [
    "============================================================",
    "  PolySim OS — PREVIEW (watermarked). Not the full asset.",
    `  Product: ${productId}`,
    "  Buy this asset or start a plan to download the full files.",
    "  https://www.polysimos.com/pricing",
    "============================================================",
    "",
  ].join("\n");
}

/** Build a watermarked text preview when the catalog has no dedicated preview asset. */
export function fallbackTextPreview(productId: string, userId: string): string {
  return (
    previewBanner(productId) +
    invisibleMark(userId, productId) +
    "\nThis is a limited preview of a PolySim OS catalog asset.\n" +
    "The full download (configs, datasets, solution files, branded charts) is available\n" +
    "to purchasers of this product and to active plan subscribers.\n"
  );
}
