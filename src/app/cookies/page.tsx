import type { Metadata } from "next";
import { LegalDoc } from "@/components/LegalDoc";
import { legalPage } from "@/lib/legal";

const SLUG = "cookies";
const page = legalPage(SLUG);

export const metadata: Metadata = {
  title: `${page.title} — PolySim OS`,
  description: "How PolySim OS uses cookies and similar technologies.",
  alternates: { canonical: `/${SLUG}` },
};

export default function CookiesPage() {
  return <LegalDoc slug={SLUG} />;
}
