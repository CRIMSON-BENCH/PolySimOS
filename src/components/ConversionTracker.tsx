"use client";

import { useEffect } from "react";
import { useUser } from "@clerk/nextjs";
import { trackSignup } from "@/lib/analytics";

// Fires the `signup` conversion event exactly once per new account. Clerk redirects a new user
// to /dashboard after sign-up (signUpFallbackRedirectUrl in layout.tsx), so by the time this
// mounts the user object is available. We only count genuinely new accounts (created in the last
// 10 minutes) and guard with localStorage so a returning user or a page refresh never re-fires.
//
// Mounted ONLY inside <ClerkProvider> (see layout.tsx), so useUser always has its provider.
export function ConversionTracker(): null {
  const { isLoaded, isSignedIn, user } = useUser();

  useEffect(() => {
    if (!isLoaded || !isSignedIn || !user) return;
    const key = `polysim:signup-tracked:${user.id}`;
    try {
      if (localStorage.getItem(key)) return;
      const createdAt = user.createdAt ? new Date(user.createdAt).getTime() : 0;
      if (createdAt && Date.now() - createdAt < 10 * 60 * 1000) trackSignup();
      localStorage.setItem(key, "1");
    } catch {
      /* storage blocked (private mode / SSR) — skip, never break the page */
    }
  }, [isLoaded, isSignedIn, user]);

  return null;
}
