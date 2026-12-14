// Shared token-wallet metering for the public API + MCP surface (BUILD-SPEC §3.3/§3.9). Every
// programmatic capability runs through here so cloud compute is metered against the key owner's
// token wallet uniformly — the REST routes and the MCP server charge identically, no drift.
//
// Behaviour mirrors the original /api/v1/simulate route: debit → run → settle, refunding on
// failure. When the wallet service isn't wired for a deployment the call runs free (a config
// state, not a user bypass — the API key gate is always enforced upstream). `InsufficientTokensError`
// propagates so callers can return 402; everything else propagates as the real error.
import { getWallet, InsufficientTokensError, WalletNotConfiguredError } from "@crimson-bench/core/wallet";

const APP_ID = process.env.NEXT_PUBLIC_APP_ID || "poly";

export interface Metered<T> {
  data: T;
  tokensCharged: number;
}

/**
 * Meter `run` against the key owner's wallet for `cost` tokens, tagged `feature`.
 * Throws `InsufficientTokensError` (map to HTTP 402) when the wallet is funded but short.
 * Runs free (tokensCharged 0) when the wallet service is not configured.
 */
export async function meterAndRun<T>(opts: {
  userId: string;
  cost: number;
  feature: string;
  run: () => Promise<T> | T;
}): Promise<Metered<T>> {
  const wallet = getWallet(APP_ID);
  if (!wallet.configured) {
    return { data: await opts.run(), tokensCharged: 0 };
  }

  let ref: string | undefined;
  try {
    const r = await wallet.debit({ userId: opts.userId, estTokens: opts.cost, feature: opts.feature });
    ref = r.ref;
  } catch (e) {
    if (e instanceof WalletNotConfiguredError) {
      return { data: await opts.run(), tokensCharged: 0 };
    }
    throw e; // InsufficientTokensError → caller maps to 402.
  }

  try {
    const data = await opts.run();
    const { charged } = await wallet.settle({ ref, actualTokens: opts.cost });
    return { data, tokensCharged: charged };
  } catch (e) {
    await wallet.refund({ ref }).catch(() => {});
    throw e;
  }
}

export { InsufficientTokensError };
