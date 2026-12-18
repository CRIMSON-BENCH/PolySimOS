"use client";

import { useMemo, useRef, useState } from "react";
import { StudioChrome, Slider, Stat } from "./StudioChrome";
import { Presets, ExplainResult, ShareBar } from "./SolverExtras";
import { Equation } from "./Equation";
import { useShareableNumbers } from "@/lib/studioKit";
import { Scene3D } from "@/components/viz/Scene3D";
import { Arrows3D, Particles3D, Axes3D } from "@/components/viz/primitives3d";
import type { RenderBackend3D, Vec3, VectorField3D } from "@/lib/viz3d";

type FieldFn = (x: number, y: number, z: number) => Vec3;

const FIELDS: Record<string, { fn: FieldFn; tex: string; blurb: string }> = {
  "ABC flow": {
    fn: (x, y, z) => [Math.sin(z) + Math.cos(y), Math.sin(x) + Math.cos(z), Math.sin(y) + Math.cos(x)],
    tex: "\\mathbf{F}=(\\sin z+\\cos y,\\ \\sin x+\\cos z,\\ \\sin y+\\cos x)",
    blurb: "The Arnold–Beltrami–Childress flow — a classic chaotic streamline tangle and a model for fast-dynamo magnetic fields.",
  },
  Vortex: {
    fn: (x, y, z) => [-y, x, 0.35 * Math.sin(z)],
    tex: "\\mathbf{F}=(-y,\\ x,\\ 0.35\\sin z)",
    blurb: "A rigid swirl about the vertical axis with a gentle axial drift — particles trace helices, like a bathtub vortex or a tornado core.",
  },
  "Dipole swirl": {
    fn: (x, y, z) => {
      const r2 = x * x + y * y + 0.4;
      return [(-y + 0.3 * x) / r2, (x + 0.3 * y) / r2, -0.25 * z];
    },
    tex: "\\mathbf{F}=\\left(\\tfrac{-y+0.3x}{r^2},\\ \\tfrac{x+0.3y}{r^2},\\ -0.25z\\right)",
    blurb: "An inward-spiraling swirl that pulls particles toward the mid-plane — a drain-like attractor.",
  },
  Shear: {
    fn: (x, y, z) => [Math.tanh(y), 0.2 * Math.sin(x), Math.tanh(-y) * 0.6],
    tex: "\\mathbf{F}=(\\tanh y,\\ 0.2\\sin x,\\ -0.6\\tanh y)",
    blurb: "A shear layer: opposite flow above and below the mid-plane, where mixing and roll-up begin.",
  },
};

const DOMAIN = 3;

