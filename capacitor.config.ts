import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.polysimos.app",
  appName: "PolySim OS",
  webDir: "www",
  server: {
    // The splash (www/index.html) redirects to the live site; allow the app
    // WebView to navigate the live domain, Stripe, Google, and Supabase.
    allowNavigation: [
      "polysimos.com",
      "*.polysimos.com",
      "*.stripe.com",
      "*.google.com",
      "*.supabase.co",
    ],
  },
  // StatusBar overlays the WebView so the web layer owns the top inset; the
  // transparent bar + DARK content keep the status strip on-brand over the dark
  // site. CB universal mobile safe-area standard — see mobile-safe-area-standard.md.
  plugins: {
    StatusBar: { overlaysWebView: true, style: "DARK", backgroundColor: "#00000000" },
    // Keep the native splash up until <MobileSplashGate> hides it from the web layer
    // — removes the launch white-flash (mobile-polish-kit-handover.md).
    SplashScreen: { launchAutoHide: false, backgroundColor: "#020617" },
    // Show push banners while the app is foregrounded (cb-core mobile-push).
    PushNotifications: { presentationOptions: ["badge", "sound", "alert"] },
  },
  ios: {
    backgroundColor: "#020617",
    // contentInset "never": the web content owns the iOS safe-area insets (status
    // bar / Dynamic Island / home indicator), not the WebView — single source of
    // truth for the env(safe-area-inset-*) CSS in globals.css.
    contentInset: "never",
    // Tag the WebView user-agent so the site can detect it's running inside the
    // iOS app and switch to free-companion mode (hides all purchase/pricing UI
    // for App Store Guideline 3.1.1). See src/app/layout.tsx + globals.css.
    appendUserAgent: "PolySimiOS",
  },
  android: {
    backgroundColor: "#0B0A1A",
    // Distinct from the iOS tag on purpose: the free-companion gating (App Store
    // Guideline 3.1.1) keys off "PolySimiOS" only, so the Android app stays
    // full-commerce. "PolySimAndroid" just lets the site detect the native app.
    appendUserAgent: "PolySimAndroid",
  },
};

export default config;
