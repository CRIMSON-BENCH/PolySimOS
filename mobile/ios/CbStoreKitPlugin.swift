import Capacitor
import StoreKit

// Thin StoreKit 2 bridge for the shared @crimson-bench/core mobile IAP client.
// The TS client (@crimson-bench/core/mobile-iap) talks to this plugin registered
// as "CbStoreKit". It hands back the RAW signed JWS (VerificationResult.jwsRepresentation)
// that the wallet server verifies — do NOT finish() a transaction here; the client
// finishes only after the wallet returns HTTP 200 (see mobile/ios/README.md).
@objc(CbStoreKitPlugin)
public class CbStoreKitPlugin: CAPPlugin {
  private var updates: Task<Void, Never>? = nil

  override public func load() {
    updates = Task.detached { [weak self] in
      for await result in Transaction.updates {
        guard case .verified(let txn) = result else { continue }
        self?.notifyListeners("transactionUpdate", data: [
          "status": "success", "productId": txn.productID,
          "jws": result.jwsRepresentation, "transactionId": String(txn.id),
        ])
      }
    }
  }

  @objc func getProducts(_ call: CAPPluginCall) {
    let ids = call.getArray("productIds", String.self) ?? []
    Task {
      do {
        let products = try await Product.products(for: ids)
        call.resolve(["products": products.map { [
          "id": $0.id, "displayPrice": $0.displayPrice, "displayName": $0.displayName,
          "description": $0.description, "price": NSDecimalNumber(decimal: $0.price).doubleValue,
          "currencyCode": $0.priceFormatStyle.currencyCode,
        ] }])
      } catch { call.reject(error.localizedDescription) }
    }
  }

  @objc func purchase(_ call: CAPPluginCall) {
    guard let productId = call.getString("productId") else { return call.reject("productId required") }
    Task {
      do {
        guard let product = try await Product.products(for: [productId]).first else { return call.reject("Unknown product") }
        switch try await product.purchase() {
        case .success(let verification):
          // Hand back the SIGNED jws from the VerificationResult; do NOT finish() here.
          let txn = try checkVerified(verification)
          call.resolve(["status": "success", "productId": txn.productID,
                        "jws": verification.jwsRepresentation, "transactionId": String(txn.id)])
        case .userCancelled: call.resolve(["status": "cancelled", "productId": productId])
        case .pending:       call.resolve(["status": "pending", "productId": productId])
        @unknown default:    call.resolve(["status": "pending", "productId": productId])
        }
      } catch { call.reject(error.localizedDescription) }
    }
  }

  @objc func finish(_ call: CAPPluginCall) {
    guard let idStr = call.getString("transactionId"), let id = UInt64(idStr) else { return call.reject("transactionId required") }
    Task {
      for await result in Transaction.all where (try? checkVerified(result))?.id == id {
        if case .verified(let txn) = result { await txn.finish() }
      }
      call.resolve()
    }
  }

  @objc func currentEntitlements(_ call: CAPPluginCall) {
    Task {
      var out: [[String: Any]] = []
      for await result in Transaction.currentEntitlements {
        guard case .verified(let txn) = result else { continue }
        out.append(["productId": txn.productID, "jws": result.jwsRepresentation,
                    "type": txn.productType.rawValue,
                    "expirationDate": (txn.expirationDate?.timeIntervalSince1970 ?? 0) * 1000])
      }
      call.resolve(["entitlements": out])
    }
  }

  private func checkVerified<T>(_ result: VerificationResult<T>) throws -> T {
    switch result { case .verified(let safe): return safe; case .unverified(_, let e): throw e }
  }
}
