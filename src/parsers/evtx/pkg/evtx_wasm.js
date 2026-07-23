/**
 * evtx_wasm.js — Placeholder wrapper for EVTX WASM parser.
 * This stub allows Vite to bundle and start without breaking when the WASM package is absent.
 */

export default async function init(wasmSource) {
  if (!wasmSource) {
    throw new Error('EVTX WASM binary missing');
  }
}

export class EvtxWasmParser {
  constructor(buffer) {
    throw new Error('EVTX WASM binary missing');
  }

  parse_all() {
    return { records: [], errors: ['EVTX WASM module not loaded'] };
  }

  free() {}
}
