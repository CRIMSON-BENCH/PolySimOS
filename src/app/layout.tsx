import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ChromeGate } from "@/components/ChromeGate";
import { ChatWidget } from "@/components/ChatWidget";
import { MobileShell } from "@/components/MobileShell";
import { ConversionTracker } from "@/components/ConversionTracker";
import { AuthProvider } from "@/lib/auth";
import { ClerkProvider } from "@clerk/nextjs";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { organizationLd, webApplicationLd } from "@crimson-bench/core/seo";

const clerkConfigured = !!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

export const metadata: Metadata = {
  metadataBase: new URL("https://www.polysimos.com"),
  title: {
    default: "PolySim OS — The Everything Engine for Simulation",
    template: "%s | PolySim OS",
  },
  description:
    "Connect physics, biology, chemistry, and math in one AI-powered, browser-based simulation workspace. WebGPU-accelerated. Local rendering free forever.",
  keywords: [
    "browser simulation",
    "WebGPU simulation",
    "physics simulation online",
    "CFD in browser",
    "FEA online",
    "multiphysics simulation",
    "AI simulation copilot",
  ],
  openGraph: {
    title: "PolySim OS — The Everything Engine for Simulation",
    description:
      "Physics, biology, chemistry, and math in one AI-powered node graph. Runs in your browser. Free forever locally.",
    siteName: "PolySim OS",
    type: "website",
    url: "https://www.polysimos.com",
  },
  twitter: {
    card: "summary_large_image",
    title: "PolySim OS — The Everything Engine for Simulation",
    description:
      "Physics, biology, chemistry, and math in one AI-powered browser workspace.",
  },
};

// viewport-fit:cover lets env(safe-area-inset-*) resolve to real values inside the
// edge-to-edge iOS WebView — required by the CB universal mobile safe-area standard.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

const SITE = "https://www.polysimos.com";
const JSON_LD = [
  organizationLd({ name: "PolySim OS", url: SITE, logo: `${SITE}/icon.png` }),
  webApplicationLd({
    name: "PolySim OS",
    url: SITE,
    description:
      "The browser MATLAB — in-browser simulation and visual computing across 20+ domains. WebGPU-accelerated. Free local compute; token-metered AI and cloud compute.",
    category: "DeveloperApplication",
    offers: [{ price: "0" }, { price: "9" }, { price: "29" }, { price: "99" }, { price: "299" }],
  }),
];

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-white text-slate-900 antialiased dark:bg-slate-950 dark:text-slate-100">
        {JSON_LD.map((ld, i) => (
          <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld) }} />
        ))}
        {/* iOS App detection: the Capacitor WebView appends "PolySimiOS" to its
            user-agent (see capacitor.config.ts). Setting data-app="ios" before
            paint lets globals.css hide all purchase/pricing UI, so the iOS build
            is a free companion with no in-app purchases (App Store Guideline 3.1.1). */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(/PolySimiOS/.test(navigator.userAgent)){document.documentElement.setAttribute('data-app','ios')}}catch(e){}`,
          }}
        />
        <AuthProvider>
          <MobileShell enablePush={clerkConfigured}>
            <ChromeGate><Navbar /></ChromeGate>
            <main data-app-shell className="min-h-screen">{children}</main>
            <ChromeGate><Footer /></ChromeGate>
            <ChromeGate><ChatWidget /></ChromeGate>
          </MobileShell>
        </AuthProvider>
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  if (clerkConfigured) {
    return (
      <ClerkProvider
        appearance={{ variables: { colorPrimary: "#0891b2" } }}
        signInFallbackRedirectUrl="/dashboard"
        signUpFallbackRedirectUrl="/dashboard"
      >
        <Shell>{children}</Shell>
        <ConversionTracker />
      </ClerkProvider>
    );
  }
  return <Shell>{children}</Shell>;
}
