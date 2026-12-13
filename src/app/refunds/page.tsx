import type { Metadata } from "next";
import { LegalDoc } from "@/components/LegalDoc";
import { legalPage } from "@/lib/legal";

const SLUG = "refunds";
const page = legalPage(SLUG);

export const metadata: Metadata = {
  title: `${page.title} — PolySim OS`,
  description: "PolySim OS refund and cancellation policy.",
  alternates: { canonical: `/${SLUG}` },
};

export default function RefundsPage() {
  return <LegalDoc slug={SLUG} />;
}
