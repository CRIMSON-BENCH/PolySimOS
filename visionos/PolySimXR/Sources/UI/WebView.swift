import SwiftUI
import WebKit

/// A WKWebView wrapper so the window can browse the full PolySim OS web catalog
/// (hundreds of sims) where a bespoke native screen isn't essential. The flagship
/// sims get native spatial launchers; everything else rides the proven web studio.
struct WebView: UIViewRepresentable {
    let url: URL

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        // Append both tokens to the real WebKit UA (not a terse custom override): the live
        // site's free-companion gate keys on /PolySimiOS/ — it sets data-app="ios", which
        // hides every pricing / Stripe / upgrade control (App Store Guideline 3.1.1). Without
        // the PolySimiOS token the embedded studio would show purchase UI inside the app and
        // risk a 3.1.1 rejection. PolySimVisionOS is kept as a distinct marker so the site can
        // tailor the spatial studio later (see visionos/APP-STORE.md).
        config.applicationNameForUserAgent = "PolySimiOS PolySimVisionOS"
        let webView = WKWebView(frame: .zero, configuration: config)
        webView.load(URLRequest(url: url))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        if webView.url == nil {
            webView.load(URLRequest(url: url))
        }
    }
}
