import { makeStdlib } from "./stdlib";
import type { CellOutput } from "./types";

// The notebook kernel. A REPL-style JS environment with a persistent workspace (like the
// MATLAB Live Editor): assignments made WITHOUT let/const persist across cells. The last
// expression of a cell is auto-displayed. Code is the user's own; errors are captured, and
// output is capped so a runaway loop can't lock the tab's output buffer.
//
// The workspace is implemented with a Proxy as the target of a `with` block so every bare
// identifier resolves through the workspace → std-lib, and assignments write back to it.

const MAX_OUTPUTS = 400;

export interface Kernel {
  runCell(source: string): CellOutput[];
  reset(): void;
}

export function createKernel(): Kernel {
  let scope: Record<string, unknown> = {};

  function runCell(source: string): CellOutput[] {
    const outputs: CellOutput[] = [];
    let truncated = false;
    const emit = (o: CellOutput) => {
      if (outputs.length < MAX_OUTPUTS) outputs.push(o);
      else if (!truncated) {
        truncated = true;
        outputs.push({ kind: "text", text: `… output truncated at ${MAX_OUTPUTS} items` });
      }
    };
    const api = makeStdlib(emit);

    // has:()=>true for string names makes `with` capture every identifier, so assignments
    // (without let/const) persist via `set`. Reads fall through workspace → std-lib → real
    // globals, so Math/Array/JSON/console etc. still work.
    const ctx = new Proxy({} as Record<string, unknown>, {
      has: (_t, k) => typeof k !== "symbol",
      get: (_t, k) => {
        if (typeof k === "symbol") return undefined;
        if (k in scope) return scope[k];
        if (k in api) return api[k as string];
        return (globalThis as Record<string, unknown>)[k as string];
      },
      set: (_t, k, v) => {
        if (typeof k !== "symbol") scope[k as string] = v;
        return true;
      },
    });

    try {
      // The user's code is the function body, inside `with (workspace)` so bare identifiers
      // resolve through the Proxy and plain assignments persist. (eval inside `with` behaves
      // as an indirect eval in some engines, so we run the code directly, not via eval.)
      // eslint-disable-next-line no-new-func
      const fn = new Function("__ctx", `with (__ctx) {\n${source}\n}`);
      fn(ctx);
    } catch (e) {
      emit({ kind: "error", text: (e as Error).message || String(e) });
    }
    return outputs;
  }

  function reset() {
    scope = {};
  }

  return { runCell, reset };
}
