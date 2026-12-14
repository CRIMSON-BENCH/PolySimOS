#!/usr/bin/env node
// PolySim MCP server (BUILD-SPEC §3.9). A minimal Model Context Protocol server over stdio
// (newline-delimited JSON-RPC) that wraps the PolySim Simulation API, so Claude and other MCP
// clients can run simulations. No dependencies — just Node 18+.
//
// Config (Claude Desktop → claude_desktop_config.json):
//   { "mcpServers": { "polysim": {
//       "command": "node", "args": ["/abs/path/to/polysim-mcp.mjs"],
//       "env": { "POLYSIM_API_KEY": "sk_...", "POLYSIM_API_URL": "https://www.polysimos.com/api/v1/simulate" } } } }

import readline from "node:readline";

const API_URL = process.env.POLYSIM_API_URL || "https://www.polysimos.com/api/v1/simulate";
// Base of the v1 REST surface, derived from the simulate URL (or set POLYSIM_API_BASE directly).
const API_BASE = process.env.POLYSIM_API_BASE || API_URL.replace(/\/simulate\/?$/, "") || "https://www.polysimos.com/api/v1";
const API_KEY = process.env.POLYSIM_API_KEY || "";

const TOOLS = [
  {
    name: "simulate",
    description:
      "Run a PolySim simulation and return the result data. ops: 'expr' (sample y=f(x)), " +
      "'step' (2nd-order step response), 'bode' (frequency response), 'fft' (spectrum), " +
      "'ode' (integrate y'=f(y,t) with RK4).",
    inputSchema: {
      type: "object",
      properties: {
        op: { type: "string", enum: ["expr", "step", "bode", "fft", "ode"] },
        params: {
          type: "object",
          description: "Parameters for the op, e.g. {wn:3, zeta:0.3, tEnd:10} for step, or {expr:'sin(x)*exp(-x/4)', lo:0, hi:12} for expr.",
        },
      },
      required: ["op"],
    },
  },
  {
    name: "catalog_search",
    description:
      "Search the PolySim catalog (simulation templates, course problem sets, parameter-sweep packs) " +
      "by free text, domain (CFD/FEA/thermal/circuits/…), and family (tmpl/crse/swep).",
    inputSchema: {
      type: "object",
      properties: {
        q: { type: "string", description: "Free-text query." },
        domain: { type: "string", description: "Filter by domain, e.g. 'CFD'." },
        family: { type: "string", enum: ["tmpl", "crse", "swep"] },
        limit: { type: "number", description: "Max results, 1–50 (default 20)." },
      },
    },
  },
  {
    name: "catalog_get",
    description: "Resolve one PolySim catalog item by slug — returns its full structure (who it's for, what's inside, outcomes, FAQ, price).",
    inputSchema: {
      type: "object",
      properties: { slug: { type: "string", description: "The catalog item slug." } },
      required: ["slug"],
    },
  },
];

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}
const ok = (id, result) => send({ jsonrpc: "2.0", id, result });
const err = (id, code, message) => send({ jsonrpc: "2.0", id, error: { code, message } });

async function callApi(op, params) {
  const res = await fetch(API_URL, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${API_KEY}` },
    body: JSON.stringify({ op, ...(params || {}) }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`PolySim API ${res.status}: ${text.slice(0, 400)}`);
  return text;
}

async function getApi(path) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { authorization: `Bearer ${API_KEY}` },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`PolySim API ${res.status}: ${text.slice(0, 400)}`);
  return text;
}

async function runTool(name, args) {
  if (name === "simulate") return callApi(args.op, args.params);
  if (name === "catalog_search") {
    const qs = new URLSearchParams();
    for (const k of ["q", "domain", "family", "limit"]) {
      if (args[k] !== undefined && args[k] !== null && args[k] !== "") qs.set(k, String(args[k]));
    }
    const q = qs.toString();
    return getApi(`/catalog${q ? `?${q}` : ""}`);
  }
  if (name === "catalog_get") {
    if (!args.slug) throw new Error("`slug` is required.");
    return getApi(`/catalog/${encodeURIComponent(String(args.slug))}`);
  }
  throw new Error(`Unknown tool: ${name}`);
}

const rl = readline.createInterface({ input: process.stdin });
rl.on("line", async (raw) => {
  const line = raw.trim();
  if (!line) return;
  let msg;
  try {
    msg = JSON.parse(line);
  } catch {
    return;
  }
  const { id, method, params } = msg;
  try {
    if (method === "initialize") {
      return ok(id, { protocolVersion: "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "polysim", version: "1.0.0" } });
    }
    if (method === "notifications/initialized" || method === "notifications/cancelled") return;
    if (method === "ping") return ok(id, {});
    if (method === "tools/list") return ok(id, { tools: TOOLS });
    if (method === "tools/call") {
      const name = params?.name;
      const args = params?.arguments || {};
      if (!TOOLS.some((t) => t.name === name)) return err(id, -32602, `Unknown tool: ${name}`);
      if (!API_KEY) return ok(id, { content: [{ type: "text", text: "POLYSIM_API_KEY is not set in this MCP server's env." }], isError: true });
      try {
        const data = await runTool(name, args);
        return ok(id, { content: [{ type: "text", text: data }] });
      } catch (e) {
        return ok(id, { content: [{ type: "text", text: String(e?.message || e) }], isError: true });
      }
    }
    if (id !== undefined) return err(id, -32601, `Method not found: ${method}`);
  } catch (e) {
    if (id !== undefined) return err(id, -32603, String(e?.message || e));
  }
});
