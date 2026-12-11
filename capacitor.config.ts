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
  ios: {
    backgroundColor: "#020617",
    contentInset: "always",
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
