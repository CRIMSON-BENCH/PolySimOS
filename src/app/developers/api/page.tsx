import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Simulation API — run PolySim programmatically",
  description:
    "Simulation-as-an-API: a metered REST endpoint to run PolySim simulations from code, plus an MCP server for Claude and Jupyter/MATLAB clients. Keyed, token-metered, rate-limited.",
  alternates: { canonical: "/developers/api" },
};

const OPS: [string, string, string][] = [
  ["expr", "Sample y=f(x) over a range", "{ expr, var?, lo, hi, n? } → { xs, ys }"],
  ["step", "2nd-order step response", "{ wn, zeta, tEnd?, n? } → { xs, ys }"],
  ["bode", "Frequency response", "{ wn, zeta } → { w, magDb, phaseDeg }"],
  ["fft", "Single-sided spectrum", "{ signal:number[], sampleRate? } → { freq, mag }"],
  ["ode", "Integrate y'=f(y,t) (RK4)", "{ f, y0, tEnd, dt? } → { ts, ys }"],
];

const TIERS: [string, string, string][] = [
  ["Starter", "$99/mo", "10k calls/mo · 60 req/min"],
  ["Pro", "$299/mo", "100k calls/mo · higher limits"],
  ["Scale", "$999/mo", "1M calls/mo · priority + SLA"],
];

function Code({ children }: { children: string }) {
  return <pre className="mt-2 overflow-x-auto rounded-lg border border-white/10 bg-black/40 p-3 font-mono text-xs leading-relaxed text-slate-200">{children}</pre>;
}

