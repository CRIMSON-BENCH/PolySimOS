// PolySim OS legal pages, generated from the shared Crimson Bench master framework
// (@crimson-bench/core/legal). getLegalPages returns the six operative base pages
// (/terms /privacy /cookies /acceptable-use /refunds /dmca) under the master entity
// (Crimson Bench LLC, Delaware) with PolySim's own operative rider merged in via
// appId: "poly" — the "not validated for safety-critical use" term. One source of truth,
// kept in step with the email-footer disclaimer in @crimson-bench/core/email.

import { getLegalPages, type LegalPage } from "@crimson-bench/core/legal";

export const LEGAL_CONTACT = "legal@polysimos.com";

export const LEGAL_PAGES: LegalPage[] = getLegalPages({
  appName: "PolySim OS",
  domain: "polysimos.com",
  contactEmail: LEGAL_CONTACT,
  appId: "poly",
});

export function legalPage(slug: string): LegalPage {
  const page = LEGAL_PAGES.find((p) => p.slug === slug);
  if (!page) throw new Error(`Unknown legal page: ${slug}`);
  return page;
}
