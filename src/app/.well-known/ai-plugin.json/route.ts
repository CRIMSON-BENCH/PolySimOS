// Standard plugin discovery path: GET /.well-known/ai-plugin.json. Serves the PolySim connector
// manifest so ecosystem crawlers and Claude connector setup can find PolySim at the conventional
// location (BUILD-SPEC §3.9).
import { NextResponse } from "next/server";
import { buildPluginManifest } from "@/lib/plugin-manifest";

export const dynamic = "force-static";

export function GET() {
  return NextResponse.json(buildPluginManifest());
}
