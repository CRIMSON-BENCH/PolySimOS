"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  MobileErrorBoundary,
  OfflineGuard,
  MobileSplashGate,
  setupMobileChrome,
} from "@crimson-bench/core/mobile-ui";
import { useDeepLinks } from "@crimson-bench/core/mobile-push";
import { PushWiring } from "./PushWiring";

/**
 * Native-polish + deep-link shell for the Capacitor apps (columns 2 & 3).
 *
 * Everything here is a NO-OP on the web / Android-without-plugins build: the
 * @cb/core kits detect the native runtime lazily, so the browser renders children
 * straight through. On the iOS shell it adds an error boundary, an offline screen,
 * a splash gate that removes the launch white-flash, status-bar styling, and
 * universal-link routing. Push registration (needs the Clerk user JWT) is gated
 * behind `enablePush`, which is only true when Clerk is configured (so a build
 * without Clerk never calls useAuth()).
 *
 * WebGL / compute note: <MobileSplashGate> renders children immediately underneath
 * and only fades its overlay once ready (default: first painted frame), and
 * <OfflineGuard> replaces children only while actually offline — so neither covers
 * a live Studio canvas once the app is ready.
 */
export function MobileShell({
  enablePush,
  children,
}: {
  enablePush: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();

  // Status bar: light icons on the dark header. safeAreaVars:false because
  // globals.css already declares --sat/--sab/--sal/--sar (safe-area lane), so we
  // don't re-inject them — and we omit overlay/background to leave the native
  // capacitor.config StatusBar settings untouched ("don't fight the shell").
  useEffect(() => {
    void setupMobileChrome({ style: "dark", safeAreaVars: false });
  }, []);

  // Universal links (applinks:polysimos.com / www.polysimos.com) → Next router.
  // Auth-independent, so it runs for every visitor.
  useDeepLinks(router);

  return (
    <MobileErrorBoundary>
      <OfflineGuard nativeOnly>
        <MobileSplashGate splash={<PolySplash />}>
          {enablePush ? <PushWiring /> : null}
          {children}
        </MobileSplashGate>
      </OfflineGuard>
    </MobileErrorBoundary>
  );
}

/** Branded launch splash — matches the native splash + the app bg (#020617). */
function PolySplash() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-5 bg-[#020617]">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7c4dff] to-[#22d3ee] text-3xl font-black text-slate-950">
        P
      </span>
      <span className="text-sm font-semibold tracking-wide text-slate-300">PolySim OS</span>
      <span
        className="h-5 w-5 animate-spin rounded-full border-2 border-slate-700 border-t-cyan-400"
        aria-hidden
      />
    </div>
  );
}
