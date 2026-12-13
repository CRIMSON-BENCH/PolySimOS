import type { Metadata } from "next";
import { LegalDoc } from "@/components/LegalDoc";
import { legalPage } from "@/lib/legal";

const SLUG = "dmca";
const page = legalPage(SLUG);

export const metadata: Metadata = {
  title: `${page.title} — PolySim OS`,
  description: "How to report copyright infringement on PolySim OS.",
  alternates: { canonical: `/${SLUG}` },
};

export default function DmcaPage() {
  return <LegalDoc slug={SLUG} />;
}
