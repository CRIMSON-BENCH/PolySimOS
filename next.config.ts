import type { NextConfig } from "next";

// IP protection (BUILD-SPEC §3.5): production browser source maps OFF so app logic is not
// exposed in the browser, plus baseline security headers. Vercel Firewall + BotID rules are
// configured in the Vercel dashboard / vercel.json; BotID server checks run in the sensitive
// routes (src/lib/botid.ts). The ~30K public SEO pages stay crawlable — only paid asset
// bytes are gated (src/app/api/download + /api/blob).
const nextConfig: NextConfig = {
  // The 3D viz engine (src/lib/viz3d, src/components/viz/Scene3D) ships as ESM from
  // three + react-three-fiber/drei, and the WebXR mode adds @react-three/xr (+ its
  // @pmndrs ESM deps and meshline); transpile them all so Next bundles them cleanly.
  transpilePackages: [
    "three",
    "@react-three/fiber",
    "@react-three/drei",
    "@react-three/xr",
    "@pmndrs/xr",
    "@pmndrs/pointer-events",
    "meshline",
  ],
  images: {
    unoptimized: true,
  },
  productionBrowserSourceMaps: false,
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-DNS-Prefetch-Control", value: "on" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        // Never cache or frame the authed app surface or the gated APIs.
        source: "/api/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
      {
        source: "/dashboard/:path*",
        headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }],
      },
    ];
  },
};

export default nextConfig;