export function FieldLab3DStudio() {
  const [{ density, particles, speed, arrows }, update] = useShareableNumbers({ density: 6, particles: 2200, speed: 1, arrows: 1 });
  const [fieldName, setFieldName] = useState("ABC flow");
  const [backend, setBackend] = useState<RenderBackend3D>("unknown");

  const fieldFn = FIELDS[fieldName]?.fn ?? FIELDS["ABC flow"].fn;
  const fieldRef = useRef<FieldFn>(fieldFn);
  fieldRef.current = fieldFn;
  const speedRef = useRef(speed);
  speedRef.current = speed;

  // Arrow quiver sampled on a regular grid.
  const quiver: VectorField3D = useMemo(() => {
    const n = Math.round(density);
    const pts: number[] = [];
    const vecs: number[] = [];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        for (let k = 0; k < n; k++) {
          const x = -DOMAIN + (2 * DOMAIN * i) / Math.max(1, n - 1);
          const y = -DOMAIN + (2 * DOMAIN * j) / Math.max(1, n - 1);
          const z = -DOMAIN + (2 * DOMAIN * k) / Math.max(1, n - 1);
          const [vx, vy, vz] = fieldFn(x, y, z);
          pts.push(x, y, z);
          vecs.push(vx, vy, vz);
        }
      }
    }
    return { points: new Float32Array(pts), vectors: new Float32Array(vecs), colormap: "poly", scale: 0.34 };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [density, fieldName]);

  // Particle swarm advected through the field (seeded once per count).
  const swarm = useMemo(() => {
    const count = Math.round(particles);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() * 2 - 1) * DOMAIN;
      positions[i * 3 + 1] = (Math.random() * 2 - 1) * DOMAIN;
      positions[i * 3 + 2] = (Math.random() * 2 - 1) * DOMAIN;
      colors[i * 3] = 0.2;
      colors[i * 3 + 1] = 0.82;
      colors[i * 3 + 2] = 0.93;
    }
    return { positions, colors, size: 0.045, opacity: 0.95 };
  }, [particles]);

  const advect = useMemo(() => {
    return (dt: number, pos: Float32Array, col?: Float32Array) => {
      const f = fieldRef.current;
      const sp = speedRef.current;
      const n = pos.length / 3;
      const step = Math.min(dt, 0.05) * sp;
      for (let i = 0; i < n; i++) {
        const x = pos[i * 3];
        const y = pos[i * 3 + 1];
        const z = pos[i * 3 + 2];
        const [vx, vy, vz] = f(x, y, z);
        pos[i * 3] = x + vx * step;
        pos[i * 3 + 1] = y + vy * step;
        pos[i * 3 + 2] = z + vz * step;
        const m = Math.min(1, Math.hypot(vx, vy, vz) / 3);
        if (col) {
          col[i * 3] = 0.25 + 0.6 * m;
          col[i * 3 + 1] = 0.85 - 0.2 * m;
          col[i * 3 + 2] = 0.95 - 0.5 * m;
        }
        // Reseed particles that drift out of the domain.
        if (Math.abs(pos[i * 3]) > DOMAIN * 1.2 || Math.abs(pos[i * 3 + 1]) > DOMAIN * 1.2 || Math.abs(pos[i * 3 + 2]) > DOMAIN * 1.2) {
          pos[i * 3] = (Math.random() * 2 - 1) * DOMAIN;
          pos[i * 3 + 1] = (Math.random() * 2 - 1) * DOMAIN;
          pos[i * 3 + 2] = (Math.random() * 2 - 1) * DOMAIN;
        }
      }
    };
  }, []);

  const meta = FIELDS[fieldName] ?? FIELDS["ABC flow"];
  const arrowCount = Math.round(density) ** 3;

  const code = `import numpy as np
# ${fieldName} vector field  F(x,y,z)
def F(x, y, z):
    return np.array([${fieldName === "ABC flow"
    ? "np.sin(z)+np.cos(y), np.sin(x)+np.cos(z), np.sin(y)+np.cos(x)"
    : fieldName === "Vortex"
    ? "-y, x, 0.35*np.sin(z)"
    : fieldName === "Dipole swirl"
    ? "(-y+0.3*x)/(x*x+y*y+0.4), (x+0.3*y)/(x*x+y*y+0.4), -0.25*z"
    : "np.tanh(y), 0.2*np.sin(x), -0.6*np.tanh(y)"}])

# advect ${Math.round(particles)} tracer particles (forward Euler)
p = (np.random.rand(${Math.round(particles)}, 3) * 2 - 1) * ${DOMAIN}
dt = 0.02
for _ in range(400):
    v = np.array([F(*q) for q in p])
    p += v * dt * ${speed}`;

  return (
    <StudioChrome
      title="3D Vector Field Lab"
      tagline="GPU streamlines · drag to orbit"
      controls={
        <div>
          <Presets presets={Object.keys(FIELDS).map((label) => ({ label }))} onApply={(label) => setFieldName(label)} />
          <Slider label="Arrow grid (per axis)" value={density} min={3} max={9} step={1} onChange={(v) => update({ density: v })} />
          <Slider label="Tracer particles" value={particles} min={400} max={6000} step={100} onChange={(v) => update({ particles: v })} />
          <Slider label="Flow speed" value={speed} min={0.2} max={3} step={0.1} onChange={(v) => update({ speed: v })} />
          <label className="mb-1 mt-2 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <input type="checkbox" checked={arrows > 0.5} onChange={(e) => update({ arrows: e.target.checked ? 1 : 0 })} className="accent-cyan-500" />
            Show arrow quiver
          </label>
          <p className="mt-3 text-xs text-slate-500">{meta.blurb}</p>
          <ShareBar code={code} />
        </div>
      }
      inspector={
        <div>
          <Stat label="Field" value={fieldName} />
          <Stat label="Backend" value={backend === "unknown" ? "GPU" : backend === "webgl2" ? "WebGL2" : "WebGPU"} />
          <Stat label="Arrows" value={arrows > 0.5 ? arrowCount.toLocaleString() : "hidden"} />
          <Stat label="Particles" value={Math.round(particles).toLocaleString()} />
          <Equation tex={meta.tex} />
          <ExplainResult text="Arrows show the flow direction and strength on a grid; the glowing tracers are advected through that field in real time, so you literally watch the streamlines form. Drag to orbit, scroll to zoom." />
        </div>
      }
    >
      <Scene3D height={460} enableXR camera={{ position: [6, 4.5, 7], autoRotate: 0.15 }} onBackend={setBackend}>
        <Axes3D size={DOMAIN + 0.6} labels={["x", "y", "z"]} />
        {arrows > 0.5 && <Arrows3D field={quiver} />}
        <Particles3D system={swarm} onFrame={advect} recolor />
      </Scene3D>
    </StudioChrome>
  );
}
