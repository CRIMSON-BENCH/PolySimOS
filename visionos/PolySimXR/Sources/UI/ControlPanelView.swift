import SwiftUI

/// The main 2D control window: choose a simulation, tune its parameters, run /
/// pause / reset, and present it spatially (bounded volume or full immersion).
struct ControlPanelView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.openWindow) private var openWindow
    @Environment(\.dismissWindow) private var dismissWindow
    @Environment(\.openImmersiveSpace) private var openImmersiveSpace
    @Environment(\.dismissImmersiveSpace) private var dismissImmersiveSpace

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                header
                simPicker
                presentationCard
                playbackRow
                parameterSection
                footer
            }
            .padding(28)
        }
        .frame(minWidth: 380)
    }

    // MARK: Header

    private var header: some View {
        HStack(alignment: .top) {
            VStack(alignment: .leading, spacing: 6) {
                Text("PolySim XR")
                    .font(.system(size: 34, weight: .bold, design: .rounded))
                    .foregroundStyle(.polyBrand)
                Text("Simulations you can walk around.")
                    .font(.headline)
                    .foregroundStyle(.secondary)
            }
            Spacer()
            HStack(spacing: 8) {
                Button {
                    openWindow(id: "catalog")
                } label: {
                    Image(systemName: "square.grid.2x2").font(.title2)
                }
                .help("Browse the catalog")
                Button {
                    openWindow(id: "account")
                } label: {
                    Image(systemName: "person.crop.circle").font(.title2)
                }
                .help("Account & tokens")
            }
            .buttonStyle(.bordered)
            .buttonBorderShape(.circle)
        }
    }

    // MARK: Simulation picker

    private var simPicker: some View {
        VStack(alignment: .leading, spacing: 10) {
            Label("Simulation", systemImage: "square.3.layers.3d")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.secondary)
            ForEach(SimKind.allCases) { kind in
                Button {
                    app.selectedKind = kind
                } label: {
                    HStack(spacing: 14) {
                        Image(systemName: kind.symbol)
                            .font(.title2)
                            .frame(width: 34)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(kind.title).font(.headline)
                            Text(kind.subtitle).font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        if app.selectedKind == kind {
                            Image(systemName: "checkmark.circle.fill").foregroundStyle(Color.polyAccent)
                        }
                    }
                    .padding(.vertical, 6)
                    .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .listRowSeparator(.hidden)
            }
        }
        .padding(18)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 20))
    }

    // MARK: Presentation

    private var presentationCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            Label("Present in space", systemImage: "visionpro")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.secondary)
            HStack(spacing: 12) {
                presentButton(title: "Open volume", system: "cube.transparent",
                              active: app.presentation == .volume) {
                    Task { await present(.volume) }
                }
                presentButton(title: "Step inside", system: "mountain.2",
                              active: app.presentation == .immersive) {
                    Task { await present(.immersive) }
                }
            }
            if app.presentation != .none {
                Button(role: .destructive) {
                    Task { await present(.none) }
                } label: {
                    Label("Close spatial view", systemImage: "xmark.circle")
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.bordered)
            }
            Text("Drag to orbit · pinch to scale.")
                .font(.caption)
                .foregroundStyle(.tertiary)
        }
        .padding(18)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 20))
    }

    private func presentButton(title: String, system: String, active: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 8) {
                Image(systemName: system).font(.title)
                Text(title).font(.subheadline.weight(.semibold))
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 14)
        }
        .buttonStyle(.borderedProminent)
        .tint(active ? Color.polyAccent : Color.polyViolet.opacity(0.65))
    }

    // MARK: Playback

    private var playbackRow: some View {
        HStack(spacing: 12) {
            Button {
                app.togglePlay()
            } label: {
                Label(app.isRunning ? "Pause" : "Play",
                      systemImage: app.isRunning ? "pause.fill" : "play.fill")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent)
            .tint(Color.polyAccent)

            Button {
                app.resetSimulation()
            } label: {
                Label("Reset", systemImage: "arrow.counterclockwise").frame(maxWidth: .infinity)
            }
            .buttonStyle(.bordered)

            Button {
                app.resetView()
            } label: {
                Label("Recenter", systemImage: "scope").frame(maxWidth: .infinity)
            }
            .buttonStyle(.bordered)
        }
    }

    // MARK: Parameters

    private var parameterSection: some View {
        VStack(alignment: .leading, spacing: 16) {
            Label("Parameters", systemImage: "slider.horizontal.3")
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.secondary)
            if let sim = app.activeSim {
                ForEach(sim.parameters) { param in
                    if let options = param.options {
                        VStack(alignment: .leading, spacing: 6) {
                            Text(param.name).font(.subheadline)
                            Picker(param.name, selection: optionBinding(param)) {
                                ForEach(options.indices, id: \.self) { i in
                                    Text(options[i]).tag(i)
                                }
                            }
                            .pickerStyle(.segmented)
                            .labelsHidden()
                        }
                    } else {
                        VStack(alignment: .leading, spacing: 4) {
                            HStack {
                                Text(param.name).font(.subheadline)
                                Spacer()
                                Text(valueLabel(param))
                                    .font(.caption.monospacedDigit())
                                    .foregroundStyle(.secondary)
                            }
                            Slider(value: sliderBinding(param), in: param.min...param.max)
                                .tint(Color.polyAccent)
                        }
                    }
                }
            }
        }
        .padding(18)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 20))
    }

    private var footer: some View {
        Text("Computed natively in Swift · rendered with RealityKit")
            .font(.caption2)
            .foregroundStyle(.tertiary)
            .frame(maxWidth: .infinity, alignment: .center)
    }

    // MARK: Bindings & helpers

    private func sliderBinding(_ param: SimParameter) -> Binding<Double> {
        Binding(get: { param.value }, set: { app.setParameter(param.id, to: $0) })
    }

    private func optionBinding(_ param: SimParameter) -> Binding<Int> {
        Binding(get: { Int(param.value.rounded()) },
                set: { app.setParameter(param.id, to: Double($0)) })
    }

    private func valueLabel(_ param: SimParameter) -> String {
        let v = param.value
        let s = abs(v) >= 10 ? String(format: "%.0f", v) : String(format: "%.2f", v)
        return param.unit.isEmpty ? s : "\(s) \(param.unit)"
    }

    // MARK: Presentation switching (volume and immersive are mutually exclusive)

    @MainActor
    private func present(_ target: AppModel.Presentation) async {
        guard target != app.presentation else {
            if target != .none { return }
            return
        }
        // Tear down whatever is currently shown.
        switch app.presentation {
        case .volume: dismissWindow(id: "sim-volume")
        case .immersive: await dismissImmersiveSpace()
        case .none: break
        }
        // Bring up the new one.
        switch target {
        case .volume: openWindow(id: "sim-volume")
        case .immersive: _ = await openImmersiveSpace(id: "sim-space")
        case .none: break
        }
        app.presentation = target
    }
}
