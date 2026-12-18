"use client";

// PolySim 3D primitives — declarative React components that turn the viz3d data
// model (src/lib/viz3d/types.ts) into GPU geometry inside a <Scene3D>. Built from
// plain Three.js objects via <primitive> for maximum robustness across r3f versions,
// with useFrame for real-time animation. Every object is disposed on unmount.

import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { Line, Html } from "@react-three/drei";
import * as THREE from "three";
import { colorAt, range, scalarsToColors } from "@/lib/viz3d/colormap";
import type { Mesh3D, ParticleSystem3D, ScalarField3D, Surface3D, Trajectory3D, Vec3, VectorField3D } from "@/lib/viz3d/types";

// ---------- helpers ----------

function tripleCount(a: Vec3[] | Float32Array | ArrayLike<number>): number {
  return a instanceof Float32Array ? Math.floor(a.length / 3) : (a as unknown[]).length;
}
function readTriple(a: Vec3[] | Float32Array | ArrayLike<number>, i: number, out: THREE.Vector3): void {
  if (a instanceof Float32Array) out.set(a[i * 3], a[i * 3 + 1], a[i * 3 + 2]);
  else {
    const v = (a as Vec3[])[i];
    out.set(v[0], v[1], v[2]);
  }
}
function toPointArray(a: Vec3[] | Float32Array): [number, number, number][] {
  const n = tripleCount(a);
  const out: [number, number, number][] = [];
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    readTriple(a, i, v);
    out.push([v.x, v.y, v.z]);
  }
  return out;
}

function useDispose(obj: THREE.Object3D | null) {
  useEffect(() => {
    return () => {
      obj?.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose?.();
      });
    };
  }, [obj]);
}

// ---------- vector field (instanced arrow quiver) ----------

export function Arrows3D({ field }: { field: VectorField3D }) {
  const obj = useMemo(() => {
    const n = Math.min(tripleCount(field.points), tripleCount(field.vectors));
    const geo = new THREE.ConeGeometry(1, 1, 12);
    geo.translate(0, 0.5, 0); // base at y=0, tip at y=1
    const mat = new THREE.MeshStandardMaterial({ metalness: 0.15, roughness: 0.55 });
    const inst = new THREE.InstancedMesh(geo, mat, Math.max(1, n));

    const p = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    const mtx = new THREE.Matrix4();

    const mags = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      readTriple(field.vectors, i, dir);
      mags[i] = dir.length();
    }
    const [lo, hi] = [field.vmin ?? 0, field.vmax ?? (range(mags)[1] || 1)];
    const maxMag = range(mags)[1] || 1;
    const scaleFactor = field.scale ?? 0.6 / maxMag;

    for (let i = 0; i < n; i++) {
      readTriple(field.points, i, p);
      readTriple(field.vectors, i, dir);
      const len = dir.length();
      if (len > 1e-9) {
        dir.multiplyScalar(1 / len);
        quat.setFromUnitVectors(up, dir);
      } else {
        quat.identity();
      }
      const L = Math.max(1e-4, len * scaleFactor);
      const rad = Math.max(0.012, L * 0.16);
      scl.set(rad, L, rad);
      mtx.compose(p, quat, scl);
      inst.setMatrixAt(i, mtx);
      const t = (mags[i] - lo) / (hi - lo || 1);
      inst.setColorAt(i, colorAt(field.colormap, t));
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.count = n;
    return inst;
  }, [field]);

  useDispose(obj);
  return <primitive object={obj} />;
}

// ---------- particle system (animatable point cloud) ----------

export function Particles3D({
  system,
  onFrame,
  recolor = false,
}: {
  system: ParticleSystem3D;
  /** Mutate `positions` (and optionally `colors`) in place each frame. */
  onFrame?: (dt: number, positions: Float32Array, colors?: Float32Array) => void;
  /** When true + onFrame set, flag the color buffer dirty each frame. */
  recolor?: boolean;
}) {
  const geomRef = useRef<THREE.BufferGeometry | null>(null);
  const colorsRef = useRef<Float32Array | undefined>(undefined);

  const obj = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(system.positions, 3));
    let colors = system.colors;
    if (!colors && system.scalars) colors = scalarsToColors(system.scalars, system.colormap, system.vmin, system.vmax);
    if (colors) g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    colorsRef.current = colors;
    const opacity = system.opacity ?? 0.95;
    const mat = new THREE.PointsMaterial({
      size: system.size ?? 0.05,
      sizeAttenuation: true,
      vertexColors: !!colors,
      color: colors ? 0xffffff : new THREE.Color("#22d3ee"),
      transparent: opacity < 1,
      opacity,
      depthWrite: opacity >= 1,
    });
    const pts = new THREE.Points(g, mat);
    geomRef.current = g;
    return pts;
  }, [system]);

  useDispose(obj);

  useFrame((_, dt) => {
    if (!onFrame || !geomRef.current) return;
    onFrame(Math.min(dt, 0.05), system.positions, colorsRef.current);
    const pos = geomRef.current.getAttribute("position");
    pos.needsUpdate = true;
    if (recolor && colorsRef.current) {
      const col = geomRef.current.getAttribute("color");
      if (col) col.needsUpdate = true;
    }
  });

  return <primitive object={obj} />;
}

