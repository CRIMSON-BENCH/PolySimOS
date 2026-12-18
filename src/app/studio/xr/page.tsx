import type { Metadata } from "next";
import { ImmersiveLabStudio } from "@/components/studio/ImmersiveLabStudio";
import { StudioPageShell } from "@/components/studio/StudioPageShell";
export const metadata: Metadata = {
  title: "Immersive XR Lab (WebXR) — Step Inside the Simulation",
  description: "Walk into a simulation in VR. A chaotic vector field, a Keplerian particle galaxy, and the Lorenz attractor, rendered on your GPU and viewable in an Apple Vision Pro, Meta Quest, or Android XR headset — or as a full 3D scene on any desktop. Free, in-browser, no install.",
  alternates: { canonical: "/studio/xr" },
};
export default function Page() {
  return (
    <StudioPageShell
      slug="xr"
      name="Immersive XR Lab"
      keyword="WebXR simulation in VR"
      lede="Most tools let you watch a simulation. PolySim lets you walk into one. Three GPU scenes — a chaotic flow, a particle galaxy, and the Lorenz attractor — render on your GPU and open in a VR headset with one tap, or run as a full 3D scene on any screen."
      about="The Immersive XR Lab renders live simulations through PolySim's react-three-fiber 3D engine and layers WebXR on top. On an Apple Vision Pro, Meta Quest, or Android XR headset, 'Enter VR' drops you into the scene at room scale — stand inside an Arnold–Beltrami–Childress flow, watch a Keplerian disk orbit around you, or lean into the Lorenz butterfly. On a desktop or phone it falls back to a full 3D scene you orbit with the mouse or touch. Every scene is real, deterministic, client-side compute (forward-Euler advection, a symplectic gravity integrator, RK4 for Lorenz) — no server, no install, and no paid AI in the loop."
    >
      <ImmersiveLabStudio />
    </StudioPageShell>
  );
}
