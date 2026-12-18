"use client";

// Immersive XR Lab — the signature WebXR surface. Three GPU scenes you can step
// inside: a chaotic vector field, a Keplerian particle galaxy, and the Lorenz
// attractor. On a monitor you orbit with the mouse; on an Apple Vision Pro, Meta
// Quest, or Android XR headset the "Enter VR" button drops you into the simulation
// at room scale. Every scene is real, deterministic, client-side compute — it never
// touches the paid AI wallet, so the free tier runs all of it.

import { useMemo, useRef, useState } from "react";
import { StudioChrome, Slider, Stat } from "./StudioChrome";
import { Presets, ExplainResult, ShareBar } from "./SolverExtras";
import { Equation } from "./Equation";
import { useShareableNumbers } from "@/lib/studioKit";
import { Scene3D } from "@/components/viz/Scene3D";
import { Arrows3D, Particles3D, AnimatedTrajectory3D, Axes3D } from "@/components/viz/primitives3d";
import type { RenderBackend3D, Vec3, VectorField3D } from "@/lib/viz3d";

type SceneKey = "Vortex field" | "Gravity galaxy" | "Lorenz attractor";
const SCENES: SceneKey[] = ["Vortex field", "Gravity galaxy", "Lorenz attractor"];

const DOMAIN = 3;

// ---- ABC / vortex flow for the vector-field scene ----
function flow(x: number, y: number, z: number): Vec3 {
  return [Math.sin(z) + 0.7 * Math.cos(y), Math.sin(x) + 0.7 * Math.cos(z), Math.sin(y) + 0.7 * Math.cos(x)];
}

