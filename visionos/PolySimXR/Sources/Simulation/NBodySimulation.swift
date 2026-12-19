import Foundation
import Observation
import simd

/// Gravitational N-body simulation, integrated natively with a symplectic
/// velocity-Verlet step (softened Newtonian gravity). Three presets:
///   • Figure-8  — the Chenciner–Montgomery three-body choreography (exact ICs).
///   • Solar     — a central star with planets on near-circular inclined orbits.
///   • Cluster   — a cloud of bodies collapsing under their own gravity.
@Observable
final class NBodySimulation: SimulationModel {

    enum Preset: String, CaseIterable { case figure8 = "Figure-8", solar = "Solar", cluster = "Cluster" }

    // Physics state (double precision for stable integration) — mutated every
    // frame, never read by SwiftUI, so kept out of observation tracking.
    @ObservationIgnored private var pos: [SIMD3<Double>] = []
    @ObservationIgnored private var vel: [SIMD3<Double>] = []
    @ObservationIgnored private var mass: [Double] = []
    @ObservationIgnored private var colors: [SIMD3<Float>] = []
    @ObservationIgnored private var baseRadius: [Float] = []
    @ObservationIgnored private var trails: [TrailBuffer] = []

    @ObservationIgnored private var G: Double = 1.0
    @ObservationIgnored private var softening: Double = 0.03
    @ObservationIgnored private let substeps = 8

    // User knobs (observed, so the control panel stays in sync).
    private var preset: Preset = .figure8
    private var speed: Double = 1.0          // time multiplier
    private var trailLength: Double = 70      // ring-buffer capacity
    private var clusterCount: Double = 18

    @ObservationIgnored private(set) var topologyVersion: Int = 0

    init() { reset() }

    // MARK: SimulationModel

    var displayName: String { "Gravity — N-body" }
    var blurb: String { "Newtonian gravity integrated with velocity-Verlet. Orbit it, scale it, step inside." }
    var worldScale: Float {
        switch preset {
        case .figure8: return 0.17
        case .solar:   return 0.045
        case .cluster: return 0.12
        }
    }
    var trailCapacity: Int { Int(trailLength) }

    var parameters: [SimParameter] {
        var params: [SimParameter] = [
            SimParameter(id: "preset", name: "System", min: 0, max: 2,
                         value: Double(Preset.allCases.firstIndex(of: preset) ?? 0),
                         options: Preset.allCases.map(\.rawValue)),
            SimParameter(id: "speed", name: "Speed", min: 0.1, max: 3.0, value: speed, unit: "×"),
            SimParameter(id: "trail", name: "Trail", min: 0, max: 160, value: trailLength, unit: "pts"),
        ]
        if preset == .cluster {
            params.append(SimParameter(id: "count", name: "Bodies", min: 4, max: 40, value: clusterCount))
        }
        return params
    }

    func setParameter(_ id: String, to value: Double) {
        switch id {
        case "preset":
            let idx = max(0, min(Preset.allCases.count - 1, Int(value.rounded())))
            let newPreset = Preset.allCases[idx]
            if newPreset != preset { preset = newPreset; reset() }
        case "speed": speed = value
        case "trail":
            trailLength = value
            for i in trails.indices { trails[i] = TrailBuffer(capacity: Int(value)) }
            topologyVersion += 1
        case "count":
            let n = value.rounded()
            if Int(n) != Int(clusterCount) { clusterCount = n; if preset == .cluster { reset() } }
        default: break
        }
    }

    func reset() {
        pos.removeAll(); vel.removeAll(); mass.removeAll()
        colors.removeAll(); baseRadius.removeAll()
        switch preset {
        case .figure8: seedFigure8()
        case .solar:   seedSolar()
        case .cluster: seedCluster()
        }
        trails = pos.indices.map { _ in TrailBuffer(capacity: Int(trailLength)) }
        topologyVersion += 1
    }

    func advance(by dt: Double) {
        guard !pos.isEmpty else { return }
        let h = (dt * speed) / Double(substeps)
        for _ in 0..<substeps { verletStep(h) }
        // record trails from scaled positions
        let s = worldScale
        for i in pos.indices {
            trails[i].push(SIMD3<Float>(Float(pos[i].x) * s, Float(pos[i].y) * s, Float(pos[i].z) * s))
        }
    }

    func renderBodies() -> [RenderBody] {
        let s = worldScale
        return pos.indices.map { i in
            RenderBody(id: i,
                       position: SIMD3<Float>(Float(pos[i].x) * s, Float(pos[i].y) * s, Float(pos[i].z) * s),
                       radius: baseRadius[i],
                       color: colors[i],
                       emissiveIntensity: emissive(for: i))
        }
    }

    func renderTrails() -> [RenderTrail] {
        guard trailCapacity > 0 else { return [] }
        return trails.indices.map { i in
            RenderTrail(id: i, points: trails[i].points, color: colors[i] * 0.9)
        }
    }

