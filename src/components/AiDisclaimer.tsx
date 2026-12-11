// Operative AI-output notice (BUILD-SPEC §6.3 rider — "not for safety-critical use"). A
// protective, user-facing product term shown on every AI result surface; it mirrors /terms and
// shields the business. This is NOT a review hedge — it is a required operative clause.
import Link from "next/link";

export function AiDisclaimer({ className = "" }: { className?: string }) {
  return (
    <p className={`text-[11px] leading-snug text-slate-500 ${className}`}>
      AI-assisted result, for research and education — <strong>not for safety-critical use</strong>.
      Validate against experimental data and qualified professional review before relying on it.
      Governed by our{" "}
      <Link href="/terms" className="underline hover:text-slate-300">Terms</Link>.
    </p>
  );
}
