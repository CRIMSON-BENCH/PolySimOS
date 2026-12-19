import SwiftUI
import WebKit

/// A WKWebView wrapper so the window can browse the full PolySim OS web catalog
/// (hundreds of sims) where a bespoke native screen isn't essential. The flagship
/// sims get native spatial launchers; everything else rides the proven web studio.
struct WebView: UIViewRepresentable {
    let url: URL

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.applicationNameForUserAgent = "PolySimVisionOS"
        let webView = WKWebView(frame: .zero, configuration: config)
        webView.customUserAgent = "Mozilla/5.0 PolySimVisionOS"
        webView.load(URLRequest(url: url))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {
        if webView.url == nil {
            webView.load(URLRequest(url: url))
        }
    }
}
