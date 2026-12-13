"use client";

import { useEffect, useRef, useState } from "react";

// Cinematic brand palette — the canonical studio data-viz colors, aligned to the viz
// engine's `polyDark` theme (src/lib/viz/theme.ts): base #0b0a1a, violet→cyan brand ramp,
// colour-blind-safe series order. Every studio that draws through PALETTE inherits the
// unified cinematic look; `gridMinor`/`textBright` are additive and non-breaking.
export const PALETTE = {
  bg: "#0b0a1a",
  grid: "#20203a",
  gridMinor: "#17172b",
  axis: "#3a3a52",
  text: "#8a8aa3",
  textBright: "#e7e7f2",
  primary: "#22d3ee",
  accent: "#a3e635",
  series: ["#22d3ee", "#7c4dff", "#f472b6", "#34d399", "#fbbf24", "#60a5fa", "#f87171", "#a3e635"],
} as const;

// Hi-DPI canvas setup — crisp on retina/4K. Call this in your draw effect INSTEAD of getContext("2d").
// Keeps your existing W×H logical coordinates; only the backing store gets denser.
export function hidpi(canvas: HTMLCanvasElement, w: number, h: number): CanvasRenderingContext2D {
  const dpr = Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2);
  const bw = Math.round(w * dpr);
  const bh = Math.round(h * dpr);
  if (canvas.width !== bw || canvas.height !== bh) {
    canvas.width = bw;
    canvas.height = bh;
  }
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  return ctx;
}

// Cinematic backdrop: fills the brand base and lays down a crisp two-tier grid
// (major + minor) in the logical W×H space. One call gives any studio the unified,
// publication-grade look of the viz engine. Opt-in — call it at the top of a draw
// pass instead of a bespoke background fill.
export function cinematicBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  opts: { grid?: boolean; major?: number } = {},
): void {
  const { grid = true, major = 80 } = opts;
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, w, h);
  if (!grid) return;
  const minor = Math.max(16, Math.round(major / 4));
  ctx.lineWidth = 1;
  const line = (step: number, color: string) => {
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (let x = step; x < w; x += step) { ctx.moveTo(Math.round(x) + 0.5, 0); ctx.lineTo(Math.round(x) + 0.5, h); }
    for (let y = step; y < h; y += step) { ctx.moveTo(0, Math.round(y) + 0.5); ctx.lineTo(w, Math.round(y) + 0.5); }
    ctx.stroke();
  };
  line(minor, PALETTE.gridMinor);
  line(major, PALETTE.grid);
}

// Crisp x/y axis lines through an origin, in the brand axis colour. Pure chrome —
// studios keep their own data drawing and tick labels.
export function drawAxes(ctx: CanvasRenderingContext2D, w: number, h: number, ox: number, oy: number): void {
  ctx.strokeStyle = PALETTE.axis;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, Math.round(oy) + 0.5);
  ctx.lineTo(w, Math.round(oy) + 0.5);
  ctx.moveTo(Math.round(ox) + 0.5, 0);
  ctx.lineTo(Math.round(ox) + 0.5, h);
  ctx.stroke();
}

// Shareable state: mirrors a set of numeric params into the URL query string so a configured
// simulation is a linkable, bookmarkable page. Drop-in replacement for useState({...numbers}).
export function useShareableNumbers<T extends Record<string, number>>(defaults: T) {
  const [state, setState] = useState<T>(defaults);
  const stateRef = useRef<T>(state);
  stateRef.current = state;
  const loaded = useRef(false);

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    try {
      const p = new URLSearchParams(window.location.search);
      const next = { ...defaults };
      let any = false;
      for (const k of Object.keys(defaults)) {
        const v = p.get(k);
        if (v !== null && !Number.isNaN(parseFloat(v))) {
          (next as Record<string, number>)[k] = parseFloat(v);
          any = true;
        }
      }
      if (any) setState(next);
    } catch {
      /* ignore */
    }
  }, [defaults]);

  const update = (patch: Partial<T>) => {
    const next = { ...stateRef.current, ...patch };
    stateRef.current = next;
    setState(next);
    // Mirror into the URL from the event handler (never during React's render phase).
    try {
      const p = new URLSearchParams(window.location.search);
      for (const k of Object.keys(next)) p.set(k, String((next as Record<string, number>)[k]));
      window.history.replaceState(null, "", `${window.location.pathname}?${p.toString()}`);
    } catch {
      /* ignore */
    }
  };

  return [state, update, setState] as const;
}

// Direct-canvas manipulation. Wires pointer events on a canvas and reports positions in the
// solver's LOGICAL W×H coordinate space (independent of hi-DPI backing store or CSS scaling).
// `pick(x,y)` runs on press — return true to begin dragging that point; `move(x,y)` runs on drag.
// Handles mouse + touch (via Pointer Events), disables page scroll while dragging, and shows a
// grab/grabbing cursor. Returns { dragging } for optional visual feedback.
export function useCanvasDrag(
  canvasRef: React.RefObject<HTMLCanvasElement | null>,
  W: number,
  H: number,
  handlers: { pick: (x: number, y: number) => boolean; move: (x: number, y: number) => void; up?: () => void },
) {
  const [dragging, setDragging] = useState(false);
  const h = useRef(handlers);
  h.current = handlers;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let active = false;

    const toLogical = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / r.width) * W,
        y: ((e.clientY - r.top) / r.height) * H,
      };
    };

    const onDown = (e: PointerEvent) => {
      const { x, y } = toLogical(e);
      if (h.current.pick(x, y)) {
        active = true;
        setDragging(true);
        canvas.setPointerCapture(e.pointerId);
        e.preventDefault();
      }
    };
    const onMove = (e: PointerEvent) => {
      if (!active) return;
      const { x, y } = toLogical(e);
      h.current.move(x, y);
      e.preventDefault();
    };
    const onUp = (e: PointerEvent) => {
      if (!active) return;
      active = false;
      setDragging(false);
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      h.current.up?.();
    };

    canvas.style.touchAction = "none";
    canvas.style.cursor = "grab";
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
    return () => {
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
    };
  }, [canvasRef, W, H]);

  return { dragging };
}

// Copy the current (parameterized) page URL to the clipboard.
export async function copyCurrentLink(): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(window.location.href);
    return true;
  } catch {
    return false;
  }
}

// Copy arbitrary text (e.g. generated code) to the clipboard.
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
