import type { VizTheme } from "./types";

// PolySim brand: base #0B0A1A, gradient violet #7C4DFF → cyan #22D3EE (per-app palette).
// Max-cinematic dark default (owner choice) with a first-class light theme.

export const polyDark: VizTheme = {
  background: "#0b0a1a",
  axis: "#3a3a52",
  grid: "rgba(148,163,184,0.10)",
  gridMinor: "rgba(148,163,184,0.045)",
  text: "#e7e7f2",
  textMuted: "#8a8aa3",
  palette: ["#22d3ee", "#7c4dff", "#f472b6", "#34d399", "#fbbf24", "#60a5fa", "#f87171", "#a3e635"],
  fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
};

export const polyLight: VizTheme = {
  background: "#ffffff",
  axis: "#cbd5e1",
  grid: "rgba(15,23,42,0.08)",
  gridMinor: "rgba(15,23,42,0.035)",
  text: "#0f172a",
  textMuted: "#64748b",
  palette: ["#0891b2", "#7c3aed", "#db2777", "#059669", "#d97706", "#2563eb", "#dc2626", "#65a30d"],
  fontFamily: "ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
};

export function themeFor(mode: "dark" | "light"): VizTheme {
  return mode === "light" ? polyLight : polyDark;
}

/** Parse "#rrggbb" or "#rgb" to [r,g,b,a] 0..1 (alpha defaults 1). Falls back to cyan. */
export function parseColor(css: string): [number, number, number, number] {
  let s = css.trim();
  if (s.startsWith("#")) {
    s = s.slice(1);
    if (s.length === 3) s = s.split("").map((c) => c + c).join("");
    if (s.length === 6 || s.length === 8) {
      const r = parseInt(s.slice(0, 2), 16) / 255;
      const g = parseInt(s.slice(2, 4), 16) / 255;
      const b = parseInt(s.slice(4, 6), 16) / 255;
      const a = s.length === 8 ? parseInt(s.slice(6, 8), 16) / 255 : 1;
      return [r, g, b, a];
    }
  }
  const m = s.match(/rgba?\(([^)]+)\)/i);
  if (m) {
    const p = m[1].split(",").map((x) => parseFloat(x));
    return [(p[0] || 0) / 255, (p[1] || 0) / 255, (p[2] || 0) / 255, p[3] == null ? 1 : p[3]];
  }
  return [0.13, 0.83, 0.93, 1]; // #22d3ee
}
