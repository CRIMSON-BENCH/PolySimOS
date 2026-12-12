"use client";

// Branded, shareable exports for every live Studio simulation.
//
// Every PNG and video a user exports carries a compact PolySim watermark bar
// (wordmark + simulation title + polysimos.com). That turns each export into a
// branded, self-attributing distribution surface — the growth loop behind the
// share/embed lane. Zero dependencies: pure Canvas 2D + MediaRecorder, all
// feature-detected so a failure degrades to the raw frame rather than throwing.

const BRAND = "PolySim OS";
const URL_LABEL = "polysimos.com";
const ACCENT = "#22d3ee"; // cyan — matches the Studio "Live" dot

// Height of the watermark bar in the source canvas's device pixels. Scales with
// the frame so it reads consistently whether the canvas is 360px or 4K tall.
function barHeight(srcHeightPx: number): number {
  return Math.max(34, Math.min(84, Math.round(srcHeightPx * 0.08)));
}

// Paint the brand bar across the full width at the bottom of `ctx`.
// `w`/`h` are the FULL output dimensions (including the bar) in device pixels;
// `bar` is the bar's height in the same units.
function paintBar(ctx: CanvasRenderingContext2D, w: number, h: number, bar: number, title: string): void {
  const top = h - bar;

  // Backdrop: solid slate with a subtle top gradient so it reads over any frame.
  const grad = ctx.createLinearGradient(0, top, 0, h);
  grad.addColorStop(0, "rgba(2,6,23,0.86)");
  grad.addColorStop(1, "rgba(2,6,23,0.98)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, top, w, bar);

  // Hairline accent on the bar's top edge.
  ctx.fillStyle = ACCENT;
  ctx.globalAlpha = 0.9;
  ctx.fillRect(0, top, w, Math.max(1, Math.round(bar * 0.03)));
  ctx.globalAlpha = 1;

  const pad = Math.round(bar * 0.42);
  const cy = top + bar / 2;
  const brandSize = Math.round(bar * 0.4);
  const metaSize = Math.round(bar * 0.3);

  // Left: a cyan dot + the wordmark.
  const dotR = Math.round(brandSize * 0.3);
  ctx.beginPath();
  ctx.arc(pad + dotR, cy, dotR, 0, Math.PI * 2);
  ctx.fillStyle = ACCENT;
  ctx.fill();

  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.font = `700 ${brandSize}px -apple-system, "Segoe UI", Roboto, system-ui, sans-serif`;
  ctx.fillStyle = "#f1f5f9";
  const brandX = pad + dotR * 2 + Math.round(brandSize * 0.5);
  ctx.fillText(BRAND, brandX, cy);

  // Right: simulation title · polysimos.com (truncated to fit if needed).
  ctx.textAlign = "right";
  ctx.font = `600 ${metaSize}px -apple-system, "Segoe UI", Roboto, system-ui, sans-serif`;
  const brandWidth = ctx.measureText(BRAND).width; // approximate guard
  const rightLabel = title ? `${title} · ${URL_LABEL}` : URL_LABEL;
  const maxRight = w - pad - (brandX + brandWidth) - Math.round(brandSize * 0.8);
  ctx.fillStyle = "#94a3b8";
  ctx.fillText(fitText(ctx, rightLabel, Math.max(40, maxRight)), w - pad, cy);
}

// Trim `text` with an ellipsis until it fits within `maxWidth`.
function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + "…").width > maxWidth) t = t.slice(0, -1);
  return t + "…";
}

// Compose a source frame with the brand bar into a fresh 2D canvas.
function compose(src: HTMLCanvasElement, title: string): HTMLCanvasElement | null {
  const sw = src.width;
  const sh = src.height;
  if (!sw || !sh) return null;
  const bar = barHeight(sh);
  const out = document.createElement("canvas");
  out.width = sw;
  out.height = sh + bar;
  const ctx = out.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#020617";
  ctx.fillRect(0, 0, out.width, out.height);
  try {
    ctx.drawImage(src, 0, 0, sw, sh);
  } catch {
    return null; // tainted or unreadable source — caller falls back to raw export
  }
  paintBar(ctx, out.width, out.height, bar, title);
  return out;
}

// Download the current frame as a branded PNG. Falls back to the raw canvas if
// compositing is unavailable, so export never silently fails.
export function downloadBrandedPng(src: HTMLCanvasElement, slug: string, title: string): void {
  const out = compose(src, title);
  const a = document.createElement("a");
  a.download = `polysim-${slug}.png`;
  try {
    a.href = (out ?? src).toDataURL("image/png");
  } catch {
    a.href = src.toDataURL("image/png");
  }
  a.click();
}

export interface BrandedCapture {
  stream: MediaStream;
  stop: () => void;
}

// Produce a MediaStream of the live simulation with the brand bar composited in
// each frame. Returns null when captureStream isn't available; the caller then
// records the raw canvas so recording still works.
export function startBrandedCapture(
  src: HTMLCanvasElement & { captureStream?: (fps: number) => MediaStream },
  title: string,
  fps = 30,
): BrandedCapture | null {
  if (typeof src.captureStream !== "function") return null;
  const sw = src.width;
  const sh = src.height;
  if (!sw || !sh) return null;
  const bar = barHeight(sh);

  const stage = document.createElement("canvas");
  stage.width = sw;
  stage.height = sh + bar;
  const ctx = stage.getContext("2d");
  const capture = (stage as HTMLCanvasElement & { captureStream?: (fps: number) => MediaStream }).captureStream;
  if (!ctx || typeof capture !== "function") return null;

  let raf = 0;
  const frameMs = 1000 / fps;
  let last = 0;
  const draw = (t: number) => {
    raf = requestAnimationFrame(draw);
    if (t - last < frameMs) return; // throttle to target fps
    last = t;
    ctx.fillStyle = "#020617";
    ctx.fillRect(0, 0, stage.width, stage.height);
    try {
      ctx.drawImage(src, 0, 0, sw, sh);
    } catch {
      /* keep last good frame */
    }
    paintBar(ctx, stage.width, stage.height, bar, title);
  };
  raf = requestAnimationFrame(draw);

  let stream: MediaStream;
  try {
    stream = capture.call(stage, fps);
  } catch {
    cancelAnimationFrame(raf);
    return null;
  }

  return {
    stream,
    stop: () => {
      cancelAnimationFrame(raf);
      stream.getTracks().forEach((tr) => tr.stop());
    },
  };
}
