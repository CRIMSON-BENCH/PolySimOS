import SwiftUI

/// The catalog window: native spatial sims you can launch into a volume, plus the
/// full PolySim OS web studio for everything else.
struct CatalogView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.openWindow) private var openWindow
    @Environment(\.dismissImmersiveSpace) private var dismissImmersiveSpace
    @State private var section = 0

    private let columns = [GridItem(.adaptive(minimum: 240), spacing: 16)]

    var body: some View {
        VStack(spacing: 0) {
            Picker("Section", selection: $section) {
                Text("Spatial sims").tag(0)
                Text("Full catalog").tag(1)
            }
            .pickerStyle(.segmented)
            .labelsHidden()
            .padding()

            if section == 0 {
                nativeSection
            } else {
                WebView(url: app.config.catalogURL)
                    .clipShape(RoundedRectangle(cornerRadius: 16))
                    .padding([.horizontal, .bottom])
            }
        }
    }

    private var nativeSection: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 16) {
                Text("Flagship sims computed natively and rendered in RealityKit — launch one into a volume and walk around it.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 4)

                LazyVGrid(columns: columns, spacing: 16) {
                    ForEach(SimKind.allCases) { kind in
                        card(for: kind)
                    }
                }
            }
            .padding([.horizontal, .bottom])
        }
    }

    private func card(for kind: SimKind) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Image(systemName: kind.symbol)
                .font(.system(size: 40))
                .foregroundStyle(.polyBrand)
                .frame(maxWidth: .infinity, alignment: .leading)
            VStack(alignment: .leading, spacing: 4) {
                Text(kind.title).font(.headline)
                Text(kind.subtitle).font(.caption).foregroundStyle(.secondary)
            }
            Button {
                launch(kind)
            } label: {
                Label("Launch in space", systemImage: "cube.transparent")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent)
            .tint(Color.polyAccent)
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 20))
    }

    private func launch(_ kind: SimKind) {
        app.selectedKind = kind
        if app.presentation == .immersive {
            Task { await dismissImmersiveSpace() }
        }
        if app.presentation != .volume {
            openWindow(id: "sim-volume")
            app.presentation = .volume
        }
        openWindow(id: "control")
    }
}
