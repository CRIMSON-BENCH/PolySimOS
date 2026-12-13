import type { Metadata } from "next";
import { LegalDoc } from "@/components/LegalDoc";
import { legalPage } from "@/lib/legal";

const SLUG = "privacy";
const page = legalPage(SLUG);

export const metadata: Metadata = {
  title: `${page.title} — PolySim OS`,
  description: "How PolySim OS collects, uses, and protects your data.",
  alternates: { canonical: `/${SLUG}` },
};

export default function PrivacyPage() {
  return <LegalDoc slug={SLUG} />;
}
