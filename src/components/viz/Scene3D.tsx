"use client";

// PolySim 3D scene — the GPU rendering surface for the viz3d engine. A thin, branded
// react-three-fiber <Canvas> with a studio camera, lights, ground grid, fog, orbit
// controls, and a backend badge. Renders on WebGL2 by default; WebGPU is an opt-in
// (preferWebGPU) that falls back to WebGL2 on any failure.
//
// Immersive mode (WebXR): set `enableXR` and the scene gains an "Enter VR" / "Enter AR"
// control, shown only when the device genuinely supports an immersive session (probed
// with immersiveVRSupported / navigator.xr). All world content stays in a single
// <group>; XR is layered on additively via an <XR> store + <XROrigin>, so no primitive
// has to know whether it is being viewed on a monitor or inside a headset.

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls, Grid } from "@react-three/drei";
import { createXRStore, XR, XROrigin } from "@react-three/xr";
import * as THREE from "three";
import { chooseBackend3D, detect3D, createWebGPURenderer, immersiveVRSupported, type Camera3DConfig, type RenderBackend3D, type Vec3 } from "@/lib/viz3d";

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
  /** Add a WebXR "Enter VR / AR" control + XR origin (shown only when the device supports it). Default false. */
  enableXR?: boolean;
  /** Where the viewer stands in VR, in world units. Default places them in front of a centered scene. */
  xrOrigin?: Vec3;
  /** HTML drawn over the canvas (e.g. an extra control). */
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
    enableXR = false,
    xrOrigin = [0, 0, 7],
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

  // One XR store for the lifetime of the scene (only when XR is enabled, and only in the
  // browser — createXRStore touches WebXR/DOM APIs, so it must never run during SSR). We
  // render our own branded entry buttons, so the store does not auto-offer a session.
  const xrStore = useMemo(
    () => (enableXR && typeof window !== "undefined" ? createXRStore({ offerSession: false }) : null),
    [enableXR],
  );
  const [vrReady, setVrReady] = useState(false);
  const [arReady, setArReady] = useState(false);
  const [xrSession, setXrSession] = useState<"vr" | "ar" | null>(null);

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

  // Probe real immersive support once, async (visionOS Safari, Quest, Android XR, …).
  useEffect(() => {
    if (!enableXR) return;
    let alive = true;
    immersiveVRSupported().then((ok) => {
      if (alive) setVrReady(ok);
    });
    const xr = (navigator as Navigator & { xr?: { isSessionSupported?: (m: string) => Promise<boolean> } }).xr;
    xr?.isSessionSupported?.("immersive-ar")
      .then((ok) => {
        if (alive) setArReady(!!ok);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [enableXR]);

  // Keep local session state in step with the store so the buttons flip to "Exit".
  useEffect(() => {
    if (!xrStore) return;
    const unsub = xrStore.subscribe((s: { mode: string | null }) => {
      setXrSession(s.mode === "immersive-ar" ? "ar" : s.mode === "immersive-vr" ? "vr" : null);
    });
    return () => unsub();
  }, [xrStore]);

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

  const btn =
    "pointer-events-auto rounded-md px-2.5 py-1 text-[11px] font-semibold text-white shadow-lg transition hover:brightness-110 active:scale-95";
  const btnStyle = { background: "linear-gradient(90deg,#7c4dff,#22d3ee)" } as const;

  // Scene graph, shared by the plain and XR paths.
  const sceneContent = (
    <>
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
    </>
  );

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
        {xrStore ? (
          <XR store={xrStore}>
            <XROrigin position={xrOrigin} />
            {sceneContent}
          </XR>
        ) : (
          sceneContent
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

      <div className="absolute right-2 top-2 flex items-center gap-2">
        {overlay}
        {enableXR && (
          <>
            {xrSession ? (
              <button type="button" className={btn} style={{ background: "#ef4444" }} onClick={() => { (xrStore?.getState().session as { end?: () => void } | undefined)?.end?.(); }}>
                Exit {xrSession === "ar" ? "AR" : "VR"}
              </button>
            ) : (
              <>
                {vrReady && (
                  <button type="button" className={btn} style={btnStyle} onClick={() => xrStore?.enterVR()} title="Open this simulation in your VR headset">
                    Enter VR
                  </button>
                )}
                {arReady && (
                  <button type="button" className={btn} style={btnStyle} onClick={() => xrStore?.enterAR()} title="Place this simulation in your room in AR">
                    Enter AR
                  </button>
                )}
                {!vrReady && !arReady && (
                  <span className="pointer-events-none rounded-md bg-black/50 px-2 py-1 text-[11px] font-medium text-slate-300 ring-1 ring-white/10" title="Open on a WebXR headset (Apple Vision Pro, Meta Quest, Android XR) to enter immersive mode">
                    VR ready — open on a headset
                  </span>
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
