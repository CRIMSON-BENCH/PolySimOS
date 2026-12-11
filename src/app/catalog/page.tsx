import type { Metadata } from "next";
import Link from "next/link";
import { catalogSeedItems, FAMILY_LABEL } from "@/lib/catalog";

export const metadata: Metadata = {
  title: "Catalog — simulation templates, problem sets & study packs",
  description:
    "Ready-to-run PolySim simulation templates, course problem sets, and parameter-sweep study packs across 20+ domains. Buy once, run in your browser, download the files.",
  alternates: { canonical: "/catalog" },
};

export default function CatalogPage() {
  const items = catalogSeedItems();
  return (
    <main className="min-h-screen bg-[#0b0a1a] text-slate-100">
      <section className="mx-auto max-w-5xl px-4 py-14 md:py-20">
        <div className="mb-8 max-w-2xl">
          <span className="inline-block rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-slate-300">Catalog · templates · problem sets · study packs</span>
          <h1 className="mt-4 bg-gradient-to-r from-[#7c4dff] to-[#22d3ee] bg-clip-text text-4xl font-black tracking-tight text-transparent sm:text-5xl">Ready-to-run simulations</h1>
          <p className="mt-4 text-lg text-slate-400">
            Buy a simulation template, a course problem set, or a parameter-sweep study pack — each runs in your browser,
            is fully editable, and downloads after purchase. Featured items below; the full catalog spans 20+ domains.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((it) => (
            <Link key={it.slug} href={`/catalog/${it.slug}`} className="group rounded-2xl border border-white/10 bg-[#0d0c1d] p-5 transition hover:border-white/25">
              <span className="text-[11px] uppercase tracking-wide text-slate-500">{FAMILY_LABEL[it.family]} · {it.domain}</span>
              <h2 className="mt-1 text-lg font-semibold text-white group-hover:text-cyan-300">{it.title}</h2>
              <p className="mt-2 line-clamp-3 text-sm text-slate-400">{it.summary}</p>
              <p className="mt-3 text-sm font-semibold text-cyan-300">${it.price}</p>
            </Link>
          ))}
        </div>
      </section>
    </main>
  );
}
