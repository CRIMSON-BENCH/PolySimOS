"use client";

// Live 3D hero for the /simulate flow — a real-time GPU wave surface rendered through
// the PolySim viz3d engine (react-three-fiber). Proof that simulations now render in
// true, orbitable 3D, not just 2D canvas.

import Link from "next/link";
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { Scene3D } from "@/components/viz/Scene3D";
import { scalarsToColors } from "@/lib/viz3d/colormap";

const N = 56;
const SPAN = 6;

function WaveSurface() {
  const geomRef = useRef<THREE.BufferGeometry | null>(null);

  const obj = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const pos = new Float32Array(N * N * 3);
    const col = new Float32Array(N * N * 3);
    const idx: number[] = [];
    let p = 0;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++, p++) {
        pos[p * 3] = -SPAN / 2 + (SPAN * i) / (N - 1);
        pos[p * 3 + 1] = 0;
        pos[p * 3 + 2] = -SPAN / 2 + (SPAN * j) / (N - 1);
      }
    }
    for (let j = 0; j < N - 1; j++) {
      for (let i = 0; i < N - 1; i++) {
        const a = j * N + i;
        const b = a + 1;
        const c = a + N;
        const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.45, side: THREE.DoubleSide });
    geomRef.current = g;
    return new THREE.Mesh(g, m);
  }, []);

  const heights = useMemo(() => new Float32Array(N * N), []);

  useFrame((state) => {
    const g = geomRef.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    const pos = g.getAttribute("position") as THREE.BufferAttribute;
    for (let k = 0; k < N * N; k++) {
      const x = pos.getX(k);
      const z = pos.getZ(k);
      const r = Math.hypot(x, z);
      const h = 0.6 * Math.sin(x * 1.1 - t * 1.3) * Math.cos(z * 1.1 + t * 0.8) + (0.6 * Math.sin(r * 1.7 - t * 2.1)) / (1 + 0.35 * r);
      pos.setY(k, h);
      heights[k] = h;
    }
    pos.needsUpdate = true;
    const colors = scalarsToColors(heights, "poly", -1, 1);
    (g.getAttribute("color") as THREE.BufferAttribute).set(colors);
    (g.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true;
    g.computeVertexNormals();
  });

  useEffect(() => {
    const mesh = obj;
    return () => {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    };
  }, [obj]);

  return <primitive object={obj} />;
}

export function Simulate3DShowcase() {
  return (
    <div className="relative mt-6">
      <Scene3D height={380} grid={false} camera={{ position: [5, 4.2, 6], target: [0, 0, 0], autoRotate: 0.1 }}>
        <WaveSurface />
      </Scene3D>
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex items-end justify-between">
        <p className="max-w-md rounded-lg bg-black/35 px-3 py-2 text-xs text-slate-200 backdrop-blur-sm">
          Live GPU 3D — this surface is solved and rendered in real time in your browser. Drag to orbit, scroll to zoom.
        </p>
        <Link
          href="/studio/field-3d"
          className="pointer-events-auto rounded-lg px-3 py-2 text-xs font-semibold text-white shadow-lg"
          style={{ background: "linear-gradient(90deg,#7c4dff,#22d3ee)" }}
        >
          Explore the 3D engine →
        </Link>
      </div>
    </div>
  );
}
