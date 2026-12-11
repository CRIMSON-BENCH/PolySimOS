import type { Bounds, PlotInsets, Renderer, Scene, Viewport, VizTheme } from "./types";
import { plotArea } from "./scale";
import { parseColor } from "./theme";

// WebGL2 data renderer — the fallback GPU path (lines + scatter) for large point counts,
// where Canvas2D stalls. Lines are 1px (GL line width is clamped in modern browsers); that is
// acceptable for dense data, and Canvas2D remains the default for normal-density plots.

const VERT = `#version 300 es
precision highp float;
in vec2 a_pos;
uniform vec2 u_dataMin, u_dataSpan, u_canvas;
uniform vec4 u_area; // x0,y0,w,h device px (origin top-left)
uniform float u_pointSize;
void main() {
  float sx = (a_pos.x - u_dataMin.x) / u_dataSpan.x;
  float sy = (a_pos.y - u_dataMin.y) / u_dataSpan.y;
  float px = u_area.x + sx * u_area.z;
  float py = u_area.y + (1.0 - sy) * u_area.w;
  gl_Position = vec4(px / u_canvas.x * 2.0 - 1.0, 1.0 - py / u_canvas.y * 2.0, 0.0, 1.0);
  gl_PointSize = u_pointSize;
}`;

const FRAG = `#version 300 es
precision highp float;
uniform vec4 u_color;
uniform float u_round;
out vec4 o;
void main() {
  if (u_round > 0.5) {
    vec2 d = gl_PointCoord - vec2(0.5);
    if (dot(d, d) > 0.25) discard;
  }
  o = u_color;
}`;

export class WebGL2Renderer implements Renderer {
  readonly backend = "webgl2" as const;
  private gl: WebGL2RenderingContext;
  private prog: WebGLProgram;
  private buf: WebGLBuffer;
  private loc: Record<string, WebGLUniformLocation | null>;
  private v: Viewport = { width: 1, height: 1, dpr: 1 };

  constructor(private canvas: HTMLCanvasElement) {
    const gl = canvas.getContext("webgl2", { antialias: true, premultipliedAlpha: true });
    if (!gl) throw new Error("WebGL2 unavailable");
    this.gl = gl;
    this.prog = linkProgram(gl, VERT, FRAG);
    this.buf = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    const a = gl.getAttribLocation(this.prog, "a_pos");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    this.loc = {
      dataMin: gl.getUniformLocation(this.prog, "u_dataMin"),
      dataSpan: gl.getUniformLocation(this.prog, "u_dataSpan"),
      canvas: gl.getUniformLocation(this.prog, "u_canvas"),
      area: gl.getUniformLocation(this.prog, "u_area"),
      color: gl.getUniformLocation(this.prog, "u_color"),
      pointSize: gl.getUniformLocation(this.prog, "u_pointSize"),
      round: gl.getUniformLocation(this.prog, "u_round"),
    };
  }

  resize(v: Viewport): void {
    this.v = v;
    this.canvas.width = Math.max(1, Math.round(v.width * v.dpr));
    this.canvas.height = Math.max(1, Math.round(v.height * v.dpr));
  }

  render(scene: Scene, bounds: Bounds, theme: VizTheme, insets: PlotInsets): void {
    const gl = this.gl;
    const cw = this.canvas.width, ch = this.canvas.height;
    gl.viewport(0, 0, cw, ch);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.prog);

    const dpr = this.v.dpr;
    const a = plotArea(this.v, insets);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(Math.round(a.x0 * dpr), Math.round(ch - (a.y0 + a.h) * dpr), Math.round(a.w * dpr), Math.round(a.h * dpr));

    gl.uniform2f(this.loc.dataMin, bounds.xmin, bounds.ymin);
    gl.uniform2f(this.loc.dataSpan, bounds.xmax - bounds.xmin || 1, bounds.ymax - bounds.ymin || 1);
    gl.uniform2f(this.loc.canvas, cw, ch);
    gl.uniform4f(this.loc.area, a.x0 * dpr, a.y0 * dpr, a.w * dpr, a.h * dpr);

    gl.bindBuffer(gl.ARRAY_BUFFER, this.buf);
    (scene.series ?? []).forEach((ser, i) => {
      const col = parseColor(ser.color ?? theme.palette[i % theme.palette.length]);
      gl.uniform4f(this.loc.color, col[0], col[1], col[2], col[3]);
      const scatter = (ser.kind ?? "line") === "scatter";
      gl.uniform1f(this.loc.pointSize, (ser.pointSize ?? 3) * dpr * 2);
      gl.uniform1f(this.loc.round, scatter ? 1 : 0);
      const n = Math.min(ser.xs.length, ser.ys.length);
      // Build contiguous finite runs (so NaN breaks the strip).
      let run: number[] = [];
      const flush = () => {
        if (run.length < (scatter ? 2 : 4)) { run = []; return; }
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(run), gl.DYNAMIC_DRAW);
        gl.drawArrays(scatter ? gl.POINTS : gl.LINE_STRIP, 0, run.length / 2);
        run = [];
      };
      for (let k = 0; k < n; k++) {
        const x = ser.xs[k] as number, y = ser.ys[k] as number;
        if (!Number.isFinite(x) || !Number.isFinite(y)) { flush(); continue; }
        run.push(x, y);
      }
      flush();
    });
    gl.disable(gl.SCISSOR_TEST);
  }

  dispose(): void {
    const gl = this.gl;
    gl.deleteBuffer(this.buf);
    gl.deleteProgram(this.prog);
  }
}

function linkProgram(gl: WebGL2RenderingContext, vs: string, fs: string): WebGLProgram {
  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error("shader compile failed: " + log);
    }
    return sh;
  };
  const p = gl.createProgram()!;
  gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error("program link failed: " + gl.getProgramInfoLog(p));
  }
  return p;
}
