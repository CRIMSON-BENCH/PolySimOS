import type { Metadata } from "next";
import { PageShell, Prose } from "@/components/PageShell";

export const metadata: Metadata = {
  title: "DMCA / Copyright Policy — PolySim OS",
  description: "How to report copyright infringement on PolySim OS and how we respond.",
  alternates: { canonical: "/dmca" },
};

export default function DmcaPage() {
  return (
    <PageShell
      crumbs={[{ name: "Home", path: "/" }, { name: "DMCA", path: "/dmca" }]}
      title="DMCA / Copyright Policy"
      lede="Last updated December 2026."
    >
      <Prose>
        <p>
          PolySim OS Labs respects intellectual property and responds to valid notices under the Digital
          Millennium Copyright Act (DMCA). If you believe content on PolySim OS infringes your copyright —
          including a simulation template, dataset, solver, or other catalog asset — send a notice to our
          agent at <a href="mailto:dmca@polysimos.com" className="text-cyan-600 hover:underline dark:text-cyan-400">dmca@polysimos.com</a>.
        </p>
        <p><strong>Your notice must include:</strong> your contact details; identification of the copyrighted work; the URL or product ID of the material you say is infringing; a statement that you have a good-faith belief the use is not authorized; a statement, under penalty of perjury, that your notice is accurate and that you are the owner or authorized to act for the owner; and your physical or electronic signature.</p>
        <p><strong>What we do.</strong> On a valid notice we remove or disable access to the material, notify the account that posted it, and log the action. We accept counter-notices from users who believe their content was removed in error.</p>
        <p><strong>Repeat infringers.</strong> We suspend and terminate the accounts of repeat infringers. Paid catalog assets are delivered only through short-lived, authenticated download links and are watermarked on preview, so scraped or resold copies can be traced and acted on.</p>
        <p>See also our <a href="/terms" className="text-cyan-600 hover:underline dark:text-cyan-400">Terms</a> and <a href="/acceptable-use" className="text-cyan-600 hover:underline dark:text-cyan-400">Acceptable Use Policy</a>.</p>
      </Prose>
    </PageShell>
  );
}
