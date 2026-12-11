"use client";

import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from "react";
import {
  autoBounds,
  capabilities,
  chooseOrder,
  createBackend,
  compositePNG,
  downloadDataUrl,
  downloadText,
  drawChromeBack,
  drawHover,
  drawLegend,
  makeScale,
  polyDark,
  sceneToSVG,
  zoomBounds,
  type BackendName,
  type BackendPref,
  type Bounds,
  type PlotInsets,
  type Renderer,
  type Scene,
  type Viewport,
  type VizTheme,
} from "@/lib/viz";

export interface PlotProps {
  scene: Scene;
  theme?: VizTheme;
  backend?: BackendPref;
  title?: string;
  xlabel?: string;
  ylabel?: string;
  height?: number;
  className?: string;
  interactive?: boolean;
  toolbar?: boolean;
  onBackend?: (b: BackendName) => void;
}

export interface PlotHandle {
  exportPNG: () => void;
  exportSVG: () => void;
  resetView: () => void;
  backend: BackendName | null;
}

const BADGE: Record<BackendName, string> = { webgpu: "WebGPU", webgl2: "WebGL2", canvas2d: "Canvas2D" };

function pointCount(scene: Scene): number {
  let n = 0;
  for (const s of scene.series ?? []) n += Math.min(s.xs.length, s.ys.length);
  return n;
}

