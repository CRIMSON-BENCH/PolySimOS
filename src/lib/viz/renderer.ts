import type { BackendName, Renderer, Scene } from "./types";
import { Canvas2DRenderer } from "./canvas2d";
import { WebGL2Renderer } from "./webgl2";
import { createWebGPURenderer } from "./webgpu";

export type BackendPref = "auto" | BackendName;

export interface Capabilities {
  webgpu: boolean;
  webgl2: boolean;
}

/** Feature-detect GPU backends without touching the real plot canvas. */
export function capabilities(): Capabilities {
  let webgpu = false, webgl2 = false;
  try {
    webgpu = typeof navigator !== "undefined" && !!(navigator as Navigator & { gpu?: unknown }).gpu;
  } catch {
    /* ignore */
  }
  try {
    if (typeof document !== "undefined") {
      const c = document.createElement("canvas");
      webgl2 = !!c.getContext("webgl2");
    }
  } catch {
    /* ignore */
  }
  return { webgpu, webgl2 };
}

// Threshold above which "auto" prefers a GPU backend for throughput. Below it, Canvas2D is
// the default — its thick, glowing, antialiased lines are the cinematic look the product
// leads with (and it renders heatmaps). GPU takes over for very large datasets.
const GPU_POINT_THRESHOLD = 40_000;

function pointCount(scene: Scene): number {
  let n = 0;
  for (const s of scene.series ?? []) n += Math.min(s.xs.length, s.ys.length);
  return n;
}

/** Ordered backends to try for this scene + preference, best first, always ending in canvas2d. */
export function chooseOrder(pref: BackendPref, caps: Capabilities, scene: Scene): BackendName[] {
  const gpu: BackendName[] = [];
  if (caps.webgpu) gpu.push("webgpu");
  if (caps.webgl2) gpu.push("webgl2");

  // Heatmaps render on Canvas2D only.
  if (scene.heatmap) return ["canvas2d"];

  if (pref !== "auto") return dedupe([pref, ...gpu, "canvas2d"] as BackendName[]);

  const order: BackendName[] = pointCount(scene) > GPU_POINT_THRESHOLD ? [...gpu, "canvas2d"] : ["canvas2d", ...gpu];
  return dedupe(order);
}

function dedupe(list: BackendName[]): BackendName[] {
  const seen = new Set<BackendName>();
  const out: BackendName[] = [];
  for (const b of list) if (!seen.has(b)) { seen.add(b); out.push(b); }
  if (!out.includes("canvas2d")) out.push("canvas2d");
  return out;
}

/** Create one backend on the given (fresh) canvas. Throws on failure so the caller can retry. */
export async function createBackend(canvas: HTMLCanvasElement, backend: BackendName): Promise<Renderer> {
  if (backend === "webgpu") return createWebGPURenderer(canvas);
  if (backend === "webgl2") return new WebGL2Renderer(canvas);
  return new Canvas2DRenderer(canvas);
}
