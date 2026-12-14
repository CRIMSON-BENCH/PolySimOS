// OpenAPI 3.1 spec for the PolySim public API. Served at GET /api/v1/openapi.json and referenced
// by the plugin manifest + the /.well-known descriptor, so the REST surface is machine-
// discoverable (BUILD-SPEC §3.9).
import { NextResponse } from "next/server";

export const dynamic = "force-static";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.polysimos.com";

export function GET() {
  const spec = {
    openapi: "3.1.0",
    info: {
      title: "PolySim API",
      version: "1.0.0",
      description:
        "Run simulations from code and search the PolySim catalog. Every endpoint authenticates with a PolySim API key (bearer or x-api-key), is token-metered against the key owner's wallet (402 when unfunded), and is rate-limited to 60 requests/minute per key.",
      contact: { name: "PolySim", url: `${SITE}/developers/api`, email: "support@polysimos.com" },
    },
    servers: [{ url: SITE }],
    security: [{ bearerAuth: [] }],
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", description: "A PolySim API key (sk_…). May also be sent as the x-api-key header." },
      },
      responses: {
        Unauthorized: { description: "auth_required — invalid or missing API key." },
        PaymentRequired: { description: "insufficient_tokens — the key owner's wallet is unfunded." },
        RateLimited: { description: "rate_limited — 60 req/min per key exceeded." },
        BadRequest: { description: "The request body or parameters failed validation." },
        NotFound: { description: "not_found — no item for the given slug." },
      },
      schemas: {
        CatalogHit: {
          type: "object",
          properties: {
            slug: { type: "string" },
            title: { type: "string" },
            family: { type: "string", enum: ["tmpl", "crse", "swep"] },
            domain: { type: "string" },
            price: { type: "number" },
            summary: { type: "string" },
          },
        },
      },
    },
    paths: {
      "/api/v1/simulate": {
        get: {
          operationId: "simulateOps",
          summary: "List the available simulation ops (no compute, no auth).",
          security: [],
          responses: { "200": { description: "Op reference + an example request.", content: { "application/json": { schema: { type: "object" } } } } },
        },
        post: {
          operationId: "runSimulation",
          summary: "Run a simulation op (expr/step/bode/fft/ode) and return the numeric result.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["op"],
                  properties: {
                    op: { type: "string", enum: ["expr", "step", "bode", "fft", "ode"] },
                    expr: { type: "string", description: "expr/ode: the expression." },
                    var: { type: "string", description: "expr: independent variable (default x)." },
                    lo: { type: "number" },
                    hi: { type: "number" },
                    n: { type: "integer" },
                    wn: { type: "number", description: "step/bode: natural frequency." },
                    zeta: { type: "number", description: "step/bode: damping ratio." },
                    tEnd: { type: "number" },
                    wMin: { type: "number" },
                    wMax: { type: "number" },
                    signal: { type: "array", items: { type: "number" }, description: "fft: 2–16384 samples." },
                    sampleRate: { type: "number" },
                    f: { type: "string", description: "ode: dy/dt as an expression in y and t." },
                    y0: { type: "number" },
                    dt: { type: "number" },
                  },
                },
              },
            },
          },
          responses: {
            "200": { description: "{ ok, op, data, tokensCharged }.", content: { "application/json": { schema: { type: "object" } } } },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "402": { $ref: "#/components/responses/PaymentRequired" },
            "429": { $ref: "#/components/responses/RateLimited" },
          },
        },
      },
      "/api/v1/catalog": {
        get: {
          operationId: "searchCatalog",
          summary: "Search the catalog by text / domain / family.",
          parameters: [
            { name: "q", in: "query", schema: { type: "string" }, description: "Free-text query." },
            { name: "domain", in: "query", schema: { type: "string" }, description: "e.g. CFD, FEA, thermal." },
            { name: "family", in: "query", schema: { type: "string", enum: ["tmpl", "crse", "swep"] } },
            { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 50, default: 20 } },
          ],
          responses: {
            "200": {
              description: "{ ok, count, results: CatalogHit[], tokensCharged }.",
              content: {
                "application/json": {
                  schema: { type: "object", properties: { ok: { type: "boolean" }, count: { type: "integer" }, results: { type: "array", items: { $ref: "#/components/schemas/CatalogHit" } }, tokensCharged: { type: "number" } } },
                },
              },
            },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "402": { $ref: "#/components/responses/PaymentRequired" },
            "429": { $ref: "#/components/responses/RateLimited" },
          },
        },
        post: {
          operationId: "searchCatalogPost",
          summary: "Search the catalog (JSON body form of the GET query).",
          requestBody: {
            required: false,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    q: { type: "string" },
                    domain: { type: "string" },
                    family: { type: "string", enum: ["tmpl", "crse", "swep"] },
                    limit: { type: "integer", minimum: 1, maximum: 50, default: 20 },
                  },
                },
              },
            },
          },
          responses: {
            "200": { description: "{ ok, count, results: CatalogHit[], tokensCharged }.", content: { "application/json": { schema: { type: "object" } } } },
            "400": { $ref: "#/components/responses/BadRequest" },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "402": { $ref: "#/components/responses/PaymentRequired" },
            "429": { $ref: "#/components/responses/RateLimited" },
          },
        },
      },
      "/api/v1/catalog/{slug}": {
        get: {
          operationId: "getCatalogItem",
          summary: "Resolve one catalog item by slug (full structure).",
          parameters: [{ name: "slug", in: "path", required: true, schema: { type: "string" } }],
          responses: {
            "200": { description: "{ ok, item, tokensCharged }.", content: { "application/json": { schema: { type: "object" } } } },
            "401": { $ref: "#/components/responses/Unauthorized" },
            "402": { $ref: "#/components/responses/PaymentRequired" },
            "404": { $ref: "#/components/responses/NotFound" },
            "429": { $ref: "#/components/responses/RateLimited" },
          },
        },
      },
    },
  };
  return NextResponse.json(spec);
}
