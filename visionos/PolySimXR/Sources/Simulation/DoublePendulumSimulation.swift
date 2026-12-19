import Foundation
import Observation
import simd

/// Chaotic double pendulum, integrated natively with RK4 on the exact
/// Lagrangian equations of motion. Drawn in 3D as two rods and two bobs
/// hanging from a fixed pivot, with a fading trace of the lower bob so the
/// chaos is visible. The user orbits around the swinging plane in space.
@Observable
final class DoublePendulumSimulation: SimulationModel {

    // State: angles from the downward vertical and their rates (per-frame).
    @ObservationIgnored private var th1 = Double.pi * 0.75
    @ObservationIgnored private var th2 = Double.pi * 0.70
    @ObservationIgnored private var w1 = 0.0
    @ObservationIgnored private var w2 = 0.0

    // Parameters (observed).
    private var m1 = 1.0
    private var m2 = 1.0
    private var L1 = 1.0
    private var L2 = 1.0
    private var g = 9.81
    private var damping = 0.0
    private var speed = 1.0
    @ObservationIgnored private let substeps = 16

    @ObservationIgnored private var trace = TrailBuffer(capacity: 220)
    @ObservationIgnored private(set) var topologyVersion: Int = 0

    @ObservationIgnored private let pivot = SIMD3<Float>(0, 0.95, 0)   // local metres, before world scale

    init() { reset() }

    // MARK: SimulationModel

    var displayName: String { "Double Pendulum" }
    var blurb: String { "Two coupled pendulums — a textbook chaotic system, solved live with RK4." }
    var worldScale: Float { 0.42 }
    var trailCapacity: Int { 220 }

    var parameters: [SimParameter] {
        [
            SimParameter(id: "m1", name: "Mass 1", min: 0.3, max: 3.0, value: m1, unit: "kg"),
            SimParameter(id: "m2", name: "Mass 2", min: 0.3, max: 3.0, value: m2, unit: "kg"),
            SimParameter(id: "L1", name: "Length 1", min: 0.4, max: 1.3, value: L1, unit: "m"),
            SimParameter(id: "L2", name: "Length 2", min: 0.4, max: 1.3, value: L2, unit: "m"),
            SimParameter(id: "g", name: "Gravity", min: 1.0, max: 20.0, value: g, unit: "m/s²"),
            SimParameter(id: "damping", name: "Damping", min: 0.0, max: 0.6, value: damping, unit: "/s"),
            SimParameter(id: "speed", name: "Speed", min: 0.2, max: 2.5, value: speed, unit: "×"),
        ]
    }

    func setParameter(_ id: String, to value: Double) {
        switch id {
        case "m1": m1 = value
        case "m2": m2 = value
        case "L1": L1 = value
        case "L2": L2 = value
        case "g": g = value
        case "damping": damping = value
        case "speed": speed = value
        default: break
        }
    }

    func reset() {
        th1 = Double.pi * 0.75
        th2 = Double.pi * 0.70
        w1 = 0; w2 = 0
        trace.clear()
        topologyVersion += 1
    }

    func advance(by dt: Double) {
        let h = (dt * speed) / Double(substeps)
        for _ in 0..<substeps { rk4(h) }
        trace.push(lowerBobLocal())
    }

    func renderBodies() -> [RenderBody] {
        let s = worldScale
        let b1 = midLocal() * s
        let b2 = lowerBobLocal() * s
        let r1 = Float(0.06 + 0.04 * (m1 - 0.3) / 2.7)
        let r2 = Float(0.06 + 0.04 * (m2 - 0.3) / 2.7)
        return [
            RenderBody(id: 0, position: pivot * s, radius: 0.03, color: SIMD3(0.75, 0.78, 0.85), emissiveIntensity: 0.2),
            RenderBody(id: 1, position: b1, radius: r1, color: SIMD3(0.20, 0.85, 1.0), emissiveIntensity: 0.9),
            RenderBody(id: 2, position: b2, radius: r2, color: SIMD3(1.0, 0.55, 0.30), emissiveIntensity: 1.1),
        ]
    }

    func renderSegments() -> [RenderSegment] {
        let s = worldScale
        return [
            RenderSegment(id: 0, from: pivot * s, to: midLocal() * s, radius: 0.012, color: SIMD3(0.70, 0.74, 0.82)),
            RenderSegment(id: 1, from: midLocal() * s, to: lowerBobLocal() * s, radius: 0.012, color: SIMD3(0.70, 0.74, 0.82)),
        ]
    }

    func renderTrails() -> [RenderTrail] {
        [RenderTrail(id: 0, points: trace.points.map { $0 * worldScale }, color: SIMD3(1.0, 0.6, 0.35))]
    }

    // MARK: Geometry (local metres, pivot at `pivot`, y up)

    private func midLocal() -> SIMD3<Float> {
        SIMD3<Float>(pivot.x + Float(L1 * sin(th1)), pivot.y - Float(L1 * cos(th1)), 0)
    }
    private func lowerBobLocal() -> SIMD3<Float> {
        let m = midLocal()
        return SIMD3<Float>(m.x + Float(L2 * sin(th2)), m.y - Float(L2 * cos(th2)), 0)
    }

    // MARK: RK4 on the double-pendulum equations of motion

    private struct State { var th1, th2, w1, w2: Double }

    private func derivatives(_ s: State) -> State {
        let d = s.th1 - s.th2
        let sinD = sin(d), cosD = cos(d)
        let den = 2 * m1 + m2 - m2 * cos(2 * s.th1 - 2 * s.th2)

        let num1 = -g * (2 * m1 + m2) * sin(s.th1)
            - m2 * g * sin(s.th1 - 2 * s.th2)
            - 2 * sinD * m2 * (s.w2 * s.w2 * L2 + s.w1 * s.w1 * L1 * cosD)
        let a1 = num1 / (L1 * den)

        let num2 = 2 * sinD * (s.w1 * s.w1 * L1 * (m1 + m2)
            + g * (m1 + m2) * cos(s.th1)
            + s.w2 * s.w2 * L2 * m2 * cosD)
        let a2 = num2 / (L2 * den)

        return State(th1: s.w1, th2: s.w2,
                     w1: a1 - damping * s.w1,
                     w2: a2 - damping * s.w2)
    }

    private func rk4(_ h: Double) {
        let s0 = State(th1: th1, th2: th2, w1: w1, w2: w2)
        let k1 = derivatives(s0)
        let k2 = derivatives(add(s0, k1, h / 2))
        let k3 = derivatives(add(s0, k2, h / 2))
        let k4 = derivatives(add(s0, k3, h))
        th1 += h / 6 * (k1.th1 + 2 * k2.th1 + 2 * k3.th1 + k4.th1)
        th2 += h / 6 * (k1.th2 + 2 * k2.th2 + 2 * k3.th2 + k4.th2)
        w1  += h / 6 * (k1.w1  + 2 * k2.w1  + 2 * k3.w1  + k4.w1)
        w2  += h / 6 * (k1.w2  + 2 * k2.w2  + 2 * k3.w2  + k4.w2)
    }

    private func add(_ s: State, _ d: State, _ h: Double) -> State {
        State(th1: s.th1 + d.th1 * h, th2: s.th2 + d.th2 * h,
              w1: s.w1 + d.w1 * h, w2: s.w2 + d.w2 * h)
    }
}
