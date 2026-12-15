import { NextResponse } from "next/server";

export const dynamic = "force-static";

// Apple App Site Association — enables iOS Universal Links so https://polysimos.com/*
// and https://www.polysimos.com/* open directly in the PolySim app. Served as
// application/json at /.well-known/apple-app-site-association via a route handler
// (not a public/ file) to guarantee the Content-Type and avoid any static-serving
// MIME ambiguity. appID = <AppleTeamID>.<bundleId>. The app's Associated Domains
// entitlement must list applinks:polysimos.com and applinks:www.polysimos.com.
const AASA = {
  applinks: {
    apps: [],
    details: [
      {
        appID: "JU96628V6R.com.polysimos.app",
        paths: ["*"],
      },
    ],
  },
};

export function GET() {
  return NextResponse.json(AASA, {
    headers: { "Cache-Control": "public, max-age=3600" },
  });
}
