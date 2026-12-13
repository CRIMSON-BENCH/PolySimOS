import { NextResponse } from "next/server";
import { getWallet } from "@crimson-bench/core/wallet";
import { getAuthedUserId } from "@crimson-bench/core/auth";
import { APP_ID } from "@/lib/downloads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// The signed-in user's spendable Compute Token balance (BUILD-SPEC §3.3), read from
// the shared @cb/core wallet service. Returns configured:false when the wallet service
// isn't wired yet (so the dashboard simply hides the balance) — never an error.
export async function GET() {
  const userId = await getAuthedUserId().catch(() => null);
  if (!userId) return NextResponse.json({ configured: false, signedIn: false });

  const wallet = getWallet(APP_ID);
  if (!wallet.configured) return NextResponse.json({ configured: false, signedIn: true });

  try {
    const balance = await wallet.balance(userId);
    return NextResponse.json({ configured: true, signedIn: true, balance });
  } catch {
    // Wallet service reachable but the call failed — show the card without a number.
    return NextResponse.json({ configured: true, signedIn: true, balance: null });
  }
}
