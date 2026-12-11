import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Toolboxes — matrix, signal, control, stats",
  description:
    "PolySim toolboxes: a matrix core, signal processing (FFT, windows, convolution), control (step response, Bode, poles), and statistics — all callable from the Live Editor notebook.",
  alternates: { canonical: "/toolboxes" },
};

const TOOLBOXES: { name: string; blurb: string; fns: { sig: string; desc: string }[] }[] = [
  {
    name: "Matrix core",
    blurb: "Linear algebra beyond solve/inverse.",
    fns: [
      { sig: "mul(A,B), inv(A), solve(A,b), det(A)", desc: "multiply, invert, solve Ax=b, determinant" },
      { sig: "transpose(A), eye(n), diag(x)", desc: "transpose, identity, diagonal ↔ vector" },
      { sig: "trace(A), norm(A), dot(a,b), cross(a,b)", desc: "trace, Frobenius/L2 norm, dot, 3-D cross" },
      { sig: "eig(A)", desc: "eigenvalues of a symmetric matrix (Jacobi)" },
    ],
  },
  {
    name: "Signal processing",
    blurb: "Spectra, windows, and filtering.",
    fns: [
      { sig: "fft(x, sampleRate?)", desc: "single-sided magnitude spectrum (radix-2 FFT)" },
      { sig: "hann(n), hamming(n), blackman(n)", desc: "window functions" },
      { sig: "conv(a,b)", desc: "discrete convolution" },
    ],
  },
  {
    name: "Control systems",
    blurb: "Second-order system analysis.",
    fns: [
      { sig: "stepResponse(wn, zeta, tEnd, n)", desc: "unit-step response → {xs, ys}" },
      { sig: "bode(wn, zeta)", desc: "frequency response → {w, magDb, phaseDeg}" },
      { sig: "poles(wn, zeta)", desc: "closed-form pole locations" },
    ],
  },
  {
    name: "Statistics",
    blurb: "Summaries, fits, and sampling.",
    fns: [
      { sig: "mean(x), std(x), sum(x)", desc: "basic reductions" },
      { sig: "histogram(data, bins)", desc: "binned counts → {centers, counts}" },
      { sig: "linreg(xs, ys)", desc: "least-squares fit → {slope, intercept, r2}" },
      { sig: "randn(n, seed)", desc: "deterministic standard-normal samples" },
    ],
  },
];

export default function ToolboxesPage() {
  return (
    <main className="min-h-screen bg-[#0b0a1a] text-slate-100">
      <section className="mx-auto max-w-5xl px-4 py-14 md:py-20">
        <div className="mb-10 max-w-2xl">
          <span className="inline-block rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-slate-300">
            Toolboxes · callable from the Live Editor
          </span>
          <h1 className="mt-4 bg-gradient-to-r from-[#7c4dff] to-[#22d3ee] bg-clip-text text-4xl font-black tracking-tight text-transparent sm:text-5xl">
            Batteries included
          </h1>
          <p className="mt-4 text-lg text-slate-400">
            A matrix core and signal, control, and statistics toolboxes — every function below is
            available in the{" "}
            <Link href="/notebook" className="text-cyan-400 underline hover:text-cyan-300">Live Editor</Link>. Open a notebook and call them directly.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {TOOLBOXES.map((tb) => (
            <div key={tb.name} className="rounded-2xl border border-white/10 bg-[#0d0c1d] p-5">
              <h2 className="text-lg font-semibold text-white">{tb.name}</h2>
              <p className="mb-3 text-sm text-slate-400">{tb.blurb}</p>
              <ul className="space-y-2">
                {tb.fns.map((f, i) => (
                  <li key={i} className="text-sm">
                    <code className="rounded bg-white/5 px-1.5 py-0.5 font-mono text-[12px] text-cyan-300">{f.sig}</code>
                    <span className="ml-2 text-slate-400">— {f.desc}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-8 rounded-2xl border border-white/10 bg-[#0d0c1d] p-5 text-sm text-slate-400">
          Example — in the{" "}
          <Link href="/notebook" className="text-cyan-400 underline">Live Editor</Link>:
          <pre className="mt-2 overflow-x-auto rounded-lg bg-black/40 p-3 font-mono text-xs text-slate-200">{`sig = map(linspace(0, 1, 512), t => sin(2*pi*20*t) + 0.5*sin(2*pi*60*t))
spec = fft(sig, 512)
plot(spec.freq, spec.mag, { title: "Spectrum", xlabel: "Hz" })`}</pre>
        </div>
      </section>
    </main>
  );
}
