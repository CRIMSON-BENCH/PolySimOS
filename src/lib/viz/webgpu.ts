import type { Bounds, PlotInsets, Renderer, Scene, Viewport, VizTheme } from "./types";
import { plotArea } from "./scale";
import { parseColor } from "./theme";

// WebGPU data renderer — the primary GPU path (BUILD-SPEC §6.3 "WebGPU-accelerated").
// Lines via line-strip, scatter via instanced round quads, per-series color through a
// dynamic-offset uniform buffer, scissor-clipped to the plot area. Created with an async
// factory; any failure (no adapter, pipeline error) lets the engine fall back to WebGL2/Canvas2D.
//
// GPU objects are loosely typed so this compiles without the @webgpu/types dependency; the
// WebGPU runtime provides the real implementations in supporting browsers. Buffer-usage and
// shader-stage flags are the spec's stable numeric values.

const UNIFORM_STRIDE = 256; // minUniformBufferOffsetAlignment (conservative)

// GPUBufferUsage / GPUShaderStage bit flags (WebGPU spec constants).
const USAGE_VERTEX = 0x20;
const USAGE_UNIFORM = 0x40;
const USAGE_COPY_DST = 0x8;
const STAGE_VERTEX = 0x1;
const STAGE_FRAGMENT = 0x2;

const WGSL = `
struct U {
  dataMin: vec2f,
  dataSpan: vec2f,
  canvas: vec2f,
  areaXY: vec2f,
  areaWH: vec2f,
  pointSize: f32,
  _pad: f32,
  color: vec4f,
};
@group(0) @binding(0) var<uniform> u: U;

fn toClip(dataPos: vec2f, offsetPx: vec2f) -> vec4f {
  let s = (dataPos - u.dataMin) / u.dataSpan;
  let px = u.areaXY.x + s.x * u.areaWH.x + offsetPx.x;
  let py = u.areaXY.y + (1.0 - s.y) * u.areaWH.y + offsetPx.y;
  return vec4f(px / u.canvas.x * 2.0 - 1.0, 1.0 - py / u.canvas.y * 2.0, 0.0, 1.0);
}

@vertex fn vLine(@location(0) pos: vec2f) -> @builtin(position) vec4f {
  return toClip(pos, vec2f(0.0, 0.0));
}

struct PointOut { @builtin(position) pos: vec4f, @location(0) corner: vec2f };
@vertex fn vPoint(@location(0) corner: vec2f, @location(1) center: vec2f) -> PointOut {
  var out: PointOut;
  out.pos = toClip(center, corner * u.pointSize);
  out.corner = corner;
  return out;
}

@fragment fn fLine() -> @location(0) vec4f {
  return vec4f(u.color.rgb * u.color.a, u.color.a);
}
@fragment fn fPoint(@location(0) corner: vec2f) -> @location(0) vec4f {
  if (dot(corner, corner) > 0.25) { discard; }
  return vec4f(u.color.rgb * u.color.a, u.color.a);
}
`;

