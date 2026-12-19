import SwiftUI

extension Color {
    /// PolySim OS brand palette (matches the web + iOS shells).
    static let polyAccent = Color(red: 0.133, green: 0.722, blue: 0.918)
    static let polyViolet = Color(red: 0.549, green: 0.400, blue: 0.949)
    static let polyAmber  = Color(red: 0.953, green: 0.549, blue: 0.302)
    static let polyInk    = Color(red: 0.008, green: 0.024, blue: 0.090)
}

extension ShapeStyle where Self == LinearGradient {
    /// Signature cyan→violet gradient used on headers and primary accents.
    static var polyBrand: LinearGradient {
        LinearGradient(colors: [.polyAccent, .polyViolet],
                       startPoint: .topLeading, endPoint: .bottomTrailing)
    }
}
