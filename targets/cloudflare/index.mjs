// Cloudflare Workers entry point binding the zero-import Blood `studio/engine/liate.wasm` module.
import wasmModule from "../../studio/engine/liate.wasm";
import { createWorkerHandler } from "./worker.mjs";

const handler = createWorkerHandler(wasmModule);

export default {
  fetch(request, env, ctx) {
    return handler.fetch(request, env, ctx);
  },
};
