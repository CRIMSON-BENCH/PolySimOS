import type { Metadata } from "next";
import { PageShell, H2, Prose } from "@/components/PageShell";
import { softwareAppLd } from "@/lib/seo";
import { DatasetImport } from "@/components/DatasetImport";

export const metadata: Metadata = {
  title: "Import your data — analyze CSV in the browser | PolySim OS",
  description:
    "Bring your own CSV or TSV: preview it with inferred types and quick stats, then analyze it with pandas in the in-browser Python console. Your data never leaves your device.",
  alternates: { canonical: "/data" },
};

export default function DataPage() {
  return (
    <PageShell
      crumbs={[{ name: "Home", path: "/" }, { name: "Data", path: "/data" }]}
      jsonLd={softwareAppLd({
        name: "PolySim OS — Data Import",
        description: "Import CSV/TSV and analyze it in the browser with pandas.",
        path: "/data",
      })}
      eyebrow="Data"
      title="Bring your own data"
      lede="Import a CSV or TSV, preview it with inferred types and quick statistics, then send it straight to the in-browser Python console as a pandas DataFrame — all client-side, so your data never leaves your device."
    >
      <div className="mt-6">
        <DatasetImport />
      </div>

      <H2>How it works</H2>
      <Prose>
        <p>
          Drop or paste a CSV/TSV file. PolySim parses it in your browser — detecting the delimiter, reading the
          header, and inferring each column&apos;s type — and shows a preview plus per-column statistics.
        </p>
        <p>
          Click <strong>Open in Python console</strong> and your data lands in a live Pyodide session as{" "}
          <code>df</code>, ready for pandas, NumPy, and matplotlib. Nothing is uploaded: the file is read locally and
          handed to the console in your own tab.
        </p>
        <p>
          Use it to fit models to measured data, validate a simulation against experiment, or just explore a dataset —
          without installing anything.
        </p>
      </Prose>
    </PageShell>
  );
}
