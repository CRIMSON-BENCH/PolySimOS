// Minimal ESM resolve hook so a plain Node script can import the app's TypeScript
// source (which uses extensionless relative imports) under --experimental-strip-types.
// Registered via `node --import ./scripts/register-ts.mjs`.
import { isBuiltin } from "node:module";

export async function resolve(specifier, context, nextResolve) {
  const isRelative = specifier.startsWith("./") || specifier.startsWith("../");
  const hasExt = /\.[cm]?[jt]sx?$/.test(specifier);
  if (isRelative && !hasExt && !isBuiltin(specifier)) {
    for (const ext of [".ts", ".tsx", ".js", ".mjs"]) {
      try {
        return await nextResolve(specifier + ext, context);
      } catch {
        // try next extension
      }
    }
  }
  return nextResolve(specifier, context);
}
