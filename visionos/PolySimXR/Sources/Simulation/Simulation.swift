import Foundation
import simd

/// A single sphere to draw (a gravitating body, a pendulum bob, a particle).
struct RenderBody: Identifiable {
    let id: Int
    var position: SIMD3<Float>   // metres, in the sim's local space (before world scaling)
    var radius: Float            // metres
    var color: SIMD3<Float>      // linear-ish RGB 0...1
    var emissiveIntensity: Float // 0 = lit surface, >0 = self-glowing
}

/// A straight link to draw (a pendulum rod, a connector).
struct RenderSegment: Identifiable {
    let id: Int
    var from: SIMD3<Float>
    var to: SIMD3<Float>
    var radius: Float
    var color: SIMD3<Float>
}

/// A fading trail (the recent path of a body).
struct RenderTrail: Identifiable {
    let id: Int
    var points: [SIMD3<Float>]   // oldest first, newest last
    var color: SIMD3<Float>
}

/// One user-adjustable knob surfaced in the control panel.
struct SimParameter: Identifiable, Equatable {
    let id: String
    let name: String
    let min: Double
    let max: Double
    var value: Double
    var unit: String = ""
    /// A discrete preset parameter is rendered as a segmented picker rather than a slider.
    var options: [String]? = nil
}

/// A natively computed simulation that draws itself as RealityKit primitives.
///
/// The compute is pure Swift (no web view, no server) and runs every frame on the
/// main actor from the RealityView update loop. Render* methods are read only —
/// they describe the current state; the spatial bridge turns them into entities.
protocol SimulationModel: AnyObject {
    var displayName: String { get }
    var blurb: String { get }

    /// Multiplies local sim coordinates to metres so the whole scene fits a volume.
    var worldScale: Float { get }
    /// Trail ring-buffer capacity per body (0 = no trails). Fixed per preset.
    var trailCapacity: Int { get }

    /// Bumped whenever the number of bodies/segments/trails changes (reset, preset
    /// switch) so the bridge knows to rebuild its entity pools.
    var topologyVersion: Int { get }

    var parameters: [SimParameter] { get }
    func setParameter(_ id: String, to value: Double)

    /// Re-seed to the current preset / parameters.
    func reset()
    /// Advance the physics by `dt` seconds (already clamped by the caller).
    func advance(by dt: Double)

    func renderBodies() -> [RenderBody]
    func renderSegments() -> [RenderSegment]
    func renderTrails() -> [RenderTrail]
}

extension SimulationModel {
    var blurb: String { "" }
    func renderSegments() -> [RenderSegment] { [] }
    func renderTrails() -> [RenderTrail] { [] }
}

/// Fixed-length ring buffer of recent points for a body's comet trail.
struct TrailBuffer {
    private(set) var points: [SIMD3<Float>] = []
    let capacity: Int
    init(capacity: Int) { self.capacity = max(0, capacity) }
    mutating func push(_ p: SIMD3<Float>) {
        guard capacity > 0 else { return }
        points.append(p)
        if points.count > capacity { points.removeFirst(points.count - capacity) }
    }
    mutating func clear() { points.removeAll(keepingCapacity: true) }
}

/// The flagship native simulations, in catalog order.
enum SimKind: String, CaseIterable, Identifiable {
    case nBody
    case doublePendulum
    var id: String { rawValue }

    var title: String {
        switch self {
        case .nBody: return "Gravity — N-body"
        case .doublePendulum: return "Double Pendulum"
        }
    }

    var subtitle: String {
        switch self {
        case .nBody: return "Orbital mechanics you can walk around"
        case .doublePendulum: return "Deterministic chaos, hung in mid-air"
        }
    }

    var symbol: String {
        switch self {
        case .nBody: return "circle.hexagongrid.fill"
        case .doublePendulum: return "pendulum"
        }
    }

    func makeModel() -> SimulationModel {
        switch self {
        case .nBody: return NBodySimulation()
        case .doublePendulum: return DoublePendulumSimulation()
        }
    }
}
