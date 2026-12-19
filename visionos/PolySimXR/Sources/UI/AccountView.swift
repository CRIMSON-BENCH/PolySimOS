import SwiftUI
import AuthenticationServices

/// Account window: native Clerk sign-in and the shared Compute Token balance.
struct AccountView: View {
    @Environment(AppModel.self) private var app
    @State private var email = ""
    @State private var password = ""
    @State private var code = ""
    @State private var usingCode = false

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                Text("Account")
                    .font(.system(size: 30, weight: .bold, design: .rounded))
                    .foregroundStyle(.polyBrand)

                switch app.auth.state {
                case .unconfigured:   unconfiguredCard
                case .signedIn(let user): signedInCard(user)
                case .working:        ProgressView("Signing in…").padding(.vertical, 20)
                case .signedOut, .failed: signInCard
                }
            }
            .padding(28)
            .frame(maxWidth: 460, alignment: .leading)
        }
        .frame(minWidth: 380)
    }

    // MARK: States

    private var unconfiguredCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            Label("Accounts not wired yet", systemImage: "key.slash")
                .font(.headline)
            Text("Sign-in activates once the PolySim Clerk key is added. Every simulation runs free and on-device in the meantime — no account needed.")
                .foregroundStyle(.secondary)
        }
        .padding(18)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 20))
    }

    private var signInCard: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("Sign in to sync your unlocks and Compute Tokens across web, iOS, Mac and Vision Pro.")
                .foregroundStyle(.secondary)

            TextField("Email", text: $email)
                .textContentType(.emailAddress)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .textFieldStyle(.roundedBorder)

            if usingCode {
                Text("We sent a code to your email.").font(.caption).foregroundStyle(.secondary)
                TextField("6-digit code", text: $code)
                    .textContentType(.oneTimeCode)
                    .textFieldStyle(.roundedBorder)
                Button {
                    Task { await app.auth.verifyEmailCode(code); await app.refreshWallet() }
                } label: {
                    Text("Verify code").frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent).tint(Color.polyAccent)
            } else {
                SecureField("Password", text: $password)
                    .textContentType(.password)
                    .textFieldStyle(.roundedBorder)
                Button {
                    Task { await app.auth.signIn(email: email, password: password); await app.refreshWallet() }
                } label: {
                    Text("Sign in").frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent).tint(Color.polyAccent)
                .disabled(email.isEmpty || password.isEmpty)
            }

            Button(usingCode ? "Use a password instead" : "Email me a code instead") {
                if usingCode {
                    usingCode = false
                } else {
                    Task { usingCode = await app.auth.sendEmailCode(email: email) }
                }
            }
            .font(.footnote)
            .disabled(email.isEmpty)

            Divider()

            SignInWithAppleButton(.signIn) { request in
                request.requestedScopes = [.fullName, .email]
            } onCompletion: { result in
                if case .success(let authorization) = result,
                   let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
                   let tokenData = credential.identityToken,
                   let token = String(data: tokenData, encoding: .utf8) {
                    Task { await app.auth.signInWithApple(identityToken: token); await app.refreshWallet() }
                }
            }
            .signInWithAppleButtonStyle(.white)
            .frame(height: 46)
            .clipShape(RoundedRectangle(cornerRadius: 12))

            if case .failed(let message) = app.auth.state {
                Label(message, systemImage: "exclamationmark.triangle")
                    .font(.footnote)
                    .foregroundStyle(.red)
            }
        }
        .padding(18)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 20))
    }

    private func signedInCard(_ user: ClerkUser) -> some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 12) {
                Image(systemName: "person.crop.circle.fill")
                    .font(.largeTitle).foregroundStyle(Color.polyAccent)
                VStack(alignment: .leading) {
                    Text("Welcome back").font(.caption).foregroundStyle(.secondary)
                    Text(user.displayName).font(.title3.weight(.semibold))
                    if let email = user.email { Text(email).font(.caption).foregroundStyle(.secondary) }
                }
            }

            walletPanel

            Button(role: .destructive) {
                Task { await app.signOut() }
            } label: {
                Label("Sign out", systemImage: "rectangle.portrait.and.arrow.right")
            }
            .buttonStyle(.bordered)
        }
        .padding(18)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 20))
        .task { await app.refreshWallet() }
    }

    private var walletPanel: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Label("Compute Tokens", systemImage: "bolt.circle.fill")
                    .font(.subheadline.weight(.semibold))
                Spacer()
                Button {
                    Task { await app.refreshWallet() }
                } label: { Image(systemName: "arrow.clockwise") }
                .buttonStyle(.plain)
            }
            switch app.wallet.state {
            case .idle, .loading:
                ProgressView().padding(.vertical, 6)
            case .signedOut:
                Text("Sign in to see your balance.").foregroundStyle(.secondary)
            case .notConfigured:
                Text("The shared wallet isn't wired for this app yet.").foregroundStyle(.secondary)
            case .unavailable:
                Text("Couldn't reach the wallet right now.").foregroundStyle(.secondary)
            case .balance(let value):
                Text(formatted(value))
                    .font(.system(size: 40, weight: .bold, design: .rounded))
                    .foregroundStyle(.polyBrand)
                Text("tokens available").font(.caption).foregroundStyle(.secondary)
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Color.polyInk.opacity(0.25), in: RoundedRectangle(cornerRadius: 16))
    }

    private func formatted(_ value: Double) -> String {
        let f = NumberFormatter()
        f.numberStyle = .decimal
        f.maximumFractionDigits = value == value.rounded() ? 0 : 2
        return f.string(from: NSNumber(value: value)) ?? "\(value)"
    }
}
