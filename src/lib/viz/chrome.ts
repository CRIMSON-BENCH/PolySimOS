import type { Bounds, PlotInsets, PlotSeries, VizTheme, Viewport } from "./types";
import { makeScale, niceTicks, tickStep, fmtTick } from "./scale";

// The shared 2D chrome layer. Drawn in CSS px on a context pre-scaled by dpr.
// chromeBack: background + grid + axes + tick labels (behind the data).
// chromeFront: legend + hover crosshair/readout (above the data).

export interface ChromeOpts {
  bounds: Bounds;
  viewport: Viewport;
  insets: PlotInsets;
  theme: VizTheme;
  xlabel?: string;
  ylabel?: string;
  title?: string;
}

export function drawChromeBack(ctx: CanvasRenderingContext2D, o: ChromeOpts) {
  const { bounds, viewport, insets, theme } = o;
  const s = makeScale(bounds, viewport, insets);
  const a = s.area;

  ctx.clearRect(0, 0, viewport.width, viewport.height);
  ctx.fillStyle = theme.background;
  ctx.fillRect(0, 0, viewport.width, viewport.height);

  const xticks = niceTicks(bounds.xmin, bounds.xmax, Math.max(4, Math.round(a.w / 90)));
  const yticks = niceTicks(bounds.ymin, bounds.ymax, Math.max(4, Math.round(a.h / 60)));
  const xstep = tickStep(xticks);
  const ystep = tickStep(yticks);

  // Grid
  ctx.lineWidth = 1;
  ctx.strokeStyle = theme.grid;
  ctx.beginPath();
  for (const xt of xticks) {
    if (xt < bounds.xmin || xt > bounds.xmax) continue;
    const px = Math.round(s.toPxX(xt)) + 0.5;
    ctx.moveTo(px, a.y0);
    ctx.lineTo(px, a.y0 + a.h);
  }
  for (const yt of yticks) {
    if (yt < bounds.ymin || yt > bounds.ymax) continue;
    const py = Math.round(s.toPxY(yt)) + 0.5;
    ctx.moveTo(a.x0, py);
    ctx.lineTo(a.x0 + a.w, py);
  }
  ctx.stroke();

  // Axis frame (left + bottom)
  ctx.strokeStyle = theme.axis;
  ctx.beginPath();
  ctx.moveTo(a.x0 + 0.5, a.y0);
  ctx.lineTo(a.x0 + 0.5, a.y0 + a.h + 0.5);
  ctx.lineTo(a.x0 + a.w, a.y0 + a.h + 0.5);
  ctx.stroke();

  // Tick labels
  ctx.fillStyle = theme.textMuted;
  ctx.font = `11px ${theme.fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  for (const xt of xticks) {
    if (xt < bounds.xmin || xt > bounds.xmax) continue;
    ctx.fillText(fmtTick(xt, xstep), s.toPxX(xt), a.y0 + a.h + 6);
  }
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  for (const yt of yticks) {
    if (yt < bounds.ymin || yt > bounds.ymax) continue;
    ctx.fillText(fmtTick(yt, ystep), a.x0 - 8, s.toPxY(yt));
  }

  // Axis titles
  ctx.fillStyle = theme.text;
  ctx.font = `12px ${theme.fontFamily}`;
  if (o.xlabel) {
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(o.xlabel, a.x0 + a.w / 2, viewport.height - 2);
  }
  if (o.ylabel) {
    ctx.save();
    ctx.translate(10, a.y0 + a.h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(o.ylabel, 0, 0);
    ctx.restore();
  }
  if (o.title) {
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = `600 13px ${theme.fontFamily}`;
    ctx.fillStyle = theme.text;
    ctx.fillText(o.title, a.x0, 6);
  }
}

export function drawLegend(ctx: CanvasRenderingContext2D, o: ChromeOpts, series: PlotSeries[]) {
  const labeled = series.map((s, i) => ({ s, i })).filter((x) => x.s.label);
  if (!labeled.length) return;
  const s = makeScale(o.bounds, o.viewport, o.insets);
  const a = s.area;
  ctx.font = `11px ${o.theme.fontFamily}`;
  const pad = 8, row = 16, sw = 18;
  const w = Math.max(...labeled.map((x) => ctx.measureText(x.s.label!).width)) + sw + pad * 2 + 6;
  const h = labeled.length * row + pad;
  const x = a.x0 + a.w - w - 10;
  const y = a.y0 + 10;
  ctx.fillStyle = o.theme.background;
  ctx.globalAlpha = 0.72;
  ctx.fillRect(x, y, w, h);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = o.theme.grid;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  labeled.forEach((x2, k) => {
    const cy = y + pad + k * row + row / 2 - pad / 2;
    const color = x2.s.color ?? o.theme.palette[x2.i % o.theme.palette.length];
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + pad, cy);
    ctx.lineTo(x + pad + sw, cy);
    ctx.stroke();
    ctx.fillStyle = o.theme.text;
    ctx.fillText(x2.s.label!, x + pad + sw + 6, cy);
  });
}

export function drawHover(
  ctx: CanvasRenderingContext2D,
  o: ChromeOpts,
  hover: { px: number; py: number; text: string; color: string },
) {
  const s = makeScale(o.bounds, o.viewport, o.insets);
  const a = s.area;
  // crosshair
  ctx.strokeStyle = o.theme.textMuted;
  ctx.globalAlpha = 0.5;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(a.x0, hover.py);
  ctx.lineTo(a.x0 + a.w, hover.py);
  ctx.moveTo(hover.px, a.y0);
  ctx.lineTo(hover.px, a.y0 + a.h);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  // point marker
  ctx.fillStyle = hover.color;
  ctx.beginPath();
  ctx.arc(hover.px, hover.py, 4, 0, Math.PI * 2);
  ctx.fill();
  // readout
  ctx.font = `11px ${o.theme.fontFamily}`;
  const w = ctx.measureText(hover.text).width + 14;
  const h = 20;
  let bx = hover.px + 10;
  let by = hover.py - h - 10;
  if (bx + w > a.x0 + a.w) bx = hover.px - w - 10;
  if (by < a.y0) by = hover.py + 10;
  ctx.fillStyle = o.theme.background;
  ctx.globalAlpha = 0.9;
  ctx.fillRect(bx, by, w, h);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = hover.color;
  ctx.strokeRect(bx + 0.5, by + 0.5, w, h);
  ctx.fillStyle = o.theme.text;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(hover.text, bx + 7, by + h / 2);
}
