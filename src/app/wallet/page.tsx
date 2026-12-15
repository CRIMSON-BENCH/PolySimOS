import { redirect } from "next/navigation";

// Stable deep-link / push target. The shared push kit routes purchase / credit /
// top-up notification taps to /wallet; PolySim's wallet view is the dashboard
// (compute-token balance + "Top up"), so send /wallet there.
export default function WalletRedirect() {
  redirect("/dashboard");
}
