# PolySim MCP server

A Model Context Protocol server (stdio) that lets Claude and other MCP clients run PolySim
simulations through the [Simulation API](https://www.polysimos.com/developers/api). No
dependencies — Node 18+.

## Tools

- **`simulate`** — run a simulation and return the result. ops:
  - `expr` — sample `y=f(x)` over `[lo,hi]` → `{ xs, ys }`
  - `step` — 2nd-order step response → `{ xs, ys }`
  - `bode` — frequency response → `{ w, magDb, phaseDeg }`
  - `fft` — single-sided spectrum → `{ freq, mag }`
  - `ode` — integrate `y'=f(y,t)` with RK4 → `{ ts, ys }`
- **`catalog_search`** — search the catalog (templates · course problem sets · parameter-sweep
  packs) by `q` / `domain` / `family` → compact hits.
- **`catalog_get`** — resolve one catalog item by `slug` → its full structure.

These are in parity with the [hosted MCP server](#hosted-mcp-connector) and the REST API.

## Claude Desktop

Add to `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "polysim": {
      "command": "node",
      "args": ["/absolute/path/to/mcp/polysim-mcp.mjs"],
      "env": {
        "POLYSIM_API_KEY": "sk_your_key",
        "POLYSIM_API_URL": "https://www.polysimos.com/api/v1/simulate"
      }
    }
  }
}
```

Then ask Claude, e.g. *"simulate the step response of a system with ωn=3 and ζ=0.3"* and it
will call the `simulate` tool.

(`POLYSIM_API_BASE` overrides the REST base the catalog tools call; it defaults to the
`/api/v1` root derived from `POLYSIM_API_URL`.)

## Hosted MCP connector

No local process needed — PolySim also hosts the MCP server over Streamable HTTP at
`https://www.polysimos.com/api/mcp`, with the same API-key auth and the same three tools. Add it
as a Claude connector:

```json
{
  "mcpServers": {
    "polysim": {
      "transport": "streamable-http",
      "url": "https://www.polysimos.com/api/mcp",
      "headers": { "Authorization": "Bearer sk_your_key" }
    }
  }
}
```

The connector manifest is published at `https://www.polysimos.com/.well-known/ai-plugin.json`,
and the OpenAPI 3.1 spec at `https://www.polysimos.com/api/v1/openapi.json`.

## Smoke test

```bash
printf '%s\n%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' \
  | node mcp/polysim-mcp.mjs
```

Get an API key from your PolySim account; the key maps to your token wallet and each call is
metered (local in-browser compute stays free).
