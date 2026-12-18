import * as THREE from "three";

// Opt-in WebGPU renderer factory for react-three-fiber's async `gl` prop.
//
// This is isolated on purpose: the `three/webgpu` subpath is loaded through a
// computed specifier so the strict type graph never depends on whether its .d.ts
// ships, and so it stays out of the default WebGL bundle. The engine renders on
// WebGL2 by default; callers opt in via <Scene3D preferWebGPU>, and ANY failure
// here (no WebGPU, load error, init error) is caught by the caller, which falls
// back to WebGL2. Promoting WebGPU to the default is a one-line change once it has
// been verified in a WebGPU-capable browser.

type MinimalRenderer = {
  init: () => Promise<void>;
  domElement?: HTMLCanvasElement;
};

export async function createWebGPURenderer(
  canvas: HTMLCanvasElement,
  opts: { antialias?: boolean; alpha?: boolean } = {},
): Promise<THREE.WebGLRenderer> {
  // Computed specifier: three/webgpu ships JS but no .d.ts, so a static import would
  // break tsc and the strict type graph. Resolving it dynamically keeps the build green
  // and the subpath out of the default WebGL bundle. (Webpack emits a benign
  // "Critical dependency" warning for this; the import stays lazy + opt-in.)
  const spec = ["three", "webgpu"].join("/");
  const mod = (await import(spec)) as unknown as { WebGPURenderer?: new (p: Record<string, unknown>) => MinimalRenderer };
  const Renderer = mod.WebGPURenderer;
  if (!Renderer) throw new Error("three/webgpu did not export WebGPURenderer");
  const renderer = new Renderer({
    canvas,
    antialias: opts.antialias ?? true,
    alpha: opts.alpha ?? false,
  });
  await renderer.init();
  // react-three-fiber treats the renderer structurally; WebGPURenderer implements
  // the same surface area R3F drives (render/setSize/setPixelRatio/domElement).
  return renderer as unknown as THREE.WebGLRenderer;
}