export default function ApiDocsPage() {
  return (
    <main className="min-h-screen bg-[#0b0a1a] text-slate-100">
      <section className="mx-auto max-w-4xl px-4 py-14 md:py-20">
        <div className="mb-10 max-w-2xl">
          <span className="inline-block rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-slate-300">
            Simulation-as-an-API · MCP · Jupyter · MATLAB
          </span>
          <h1 className="mt-4 bg-gradient-to-r from-[#7c4dff] to-[#22d3ee] bg-clip-text text-4xl font-black tracking-tight text-transparent sm:text-5xl">
            Run PolySim from anywhere
          </h1>
          <p className="mt-4 text-lg text-slate-400">
            A metered REST endpoint to run simulations from code, an MCP server so Claude can call
            them, and thin Python / MATLAB clients. Keyed, token-metered, and rate-limited — local
            in-browser compute stays free; the API is cloud compute.
          </p>
        </div>

        <h2 className="mb-2 text-xl font-semibold text-white">Endpoint</h2>
        <p className="text-sm text-slate-400">
          <code className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-cyan-300">POST /api/v1/simulate</code> —
          authenticate with your key via <code className="text-cyan-300">Authorization: Bearer &lt;key&gt;</code> or <code className="text-cyan-300">x-api-key</code>.
          A <code className="text-cyan-300">GET</code> returns the live op reference.
        </p>

        <h2 className="mb-2 mt-8 text-xl font-semibold text-white">Operations</h2>
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-left text-sm">
            <thead className="bg-white/5 text-slate-400">
              <tr><th className="px-3 py-2">op</th><th className="px-3 py-2">what</th><th className="px-3 py-2">params → result</th></tr>
            </thead>
            <tbody>
              {OPS.map(([op, what, sig]) => (
                <tr key={op} className="border-t border-white/5">
                  <td className="px-3 py-2 font-mono text-cyan-300">{op}</td>
                  <td className="px-3 py-2 text-slate-300">{what}</td>
                  <td className="px-3 py-2 font-mono text-[12px] text-slate-400">{sig}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h2 className="mb-2 mt-8 text-xl font-semibold text-white">Examples</h2>
        <p className="text-sm font-medium text-slate-300">cURL</p>
        <Code>{`curl -X POST https://www.polysimos.com/api/v1/simulate \\
  -H "Authorization: Bearer sk_your_key" \\
  -H "content-type: application/json" \\
  -d '{"op":"step","wn":3,"zeta":0.3,"tEnd":10}'`}</Code>
        <p className="mt-4 text-sm font-medium text-slate-300">JavaScript</p>
        <Code>{`const r = await fetch("https://www.polysimos.com/api/v1/simulate", {
  method: "POST",
  headers: { "content-type": "application/json", authorization: "Bearer sk_your_key" },
  body: JSON.stringify({ op: "ode", f: "-y + sin(t)", y0: 0, tEnd: 20 }),
});
const { data } = await r.json(); // { ts, ys }`}</Code>
        <p className="mt-4 text-sm font-medium text-slate-300">Python / Jupyter (clients/polysim.py)</p>
        <Code>{`from polysim import PolySim
ps = PolySim("sk_your_key")
d = ps.step(wn=3, zeta=0.3)
import matplotlib.pyplot as plt
plt.plot(d["xs"], d["ys"]); plt.show()`}</Code>
        <p className="mt-4 text-sm font-medium text-slate-300">MATLAB (clients/polysim.m)</p>
        <Code>{`d = polysim_simulate('step', struct('wn',3,'zeta',0.3), 'sk_your_key');
plot(d.xs, d.ys); grid on`}</Code>

        <h2 className="mb-2 mt-8 text-xl font-semibold text-white">Claude (MCP)</h2>
        <p className="text-sm text-slate-400">Add the PolySim MCP server to Claude Desktop (see <code className="text-cyan-300">mcp/README.md</code>):</p>
        <Code>{`{
  "mcpServers": {
    "polysim": {
      "command": "node",
      "args": ["/abs/path/to/mcp/polysim-mcp.mjs"],
      "env": { "POLYSIM_API_KEY": "sk_your_key" }
    }
  }
}`}</Code>
        <p className="mt-2 text-sm text-slate-400">Then ask Claude to run a simulation; it calls the <code className="text-cyan-300">simulate</code> tool.</p>
        <p className="mt-3 text-sm text-slate-400">
          Or add the <strong className="text-slate-200">hosted</strong> MCP server as a Claude connector — no local process:
        </p>
        <Code>{`{ "mcpServers": { "polysim": {
  "transport": "streamable-http",
  "url": "https://www.polysimos.com/api/mcp",
  "headers": { "Authorization": "Bearer sk_your_key" }
} } }`}</Code>
        <p className="mt-2 text-sm text-slate-400">
          The hosted server exposes <code className="text-cyan-300">simulate</code>, <code className="text-cyan-300">catalog_search</code>, and <code className="text-cyan-300">catalog_get</code> — in parity with the REST API.
        </p>

        <h2 className="mb-2 mt-8 text-xl font-semibold text-white">Catalog API</h2>
        <p className="text-sm text-slate-400">
          Search the simulation catalog (templates · course problem sets · parameter-sweep packs) and resolve items — keyed, metered, and rate-limited like <code className="text-cyan-300">/simulate</code>.
        </p>
        <Code>{`# search
curl "https://www.polysimos.com/api/v1/catalog?q=heat&domain=thermal&limit=10" \\
  -H "Authorization: Bearer sk_your_key"
# resolve one item
curl https://www.polysimos.com/api/v1/catalog/heat-sink-thermal \\
  -H "Authorization: Bearer sk_your_key"`}</Code>

        <h2 className="mb-2 mt-8 text-xl font-semibold text-white">Spec &amp; discovery</h2>
        <p className="text-sm text-slate-400">
          OpenAPI 3.1: <code className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-cyan-300">GET /api/v1/openapi.json</code> ·
          API index: <code className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-cyan-300">GET /api/v1</code> ·
          connector manifest: <code className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-cyan-300">GET /.well-known/ai-plugin.json</code>.
        </p>

        <h2 className="mb-3 mt-8 text-xl font-semibold text-white">Pricing</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {TIERS.map(([name, price, detail]) => (
            <div key={name} className="rounded-xl border border-white/10 bg-[#0d0c1d] p-4">
              <p className="text-sm font-semibold text-white">{name}</p>
              <p className="mt-1 text-2xl font-black text-transparent bg-gradient-to-r from-[#7c4dff] to-[#22d3ee] bg-clip-text">{price}</p>
              <p className="mt-1 text-xs text-slate-400">{detail}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-sm text-slate-400">
          Calls are metered against your token wallet. See <Link href="/pricing" className="text-cyan-400 underline">pricing</Link> for plans and usage.
        </p>
      </section>
    </main>
  );
}
