import Foundation
import RealityKit
import UIKit
import simd

/// Bridges a `SimulationModel` to RealityKit: builds a pool of entities for the
/// bodies / rods / trails, drives the physics once per display frame, and syncs
/// every entity transform. One of these backs each `RealityView` (volume or
/// immersive). Only one presentation is shown at a time, so physics steps once
/// per frame. RealityKit `SceneEvents.Update` are delivered on the main actor.
@MainActor
final class SimulationScene {

    let root = Entity()
    private weak var app: AppModel?

    private let unitSphere = MeshResource.generateSphere(radius: 1)
    private let unitBox = MeshResource.generateBox(size: 1)

    private var bodyEntities: [ModelEntity] = []
    private var segmentEntities: [ModelEntity] = []
    private var trailEntities: [[ModelEntity]] = []

    private var builtSimID: ObjectIdentifier?
    private var builtTopology = -1
    var subscription: EventSubscription?

    init(app: AppModel) {
        self.app = app
        root.position = SIMD3<Float>(0, 0, 0)
    }

    // MARK: Per-frame

    func frame(dt: TimeInterval) {
        guard let app, let sim = app.activeSim else { return }
        rebuildIfNeeded(for: sim)
        if app.isRunning {
            sim.advance(by: min(dt, 1.0 / 30.0))
        }
        sync(sim)
        applyUserTransform()
    }

    private func applyUserTransform() {
        guard let app else { return }
        let yaw = simd_quatf(angle: app.orbitYaw, axis: SIMD3<Float>(0, 1, 0))
        let pitch = simd_quatf(angle: app.orbitPitch, axis: SIMD3<Float>(1, 0, 0))
        root.orientation = yaw * pitch
        root.scale = SIMD3<Float>(repeating: app.zoom)
    }

    // MARK: Build pools

    private func rebuildIfNeeded(for sim: SimulationModel) {
        let id = ObjectIdentifier(sim)
        if id == builtSimID && sim.topologyVersion == builtTopology { return }
        builtSimID = id
        builtTopology = sim.topologyVersion

        for e in bodyEntities { e.removeFromParent() }
        for e in segmentEntities { e.removeFromParent() }
        for row in trailEntities { for e in row { e.removeFromParent() } }
        bodyEntities.removeAll(); segmentEntities.removeAll(); trailEntities.removeAll()

        for b in sim.renderBodies() {
            let e = ModelEntity(mesh: unitSphere, materials: [Self.material(color: b.color, emissive: b.emissiveIntensity)])
            e.scale = SIMD3<Float>(repeating: b.radius)
            e.position = b.position
            root.addChild(e)
            bodyEntities.append(e)
        }

        for s in sim.renderSegments() {
            let e = ModelEntity(mesh: unitBox, materials: [Self.material(color: s.color, emissive: 0.25)])
            root.addChild(e)
            segmentEntities.append(e)
            position(segment: e, from: s.from, to: s.to, radius: s.radius)
        }

        let cap = sim.trailCapacity
        if cap > 0 {
            for t in sim.renderTrails() {
                var row: [ModelEntity] = []
                row.reserveCapacity(cap)
                for _ in 0..<cap {
                    let e = ModelEntity(mesh: unitSphere, materials: [Self.material(color: t.color, emissive: 0.8)])
                    e.scale = .zero
                    root.addChild(e)
                    row.append(e)
                }
                trailEntities.append(row)
            }
        }
    }

    // MARK: Sync transforms

    private func sync(_ sim: SimulationModel) {
        let bodies = sim.renderBodies()
        if bodies.count == bodyEntities.count {
            for (i, b) in bodies.enumerated() {
                bodyEntities[i].position = b.position
                bodyEntities[i].scale = SIMD3<Float>(repeating: b.radius)
            }
        }

        let segs = sim.renderSegments()
        if segs.count == segmentEntities.count {
            for (i, s) in segs.enumerated() {
                position(segment: segmentEntities[i], from: s.from, to: s.to, radius: s.radius)
            }
        }

        let trails = sim.renderTrails()
        if trails.count == trailEntities.count {
            for (ti, trail) in trails.enumerated() {
                let pool = trailEntities[ti]
                let pts = trail.points
                let n = pts.count
                for (i, e) in pool.enumerated() {
                    if i < n {
                        e.position = pts[i]
                        // Newer points (higher index) are larger & brighter.
                        let frac = Float(i + 1) / Float(max(1, n))
                        e.scale = SIMD3<Float>(repeating: 0.004 + 0.010 * frac)
                    } else {
                        e.scale = .zero
                    }
                }
            }
        }
    }

    private func position(segment e: ModelEntity, from: SIMD3<Float>, to: SIMD3<Float>, radius: Float) {
        let delta = to - from
        let len = simd_length(delta)
        e.position = (from + to) * 0.5
        if len > 1e-6 {
            let dir = delta / len
            e.orientation = simd_quatf(from: SIMD3<Float>(0, 1, 0), to: dir)
        }
        e.scale = SIMD3<Float>(radius * 2, len, radius * 2)
    }

    // MARK: Materials

    static func material(color: SIMD3<Float>, emissive: Float) -> PhysicallyBasedMaterial {
        var m = PhysicallyBasedMaterial()
        let ui = UIColor(red: CGFloat(min(1, color.x)),
                         green: CGFloat(min(1, color.y)),
                         blue: CGFloat(min(1, color.z)),
                         alpha: 1)
        m.baseColor = .init(tint: ui)
        m.roughness = 0.35
        m.metallic = 0.0
        if emissive > 0 {
            m.emissiveColor = .init(color: ui)
            m.emissiveIntensity = emissive
        }
        return m
    }
}
