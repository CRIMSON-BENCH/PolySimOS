import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

// Routes that require a signed-in user. Everything else stays public.
const isProtectedRoute = createRouteMatcher(["/dashboard(.*)"]);

// Enable Clerk only when BOTH keys are present AND the publishable key is
// well-formed (pk_test_/pk_live_). A missing or malformed publishable key makes
// the middleware a graceful no-op instead of throwing on every request
// ("Publishable key not valid" -> MIDDLEWARE_INVOCATION_FAILED), so a Clerk
// misconfiguration can never take the whole site down. Set valid keys in
// Vercel + redeploy to activate — no code change needed.
const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY ?? "";
const clerkConfigured =
  !!process.env.CLERK_SECRET_KEY && /^pk_(test|live)_/.test(publishableKey);

export default clerkConfigured
  ? clerkMiddleware(async (auth, req) => {
      if (isProtectedRoute(req)) await auth.protect();
    })
  : function noopMiddleware() {};

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
