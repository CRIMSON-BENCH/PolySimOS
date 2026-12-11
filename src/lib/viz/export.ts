import type { Bounds, PlotInsets, Scene, Viewport, VizTheme } from "./types";
import { makeScale, niceTicks, tickStep, fmtTick } from "./scale";

// Export a plot: PNG by compositing the stacked layers, or a vector SVG rebuilt from the
// scene (lines/scatter/axes/legend vector; heatmap embedded as an image).

export function compositePNG(layers: HTMLCanvasElement[], v: Viewport, background: string): string {
  const out = document.createElement("canvas");
  out.width = Math.round(v.width * v.dpr);
  out.height = Math.round(v.height * v.dpr);
  const ctx = out.getContext("2d")!;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, out.width, out.height);
  for (const l of layers) if (l && l.width) ctx.drawImage(l, 0, 0, out.width, out.height);
  return out.toDataURL("image/png");
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function sceneToSVG(
  scene: Scene,
  bounds: Bounds,
  theme: VizTheme,
  v: Viewport,
  insets: PlotInsets,
  labels: { title?: string; xlabel?: string; ylabel?: string } = {},
): string {
  const s = makeScale(bounds, v, insets);
  const a = s.area;
  const W = v.width, H = v.height;
  const parts: string[] = [];
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${esc(theme.fontFamily)}">`);
  parts.push(`<rect width="${W}" height="${H}" fill="${theme.background}"/>`);

  const xticks = niceTicks(bounds.xmin, bounds.xmax, Math.max(4, Math.round(a.w / 90)));
  const yticks = niceTicks(bounds.ymin, bounds.ymax, Math.max(4, Math.round(a.h / 60)));
  const xstep = tickStep(xticks), ystep = tickStep(yticks);

  // grid
  for (const xt of xticks) {
    if (xt < bounds.xmin || xt > bounds.xmax) continue;
    const px = s.toPxX(xt);
    parts.push(`<line x1="${px.toFixed(1)}" y1="${a.y0}" x2="${px.toFixed(1)}" y2="${a.y0 + a.h}" stroke="${theme.grid}"/>`);
  }
  for (const yt of yticks) {
    if (yt < bounds.ymin || yt > bounds.ymax) continue;
    const py = s.toPxY(yt);
    parts.push(`<line x1="${a.x0}" y1="${py.toFixed(1)}" x2="${a.x0 + a.w}" y2="${py.toFixed(1)}" stroke="${theme.grid}"/>`);
  }
  // axes
  parts.push(`<path d="M${a.x0} ${a.y0} L${a.x0} ${a.y0 + a.h} L${a.x0 + a.w} ${a.y0 + a.h}" fill="none" stroke="${theme.axis}"/>`);
  // tick labels
  for (const xt of xticks) {
    if (xt < bounds.xmin || xt > bounds.xmax) continue;
    parts.push(`<text x="${s.toPxX(xt).toFixed(1)}" y="${a.y0 + a.h + 16}" fill="${theme.textMuted}" font-size="11" text-anchor="middle">${esc(fmtTick(xt, xstep))}</text>`);
  }
  for (const yt of yticks) {
    if (yt < bounds.ymin || yt > bounds.ymax) continue;
    parts.push(`<text x="${a.x0 - 8}" y="${(s.toPxY(yt) + 4).toFixed(1)}" fill="${theme.textMuted}" font-size="11" text-anchor="end">${esc(fmtTick(yt, ystep))}</text>`);
  }
  if (labels.title) parts.push(`<text x="${a.x0}" y="18" fill="${theme.text}" font-size="13" font-weight="600">${esc(labels.title)}</text>`);
  if (labels.xlabel) parts.push(`<text x="${a.x0 + a.w / 2}" y="${H - 4}" fill="${theme.text}" font-size="12" text-anchor="middle">${esc(labels.xlabel)}</text>`);
  if (labels.ylabel) parts.push(`<text x="12" y="${a.y0 + a.h / 2}" fill="${theme.text}" font-size="12" text-anchor="middle" transform="rotate(-90 12 ${a.y0 + a.h / 2})">${esc(labels.ylabel)}</text>`);

  // clip for data
  parts.push(`<clipPath id="pa"><rect x="${a.x0}" y="${a.y0}" width="${a.w}" height="${a.h}"/></clipPath>`);
  parts.push(`<g clip-path="url(#pa)">`);
  (scene.series ?? []).forEach((ser, i) => {
    const color = ser.color ?? theme.palette[i % theme.palette.length];
    const kind = ser.kind ?? "line";
    const n = Math.min(ser.xs.length, ser.ys.length);
    if (kind === "scatter") {
      const r = ser.pointSize ?? 3;
      for (let k = 0; k < n; k++) {
        const x = ser.xs[k] as number, y = ser.ys[k] as number;
        if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
        parts.push(`<circle cx="${s.toPxX(x).toFixed(1)}" cy="${s.toPxY(y).toFixed(1)}" r="${r}" fill="${color}"/>`);
      }
    } else {
      let d = "", pen = false;
      for (let k = 0; k < n; k++) {
        const x = ser.xs[k] as number, y = ser.ys[k] as number;
        if (!Number.isFinite(x) || !Number.isFinite(y)) { pen = false; continue; }
        d += `${pen ? "L" : "M"}${s.toPxX(x).toFixed(1)} ${s.toPxY(y).toFixed(1)} `;
        pen = true;
      }
      if (d) parts.push(`<path d="${d.trim()}" fill="none" stroke="${color}" stroke-width="${ser.width ?? 2}" stroke-linejoin="round" stroke-linecap="round"/>`);
    }
  });
  parts.push(`</g>`);
  parts.push(`</svg>`);
  return parts.join("");
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function downloadText(text: string, filename: string, mime = "image/svg+xml") {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  downloadDataUrl(url, filename);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