// ---------- scalar field (thresholded colored volume cloud) ----------

export function ScalarVolume3D({ field }: { field: ScalarField3D }) {
  const obj = useMemo(() => {
    const { values, nx, ny, nz } = field;
    const min = field.bounds?.min ?? [-1, -1, -1];
    const max = field.bounds?.max ?? [1, 1, 1];
    const [vlo, vhi] = [field.vmin ?? range(values)[0], field.vmax ?? range(values)[1]];
    const span = vhi - vlo || 1;
    const thr = field.threshold ?? 0.12;

    const px: number[] = [];
    const cl: number[] = [];
    const cm = (t: number) => colorAt(field.colormap, t);
    const c = new THREE.Color();
    let idx = 0;
    for (let k = 0; k < nz; k++) {
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++, idx++) {
          const t = (values[idx] - vlo) / span;
          if (t < thr) continue;
          const x = min[0] + ((max[0] - min[0]) * i) / Math.max(1, nx - 1);
          const y = min[1] + ((max[1] - min[1]) * j) / Math.max(1, ny - 1);
          const z = min[2] + ((max[2] - min[2]) * k) / Math.max(1, nz - 1);
          px.push(x, y, z);
          c.copy(cm(t));
          cl.push(c.r, c.g, c.b);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(px, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3));
    const size = field.pointSize ?? Math.max(0.02, (max[0] - min[0]) / Math.max(8, nx) / 1.2);
    const opacity = field.opacity ?? 0.85;
    const mat = new THREE.PointsMaterial({ size, sizeAttenuation: true, vertexColors: true, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
    return new THREE.Points(g, mat);
  }, [field]);

  useDispose(obj);
  return <primitive object={obj} />;
}

// ---------- surface (z = f(x,y) or parametric grid) ----------

export function SurfaceMesh3D({ surface }: { surface: Surface3D }) {
  const obj = useMemo(() => {
    const { nx, ny } = surface;
    const positions = new Float32Array(nx * ny * 3);
    const heights = new Float32Array(nx * ny);
    if (surface.positions) {
      const src = surface.positions;
      const lim = Math.min(nx * ny * 3, src.length);
      for (let i = 0; i < lim; i++) positions[i] = src[i];
      for (let i = 0; i < nx * ny; i++) heights[i] = positions[i * 3 + 1];
    } else {
      const z = surface.z ?? new Float32Array(nx * ny);
      const xmin = surface.xmin ?? -1;
      const xmax = surface.xmax ?? 1;
      const ymin = surface.ymin ?? -1;
      const ymax = surface.ymax ?? 1;
      let idx = 0;
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++, idx++) {
          const x = xmin + ((xmax - xmin) * i) / Math.max(1, nx - 1);
          const yv = ymin + ((ymax - ymin) * j) / Math.max(1, ny - 1);
          const h = Number.isFinite(z[idx]) ? z[idx] : 0;
          positions[idx * 3] = x;
          positions[idx * 3 + 1] = h; // y is up
          positions[idx * 3 + 2] = yv;
          heights[idx] = h;
        }
      }
    }

    const indices: number[] = [];
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        const a = j * nx + i;
        const b = j * nx + i + 1;
        const c = (j + 1) * nx + i;
        const d = (j + 1) * nx + i + 1;
        indices.push(a, c, b, b, c, d);
      }
    }

    const colors = scalarsToColors(heights, surface.colormap ?? "viridis");
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.setIndex(indices);
    g.computeVertexNormals();

    const opacity = surface.opacity ?? 1;
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      metalness: 0.1,
      roughness: 0.65,
      side: THREE.DoubleSide,
      transparent: opacity < 1,
      opacity,
      wireframe: !!surface.wireframe,
    });
    return new THREE.Mesh(g, mat);
  }, [surface]);

  useDispose(obj);
  return <primitive object={obj} />;
}

// ---------- generic triangle mesh ----------

export function MeshObject3D({ mesh }: { mesh: Mesh3D }) {
  const obj = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(mesh.positions, 3));
    if (mesh.indices) g.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
    let hasColor = false;
    if (mesh.colors) {
      g.setAttribute("color", new THREE.BufferAttribute(mesh.colors, 3));
      hasColor = true;
    } else if (mesh.scalars) {
      g.setAttribute("color", new THREE.BufferAttribute(scalarsToColors(mesh.scalars, mesh.colormap), 3));
      hasColor = true;
    }
    g.computeVertexNormals();
    const opacity = mesh.opacity ?? 1;
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: hasColor,
      color: hasColor ? 0xffffff : new THREE.Color(mesh.color ?? "#7c4dff"),
      metalness: 0.1,
      roughness: 0.6,
      side: mesh.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
      transparent: opacity < 1,
      opacity,
      wireframe: !!mesh.wireframe,
    });
    return new THREE.Mesh(g, mat);
  }, [mesh]);

  useDispose(obj);
  return <primitive object={obj} />;
}

