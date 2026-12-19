import SwiftUI

@main
struct PolySimXRApp: App {
    @State private var app = AppModel()

    var body: some Scene {
        // The control window — the app's home.
        WindowGroup(id: "control") {
            ControlPanelView()
                .environment(app)
        }
        .defaultSize(width: 460, height: 820)

        // Account + shared Compute Token wallet.
        WindowGroup(id: "account") {
            AccountView()
                .environment(app)
        }
        .defaultSize(width: 460, height: 680)

        // Catalog browser — native spatial sims + the full web studio.
        WindowGroup(id: "catalog") {
            CatalogView()
                .environment(app)
        }
        .defaultSize(width: 900, height: 700)

        // The bounded "sim in a box" volume you place on your desk.
        WindowGroup(id: "sim-volume") {
            SimulationRealityView()
                .environment(app)
        }
        .windowStyle(.volumetric)
        .defaultSize(width: 0.9, height: 0.9, depth: 0.9, in: .meters)

        // Full room-scale immersion — step inside the simulation.
        ImmersiveSpace(id: "sim-space") {
            SimulationRealityView(immersive: true)
                .environment(app)
        }
        .immersionStyle(selection: .constant(.mixed), in: .mixed, .progressive)
    }
}