export async function createWebGPURenderer(canvas: HTMLCanvasElement): Promise<Renderer> {
  const gpu: any = (navigator as unknown as { gpu?: any }).gpu;
  if (!gpu) throw new Error("WebGPU unavailable");
  const adapter = await gpu.requestAdapter();
  if (!adapter) throw new Error("No WebGPU adapter");
  const device: any = await adapter.requestDevice();
  const ctx: any = canvas.getContext("webgpu");
  if (!ctx) throw new Error("No webgpu context");
  const format = gpu.getPreferredCanvasFormat();
  ctx.configure({ device, format, alphaMode: "premultiplied" });

  const shaderModule = device.createShaderModule({ code: WGSL });
  const bgl = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: STAGE_VERTEX | STAGE_FRAGMENT, buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: 64 } }],
  });
  const layout = device.createPipelineLayout({ bindGroupLayouts: [bgl] });
  const blend = {
    color: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
    alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha", operation: "add" },
  };
  const linePipe = device.createRenderPipeline({
    layout,
    vertex: { module: shaderModule, entryPoint: "vLine", buffers: [{ arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x2" }] }] },
    fragment: { module: shaderModule, entryPoint: "fLine", targets: [{ format, blend }] },
    primitive: { topology: "line-strip" },
  });
  const pointPipe = device.createRenderPipeline({
    layout,
    vertex: {
      module: shaderModule,
      entryPoint: "vPoint",
      buffers: [
        { arrayStride: 8, attributes: [{ shaderLocation: 0, offset: 0, format: "float32x2" }] },
        { arrayStride: 8, stepMode: "instance", attributes: [{ shaderLocation: 1, offset: 0, format: "float32x2" }] },
      ],
    },
    fragment: { module: shaderModule, entryPoint: "fPoint", targets: [{ format, blend }] },
    primitive: { topology: "triangle-list" },
  });

  // Unit quad (two triangles), corners in [-0.5,0.5].
  const quad = new Float32Array([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5]);
  const quadBuf: any = device.createBuffer({ size: quad.byteLength, usage: USAGE_VERTEX | USAGE_COPY_DST });
  device.queue.writeBuffer(quadBuf, 0, quad);

  let lineBuf: any = null, lineCap = 0;
  let instBuf: any = null, instCap = 0;
  let uniBuf: any = null, uniCap = 0;
  const grow = (buf: any, cap: number, need: number, usage: number): [any, number] => {
    if (buf && cap >= need) return [buf, cap];
    if (buf) buf.destroy();
    const size = Math.max(256, 1 << Math.ceil(Math.log2(need)));
    return [device.createBuffer({ size, usage: usage | USAGE_COPY_DST }), size];
  };

  let v: Viewport = { width: 1, height: 1, dpr: 1 };

  return {
    backend: "webgpu",
    resize(vp: Viewport) {
      v = vp;
      canvas.width = Math.max(1, Math.round(vp.width * vp.dpr));
      canvas.height = Math.max(1, Math.round(vp.height * vp.dpr));
    },
    render(scene: Scene, bounds: Bounds, theme: VizTheme, insets: PlotInsets) {
      const dpr = v.dpr;
      const cw = canvas.width, ch = canvas.height;
      const a = plotArea(v, insets);
      const series = scene.series ?? [];

      const lineRuns: { start: number; count: number; si: number }[] = [];
      const lineData: number[] = [];
      const instRuns: { start: number; count: number; si: number }[] = [];
      const instData: number[] = [];
      series.forEach((ser, si) => {
        const n = Math.min(ser.xs.length, ser.ys.length);
        if ((ser.kind ?? "line") === "scatter") {
          const start = instData.length / 2;
          for (let k = 0; k < n; k++) {
            const x = ser.xs[k] as number, y = ser.ys[k] as number;
            if (Number.isFinite(x) && Number.isFinite(y)) instData.push(x, y);
          }
          const count = instData.length / 2 - start;
          if (count > 0) instRuns.push({ start, count, si });
        } else {
          let run: number[] = [];
          const flush = () => {
            if (run.length >= 4) {
              const start = lineData.length / 2;
              for (const vv of run) lineData.push(vv);
              lineRuns.push({ start, count: run.length / 2, si });
            }
            run = [];
          };
          for (let k = 0; k < n; k++) {
            const x = ser.xs[k] as number, y = ser.ys[k] as number;
            if (!Number.isFinite(x) || !Number.isFinite(y)) { flush(); continue; }
            run.push(x, y);
          }
          flush();
        }
      });

      const uni = new Float32Array((series.length || 1) * (UNIFORM_STRIDE / 4));
      series.forEach((ser, si) => {
        const col = parseColor(ser.color ?? theme.palette[si % theme.palette.length]);
        const o = si * (UNIFORM_STRIDE / 4);
        uni[o] = bounds.xmin; uni[o + 1] = bounds.ymin;
        uni[o + 2] = (bounds.xmax - bounds.xmin) || 1; uni[o + 3] = (bounds.ymax - bounds.ymin) || 1;
        uni[o + 4] = cw; uni[o + 5] = ch;
        uni[o + 6] = a.x0 * dpr; uni[o + 7] = a.y0 * dpr;
        uni[o + 8] = a.w * dpr; uni[o + 9] = a.h * dpr;
        uni[o + 10] = (ser.pointSize ?? 3) * dpr * 2;
        uni[o + 12] = col[0]; uni[o + 13] = col[1]; uni[o + 14] = col[2]; uni[o + 15] = col[3];
      });

      [uniBuf, uniCap] = grow(uniBuf, uniCap, uni.byteLength, USAGE_UNIFORM);
      device.queue.writeBuffer(uniBuf, 0, uni);
      if (lineData.length) { [lineBuf, lineCap] = grow(lineBuf, lineCap, lineData.length * 4, USAGE_VERTEX); device.queue.writeBuffer(lineBuf, 0, new Float32Array(lineData)); }
      if (instData.length) { [instBuf, instCap] = grow(instBuf, instCap, instData.length * 4, USAGE_VERTEX); device.queue.writeBuffer(instBuf, 0, new Float32Array(instData)); }

      const bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: uniBuf, offset: 0, size: 64 } }] });

      const enc = device.createCommandEncoder();
      const view = ctx.getCurrentTexture().createView();
      const pass = enc.beginRenderPass({ colorAttachments: [{ view, clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: "clear", storeOp: "store" }] });
      pass.setScissorRect(Math.max(0, Math.round(a.x0 * dpr)), Math.max(0, Math.round(a.y0 * dpr)), Math.round(a.w * dpr), Math.round(a.h * dpr));

      if (lineData.length) {
        pass.setPipeline(linePipe);
        pass.setVertexBuffer(0, lineBuf);
        for (const r of lineRuns) { pass.setBindGroup(0, bg, [r.si * UNIFORM_STRIDE]); pass.draw(r.count, 1, r.start, 0); }
      }
      if (instData.length) {
        pass.setPipeline(pointPipe);
        pass.setVertexBuffer(0, quadBuf);
        pass.setVertexBuffer(1, instBuf);
        for (const r of instRuns) { pass.setBindGroup(0, bg, [r.si * UNIFORM_STRIDE]); pass.draw(6, r.count, 0, r.start); }
      }
      pass.end();
      device.queue.submit([enc.finish()]);
    },
    dispose() {
      lineBuf?.destroy(); instBuf?.destroy(); uniBuf?.destroy(); quadBuf.destroy();
      device.destroy();
    },
  };
}
