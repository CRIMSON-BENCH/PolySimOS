// PolySim 3D viz engine — public API. GPU 3D rendering of simulation outputs
// (scalar/vector fields, particles, trajectories/phase-space, surfaces, meshes)
// on react-three-fiber. See src/components/viz/Scene3D.tsx + primitives3d.tsx.
export * from "./types";
export { detect3D, chooseBackend3D, immersiveVRSupported, type Capabilities3D } from "./caps";
export { colorAt, scalarsToColors, range } from "./colormap";
export { createWebGPURenderer } from "./webgpu";
