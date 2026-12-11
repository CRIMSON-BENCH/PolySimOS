import type { Bounds, PlotInsets, Renderer, Scene, Viewport, VizTheme } from "./types";
import { makeScale } from "./scale";
import { colormapByName } from "./colormaps";

// Canvas2D data renderer — the always-available, cinematic baseline. Draws series + heatmap
// only (axes/grid/legend are the shared chrome layer). Looks great everywhere; GPU backends
// take over for very large point counts.

export class Canvas2DRenderer implements Renderer {
  readonly backend = "canvas2d" as const;
  private ctx: CanvasRenderingContext2D;
  private v: Viewport = { width: 1, height: 1, dpr: 1 };

  constructor(private canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D context unavailable");
    this.ctx = ctx;
  }

  resize(v: Viewport): void {
    this.v = v;
    this.canvas.width = Math.max(1, Math.round(v.width * v.dpr));
    this.canvas.height = Math.max(1, Math.round(v.height * v.dpr));
  }

  render(scene: Scene, bounds: Bounds, theme: VizTheme, insets: PlotInsets): void {
    const { ctx, v } = this;
    ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
    ctx.clearRect(0, 0, v.width, v.height);
    const s = makeScale(bounds, v, insets);
    const a = s.area;

    ctx.save();
    ctx.beginPath();
    ctx.rect(a.x0, a.y0, a.w, a.h);
    ctx.clip();

    if (scene.heatmap) this.drawHeatmap(scene, bounds, s);

    (scene.series ?? []).forEach((ser, i) => {
      const color = ser.color ?? theme.palette[i % theme.palette.length];
      const kind = ser.kind ?? "line";
      const n = Math.min(ser.xs.length, ser.ys.length);
      if (kind === "scatter") {
        ctx.fillStyle = color;
        const r = ser.pointSize ?? 3;
        for (let k = 0; k < n; k++) {
          const x = ser.xs[k] as number, y = ser.ys[k] as number;
          if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
          ctx.beginPath();
          ctx.arc(s.toPxX(x), s.toPxY(y), r, 0, Math.PI * 2);
          ctx.fill();
        }
        return;
      }

      if (kind === "area") {
        const grad = ctx.createLinearGradient(0, a.y0, 0, a.y0 + a.h);
        grad.addColorStop(0, hexA(color, 0.35));
        grad.addColorStop(1, hexA(color, 0.02));
        ctx.fillStyle = grad;
        ctx.beginPath();
        let started = false;
        for (let k = 0; k < n; k++) {
          const x = ser.xs[k] as number, y = ser.ys[k] as number;
          if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
          const px = s.toPxX(x), py = s.toPxY(y);
          if (!started) { ctx.moveTo(px, s.toPxY(bounds.ymin)); ctx.lineTo(px, py); started = true; }
          else ctx.lineTo(px, py);
        }
        if (started) {
          ctx.lineTo(s.toPxX(ser.xs[n - 1] as number), s.toPxY(bounds.ymin));
          ctx.closePath();
          ctx.fill();
        }
      }

      // line (also the stroke for "area")
      ctx.strokeStyle = color;
      ctx.lineWidth = ser.width ?? 2;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      // cinematic glow
      ctx.shadowColor = color;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      let pen = false;
      for (let k = 0; k < n; k++) {
        const x = ser.xs[k] as number, y = ser.ys[k] as number;
        if (!Number.isFinite(x) || !Number.isFinite(y)) { pen = false; continue; }
        const px = s.toPxX(x), py = s.toPxY(y);
        if (!pen) { ctx.moveTo(px, py); pen = true; } else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
    });

    ctx.restore();
  }

  private drawHeatmap(scene: Scene, bounds: Bounds, s: ReturnType<typeof makeScale>) {
    const h = scene.heatmap!;
    const cmap = colormapByName(h.colormap ?? "viridis");
    let zmin = h.zmin, zmax = h.zmax;
    if (zmin == null || zmax == null) {
      zmin = Infinity; zmax = -Infinity;
      for (let i = 0; i < h.z.length; i++) {
        const z = h.z[i] as number;
        if (!Number.isFinite(z)) continue;
        if (z < zmin!) zmin = z;
        if (z > zmax!) zmax = z;
      }
    }
    const span = (zmax! - zmin!) || 1;
    const img = new ImageData(h.cols, h.rows);
    for (let r = 0; r < h.rows; r++) {
      for (let c = 0; c < h.cols; c++) {
        const z = h.z[r * h.cols + c] as number;
        const t = (z - zmin!) / span;
        const [cr, cg, cb] = cmap(t);
        // flip rows so row 0 is at ymin (bottom)
        const o = ((h.rows - 1 - r) * h.cols + c) * 4;
        img.data[o] = cr; img.data[o + 1] = cg; img.data[o + 2] = cb; img.data[o + 3] = 255;
      }
    }
    const tmp = typeof OffscreenCanvas !== "undefined"
      ? new OffscreenCanvas(h.cols, h.rows)
      : Object.assign(document.createElement("canvas"), { width: h.cols, height: h.rows });
    const tctx = (tmp as HTMLCanvasElement).getContext("2d")!;
    tctx.putImageData(img, 0, 0);
    const x0 = s.toPxX(h.xmin), x1 = s.toPxX(h.xmax);
    const y0 = s.toPxY(h.ymax), y1 = s.toPxY(h.ymin);
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.drawImage(tmp as CanvasImageSource, x0, y0, x1 - x0, y1 - y0);
  }

  dispose(): void {}
}

function hexA(color: string, alpha: number): string {
  if (color.startsWith("#") && color.length === 7) {
    const r = parseInt(color.slice(1, 3), 16);
    const g = parseInt(color.slice(3, 5), 16);
    const b = parseInt(color.slice(5, 7), 16);
    return `rgba(${r},${g},${b},${alpha})`;
  }
  return color;
}