    // MARK: Integration

    private func accelerations() -> [SIMD3<Double>] {
        var acc = [SIMD3<Double>](repeating: .zero, count: pos.count)
        let eps2 = softening * softening
        for i in 0..<pos.count {
            var a = SIMD3<Double>.zero
            for j in 0..<pos.count where j != i {
                let d = pos[j] - pos[i]
                let r2 = simd_length_squared(d) + eps2
                let invR3 = 1.0 / (r2 * sqrt(r2))
                a += d * (G * mass[j] * invR3)
            }
            acc[i] = a
        }
        return acc
    }

    private func verletStep(_ h: Double) {
        let a = accelerations()
        for i in pos.indices { pos[i] += vel[i] * h + a[i] * (0.5 * h * h) }
        let a2 = accelerations()
        for i in pos.indices { vel[i] += (a[i] + a2[i]) * (0.5 * h) }
    }

    private func emissive(for i: Int) -> Float {
        // The heaviest body (a star) glows hardest; small bodies glow softly.
        let maxM = mass.max() ?? 1
        let frac = Float(mass[i] / maxM)
        return 0.6 + 2.4 * frac
    }

    // MARK: Presets

    private func seedFigure8() {
        G = 1.0; softening = 0.0025
        // Chenciner–Montgomery stable three-body choreography (equal masses).
        let p1 = SIMD3<Double>(-0.97000436, 0.24308753, 0)
        let v2 = SIMD3<Double>(0.93240737, 0.86473146, 0)
        pos = [p1, .zero, -p1]
        vel = [-v2 * 0.5, v2, -v2 * 0.5]
        mass = [1, 1, 1]
        colors = [SIMD3(0.20, 0.85, 1.0), SIMD3(1.0, 0.62, 0.28), SIMD3(0.64, 0.45, 1.0)]
        baseRadius = [0.016, 0.016, 0.016]
    }

    private func seedSolar() {
        G = 1.0; softening = 0.02
        pos = [.zero]; vel = [.zero]; mass = [1200]
        colors = [SIMD3(1.0, 0.86, 0.45)]; baseRadius = [0.05]
        let planets: [(r: Double, m: Double, rad: Float, col: SIMD3<Float>, inc: Double)] = [
            (1.6, 0.6, 0.016, SIMD3(0.75, 0.75, 0.8), 0.04),
            (2.5, 2.0, 0.024, SIMD3(0.30, 0.85, 1.0), 0.10),
            (3.6, 1.2, 0.020, SIMD3(0.95, 0.45, 0.30), -0.08),
            (5.0, 3.2, 0.030, SIMD3(0.95, 0.80, 0.55), 0.16),
            (6.6, 1.0, 0.018, SIMD3(0.55, 0.80, 0.95), -0.14),
        ]
        var angle = 0.0
        for p in planets {
            let x = p.r * cos(angle), z = p.r * sin(angle)
            let y = p.r * sin(p.inc)
            let pos0 = SIMD3<Double>(x, y, z)
            // circular speed v = sqrt(GM/r), perpendicular to radius in the orbital plane
            let v = sqrt(G * mass[0] / p.r)
            let dir = simd_normalize(SIMD3<Double>(-sin(angle), 0, cos(angle)))
            pos.append(pos0); vel.append(dir * v)
            mass.append(p.m); colors.append(p.col); baseRadius.append(p.rad)
            angle += 1.25
        }
    }

    private func seedCluster() {
        G = 1.0; softening = 0.08
        let n = max(4, Int(clusterCount))
        var rng = SystemRandomNumberGenerator()
        // central anchor mass to keep the cloud bound
        pos = [.zero]; vel = [.zero]; mass = [60]
        colors = [SIMD3(1.0, 0.82, 0.5)]; baseRadius = [0.04]
        for _ in 0..<n {
            let r = Double.random(in: 0.8...2.6, using: &rng)
            let theta = Double.random(in: 0...(2 * .pi), using: &rng)
            let phi = acos(Double.random(in: -1...1, using: &rng))
            let p = SIMD3<Double>(r * sin(phi) * cos(theta), r * cos(phi) * 0.5, r * sin(phi) * sin(theta))
            // gentle tangential velocity for swirl
            let vmag = sqrt(G * mass[0] / r) * 0.55
            let tangent = simd_normalize(simd_cross(p, SIMD3<Double>(0, 1, 0)) + SIMD3(0.0001, 0, 0))
            pos.append(p); vel.append(tangent * vmag)
            mass.append(Double.random(in: 0.4...1.6, using: &rng))
            let hue = Float.random(in: 0...1, using: &rng)
            colors.append(SIMD3(0.4 + 0.6 * hue, 0.6, 1.0 - 0.4 * hue))
            baseRadius.append(0.014)
        }
    }
}
