"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { StudioChrome, Slider, Stat } from "./StudioChrome";
import { Presets, ExplainResult, ShareBar } from "./SolverExtras";
import { Equation } from "./Equation";
import { hidpi, useShareableNumbers } from "@/lib/studioKit";
import { Scene3D } from "@/components/viz/Scene3D";
import { AnimatedTrajectory3D, Axes3D } from "@/components/viz/primitives3d";
import type { Vec3 } from "@/lib/viz3d";

const PRESETS: Record<string, { r0: number; infPeriod: number; vacc: number }> = {
  "Seasonal flu (R₀≈1.3)": { r0: 1.3, infPeriod: 5, vacc: 0 },
  "COVID-19 (R₀≈3)": { r0: 3, infPeriod: 10, vacc: 0 },
  "Measles-like (R₀≈6)": { r0: 6, infPeriod: 8, vacc: 0 },
  "Herd immunity (60% vaccinated)": { r0: 2.5, infPeriod: 7, vacc: 0.6 },
};

export function SIRStudio() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [{ r0, infPeriod, vacc }, update] = useShareableNumbers({ r0: 2.5, infPeriod: 7, vacc: 0 });
  const [view, setView] = useState<"2d" | "3d">("2d");

  // Integrate the SIR system once; both the 2D curves and the 3D phase portrait read this.
  const sim = useMemo(() => {
    const gamma = 1 / infPeriod;
    const beta = r0 * gamma;
    const days = 160;
    const dt = 0.1;
    let S = 1 - vacc - 1e-4;
    let I = 1e-4;
    let R = vacc;
    const sArr: number[] = [];
    const iArr: number[] = [];
    const rArr: number[] = [];
    let pI = 0;
    for (let t = 0; t < days / dt; t++) {
      const dS = -beta * S * I;
      const dI = beta * S * I - gamma * I;
      const dR = gamma * I;
      S += dS * dt;
      I += dI * dt;
      R += dR * dt;
      pI = Math.max(pI, I);
      if (t % 5 === 0) {
        sArr.push(S);
        iArr.push(I);
        rArr.push(R);
      }
    }
    return { sArr, iArr, rArr, peakI: pI, totalInf: R - vacc };
  }, [r0, infPeriod, vacc]);

  // 2D time-series render.
  useEffect(() => {
    if (view !== "2d" || !canvasRef.current) return;
    const { sArr, iArr, rArr } = sim;
    const W = 540;
    const H = 340;
    const ctx = hidpi(canvasRef.current, W, H);
    ctx.fillStyle = "#020617";
    ctx.fillRect(0, 0, W, H);
    const ox = 40;
    const oy = H - 30;
    const pw = W - 60;
    const ph = H - 50;
    ctx.strokeStyle = "#334155";
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + pw, oy);
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox, oy - ph);
    ctx.stroke();
    const plot = (arr: number[], col: string) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      arr.forEach((v, i) => {
        const x = ox + (i / arr.length) * pw;
        const y = oy - v * ph;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      });
      ctx.stroke();
    };
    plot(sArr, "#22d3ee");
    plot(iArr, "#f472b6");
    plot(rArr, "#a3e635");
    ctx.font = "11px sans-serif";
    ctx.fillStyle = "#22d3ee";
    ctx.fillText("Susceptible", ox + 8, oy - ph + 14);
    ctx.fillStyle = "#f472b6";
    ctx.fillText("Infected", ox + 90, oy - ph + 14);
    ctx.fillStyle = "#a3e635";
    ctx.fillText("Recovered", ox + 150, oy - ph + 14);
    ctx.fillStyle = "#94a3b8";
    ctx.fillText("time (days) →", ox + pw - 80, oy + 18);
  }, [sim, view]);

  // 3D phase-space path in (S, I, R) coordinates (scaled into a 4-unit cube).
  const orbit = useMemo<Vec3[]>(() => {
    const { sArr, iArr, rArr } = sim;
    const out: Vec3[] = [];
    for (let i = 0; i < sArr.length; i++) out.push([sArr[i] * 4, iArr[i] * 4, rArr[i] * 4]);
    return out;
  }, [sim]);

  const herd = 1 - 1 / r0;
  const effR0 = r0 * (1 - vacc);

  const explain =
    r0 <= 1
      ? `With R₀ = ${r0.toFixed(2)} ≤ 1, each case infects fewer than one other on average, so the outbreak dies out without an epidemic — no herd-immunity threshold is needed.`
      : vacc >= herd
      ? `R₀ = ${r0.toFixed(2)} would grow, but vaccinating ${(vacc * 100).toFixed(0)}% already meets the herd-immunity threshold of ${(herd * 100).toFixed(0)}% (1−1/R₀). The effective reproduction number drops to ${effR0.toFixed(2)} ≤ 1, so a major outbreak is prevented.`
      : `R₀ = ${r0.toFixed(2)} > 1 with only ${(vacc * 100).toFixed(0)}% immune, so infections grow into an epidemic. You would need to immunize ${(herd * 100).toFixed(0)}% (the herd-immunity threshold 1−1/R₀) to stop it; the current effective reproduction number is ${effR0.toFixed(2)}.`;

  const code = `import numpy as np
from scipy.integrate import odeint

r0, inf_period, vacc = ${r0}, ${infPeriod}, ${vacc}
gamma = 1 / inf_period
beta = r0 * gamma

def sir(y, t):
    S, I, R = y
    return [-beta*S*I, beta*S*I - gamma*I, gamma*I]

y0 = [1 - vacc - 1e-4, 1e-4, vacc]
t = np.linspace(0, 160, 1600)
S, I, R = odeint(sir, y0, t).T
print("peak infected", I.max(), "total infected", R[-1] - vacc)`;

  return (
    <StudioChrome
      title="SIR Epidemic Model"
      tagline="compartmental disease dynamics"
      controls={
        <div>
          <div className="mb-3 flex gap-1 rounded-lg border border-slate-300 p-0.5 text-xs dark:border-slate-700">
            <button
              onClick={() => setView("2d")}
              className={`flex-1 rounded-md px-2 py-1 font-semibold transition ${view === "2d" ? "bg-cyan-500 text-white" : "text-slate-500 hover:text-cyan-600"}`}
            >
              Curves (2D)
            </button>
            <button
              onClick={() => setView("3d")}
              className={`flex-1 rounded-md px-2 py-1 font-semibold transition ${view === "3d" ? "bg-cyan-500 text-white" : "text-slate-500 hover:text-cyan-600"}`}
            >
              Phase space (3D)
            </button>
          </div>
          <Presets presets={Object.keys(PRESETS).map((label) => ({ label }))} onApply={(label) => update(PRESETS[label])} />
          <Slider label="Basic reproduction R₀" value={r0} min={0.5} max={6} step={0.1} onChange={(v) => update({ r0: v })} />
          <Slider label="Infectious period (days)" value={infPeriod} min={1} max={21} step={1} onChange={(v) => update({ infPeriod: v })} />
          <Slider label="Initial immune (vaccinated)" value={vacc} min={0} max={0.9} step={0.05} onChange={(v) => update({ vacc: v })} />
          <p className="mt-3 text-xs text-slate-500">
            The SIR model splits a population into Susceptible, Infected, and Recovered and lets them flow between compartments. R₀ — the average number infected by one case — sets whether an outbreak grows. Vaccinating above the herd-immunity threshold 1−1/R₀ prevents an epidemic outright. Switch to phase space to watch the whole trajectory curve through S–I–R.
          </p>
          <ShareBar code={code} />
        </div>
      }
      inspector={
        <div>
          <Stat label="Peak infected" value={`${(sim.peakI * 100).toFixed(1)}%`} />
          <Stat label="Total infected" value={`${(sim.totalInf * 100).toFixed(1)}%`} />
          <Stat label="Herd immunity" value={`${(herd * 100).toFixed(0)}%`} />
          <Equation tex={`\\frac{dS}{dt}=-\\beta SI,\\ \\frac{dI}{dt}=\\beta SI-\\gamma I,\\ \\frac{dR}{dt}=\\gamma I;\\ \\beta=${(r0 / infPeriod).toFixed(3)},\\ \\gamma=${(1 / infPeriod).toFixed(3)},\\ R_0=\\frac{\\beta}{\\gamma}=${r0.toFixed(2)}`} />
          <ExplainResult text={explain} />
        </div>
      }
    >
      {view === "2d" ? (
        <canvas ref={canvasRef} width={540} height={340} className="mx-auto h-auto max-w-full rounded-lg" />
      ) : (
        <Scene3D height={360} camera={{ position: [6.5, 5, 7.5], target: [2, 1, 2], autoRotate: 0.12 }}>
          <Axes3D size={4.2} labels={["S", "I", "R"]} />
          <AnimatedTrajectory3D points={orbit} colormap="poly" width={3} period={8} />
        </Scene3D>
      )}
    </StudioChrome>
  );
}
