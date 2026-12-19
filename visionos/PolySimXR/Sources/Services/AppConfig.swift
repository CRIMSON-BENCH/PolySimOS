import Foundation

/// Runtime configuration read from Info.plist. The mother/owner fills the Clerk
/// publishable key and (optionally) overrides the endpoints; everything has a
/// sensible default so the app runs fully even before any credential is wired.
struct AppConfig {
    static let shared = AppConfig()

    let siteURL: URL
    let walletURL: URL
    let catalogURL: URL
    let clerkPublishableKey: String
    let clerkFrontendAPI: URL

    private init() {
        let info = Bundle.main.infoDictionary ?? [:]
        func string(_ key: String, default def: String) -> String {
            if let v = info[key] as? String, !v.isEmpty { return v }
            return def
        }
        // Canonical host is www: the apex 308-redirects to www, and URLSession strips the
        // Authorization: Bearer header across that cross-host redirect (which would break the
        // signed-in wallet read). Point straight at www so the Bearer token survives.
        siteURL = URL(string: string("PolySimSiteURL", default: "https://www.polysimos.com"))!
        walletURL = URL(string: string("PolySimWalletURL", default: "https://www.polysimos.com/api/wallet"))!
        catalogURL = URL(string: string("PolySimCatalogURL", default: "https://www.polysimos.com/studio"))!
        clerkPublishableKey = string("ClerkPublishableKey", default: "")
        clerkFrontendAPI = URL(string: string("ClerkFrontendAPI", default: "https://clerk.polysimos.com"))!
    }

    /// True once a Clerk publishable key is present — native sign-in is live.
    var authConfigured: Bool { !clerkPublishableKey.isEmpty }
}
