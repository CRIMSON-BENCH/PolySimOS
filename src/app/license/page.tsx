import type { Metadata } from "next";
import Link from "next/link";
import { PageShell, H2 } from "@/components/PageShell";

export const metadata: Metadata = {
  title: "Product License Terms — PolySim OS",
  description:
    "License terms for PolySim OS digital products — simulation models, node graphs, templates, problem sets, study packs, and exported data and figures. Single-business use, restrictions, and ownership.",
  alternates: { canonical: "/license" },
};

const RESTRICTIONS = [
  "Resell, sublicense, redistribute, or give away the Products or any derivative of them, whether modified or not.",
  "Publish the Products to a public repository, template marketplace, or file-sharing service (inside or outside PolySim).",
  "Use the Products to build a competing library or marketplace of models, nodes, or templates for distribution.",
  "Represent the Products, or outputs generated from them, as certified engineering, safety, medical, financial, or legal advice.",
  "Remove PolySim attribution or license notices from files, except where you are rebranding for permitted internal use.",
];

export default function LicensePage() {
  return (
    <PageShell
      crumbs={[
        { name: "Home", path: "/" },
        { name: "License", path: "/license" },
      ]}
      title="Product License Terms"
      lede="How you may use the paid and free downloadable products you buy, fork, or download from PolySim OS."
    >
      <div className="mt-6 max-w-3xl space-y-5 text-slate-600 dark:text-slate-400">
        <p className="text-sm text-slate-500">Last updated: December 2026</p>
        <p>
          These License Terms govern your use of digital products purchased, forked, or downloaded from PolySim OS —
          including simulation models, node graphs, templates, problem sets, parameter-sweep study packs, custom nodes,
          and the data and figures exported from them (the &ldquo;Products&rdquo;). They apply to every Product, whether
          paid or offered free to fork.
        </p>

        <H2>License granted</H2>
        <p>
          Subject to your compliance with these terms, PolySim OS grants you a{" "}
          <strong>non-exclusive, non-transferable, perpetual license</strong> to use the Products for your own work or
          that of your employer or client (&ldquo;single-business use&rdquo;). You may run, edit, adapt, and rebrand the
          Products for that internal use.
        </p>

        <H2>You may not</H2>
        <ul className="space-y-2">
          {RESTRICTIONS.map((x) => (
            <li key={x} className="flex gap-3">
              <span className="flex-shrink-0 text-cyan-600 dark:text-cyan-400">•</span>
              <span>{x}</span>
            </li>
          ))}
        </ul>

        <H2>Marketplace purchases &amp; forks</H2>
        <p>
          Buying a marketplace listing, or forking one offered &ldquo;free to fork,&rdquo; grants you this same
          single-business-use license. &ldquo;Free to fork&rdquo; means free of charge — not free of these terms: forked
          Products carry the same restrictions above. Creators who publish to the PolySim marketplace license their work
          to buyers on these terms and keep the revenue share described at checkout.
        </p>

        <H2>Teams &amp; agencies</H2>
        <p>
          Single-business use covers your organization&apos;s own internal use. If you are an agency, consultancy, or
          advisor who wants to use the Products across multiple client engagements, or to deliver adapted versions to
          clients, <Link href="/about" className="text-cyan-700 underline dark:text-cyan-400">contact us</Link> for a
          multi-client or reseller license.
        </p>

        <H2>Ownership</H2>
        <p>
          PolySim OS and its contributing creators retain all intellectual-property rights in the Products. This is a
          license, not a sale of the underlying work, and your rights are limited to those expressly granted here.
        </p>

        <H2>No warranty; research &amp; education use</H2>
        <p>
          The Products are provided &ldquo;as is,&rdquo; for research, education, and decision-support, and are{" "}
          <strong>not a substitute for validated engineering, safety-critical, medical, financial, or legal analysis</strong>.
          Results depend entirely on the model and assumptions you use. See the{" "}
          <Link href="/terms" className="text-cyan-700 underline dark:text-cyan-400">Terms</Link> and{" "}
          <Link href="/acceptable-use" className="text-cyan-700 underline dark:text-cyan-400">Acceptable Use Policy</Link>.
        </p>

        <H2>Termination</H2>
        <p>
          This license terminates automatically if you breach these terms. On termination you must stop using and delete
          any redistributed copies of the Products. Files you downloaded for legitimate single-business use may be
          retained, subject to these terms.
        </p>
      </div>
    </PageShell>
  );
}
