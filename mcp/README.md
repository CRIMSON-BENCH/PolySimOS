# PolySim MCP server

A Model Context Protocol server (stdio) that lets Claude and other MCP clients run PolySim
simulations through the [Simulation API](https://www.polysimos.com/developers/api). No
dependencies — Node 18+.

## Tool

- **`simulate`** — run a simulation and return the result. ops:
  - `expr` — sample `y=f(x)` over `[lo,hi]` → `{ xs, ys }`
  - `step` — 2nd-order step response → `{ xs, ys }`
  - `bode` — frequency response → `{ w, magDb, phaseDeg }`
  - `fft` — single-sided spectrum → `{ freq, mag }`
  - `ode` — integrate `y'=f(y,t)` with RK4 → `{ ts, ys }`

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

## Smoke test

```bash
printf '%s\n%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' \
  | node mcp/polysim-mcp.mjs
```

Get an API key from your PolySim account; the key maps to your token wallet and each call is
metered (local in-browser compute stays free).
