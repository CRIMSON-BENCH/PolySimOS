// The PolySim connector / plugin manifest (BUILD-SPEC §3.9), in one place so the standard
// discovery path (/.well-known/ai-plugin.json) serves a single descriptor. Describes the MCP
// server, the REST API + its OpenAPI spec, and bearer (API-key) auth so PolySim can be added as a
// Claude connector and listed across the AI ecosystem.
const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.polysimos.com";

export function buildPluginManifest() {
  return {
    schema_version: "v1",
    name_for_human: "PolySim",
    name_for_model: "polysim",
    description_for_human: "Run simulations from code and search the PolySim catalog — the everything engine for simulation.",
    description_for_model:
      "PolySim exposes simulation + catalog tools, token-metered per the authenticated user: simulate (run a numeric op — expr/step/bode/fft/ode — and return the result), catalog_search (search simulation templates, course problem sets, and parameter-sweep packs by text/domain/family), catalog_get (resolve one catalog item by slug with its full structure). Every call needs a PolySim API key and is metered against the key owner's token wallet (402 when unfunded), rate-limited to 60 req/min per key.",
    mcp: { transport: "streamable-http", url: `${SITE}/api/mcp` },
    auth: { type: "bearer", description: "A PolySim API key (sk_…), created at /developers/api." },
    api: {
      type: "openapi",
      url: `${SITE}/api/v1/openapi.json`,
      index: `${SITE}/api/v1`,
      simulate: { method: "POST", url: `${SITE}/api/v1/simulate` },
      catalog_search: { method: "GET", url: `${SITE}/api/v1/catalog` },
      catalog_get: { method: "GET", url: `${SITE}/api/v1/catalog/{slug}` },
    },
    tools: ["simulate", "catalog_search", "catalog_get"],
    docs_url: `${SITE}/developers/api`,
    contact_email: "support@polysimos.com",
  };
}
