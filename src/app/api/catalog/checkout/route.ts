import { NextResponse } from "next/server";
import { getStripe, siteBaseUrl } from "@/lib/stripe";
import { getCatalogItem, grantKeyFor } from "@/lib/catalog";
import { isBlockedBot } from "@/lib/botid";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Checkout for a catalog item (sim template / problem set / study pack). One-time payment; the
// Stripe webhook records the entitlement under grantKey `product:{slug}`, which the signed-URL
// download gate (/api/download) then honors (BUILD-SPEC §3.4 + §3.5).
export async function POST(req: Request) {
  if (await isBlockedBot()) return NextResponse.json({ error: "Request blocked." }, { status: 403 });

  const stripe = getStripe();
  if (!stripe) {
    return NextResponse.json({ error: "Checkout isn't configured yet.", code: "unavailable" }, { status: 503 });
  }

  let slug = "", email: string | undefined;
  try {
    const b = (await req.json()) as { slug?: string; email?: string };
    slug = String(b.slug ?? "").trim();
    email = b.email;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const item = await getCatalogItem(slug);
  if (!item) return NextResponse.json({ error: "Unknown product." }, { status: 404 });

  const base = siteBaseUrl();
  const grantKey = grantKeyFor(item.slug);
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: Math.round(item.price * 100),
            product_data: { name: item.title, description: item.summary },
          },
        },
      ],
      success_url: `${base}/unlocked?k=${encodeURIComponent(grantKey)}&next=${encodeURIComponent(`/catalog/${item.slug}`)}`,
      cancel_url: `${base}/catalog/${item.slug}`,
      metadata: { grantKey, app_id: "poly", family: item.family, catalog: "sim", seo_slug: item.slug, ...(email ? { email } : {}) },
      ...(email ? { customer_email: email } : {}),
      allow_promotion_codes: true,
    });
    return NextResponse.json({ url: session.url });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message || "Checkout failed." }, { status: 500 });
  }
}
