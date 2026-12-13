import type { Metadata } from "next";
import { LegalDoc } from "@/components/LegalDoc";
import { legalPage } from "@/lib/legal";

const SLUG = "terms";
const page = legalPage(SLUG);

export const metadata: Metadata = {
  title: `${page.title} — PolySim OS`,
  description: "The terms governing your use of PolySim OS.",
  alternates: { canonical: `/${SLUG}` },
};

export default function TermsPage() {
  return <LegalDoc slug={SLUG} />;
}
