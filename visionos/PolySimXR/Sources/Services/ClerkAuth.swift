import Foundation
import Observation

/// A signed-in PolySim user (the fields we actually surface).
struct ClerkUser: Equatable {
    var id: String
    var firstName: String?
    var email: String?
    var displayName: String { firstName ?? email ?? "Signed in" }
}

enum AuthState: Equatable {
    case unconfigured          // no publishable key wired yet
    case signedOut
    case working
    case signedIn(ClerkUser)
    case failed(String)
}

/// Dependency-free native Clerk client built against the documented Frontend API
/// (FAPI) native contract: `?_is_native=1`, the device/client token carried in the
/// `Authorization` header, and `/v1/client/...` for sign-in + session tokens. This
/// is the same contract the official clerk-ios SDK speaks — no third-party package.
///
/// Wiring (owner/mother): set `ClerkPublishableKey` in Info.plist to the PolySim
/// instance key (instance FAPI = clerk.polysimos.com). Email+password and email-code
/// first factors work out of the box once the key is present and those strategies
/// are enabled in the Clerk dashboard. Sign in with Apple additionally needs Apple
/// configured in Clerk.
@MainActor
@Observable
final class ClerkAuth {
    private(set) var state: AuthState
    @ObservationIgnored private let config = AppConfig.shared
    @ObservationIgnored private let session = URLSession(configuration: .ephemeral)
    @ObservationIgnored private var clientToken: String?
    @ObservationIgnored private(set) var sessionId: String?
    @ObservationIgnored private var pendingSignInId: String?

    init() {
        state = AppConfig.shared.authConfigured ? .signedOut : .unconfigured
    }

    var isSignedIn: Bool { if case .signedIn = state { return true }; return false }

    // MARK: Public flows

    func signIn(email: String, password: String) async {
        guard config.authConfigured else { state = .unconfigured; return }
        state = .working
        do {
            try await ensureClient()
            // 1) create the sign-in with the identifier
            let created = try await post("/v1/client/sign_ins", form: ["identifier": email])
            let signIn = decodeSignIn(created)
            pendingSignInId = signIn?.id
            guard let sid = signIn?.id else { throw AuthError.message("Could not start sign-in.") }
            // 2) attempt the password first factor
            let done = try await post("/v1/client/sign_ins/\(sid)/attempt_first_factor",
                                      form: ["strategy": "password", "password": password])
            try finalize(from: done)
        } catch {
            state = .failed(humanize(error))
        }
    }

    /// Send a one-time email code (email_code first factor).
    func sendEmailCode(email: String) async -> Bool {
        guard config.authConfigured else { state = .unconfigured; return false }
        state = .working
        do {
            try await ensureClient()
            let created = try await post("/v1/client/sign_ins", form: ["identifier": email])
            let signIn = decodeSignIn(created)
            guard let sid = signIn?.id else { throw AuthError.message("Could not start sign-in.") }
            pendingSignInId = sid
            _ = try await post("/v1/client/sign_ins/\(sid)/prepare_first_factor",
                               form: ["strategy": "email_code"])
            state = .signedOut   // waiting for the code; UI shows the code field
            return true
        } catch {
            state = .failed(humanize(error)); return false
        }
    }

    func verifyEmailCode(_ code: String) async {
        guard let sid = pendingSignInId else { state = .failed("Enter your email first."); return }
        state = .working
        do {
            let done = try await post("/v1/client/sign_ins/\(sid)/attempt_first_factor",
                                      form: ["strategy": "email_code", "code": code])
            try finalize(from: done)
        } catch {
            state = .failed(humanize(error))
        }
    }

    /// Complete Sign in with Apple using the identity token from ASAuthorization.
    func signInWithApple(identityToken: String) async {
        guard config.authConfigured else { state = .unconfigured; return }
        state = .working
        do {
            try await ensureClient()
            let done = try await post("/v1/client/sign_ins",
                                      form: ["strategy": "oauth_token_apple", "token": identityToken])
            try finalize(from: done)
        } catch {
            state = .failed(humanize(error))
        }
    }

    func signOut() async {
        clientToken = nil
        sessionId = nil
        pendingSignInId = nil
        state = config.authConfigured ? .signedOut : .unconfigured
    }

    /// A short-lived Clerk session JWT for the shared wallet's `Authorization: Bearer`.
    func sessionToken() async -> String? {
        guard let sid = sessionId else { return nil }
        do {
            let data = try await post("/v1/client/sessions/\(sid)/tokens", form: [:])
            let token = try JSONDecoder().decode(ClerkTokenResponse.self, from: data)
            return token.jwt
        } catch {
            return nil
        }
    }

