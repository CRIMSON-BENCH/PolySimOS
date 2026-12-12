import { NextResponse } from "next/server";
import { getStripe, siteBaseUrl } from "@/lib/stripe";
import { getAuthedUser } from "@/lib/downloads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Open the Stripe billing portal so a subscriber can update their card, see invoices,
// or cancel — the self-serve manage-subscription surface (BUILD-SPEC §3.4). The customer
// is resolved by the signed-in user's email (checkout attaches customer_email, so Stripe
// has a customer on file after the first purchase).
export async function POST() {
  const stripe = getStripe();
  if (!stripe) {
    return NextResponse.json({ error: "Billing isn't configured yet." }, { status: 503 });
  }

  const user = await getAuthedUser();
  if (!user) return NextResponse.json({ error: "Please sign in to manage billing." }, { status: 401 });
  if (!user.email) {
    return NextResponse.json({ error: "No email on file to look up your billing account." }, { status: 400 });
  }

  try {
    const customers = await stripe.customers.list({ email: user.email, limit: 1 });
    const customer = customers.data[0];
    if (!customer) {
      return NextResponse.json(
        { error: "No billing account found for your email yet — make a purchase first." },
        { status: 404 },
      );
    }
    const session = await stripe.billingPortal.sessions.create({
      customer: customer.id,
      return_url: `${siteBaseUrl()}/dashboard`,
    });
    return NextResponse.json({ url: session.url });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message || "Could not open billing." }, { status: 500 });
  }
}
