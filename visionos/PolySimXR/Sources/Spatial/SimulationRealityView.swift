import SwiftUI
import RealityKit

/// The spatial canvas: renders the active simulation with RealityKit and lets the
/// user orbit (drag) and scale (pinch) the whole scene in space. Shared by both
/// the bounded volume window and the full ImmersiveSpace.
struct SimulationRealityView: View {
    @Environment(AppModel.self) private var app
    var immersive: Bool = false
    @State private var dragStartYaw: Float = 0
    @State private var dragStartPitch: Float = 0
    @State private var dragging = false
    @State private var zoomBase: Float = 1

    var body: some View {
        RealityView { content in
            let scene = SimulationScene(app: app)
            // In an ImmersiveSpace the origin is at the user's feet — float the
            // scene up to eye level and out in front. In a volume it sits centred.
            scene.root.position = immersive ? SIMD3<Float>(0, 1.35, -1.25) : SIMD3<Float>(0, 0, 0)
            content.add(scene.root)
            scene.subscription = content.subscribe(to: SceneEvents.Update.self) { [weak scene] event in
                scene?.frame(dt: event.deltaTime)
            }
            app.activeScene = scene
        }
        .gesture(
            DragGesture()
                .onChanged { value in
                    if !dragging {
                        dragging = true
                        dragStartYaw = app.orbitYaw
                        dragStartPitch = app.orbitPitch
                    }
                    app.orbitYaw = dragStartYaw + Float(value.translation.width) * 0.008
                    let p = dragStartPitch + Float(value.translation.height) * 0.008
                    app.orbitPitch = max(-1.4, min(1.4, p))
                }
                .onEnded { _ in dragging = false }
        )
        .simultaneousGesture(
            MagnifyGesture()
                .onChanged { value in
                    app.zoom = max(0.25, min(4.0, zoomBase * Float(value.magnification)))
                }
                .onEnded { _ in zoomBase = app.zoom }
        )
    }
}
