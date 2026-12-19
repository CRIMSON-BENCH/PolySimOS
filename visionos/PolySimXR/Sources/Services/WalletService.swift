import Foundation
import Observation

/// Reads the signed-in user's Compute Token balance from the shared wallet,
/// reusing the exact endpoint the web + iOS shells use: `GET {site}/api/wallet`
/// → `{ configured, signedIn, balance }`, with the Clerk session JWT as
/// `Authorization: Bearer`. (The web route derives the userId from the session
/// server-side; the mother confirms it accepts the native Bearer token — see the
/// handover note. Nothing here holds a wallet service secret.)
@MainActor
@Observable
final class WalletService {
    enum State: Equatable {
        case idle
        case loading
        case signedOut
        case notConfigured          // wallet service not wired for this app yet
        case balance(Double)
        case unavailable            // reachable but the call failed
    }

    private(set) var state: State = .idle
    @ObservationIgnored private let config = AppConfig.shared
    @ObservationIgnored private let session = URLSession(configuration: .ephemeral)

    func refresh(token: String?) async {
        guard let token, !token.isEmpty else { state = .signedOut; return }
        state = .loading
        var req = URLRequest(url: config.walletURL)
        req.httpMethod = "GET"
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        do {
            let (data, response) = try await session.data(for: req)
            guard let http = response as? HTTPURLResponse, (200...299).contains(http.statusCode) else {
                state = .unavailable; return
            }
            let dto = try JSONDecoder().decode(WalletDTO.self, from: data)
            if dto.configured != true {
                state = .notConfigured
            } else if let balance = dto.balance {
                state = .balance(balance)
            } else {
                state = .unavailable
            }
        } catch {
            state = .unavailable
        }
    }

    func clear() { state = .idle }
}

private struct WalletDTO: Decodable {
    let configured: Bool?
    let signedIn: Bool?
    let balance: Double?
}
