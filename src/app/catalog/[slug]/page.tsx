import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getCatalogItem, catalogSeedSlugs, catalogSeedItems, FAMILY_LABEL } from "@/lib/catalog";
import { CatalogActions } from "@/components/catalog/CatalogActions";

export const dynamicParams = true;
export function generateStaticParams() {
  return catalogSeedSlugs().map((slug) => ({ slug }));
}

type SP = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: SP): Promise<Metadata> {
  const { slug } = await params;
  const item = await getCatalogItem(slug);
  if (!item) return { title: "Catalog", robots: { index: false } };
  return {
    title: `${item.title} — ${FAMILY_LABEL[item.family]} (${item.domain})`,
    description: item.summary,
    alternates: { canonical: `/catalog/${slug}` },
  };
}

const SITE = "https://www.polysimos.com";

export default async function CatalogItemPage({ params }: SP) {
  const { slug } = await params;
  const item = await getCatalogItem(slug);
  if (!item) notFound();

  const ld = [
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: item.title,
      description: item.summary,
      category: item.domain,
      brand: { "@type": "Brand", name: "PolySim OS" },
      offers: { "@type": "Offer", price: String(item.price), priceCurrency: "USD", availability: "https://schema.org/InStock", url: `${SITE}/catalog/${slug}` },
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: item.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    },
  ];

  const related = catalogSeedItems().filter((r) => r.slug !== item.slug).slice(0, 4);

  return (
    <main className="min-h-screen bg-[#0b0a1a] text-slate-100">
      {ld.map((o, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(o) }} />
      ))}
      <section className="mx-auto max-w-3xl px-4 py-14 md:py-16">
        <nav className="mb-4 text-xs text-slate-500">
          <Link href="/catalog" className="hover:text-cyan-400">Catalog</Link> · {FAMILY_LABEL[item.family]}
        </nav>
        <span className="inline-block rounded-full border border-white/15 px-3 py-1 text-xs text-slate-300">{FAMILY_LABEL[item.family]} · {item.domain}</span>
        <h1 className="mt-3 text-3xl font-black tracking-tight text-white sm:text-4xl">{item.title}</h1>
        <p className="mt-3 text-lg text-slate-400">{item.summary}</p>
        <div className="mt-6"><CatalogActions slug={item.slug} price={item.price} /></div>

        <h2 className="mt-10 text-xl font-semibold text-white">Who it&apos;s for</h2>
        <p className="mt-2 text-slate-300">{item.whoFor}</p>

        <h2 className="mt-8 text-xl font-semibold text-white">What&apos;s inside</h2>
        <ul className="mt-2 list-disc space-y-1 pl-6 text-slate-300">{item.inside.map((x, i) => <li key={i}>{x}</li>)}</ul>

        <h2 className="mt-8 text-xl font-semibold text-white">Outcomes</h2>
        <ul className="mt-2 list-disc space-y-1 pl-6 text-slate-300">{item.outcomes.map((x, i) => <li key={i}>{x}</li>)}</ul>

        <h2 className="mt-8 text-xl font-semibold text-white">FAQ</h2>
        <dl className="mt-2 space-y-3">
          {item.faq.map((f, i) => (
            <div key={i}>
              <dt className="font-medium text-slate-200">{f.q}</dt>
              <dd className="text-sm text-slate-400">{f.a}</dd>
            </div>
          ))}
        </dl>

        {related.length > 0 && (
          <>
            <h2 className="mt-8 text-xl font-semibold text-white">Related</h2>
            <ul className="mt-2 flex flex-wrap gap-2">
              {related.map((r) => (
                <li key={r.slug}><Link href={`/catalog/${r.slug}`} className="rounded-md border border-slate-700 px-3 py-1 text-sm text-slate-300 hover:border-slate-500">{r.title}</Link></li>
              ))}
            </ul>
          </>
        )}

        <p className="mt-10 text-xs text-slate-500">Results are for research and education — not for safety-critical use. See <Link href="/terms" className="underline hover:text-slate-300">Terms</Link>.</p>
      </section>
    </main>
  );
}