    // MARK: Internals

    private func ensureClient() async throws {
        guard clientToken == nil else { return }
        _ = try await post("/v1/client", form: [:])   // the Authorization response header seeds clientToken
    }

    private func finalize(from data: Data) throws {
        let env = try? JSONDecoder().decode(ClerkEnvelope<ClerkSignIn>.self, from: data)
        let signIn = env?.response
        let client = env?.client
        let newSession = signIn?.createdSessionId ?? client?.lastActiveSessionId
        guard let sid = newSession else {
            throw AuthError.message("Check your details and try again.")
        }
        sessionId = sid
        let user = client?.sessions?.first(where: { $0.id == sid })?.user
            ?? client?.sessions?.first?.user
        state = .signedIn(ClerkUser(id: user?.id ?? sid,
                                    firstName: user?.firstName,
                                    email: user?.emailAddresses?.first?.emailAddress))
    }

    @discardableResult
    private func post(_ path: String, form: [String: String]) async throws -> Data {
        var comps = URLComponents(url: config.clerkFrontendAPI.appendingPathComponent(path),
                                  resolvingAgainstBaseURL: false)!
        comps.queryItems = [URLQueryItem(name: "_is_native", value: "1")]
        guard let url = comps.url else { throw AuthError.message("Bad URL.") }

        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        req.setValue(config.clerkPublishableKey, forHTTPHeaderField: "Clerk-Publishable-Key")
        if let clientToken { req.setValue("Bearer \(clientToken)", forHTTPHeaderField: "Authorization") }
        if !form.isEmpty {
            req.httpBody = form.map { "\(enc($0.key))=\(enc($0.value))" }
                .joined(separator: "&").data(using: .utf8)
        }

        let (data, response) = try await session.data(for: req)
        guard let http = response as? HTTPURLResponse else { throw AuthError.message("No response.") }
        // Native device/client token rides in the Authorization response header.
        if let auth = http.value(forHTTPHeaderField: "Authorization"), !auth.isEmpty {
            clientToken = auth
        }
        guard (200...299).contains(http.statusCode) else {
            throw AuthError.message(clerkError(from: data) ?? "Request failed (\(http.statusCode)).")
        }
        return data
    }

    private func enc(_ s: String) -> String {
        s.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? s
    }

    private func decodeSignIn(_ data: Data) -> ClerkSignIn? {
        (try? JSONDecoder().decode(ClerkEnvelope<ClerkSignIn>.self, from: data))?.response
    }

    private func clerkError(from data: Data) -> String? {
        (try? JSONDecoder().decode(ClerkErrors.self, from: data))?.errors?.first?.longMessage
    }

    private func humanize(_ error: Error) -> String {
        if case AuthError.message(let m) = error { return m }
        return (error as NSError).localizedDescription
    }

    enum AuthError: Error { case message(String) }
}

// MARK: - Clerk FAPI decodables (minimal, defensive)

private struct ClerkEnvelope<T: Decodable>: Decodable {
    let response: T?
    let client: ClerkClientDTO?
}

private struct ClerkClientDTO: Decodable {
    let sessions: [ClerkSessionDTO]?
    let lastActiveSessionId: String?
    enum CodingKeys: String, CodingKey {
        case sessions
        case lastActiveSessionId = "last_active_session_id"
    }
}

private struct ClerkSessionDTO: Decodable {
    let id: String
    let user: ClerkUserDTO?
}

private struct ClerkUserDTO: Decodable {
    let id: String?
    let firstName: String?
    let emailAddresses: [ClerkEmailDTO]?
    enum CodingKeys: String, CodingKey {
        case id
        case firstName = "first_name"
        case emailAddresses = "email_addresses"
    }
}

private struct ClerkEmailDTO: Decodable {
    let emailAddress: String?
    enum CodingKeys: String, CodingKey { case emailAddress = "email_address" }
}

private struct ClerkSignIn: Decodable {
    let id: String?
    let status: String?
    let createdSessionId: String?
    enum CodingKeys: String, CodingKey {
        case id, status
        case createdSessionId = "created_session_id"
    }
}

private struct ClerkTokenResponse: Decodable { let jwt: String? }

private struct ClerkErrors: Decodable {
    struct Item: Decodable {
        let longMessage: String?
        enum CodingKeys: String, CodingKey { case longMessage = "long_message" }
    }
    let errors: [Item]?
}
