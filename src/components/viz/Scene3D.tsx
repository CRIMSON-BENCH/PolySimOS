"use client";

// PolySim 3D scene — the GPU rendering surface for the viz3d engine. A thin, branded
// react-three-fiber <Canvas> with a studio camera, lights, ground grid, fog, orbit
// controls, and a backend badge. Renders on WebGL2 by default; WebGPU is an opt-in
// (preferWebGPU) that falls back to WebGL2 on any failure.
//
// VR seam (next milestone): all world content lives in a single <group> and the
// camera/controls are modular, so wrapping <Canvas> in an <XR> store and swapping
// OrbitControls for an XR origin is an additive change — no primitive needs to know.

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Grid } from "@react-three/drei";
import * as THREE from "three";
import { chooseBackend3D, detect3D, createWebGPURenderer, type Camera3DConfig, type RenderBackend3D, type Vec3 } from "@/lib/viz3d";

const BRAND_BG = "#0b0a1a";
const BADGE: Record<RenderBackend3D, string> = { webgpu: "WebGPU", webgl2: "WebGL2", unknown: "GPU" };

export interface Scene3DProps {
  children?: React.ReactNode;
  height?: number;
  camera?: Camera3DConfig;
  /** Ground grid. Default true. */
  grid?: boolean;
  /** Orbit/pan/zoom controls. Default true. */
  controls?: boolean;
  /** Distance fog for depth. Default true. */
  fog?: boolean;
  /** Opt in to the experimental WebGPU renderer (falls back to WebGL2). Default false. */
  preferWebGPU?: boolean;
  /** HTML drawn over the canvas (e.g. a VR button in the next milestone). */
  overlay?: React.ReactNode;
  /** Show the backend badge. Default true. */
  badge?: boolean;
  className?: string;
  onBackend?: (b: RenderBackend3D) => void;
  /** Called once the GL context is ready, with the three renderer. */
  onReady?: (gl: THREE.WebGLRenderer) => void;
}

function Lights() {
  return (
    <>
      <ambientLight intensity={0.45} />
      <hemisphereLight args={["#bcd7ff", "#1a1830", 0.55]} />
      <directionalLight position={[6, 10, 6]} intensity={1.15} color="#ffffff" />
      <directionalLight position={[-8, 4, -6]} intensity={0.5} color="#7c4dff" />
      <pointLight position={[0, 6, 0]} intensity={0.35} color="#22d3ee" />
    </>
  );
}

function GroundGrid() {
  return (
    <Grid
      position={[0, -0.01, 0]}
      args={[40, 40]}
      infiniteGrid
      cellSize={0.5}
      cellThickness={0.6}
      cellColor="#20203a"
      sectionSize={2.5}
      sectionThickness={1}
      sectionColor="#3a3a6a"
      fadeDistance={34}
      fadeStrength={1.2}
      followCamera={false}
    />
  );
}

export function Scene3D(props: Scene3DProps) {
  const {
    children,
    height = 440,
    camera,
    grid = true,
    controls = true,
    fog = true,
    preferWebGPU = false,
    overlay,
    badge = true,
    className = "",
    onBackend,
    onReady,
  } = props;

  const [backend, setBackend] = useState<RenderBackend3D>("unknown");
  const reportedRef = useRef(false);

  const caps = useMemo(() => detect3D(), []);
  const wantWebGPU = preferWebGPU && caps.webgpu;

  const position: Vec3 = camera?.position ?? [5.5, 4, 7];
  const target: Vec3 = camera?.target ?? [0, 0, 0];
  const fov = camera?.fov ?? 50;
  const autoRotate = camera?.autoRotate ?? 0;

  useEffect(() => {
    if (!reportedRef.current) {
      const b = chooseBackend3D(wantWebGPU, caps);
      setBackend(b);
      onBackend?.(b);
    }
  }, [caps, wantWebGPU, onBackend]);

  // Experimental WebGPU renderer factory for R3F's `gl`. Cast so the Canvas prop type
  // never couples to the exact async signature across r3f versions; default path is
  // the plain object below (WebGL2).
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const glFactory: any = wantWebGPU
    ? // eslint-disable-next-line @typescript-eslint/no-explicit-any
      async (arg: any) => {
        const canvas: HTMLCanvasElement = arg?.canvas ?? arg;
        try {
          const r = await createWebGPURenderer(canvas, { antialias: true });
          setBackend("webgpu");
          onBackend?.("webgpu");
          return r;
        } catch {
          // Fall back to a standard WebGL2 renderer.
          const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
          setBackend("webgl2");
          onBackend?.("webgl2");
          return r;
        }
      }
    : { antialias: true, preserveDrawingBuffer: true, alpha: false, powerPreference: "high-performance" };

  return (
    <div className={`relative w-full overflow-hidden rounded-xl ring-1 ring-white/10 ${className}`} style={{ height, background: BRAND_BG, touchAction: "none" }}>
      <Canvas
        dpr={[1, 2]}
        gl={glFactory}
        camera={{ position, fov, near: 0.05, far: 2000 }}
        onCreated={(state) => {
          onReady?.(state.gl as THREE.WebGLRenderer);
        }}
      >
        <color attach="background" args={[BRAND_BG]} />
        {fog && <fog attach="fog" args={[BRAND_BG, 14, 46]} />}
        <Lights />
        {grid && <GroundGrid />}
        <group>{children}</group>
        {controls && (
          <OrbitControls
            makeDefault
            enableDamping
            dampingFactor={0.1}
            enablePan
            target={target}
            autoRotate={autoRotate > 0}
            autoRotateSpeed={autoRotate * 12}
            minDistance={0.5}
            maxDistance={200}
          />
        )}
      </Canvas>

      {badge && (
        <div className="pointer-events-none absolute left-2 top-2 flex items-center gap-2">
          <span
            className="rounded-md px-2 py-0.5 text-[11px] font-semibold text-white"
            style={{ background: "linear-gradient(90deg,#7c4dff,#22d3ee)" }}
            title="Active 3D render backend"
          >
            {BADGE[backend]}
          </span>
        </div>
      )}
      {overlay && <div className="absolute right-2 top-2 flex items-center gap-2">{overlay}</div>}
    </div>
  );
}
