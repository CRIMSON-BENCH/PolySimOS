"use client";

import Link from "next/link";
import { acknowledgementText } from "@crimson-bench/core/legal";

// Per-purchase clickwrap notice shown at every checkout CTA. The operative acknowledgement copy
// comes from the shared legal engine (versioned with CLICKWRAP_VERSION); clicking the buy button
// is the acceptance, which the checkout route records to legal_consents (see lib/consent.ts).
// Hidden in the iOS build alongside the rest of the purchase UI (data-hide-in-app).
const TEXT = acknowledgementText({ appName: "PolySim OS", context: "purchase" });

export function PurchaseConsent({ className = "" }: { className?: string }) {
  return (
    <p className={`mt-2 text-xs leading-relaxed text-slate-500 dark:text-slate-500 ${className}`} data-hide-in-app>
      {TEXT}{" "}
      <Link href="/terms" className="underline hover:text-slate-400">Terms</Link>
      {" · "}
      <Link href="/refunds" className="underline hover:text-slate-400">Refunds</Link>
      {" · "}
      <Link href="/privacy" className="underline hover:text-slate-400">Privacy</Link>
    </p>
  );
}
