// PolySim 3D viz engine — data model. Mirrors the 2D viz layer's philosophy
// (src/lib/viz/types.ts): a small, declarative data model that studios, the
// notebook, and the /api/v1/simulate surface can all emit, rendered on the GPU
// via react-three-fiber. One engine, WebGL2 by default with an opt-in WebGPU
// path (src/lib/viz3d/webgpu.ts) and a clean seam for the VR milestone.

export type Vec3 = [number, number, number];

export type RenderBackend3D = "webgpu" | "webgl2" | "unknown";

/** Axis-aligned world box. */
export interface Box3 {
  min: Vec3;
  max: Vec3;
}

/** A regular 3D scalar grid — row-major in x (fastest), then y, then z (slowest),
 *  so values.length === nx*ny*nz. Rendered as a colored, thresholded point volume. */
export interface ScalarField3D {
  values: ArrayLike<number>;
  nx: number;
  ny: number;
  nz: number;
  /** World bounds of the grid. Defaults to a unit cube centered on the origin. */
  bounds?: Box3;
  vmin?: number;
  vmax?: number;
  colormap?: string; // viridis | inferno | magma | poly
  /** Cull samples whose normalized value is below this [0,1]. Default 0.12. */
  threshold?: number;
  opacity?: number; // 0..1, default 0.85
  pointSize?: number; // world units, default auto
}

/** An explicit set of vectors, rendered as an instanced GPU quiver. */
export interface VectorField3D {
  /** Base points as xyz triples. */
  points: Vec3[] | Float32Array;
  /** Vector at each base point as xyz triples (same count as points). */
  vectors: Vec3[] | Float32Array;
  colormap?: string;
  /** Multiplier on arrow length. Default auto-fits to the grid spacing. */
  scale?: number;
  vmin?: number;
  vmax?: number;
}

export interface ParticleSystem3D {
  /** Flat xyz positions, length === 3*count. */
  positions: Float32Array;
  /** Optional flat rgb (0..1) colors, length === 3*count. */
  colors?: Float32Array;
  /** Optional per-particle scalar → colormap (overrides `colors`). */
  scalars?: Float32Array;
  colormap?: string;
  vmin?: number;
  vmax?: number;
  size?: number; // world units, default 0.05
  opacity?: number; // default 0.95
}

/** An ordered path through 3D space — trajectories, phase-space orbits, streamlines. */
export interface Trajectory3D {
  points: Vec3[] | Float32Array;
  color?: string;
  /** Color the line by progression along its length with this colormap. */
  colormap?: string;
  width?: number; // px, default 2.5
  /** Place a head marker at this index; null to omit. Default: last point. */
  head?: number | null;
  headColor?: string;
}

/** A z = f(x, y) height field, or an explicit parametric surface grid. */
export interface Surface3D {
  /** nx*ny heights (row-major, x fastest). Ignored if `positions` is set. */
  z?: ArrayLike<number>;
  /** Explicit xyz positions, length === 3*nx*ny (for parametric surfaces). */
  positions?: ArrayLike<number>;
  nx: number;
  ny: number;
  /** Domain for z-mode: x across columns, y across rows. */
  xmin?: number;
  xmax?: number;
  ymin?: number;
  ymax?: number;
  colormap?: string;
  wireframe?: boolean;
  opacity?: number;
}

/** A triangle mesh — FEA results, imported geometry, isosurfaces. */
export interface Mesh3D {
  positions: Float32Array; // 3*V
  indices?: Uint32Array | Uint16Array;
  colors?: Float32Array; // 3*V vertex colors (0..1)
  scalars?: Float32Array; // V per-vertex scalars → colormap
  colormap?: string;
  color?: string; // flat color when no per-vertex color
  wireframe?: boolean;
  opacity?: number;
  doubleSide?: boolean;
}

export interface Camera3DConfig {
  position?: Vec3;
  target?: Vec3;
  fov?: number;
  /** Auto-orbit speed in rad/s (0 disables). */
  autoRotate?: number;
}
