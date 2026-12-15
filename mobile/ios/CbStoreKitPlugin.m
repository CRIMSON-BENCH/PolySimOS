#import <Capacitor/Capacitor.h>

// Registers the Swift CbStoreKitPlugin with Capacitor under the name "CbStoreKit",
// which is what @crimson-bench/core/mobile-iap looks up at runtime.
CAP_PLUGIN(CbStoreKitPlugin, "CbStoreKit",
  CAP_PLUGIN_METHOD(getProducts, CAPPluginReturnPromise);
  CAP_PLUGIN_METHOD(purchase, CAPPluginReturnPromise);
  CAP_PLUGIN_METHOD(finish, CAPPluginReturnPromise);
  CAP_PLUGIN_METHOD(currentEntitlements, CAPPluginReturnPromise);
)
