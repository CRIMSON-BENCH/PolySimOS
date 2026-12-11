// Registers the TS resolve hook for the current process.
import { register } from "node:module";
register("./ts-resolve.mjs", import.meta.url);
