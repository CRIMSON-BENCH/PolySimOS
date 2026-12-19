import SwiftUI
import Observation

/// Shared, observable state for the whole app: which simulation is active, whether
/// it is running, the user's orbit/zoom of the spatial scene, and how the sim is
/// currently presented (bounded volume vs full ImmersiveSpace).
@MainActor
@Observable
final class AppModel {
    enum Presentation: Equatable { case none, volume, immersive }

    var selectedKind: SimKind = .nBody {
        didSet { if selectedKind != oldValue { rebuildSim() } }
    }

    /// The live simulation instance (an `@Observable` concrete model behind the protocol).
    private(set) var activeSim: SimulationModel?

    var isRunning: Bool = true

    // User transform of the spatial scene.
    var orbitYaw: Float = 0.6
    var orbitPitch: Float = 0.22
    var zoom: Float = 1.0

    var presentation: Presentation = .none

    /// Strong owner of the RealityKit bridge currently on screen (keeps its
    /// per-frame subscription alive). Replaced when a new RealityView appears.
    @ObservationIgnored var activeScene: SimulationScene?

    let config = AppConfig.shared

    // Account + shared token wallet.
    let auth = ClerkAuth()
    let wallet = WalletService()

    init() { rebuildSim() }

    /// Pull a fresh Clerk session token and read the wallet balance.
    @MainActor
    func refreshWallet() async {
        let token = await auth.sessionToken()
        await wallet.refresh(token: token)
    }

    @MainActor
    func signOut() async {
        await auth.signOut()
        wallet.clear()
    }

    private func rebuildSim() {
        activeSim = selectedKind.makeModel()
        resetView()
    }

    func resetView() {
        orbitYaw = 0.6
        orbitPitch = 0.22
        zoom = 1.0
    }

    func resetSimulation() {
        activeSim?.reset()
    }

    func togglePlay() { isRunning.toggle() }

    func setParameter(_ id: String, to value: Double) {
        activeSim?.setParameter(id, to: value)
    }
}