export const Plot = forwardRef<PlotHandle, PlotProps>(function Plot(props, ref) {
  const {
    scene,
    theme = polyDark,
    backend = "auto",
    title,
    xlabel,
    ylabel,
    height = 360,
    className = "",
    interactive = true,
    toolbar = true,
    onBackend,
  } = props;

  const wrapRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLCanvasElement>(null);
  const frontRef = useRef<HTMLCanvasElement>(null);
  const dataWrapRef = useRef<HTMLDivElement>(null);
  const dataCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<Renderer | null>(null);

  const vpRef = useRef<Viewport>({ width: 320, height, dpr: 1 });
  const viewRef = useRef<Bounds | null>(null);
  const userViewRef = useRef(false);
  const hoverRef = useRef<{ px: number; py: number; text: string; color: string } | null>(null);
  const dragRef = useRef<{ x: number; y: number; bounds: Bounds } | null>(null);
  const rafRef = useRef(0);

  const [activeBackend, setActiveBackend] = useState<BackendName | null>(null);

  const insets: PlotInsets = useMemo(
    () => ({ left: ylabel ? 58 : 46, right: 16, top: title ? 30 : 14, bottom: xlabel ? 46 : 30 }),
    [ylabel, title, xlabel],
  );

  // Keep latest values in refs so draw() (called from rAF/pointer) is never stale.
  const sceneRef = useRef(scene);
  const themeRef = useRef(theme);
  const labelRef = useRef({ title, xlabel, ylabel });
  sceneRef.current = scene;
  themeRef.current = theme;
  labelRef.current = { title, xlabel, ylabel };

  if (!viewRef.current) viewRef.current = autoBounds(scene);

  const draw = useCallback(() => {
    const vp = vpRef.current;
    const back = backRef.current;
    const front = frontRef.current;
    const r = rendererRef.current;
    const bounds = viewRef.current!;
    const th = themeRef.current;
    const sc = sceneRef.current;
    if (!back || !front) return;

    const chromeOpts = { bounds, viewport: vp, insets, theme: th, ...labelRef.current };

    const backCtx = back.getContext("2d");
    if (backCtx) {
      backCtx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0);
      drawChromeBack(backCtx, chromeOpts);
    }

    if (r) {
      try {
        r.render(sc, bounds, th, insets);
      } catch {
        /* a backend hiccup should never blank the UI */
      }
    }

    const frontCtx = front.getContext("2d");
    if (frontCtx) {
      frontCtx.setTransform(vp.dpr, 0, 0, vp.dpr, 0, 0);
      frontCtx.clearRect(0, 0, vp.width, vp.height);
      drawLegend(frontCtx, chromeOpts, sc.series ?? []);
      if (hoverRef.current) drawHover(frontCtx, chromeOpts, hoverRef.current);
    }
  }, [insets]);

  const requestDraw = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(draw);
  }, [draw]);

  const sizeCanvases = useCallback(() => {
    const vp = vpRef.current;
    for (const c of [backRef.current, frontRef.current]) {
      if (!c) continue;
      c.width = Math.max(1, Math.round(vp.width * vp.dpr));
      c.height = Math.max(1, Math.round(vp.height * vp.dpr));
      c.style.width = vp.width + "px";
      c.style.height = vp.height + "px";
    }
    rendererRef.current?.resize(vp);
  }, []);

  // Backend lifecycle: (re)create when the preference or scene "shape" changes.
  const shapeKey = `${backend}|${!!scene.heatmap}|${pointCount(scene) > 40000 ? "big" : "small"}`;
  useEffect(() => {
    let cancelled = false;
    const host = dataWrapRef.current;
    if (!host) return;

    (async () => {
      const caps = capabilities();
      const order = chooseOrder(backend, caps, sceneRef.current);
      for (const b of order) {
        if (cancelled) return;
        const cv = document.createElement("canvas");
        cv.style.position = "absolute";
        cv.style.inset = "0";
        cv.style.width = "100%";
        cv.style.height = "100%";
        try {
          const r = await createBackend(cv, b);
          if (cancelled) { r.dispose(); return; }
          // swap in the new data canvas
          rendererRef.current?.dispose();
          if (dataCanvasRef.current && dataCanvasRef.current.parentNode === host) host.removeChild(dataCanvasRef.current);
          host.appendChild(cv);
          dataCanvasRef.current = cv;
          rendererRef.current = r;
          r.resize(vpRef.current);
          setActiveBackend(r.backend);
          onBackend?.(r.backend);
          requestDraw();
          return;
        } catch {
          /* try the next backend */
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [shapeKey]);

  // Size tracking.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const measure = () => {
      vpRef.current = { width: Math.max(1, wrap.clientWidth), height, dpr: window.devicePixelRatio || 1 };
      sizeCanvases();
      requestDraw();
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, [height, sizeCanvases, requestDraw]);

  // Reset the auto-view when the scene changes and the user hasn't panned/zoomed.
  useEffect(() => {
    if (!userViewRef.current) viewRef.current = autoBounds(scene);
    requestDraw();
  }, [scene, requestDraw]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const resetView = useCallback(() => {
    userViewRef.current = false;
    viewRef.current = autoBounds(sceneRef.current);
    hoverRef.current = null;
    requestDraw();
  }, [requestDraw]);

  const exportPNG = useCallback(() => {
    draw();
    const layers = [backRef.current, dataCanvasRef.current, frontRef.current].filter(Boolean) as HTMLCanvasElement[];
    const url = compositePNG(layers, vpRef.current, themeRef.current.background);
    downloadDataUrl(url, "polysim-plot.png");
  }, [draw]);

  const exportSVG = useCallback(() => {
    const svg = sceneToSVG(sceneRef.current, viewRef.current!, themeRef.current, vpRef.current, insets, labelRef.current);
    downloadText(svg, "polysim-plot.svg");
  }, [insets]);

  useImperativeHandle(ref, () => ({ exportPNG, exportSVG, resetView, backend: activeBackend }), [exportPNG, exportSVG, resetView, activeBackend]);

  // Pointer interactions on the top layer.
  const onPointerDown = (e: React.PointerEvent) => {
    if (!interactive) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const rect = frontRef.current!.getBoundingClientRect();
    dragRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top, bounds: { ...viewRef.current! } };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (!interactive) return;
    const rect = frontRef.current!.getBoundingClientRect();
    const px = e.clientX - rect.left, py = e.clientY - rect.top;
    const vp = vpRef.current;
    if (dragRef.current) {
      const d = dragRef.current;
      const s = makeScale(d.bounds, vp, insets);
      const dxData = (px - d.x) * (d.bounds.xmax - d.bounds.xmin) / s.area.w;
      const dyData = (py - d.y) * (d.bounds.ymax - d.bounds.ymin) / s.area.h;
      viewRef.current = {
        xmin: d.bounds.xmin - dxData,
        xmax: d.bounds.xmax - dxData,
        ymin: d.bounds.ymin + dyData,
        ymax: d.bounds.ymax + dyData,
      };
      userViewRef.current = true;
      hoverRef.current = null;
      requestDraw();
      return;
    }
    updateHover(px, py);
  };
  const onPointerUp = () => { dragRef.current = null; };
  const onPointerLeave = () => { if (hoverRef.current) { hoverRef.current = null; requestDraw(); } };
  const onWheel = (e: React.WheelEvent) => {
    if (!interactive) return;
    const rect = frontRef.current!.getBoundingClientRect();
    const px = e.clientX - rect.left, py = e.clientY - rect.top;
    const s = makeScale(viewRef.current!, vpRef.current, insets);
    const factor = e.deltaY > 0 ? 1.12 : 0.89;
    viewRef.current = zoomBounds(viewRef.current!, s.toDataX(px), s.toDataY(py), factor);
    userViewRef.current = true;
    requestDraw();
  };

  function updateHover(px: number, py: number) {
    const sc = sceneRef.current;
    if (!interactive || pointCount(sc) > 50000 || !(sc.series && sc.series.length)) {
      if (hoverRef.current) { hoverRef.current = null; requestDraw(); }
      return;
    }
    const s = makeScale(viewRef.current!, vpRef.current, insets);
    if (px < s.area.x0 || px > s.area.x0 + s.area.w || py < s.area.y0 || py > s.area.y0 + s.area.h) {
      if (hoverRef.current) { hoverRef.current = null; requestDraw(); }
      return;
    }
    const dataX = s.toDataX(px);
    type Cand = { px: number; py: number; text: string; color: string; d: number };
    const hold: { best: Cand | null } = { best: null };
    const xTol = s.area.w ? ((viewRef.current!.xmax - viewRef.current!.xmin) / s.area.w) * 24 : Infinity;
    sc.series.forEach((ser, i) => {
      const n = Math.min(ser.xs.length, ser.ys.length);
      const color = ser.color ?? themeRef.current.palette[i % themeRef.current.palette.length];
      for (let k = 0; k < n; k++) {
        const x = ser.xs[k] as number, y = ser.ys[k] as number;
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        if (Math.abs(x - dataX) > xTol) continue;
        const sx = s.toPxX(x), sy = s.toPxY(y);
        const d = (sx - px) ** 2 + (sy - py) ** 2;
        if (!hold.best || d < hold.best.d) hold.best = { px: sx, py: sy, text: `${fmt(x)}, ${fmt(y)}`, color, d };
      }
    });
    const best = hold.best;
    if (best && best.d < 40 * 40) {
      hoverRef.current = { px: best.px, py: best.py, text: best.text, color: best.color };
      requestDraw();
    } else if (hoverRef.current) {
      hoverRef.current = null;
      requestDraw();
    }
  }

  return (
    <div className={className}>
      {toolbar && (
        <div className="mb-2 flex items-center gap-2">
          <span
            className="rounded-md px-2 py-0.5 text-[11px] font-semibold text-white"
            style={{ background: "linear-gradient(90deg,#7c4dff,#22d3ee)" }}
            title="Active render backend"
          >
            {activeBackend ? BADGE[activeBackend] : "…"}
          </span>
          <span className="text-[11px] text-slate-500">{pointCount(scene).toLocaleString()} pts</span>
          <div className="ml-auto flex gap-1.5">
            <button onClick={resetView} className="rounded-md border border-slate-700 px-2 py-0.5 text-[11px] text-slate-300 hover:border-slate-500 hover:text-white">Reset</button>
            <button onClick={exportPNG} className="rounded-md border border-slate-700 px-2 py-0.5 text-[11px] text-slate-300 hover:border-slate-500 hover:text-white">PNG</button>
            <button onClick={exportSVG} className="rounded-md border border-slate-700 px-2 py-0.5 text-[11px] text-slate-300 hover:border-slate-500 hover:text-white">SVG</button>
          </div>
        </div>
      )}
      <div
        ref={wrapRef}
        className="relative w-full overflow-hidden rounded-xl ring-1 ring-white/10"
        style={{ height, background: theme.background, touchAction: "none" }}
      >
        <canvas ref={backRef} className="absolute inset-0" style={{ zIndex: 0 }} />
        <div ref={dataWrapRef} className="absolute inset-0" style={{ zIndex: 1 }} />
        <canvas
          ref={frontRef}
          className="absolute inset-0"
          style={{ zIndex: 2, cursor: interactive ? (dragRef.current ? "grabbing" : "crosshair") : "default" }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={onPointerLeave}
          onDoubleClick={resetView}
          onWheel={onWheel}
        />
      </div>
    </div>
  );
});

function fmt(v: number): string {
  const a = Math.abs(v);
  if (a !== 0 && (a >= 1e5 || a < 1e-3)) return v.toExponential(2);
  return (Math.round(v * 1000) / 1000).toString();
}
