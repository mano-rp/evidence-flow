import init, { EvtxWasmParser } from './pkg/evtx_wasm.js';
import { getSignificance } from '../../utils/significanceLookup.js';

let initialized = false;

async function ensureWasmInitialized() {
  if (initialized) return;

  const isNode = typeof process !== 'undefined' && process.versions && process.versions.node;

  if (isNode) {
    // In Node.js, load the WebAssembly binary from the filesystem using dynamic imports.
    // We use dynamic names to avoid static analysis warnings/errors in Vite browser builds.
    const fsName = 'fs';
    const pathName = 'path';
    const urlName = 'url';
    const fs = await import(fsName);
    const path = await import(pathName);
    const url = await import(urlName);

    const currentFilePath = url.fileURLToPath(import.meta.url);
    const currentDir = path.dirname(currentFilePath);
    const wasmPath = path.join(currentDir, 'pkg', 'evtx_wasm_bg.wasm');
    const wasmBytes = fs.readFileSync(wasmPath);
    await init(wasmBytes);
  } else {
    // In the Browser, fetch the WASM binary and load it via ArrayBuffer.
    // This is much more robust against CORS, MIME types, and streaming body consumption issues.
    const wasmUrl = new URL('./pkg/evtx_wasm_bg.wasm', import.meta.url);
    const response = await fetch(wasmUrl);
    const wasmBytes = await response.arrayBuffer();
    await init(wasmBytes);
  }
  initialized = true;
}

function mapToObj(val) {
  if (val instanceof Map) {
    const obj = {};
    for (let [k, v] of val.entries()) {
      obj[k] = mapToObj(v);
    }
    return obj;
  } else if (Array.isArray(val)) {
    return val.map(mapToObj);
  }
  return val;
}

export async function parseEVTX(buffer, fileName, fileHash) {
  const findings = [];
  const errors = [];

  try {
    await ensureWasmInitialized();
  } catch (initErr) {
    return {
      status: 'FAILED',
      fileName,
      fileHash,
      artifactType: 'EVTX',
      findings: [],
      errors: [{ field: null, reason: `Failed to initialize EVTX WebAssembly module: ${initErr.message}` }],
    };
  }

  let parser;
  try {
    parser = new EvtxWasmParser(new Uint8Array(buffer));
  } catch (err) {
    return {
      status: 'FAILED',
      fileName,
      fileHash,
      artifactType: 'EVTX',
      findings: [],
      errors: [{ field: null, reason: `Failed to instantiate EVTX parser: ${err.message}` }],
    };
  }

  let parsedResult;
  try {
    parsedResult = parser.parse_all();
  } catch (err) {
    try {
      parser.free();
    } catch (_) { }
    return {
      status: 'FAILED',
      fileName,
      fileHash,
      artifactType: 'EVTX',
      findings: [],
      errors: [{ field: null, reason: `Failed to parse EVTX records: ${err.message}` }],
    };
  }

  // Handle parsing errors returned in the payload
  if (parsedResult && Array.isArray(parsedResult.errors)) {
    for (const errVal of parsedResult.errors) {
      errors.push({
        field: null,
        reason: `EVTX parser sub-error: ${typeof errVal === 'object' ? JSON.stringify(errVal) : String(errVal)}`
      });
    }
  }

  const eventRecords = parsedResult?.records || [];
  const TARGET_EVENT_IDS = new Set([4624, 4625, 4688, 4698, 4720, 7045]);

  try {
    for (let i = 0; i < eventRecords.length; i++) {
      const recordMap = eventRecords[i];
      if (!(recordMap instanceof Map)) continue;

      const eventMap = recordMap.get('Event');
      if (!(eventMap instanceof Map)) continue;

      const systemMap = eventMap.get('System');
      if (!(systemMap instanceof Map)) continue;

      const eventIdVal = systemMap.get('EventID');
      const eventId = eventIdVal !== undefined ? Number(eventIdVal) : null;

      if (eventId === null || !TARGET_EVENT_IDS.has(eventId)) continue;

      // We found a target record! Serialize ONLY this matching record.
      let plainRecord;
      try {
        plainRecord = mapToObj(recordMap);
      } catch (mapErr) {
        errors.push({
          field: `Record[${i}]`,
          reason: `Failed to serialize Map record to plain object: ${mapErr.message}`
        });
        continue;
      }

      const system = plainRecord?.Event?.System;
      if (!system) continue;

      const providerName = system.Provider_attributes?.Name || 'Unknown';
      const systemTime = system.TimeCreated_attributes?.SystemTime;
      const eventRecordId = system.EventRecordID || 0;

      let timestamp = null;
      if (systemTime) {
        try {
          timestamp = Date.parse(systemTime);
          if (isNaN(timestamp)) timestamp = null;
        } catch (timeErr) {
          timestamp = null;
        }
      }

      const eventData = plainRecord?.Event?.EventData || null;

      // Create finding value description containing only required fields
      const findingValue = JSON.stringify({
        EventID: eventId,
        ProviderName: providerName,
        EventData: eventData
      });

      findings.push({
        timestamp,
        artifactType: 'EVTX',
        field: String(eventId),
        value: findingValue,
        offset: eventRecordId, // Use EventRecordID as a logical offset for EVTX events
        length: 0,
        significance: getSignificance('EVTX', String(eventId)),
        confidence: 'HIGH'
      });
    }
  } catch (loopErr) {
    errors.push({
      field: null,
      reason: `Unexpected error during record processing: ${loopErr.message}`
    });
  }

  try {
    parser.free();
  } catch (freeErr) {
    // Ignore free errors
  }

  const status = errors.length > 0 ? 'PARTIAL' : 'OK';

  return {
    status,
    fileName,
    fileHash,
    artifactType: 'EVTX',
    findings,
    errors
  };
}
