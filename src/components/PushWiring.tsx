"use client";

import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { PushRegistrar } from "@crimson-bench/core/mobile-push";

/**
 * Headless push registration (column 3). Rendered only when Clerk is configured
 * (it needs the user JWT via getToken). Registers the device token with the shared
 * wallet (POST /api/push/register) and routes a notification tap through the Next
 * router using the kit's default convention:
 *   receipt | purchase | credit | topup → /wallet  (redirects to /dashboard)
 *   reengagement | home                 → /
 * No-op off the native shell. Universal/deep links are handled once in MobileShell
 * (useDeepLinks), so this component does not also enable them.
 */
export function PushWiring() {
  const { getToken } = useAuth();
  const router = useRouter();
  return <PushRegistrar appId="poly" getToken={getToken} router={router} />;
}