// ---------- trajectory / phase-space path ----------

export function TrajectoryLine3D({ traj }: { traj: Trajectory3D }) {
  const pts = useMemo(() => toPointArray(traj.points), [traj.points]);
  const vcolors = useMemo(() => {
    if (!traj.colormap) return undefined;
    const n = pts.length;
    const out: [number, number, number][] = [];
    for (let i = 0; i < n; i++) {
      const c = colorAt(traj.colormap, n > 1 ? i / (n - 1) : 0);
      out.push([c.r, c.g, c.b]);
    }
    return out;
  }, [pts, traj.colormap]);

  if (pts.length < 2) return null;
  const headIndex = traj.head === null ? -1 : traj.head ?? pts.length - 1;
  const head = headIndex >= 0 && headIndex < pts.length ? pts[headIndex] : null;

  return (
    <group>
      <Line points={pts} color={traj.color ?? "#22d3ee"} lineWidth={traj.width ?? 2.5} vertexColors={vcolors} />
      {head && (
        <mesh position={head}>
          <sphereGeometry args={[Math.max(0.03, (traj.width ?? 2.5) * 0.02), 16, 16]} />
          <meshStandardMaterial color={traj.headColor ?? "#f472b6"} emissive={traj.headColor ?? "#f472b6"} emissiveIntensity={0.5} />
        </mesh>
      )}
    </group>
  );
}

// ---------- animated trajectory (phase-space orbit with a moving head) ----------

export function AnimatedTrajectory3D({
  points,
  colormap = "poly",
  color,
  width = 3,
  period = 6,
  headColor = "#f472b6",
  headSize = 0.08,
}: {
  points: Vec3[] | Float32Array;
  colormap?: string;
  color?: string;
  width?: number;
  /** Seconds for the head to traverse the whole path (loops). */
  period?: number;
  headColor?: string;
  headSize?: number;
}) {
  const pts = useMemo(() => toPointArray(points), [points]);
  const vcolors = useMemo(() => {
    if (!colormap) return undefined;
    const n = pts.length;
    const out: [number, number, number][] = [];
    for (let i = 0; i < n; i++) {
      const c = colorAt(colormap, n > 1 ? i / (n - 1) : 0);
      out.push([c.r, c.g, c.b]);
    }
    return out;
  }, [pts, colormap]);

  const headRef = useRef<THREE.Mesh>(null);
  const tRef = useRef(0);

  useFrame((_, dt) => {
    if (pts.length < 2 || !headRef.current) return;
    tRef.current = (tRef.current + dt / Math.max(0.1, period)) % 1;
    const f = tRef.current * (pts.length - 1);
    const i = Math.floor(f);
    const a = pts[i];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const u = f - i;
    headRef.current.position.set(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u);
  });

  if (pts.length < 2) return null;
  return (
    <group>
      <Line points={pts} color={color ?? "#22d3ee"} lineWidth={width} vertexColors={vcolors} />
      <mesh ref={headRef}>
        <sphereGeometry args={[headSize, 16, 16]} />
        <meshStandardMaterial color={headColor} emissive={headColor} emissiveIntensity={0.6} />
      </mesh>
    </group>
  );
}

// ---------- axes with labels ----------

export function Axes3D({
  size = 3,
  labels = ["x", "y", "z"],
  origin = [0, 0, 0],
}: {
  size?: number;
  labels?: [string, string, string];
  origin?: Vec3;
}) {
  const [ox, oy, oz] = origin;
  const axisColor = "#5a5a7a";
  const lab = "pointer-events-none select-none text-[11px] font-mono font-semibold";
  return (
    <group>
      <Line points={[[ox, oy, oz], [ox + size, oy, oz]]} color="#f472b6" lineWidth={1.6} />
      <Line points={[[ox, oy, oz], [ox, oy + size, oz]]} color="#a3e635" lineWidth={1.6} />
      <Line points={[[ox, oy, oz], [ox, oy, oz + size]]} color="#22d3ee" lineWidth={1.6} />
      <Html position={[ox + size + 0.15, oy, oz]} center>
        <span className={lab} style={{ color: "#f9a8d4" }}>{labels[0]}</span>
      </Html>
      <Html position={[ox, oy + size + 0.15, oz]} center>
        <span className={lab} style={{ color: "#bef264" }}>{labels[1]}</span>
      </Html>
      <Html position={[ox, oy, oz + size + 0.15]} center>
        <span className={lab} style={{ color: "#67e8f9" }}>{labels[2]}</span>
      </Html>
      <mesh position={[ox, oy, oz]}>
        <sphereGeometry args={[0.03, 10, 10]} />
        <meshStandardMaterial color={axisColor} />
      </mesh>
    </group>
  );
}
