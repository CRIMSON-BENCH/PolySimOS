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
      if (name !== "simulate") return err(id, -32602, `Unknown tool: ${name}`);
      if (!API_KEY) return ok(id, { content: [{ type: "text", text: "POLYSIM_API_KEY is not set in this MCP server's env." }], isError: true });
      try {
        const data = await callApi(args.op, args.params);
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
