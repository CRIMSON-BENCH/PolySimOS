import type { Metadata } from "next";
import { LegalDoc } from "@/components/LegalDoc";
import { legalPage } from "@/lib/legal";

const SLUG = "acceptable-use";
const page = legalPage(SLUG);

export const metadata: Metadata = {
  title: `${page.title} — PolySim OS`,
  description: "What's allowed — and what isn't — when using PolySim OS.",
  alternates: { canonical: `/${SLUG}` },
};

export default function AcceptableUsePage() {
  return <LegalDoc slug={SLUG} />;
}
