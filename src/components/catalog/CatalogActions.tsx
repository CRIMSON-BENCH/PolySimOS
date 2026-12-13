"use client";

import { useState } from "react";
import { trackCheckout } from "@/lib/analytics";
import { PurchaseConsent } from "@/components/PurchaseConsent";

// Buy + gated-download actions for a catalog product. Buy → Stripe checkout (one-time); the
// webhook records the entitlement, then Download → the signed-URL gate serves the full asset
// (or a watermarked preview for a signed-in user who hasn't bought it).
export function CatalogActions({ slug, price }: { slug: string; price: number }) {
  const [busy, setBusy] = useState<"" | "buy" | "dl">("");
  const [msg, setMsg] = useState<string | null>(null);

  const buy = async () => {
    setBusy("buy");
    setMsg(null);
    trackCheckout({ slug, catalog: "sim" });
    try {
      const r = await fetch("/api/catalog/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug }) });
      const j = await r.json();
      if (r.ok && j.url) window.location.href = j.url;
      else setMsg(j.error || "Checkout isn't available yet.");
    } catch {
      setMsg("Checkout failed — please try again.");
    } finally {
      setBusy("");
    }
  };

  const download = async () => {
    setBusy("dl");
    setMsg(null);
    try {
      const r = await fetch("/api/download", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ productId: slug }) });
      const j = await r.json();
      if (r.status === 401) { setMsg("Sign in to download."); return; }
      if (r.ok && j.url) {
        if (j.variant === "preview") setMsg("This is a watermarked preview — buy for the full files.");
        window.open(j.url, "_blank", "noopener");
      } else {
        setMsg(j.error || "Download isn't available yet.");
      }
    } catch {
      setMsg("Download failed — please try again.");
    } finally {
      setBusy("");
    }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <button onClick={buy} disabled={busy === "buy"} className="rounded-lg bg-gradient-to-r from-[#7c4dff] to-[#22d3ee] px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-60">
          {busy === "buy" ? "…" : `Buy — $${price}`}
        </button>
        <button onClick={download} disabled={busy === "dl"} className="rounded-lg border border-slate-600 px-4 py-2.5 text-sm text-slate-200 hover:border-slate-400 disabled:opacity-60">
          {busy === "dl" ? "…" : "Download"}
        </button>
      </div>
      {msg && <p className="mt-2 text-xs text-slate-400">{msg}</p>}
      <PurchaseConsent className="max-w-xl" />
    </div>
  );
}
