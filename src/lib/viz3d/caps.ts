// GPU / XR capability detection for the 3D engine. Cheap synchronous probes for the
// render path and backend badge; an async probe for real immersive-VR support (used
// by the VR milestone's capability gate).

import type { RenderBackend3D } from "./types";

export interface Capabilities3D {
  webgpu: boolean;
  webgl2: boolean;
  /** navigator.xr present (cheap check; real support is probed async). */
  xr: boolean;
}

export function detect3D(): Capabilities3D {
  if (typeof navigator === "undefined" || typeof document === "undefined") {
    return { webgpu: false, webgl2: false, xr: false };
  }
  let webgl2 = false;
  try {
    const cv = document.createElement("canvas");
    webgl2 = !!cv.getContext("webgl2");
  } catch {
    webgl2 = false;
  }
  const nav = navigator as Navigator & { gpu?: unknown; xr?: unknown };
  return {
    webgpu: typeof nav.gpu !== "undefined" && nav.gpu !== null,
    webgl2,
    xr: typeof nav.xr !== "undefined" && nav.xr !== null,
  };
}

/** The backend the engine will actually use given a preference and capabilities. */
export function chooseBackend3D(preferWebGPU: boolean, caps: Capabilities3D): RenderBackend3D {
  if (preferWebGPU && caps.webgpu) return "webgpu";
  if (caps.webgl2) return "webgl2";
  return "unknown";
}

/** Async probe for genuine immersive-vr session support (visionOS Safari, Quest, etc.). */
export async function immersiveVRSupported(): Promise<boolean> {
  try {
    const xr = (
      navigator as Navigator & {
        xr?: { isSessionSupported?: (mode: string) => Promise<boolean> };
      }
    ).xr;
    if (!xr?.isSessionSupported) return false;
    return await xr.isSessionSupported("immersive-vr");
  } catch {
    return false;
  }
}
