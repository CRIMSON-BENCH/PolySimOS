import type { Metadata } from "next";
import { FieldLab3DStudio } from "@/components/studio/FieldLab3DStudio";
import { StudioPageShell } from "@/components/studio/StudioPageShell";
export const metadata: Metadata = {
  title: "3D Vector Field Lab (Browser) — GPU Streamlines",
  description: "Explore 3D vector fields with real-time GPU streamlines: ABC flow, vortices, shear layers. Thousands of tracer particles advected live. Drag to orbit. Free, in-browser.",
  alternates: { canonical: "/studio/field-3d" },
};
export default function Page() {
  return (
    <StudioPageShell
      slug="field-3d"
      name="3D Vector Field Lab"
      keyword="3D vector field visualizer"
      lede="See a vector field the way it actually moves — in 3D, on your GPU. Thousands of glowing tracer particles are advected through the field in real time, tracing the streamlines as you orbit."
      about="A vector field F(x, y, z) is sampled on a grid and drawn as a GPU-instanced quiver, while thousands of tracer particles are integrated through the same field every frame with forward Euler. It is the fastest way to build intuition for flows, from the chaotic ABC dynamo to vortices and shear layers — the same math behind fluid dynamics, electromagnetism, and dynamical systems. Rendered with PolySim's react-three-fiber 3D engine (WebGL2, WebGPU-ready)."
    >
      <FieldLab3DStudio />
    </StudioPageShell>
  );
}