// ---- Lorenz attractor, integrated once with RK4 ----
function lorenzPath(sigma: number, rho: number, beta: number, steps = 5000, dt = 0.006): Vec3[] {
  const f = (s: number[]): number[] => [sigma * (s[1] - s[0]), s[0] * (rho - s[2]) - s[1], s[0] * s[1] - beta * s[2]];
  let s = [0.1, 0, 0];
  const pts: Vec3[] = [];
  for (let i = 0; i < steps; i++) {
    const k1 = f(s);
    const k2 = f([s[0] + (dt / 2) * k1[0], s[1] + (dt / 2) * k1[1], s[2] + (dt / 2) * k1[2]]);
    const k3 = f([s[0] + (dt / 2) * k2[0], s[1] + (dt / 2) * k2[1], s[2] + (dt / 2) * k2[2]]);
    const k4 = f([s[0] + dt * k3[0], s[1] + dt * k3[1], s[2] + dt * k3[2]]);
    s = [
      s[0] + (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
      s[1] + (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
      s[2] + (dt / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]),
    ];
    // Center (~z≈25) and scale to fit the ~±3 world box.
    pts.push([s[0] * 0.09, (s[2] - 25) * 0.09, s[1] * 0.09]);
  }
  return pts;
}

export function ImmersiveLabStudio() {
  const [{ particles, speed, rho }, update] = useShareableNumbers({ particles: 3000, speed: 1, rho: 28 });
  const [scene, setScene] = useState<SceneKey>("Vortex field");
  const [backend, setBackend] = useState<RenderBackend3D>("unknown");

  const speedRef = useRef(speed);
  speedRef.current = speed;

  // ---------- Vortex field ----------
  const quiver: VectorField3D = useMemo(() => {
    const n = 6;
    const pts: number[] = [];
    const vecs: number[] = [];
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        for (let k = 0; k < n; k++) {
          const x = -DOMAIN + (2 * DOMAIN * i) / (n - 1);
          const y = -DOMAIN + (2 * DOMAIN * j) / (n - 1);
          const z = -DOMAIN + (2 * DOMAIN * k) / (n - 1);
          const [vx, vy, vz] = flow(x, y, z);
          pts.push(x, y, z);
          vecs.push(vx, vy, vz);
        }
    return { points: new Float32Array(pts), vectors: new Float32Array(vecs), colormap: "poly", scale: 0.32 };
  }, []);

  const flowSwarm = useMemo(() => {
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
    return { positions, colors, size: 0.05, opacity: 0.95 };
  }, [particles]);

  const advectFlow = useMemo(() => {
    return (dt: number, pos: Float32Array, col?: Float32Array) => {
      const sp = speedRef.current;
      const step = Math.min(dt, 0.05) * sp;
      const n = pos.length / 3;
      for (let i = 0; i < n; i++) {
        const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
        const [vx, vy, vz] = flow(x, y, z);
        pos[i * 3] = x + vx * step;
        pos[i * 3 + 1] = y + vy * step;
        pos[i * 3 + 2] = z + vz * step;
        if (col) {
          const m = Math.min(1, Math.hypot(vx, vy, vz) / 2.6);
          col[i * 3] = 0.25 + 0.6 * m;
          col[i * 3 + 1] = 0.85 - 0.2 * m;
          col[i * 3 + 2] = 0.95 - 0.5 * m;
        }
        if (Math.abs(pos[i * 3]) > DOMAIN * 1.2 || Math.abs(pos[i * 3 + 1]) > DOMAIN * 1.2 || Math.abs(pos[i * 3 + 2]) > DOMAIN * 1.2) {
          pos[i * 3] = (Math.random() * 2 - 1) * DOMAIN;
          pos[i * 3 + 1] = (Math.random() * 2 - 1) * DOMAIN;
          pos[i * 3 + 2] = (Math.random() * 2 - 1) * DOMAIN;
        }
      }
    };
  }, []);

  // ---------- Gravity galaxy (Keplerian disk around a central mass) ----------
  const galaxy = useMemo(() => {
    const count = Math.round(particles);
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const GM = 2.2; // central mass * G (world units)
    for (let i = 0; i < count; i++) {
      const r = 0.6 + Math.random() * 2.2;
      const th = Math.random() * Math.PI * 2;
      const zj = (Math.random() * 2 - 1) * 0.18 * r; // thin disk
      const x = r * Math.cos(th), z = r * Math.sin(th);
      positions[i * 3] = x;
      positions[i * 3 + 1] = zj;
      positions[i * 3 + 2] = z;
      // Circular orbital speed v = sqrt(GM/r), tangential in the x–z plane.
      const v = Math.sqrt(GM / r);
      velocities[i * 3] = -v * Math.sin(th);
      velocities[i * 3 + 1] = 0;
      velocities[i * 3 + 2] = v * Math.cos(th);
      colors[i * 3] = 0.55;
      colors[i * 3 + 1] = 0.5;
      colors[i * 3 + 2] = 0.98;
    }
    return { positions, velocities, colors, size: 0.045, opacity: 0.95, GM };
  }, [particles]);

  const advectGalaxy = useMemo(() => {
    const vel = galaxy.velocities;
    const GM = galaxy.GM;
    const soft = 0.25; // softening length² keeps the core finite
    return (dt: number, pos: Float32Array, col?: Float32Array) => {
      const step = Math.min(dt, 0.04) * speedRef.current;
      const n = pos.length / 3;
      for (let i = 0; i < n; i++) {
        const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
        const r2 = x * x + y * y + z * z + soft;
        const inv = GM / (r2 * Math.sqrt(r2)); // GM / r³
        // semi-implicit (symplectic) Euler
        vel[i * 3] -= x * inv * step;
        vel[i * 3 + 1] -= y * inv * step;
        vel[i * 3 + 2] -= z * inv * step;
        pos[i * 3] = x + vel[i * 3] * step;
        pos[i * 3 + 1] = y + vel[i * 3 + 1] * step;
        pos[i * 3 + 2] = z + vel[i * 3 + 2] * step;
        if (col) {
          const spd = Math.min(1, Math.hypot(vel[i * 3], vel[i * 3 + 1], vel[i * 3 + 2]) / 3.2);
          col[i * 3] = 0.35 + 0.6 * spd;
          col[i * 3 + 1] = 0.45;
          col[i * 3 + 2] = 1 - 0.4 * spd;
        }
      }
    };
  }, [galaxy]);

  // ---------- Lorenz ----------
  const lorenz = useMemo(() => lorenzPath(10, rho, 8 / 3), [rho]);

  const sceneConfig: Record<SceneKey, { tex: string; blurb: string; explain: string }> = {
    "Vortex field": {
      tex: "\\mathbf{F}=(\\sin z+0.7\\cos y,\\ \\sin x+0.7\\cos z,\\ \\sin y+0.7\\cos x)",
      blurb: "An Arnold–Beltrami–Childress-style flow — a chaotic streamline tangle. Thousands of tracers are advected through it live.",
      explain: "Arrows show the field direction and strength on a grid; the glowing tracers are integrated through the same field every frame, so you watch the streamlines form. In VR you stand inside the flow.",
    },
    "Gravity galaxy": {
      tex: "\\ddot{\\mathbf r}=-\\,\\frac{GM\\,\\mathbf r}{(|\\mathbf r|^2+\\varepsilon)^{3/2}},\\quad v_\\text{circ}=\\sqrt{GM/r}",
      blurb: "A disk of test particles on Keplerian orbits around a central mass, integrated with a symplectic step so orbits stay stable.",
      explain: "Each particle starts on a circular orbit (v = √(GM/r)) and is advanced with semi-implicit Euler — the symplectic integrator that conserves orbital energy over long runs. Softening keeps the core finite. In VR the galaxy spins around you.",
    },
    "Lorenz attractor": {
      tex: "\\dot x=\\sigma(y-x),\\ \\ \\dot y=x(\\rho-z)-y,\\ \\ \\dot z=xy-\\beta z",
      blurb: "The canonical strange attractor (σ=10, β=8/3), integrated with RK4. Drag ρ to watch the butterfly appear.",
      explain: "The Lorenz system is integrated once with 4th-order Runge–Kutta, then drawn as a color-graded 3D orbit with a moving head. It never repeats yet never escapes — the signature of deterministic chaos. In VR you can lean into the butterfly.",
    },
  };
  const cfg = sceneConfig[scene];

  const code =
    scene === "Lorenz attractor"
      ? `import numpy as np
sigma, rho, beta = 10.0, ${rho}, 8/3
def f(s):
    x, y, z = s
    return np.array([sigma*(y-x), x*(rho-z)-y, x*y-beta*z])
s = np.array([0.1, 0.0, 0.0]); dt = 0.006; pts=[]
for _ in range(5000):          # RK4
    k1=f(s); k2=f(s+dt/2*k1); k3=f(s+dt/2*k2); k4=f(s+dt*k3)
    s = s + dt/6*(k1+2*k2+2*k3+k4); pts.append(s.copy())`
      : scene === "Gravity galaxy"
      ? `import numpy as np
GM, soft, dt = 2.2, 0.25, 0.02
n = ${Math.round(particles)}
r = 0.6 + np.random.rand(n)*2.2; th = np.random.rand(n)*2*np.pi
p = np.stack([r*np.cos(th), (np.random.rand(n)*2-1)*0.18*r, r*np.sin(th)], 1)
v = np.stack([-np.sqrt(GM/r)*np.sin(th), np.zeros(n), np.sqrt(GM/r)*np.cos(th)], 1)
for _ in range(2000):          # symplectic Euler
    r2 = (p**2).sum(1)[:,None] + soft
    v -= GM*p/(r2**1.5)*dt;  p += v*dt`
      : `import numpy as np
def F(x,y,z):
    return np.array([np.sin(z)+0.7*np.cos(y), np.sin(x)+0.7*np.cos(z), np.sin(y)+0.7*np.cos(x)])
p = (np.random.rand(${Math.round(particles)},3)*2-1)*${DOMAIN}; dt=0.02
for _ in range(400):
    v = np.array([F(*q) for q in p]);  p += v*dt*${speed}`;

  return (
    <StudioChrome
      title="Immersive XR Lab"
      tagline="Step inside the simulation · WebXR"
      controls={
        <div>
          <Presets presets={SCENES.map((label) => ({ label }))} onApply={(label) => setScene(label as SceneKey)} />
          {scene !== "Lorenz attractor" && (
            <Slider label="Particles" value={particles} min={500} max={8000} step={100} onChange={(v) => update({ particles: v })} />
          )}
          {scene !== "Lorenz attractor" && (
            <Slider label="Speed" value={speed} min={0.2} max={3} step={0.1} onChange={(v) => update({ speed: v })} />
          )}
          {scene === "Lorenz attractor" && (
            <Slider label="ρ (Rayleigh)" value={rho} min={14} max={40} step={0.5} onChange={(v) => update({ rho: v })} />
          )}
          <p className="mt-3 text-xs text-slate-500">{cfg.blurb}</p>
          <p className="mt-2 rounded-md bg-gradient-to-r from-violet-500/10 to-cyan-500/10 px-2.5 py-2 text-xs text-slate-600 ring-1 ring-violet-500/20 dark:text-slate-300">
            Open this page on an Apple Vision Pro, Meta Quest, or Android XR headset and tap <b>Enter VR</b> to step inside. On a desktop it runs as a full 3D scene — drag to orbit, scroll to zoom.
          </p>
          <ShareBar code={code} />
        </div>
      }
      inspector={
        <div>
          <Stat label="Scene" value={scene} />
          <Stat label="Backend" value={backend === "unknown" ? "GPU" : backend === "webgl2" ? "WebGL2" : "WebGPU"} />
          {scene !== "Lorenz attractor" && <Stat label="Particles" value={Math.round(particles).toLocaleString()} />}
          {scene === "Lorenz attractor" && <Stat label="Integrator" value="RK4" />}
          <Equation tex={cfg.tex} />
          <ExplainResult text={cfg.explain} />
        </div>
      }
    >
      <Scene3D
        height={480}
        enableXR
        camera={{ position: scene === "Gravity galaxy" ? [5, 4, 6] : [6, 4.5, 7], autoRotate: scene === "Lorenz attractor" ? 0.12 : 0.1 }}
        onBackend={setBackend}
      >
        <Axes3D size={DOMAIN + 0.6} labels={["x", "y", "z"]} />
        {scene === "Vortex field" && (
          <>
            <Arrows3D field={quiver} />
            <Particles3D system={flowSwarm} onFrame={advectFlow} recolor />
          </>
        )}
        {scene === "Gravity galaxy" && (
          <>
            <mesh>
              <sphereGeometry args={[0.16, 24, 24]} />
              <meshStandardMaterial color="#fde68a" emissive="#f59e0b" emissiveIntensity={0.9} />
            </mesh>
            <Particles3D system={{ positions: galaxy.positions, colors: galaxy.colors, size: galaxy.size, opacity: galaxy.opacity }} onFrame={advectGalaxy} recolor />
          </>
        )}
        {scene === "Lorenz attractor" && (
          <AnimatedTrajectory3D points={lorenz} colormap="poly" width={2} period={10} headSize={0.09} />
        )}
      </Scene3D>
    </StudioChrome>
  );
}
