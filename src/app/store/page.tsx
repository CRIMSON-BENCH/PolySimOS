import type { Metadata } from "next";
import { PageShell } from "@/components/PageShell";
import { BuyButton } from "@/components/BuyButton";
import {
  CATEGORY_ORDER,
  getProductsByCategory,
  categoryLabel,
  priceLabel,
  PRODUCT_COUNT,
  type Product,
} from "@/lib/products";

export const metadata: Metadata = {
  title: "Store — Every PolySim Tool, Kit, Credit & Plan",
  description:
    "The full PolySim storefront: compute credits, premium solvers, domain kits & bundles, expert services, add-ons, reports, courses, and consumer/business plans. Local simulation is free forever; pay only for what you add.",
  alternates: { canonical: "/store" },
};

function ProductCard({ p }: { p: Product }) {
  const paid = p.price > 0;
  return (
    <div className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-cyan-400 hover:shadow-lg dark:border-slate-800 dark:bg-slate-900 dark:hover:border-cyan-500">
      <div className="mb-2 flex items-center justify-between gap-3">
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:bg-slate-800 dark:text-slate-400">
          {p.categoryLabel}
        </span>
        <span className="shrink-0 text-sm font-bold text-cyan-700 dark:text-cyan-300">{priceLabel(p)}</span>
      </div>
      <h3 className="font-semibold text-slate-900 dark:text-slate-100">{p.name}</h3>
      <p className="mb-3 mt-1 text-sm text-slate-600 dark:text-slate-400">{p.blurb}</p>
      <ul className="mb-4 space-y-1 text-xs text-slate-500 dark:text-slate-400">
        {p.includes.slice(0, 3).map((inc) => (
          <li key={inc} className="flex gap-1.5">
            <span className="text-cyan-500">✓</span>
            <span>{inc}</span>
          </li>
        ))}
      </ul>
      {p.competitorNote && (
        <p className="mb-3 text-xs italic text-slate-400 dark:text-slate-500">{p.competitorNote}</p>
      )}
      <div className="mt-auto">
        {paid ? (
          <BuyButton
            slug={p.slug}
            label={p.billing === "subscription" ? "Subscribe" : "Buy"}
            price={priceLabel(p)}
          />
        ) : (
          <span className="inline-block rounded-lg bg-slate-100 px-3 py-2 text-sm font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">
            Free to use
          </span>
        )}
      </div>
    </div>
  );
}

export default function StorePage() {
  return (
    <PageShell
      crumbs={[
        { name: "Home", path: "/" },
        { name: "Store", path: "/store" },
      ]}
      title="PolySim Store"
      lede={`Every way to power up PolySim — ${PRODUCT_COUNT} tools, credits, kits, services and plans in one place. All 390+ solvers run free in your browser; add compute, premium tools, or a plan only when you need more. Annual plans save 20%.`}
    >
      <div className="mt-10 space-y-14">
        {CATEGORY_ORDER.map((cat) => {
          const items = getProductsByCategory(cat);
          if (!items.length) return null;
          return (
            <section key={cat} id={cat}>
              <div className="mb-5 border-b border-slate-200 pb-2 dark:border-slate-800">
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">{categoryLabel(cat)}</h2>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {items.map((p) => (
                  <ProductCard key={p.slug} p={p} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </PageShell>
  );
}
