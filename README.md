# EvidenceFlow

EvidenceFlow is a browser-native Digital Forensics and Incident Response (DFIR) artifact workbench designed to analyze common Windows artifacts entirely inside the browser or Web Workers. 

---

## Architecture Overview

The system is organized into a modular layered architecture with a single entry point (the Dispatcher) routing inputs to specialized, isolated parsers.

```mermaid
graph TD
    A[File Input / CLI] --> B[Dispatcher: dispatcher.js]
    B --> C[Compute SHA-256]
    B --> D[Detect Artifact Type via Magic Bytes]
    D -->|MAGIC_BYTES| E{Router}
    
    E -->|LNK| F[parseLNK.js]
    E -->|PREFETCH_COMPRESSED| G[decompressMAM.js]
    G --> H[parsePrefetch.js]
    E -->|PREFETCH_RAW| H
    E -->|REGISTRY| I[parseRegistry.js]
    E -->|EVTX| K[parseEVTX.js]
    
    F --> J[Unified ParseResult Shape]
    H --> J
    I --> J
    K --> J
```

---

## Architectural Layers

### 1. Ingestion & Routing Layer (The Dispatcher)
All artifact files enter through the **Dispatcher** ([src/dispatcher.js](src/dispatcher.js)), which manages:
* **Identification by Magic Bytes**: Uses [src/utils/detectArtifactType.js](src/utils/detectArtifactType.js) to inspect the file's first 4 bytes. File extensions are treated purely as a fallback mechanism with low confidence warnings.
* **Single-Pass Hashing**: Computes the SHA-256 hash using Web Crypto APIs *once* at the top level and passes it down, preventing parsers from recomputing the hash.
* **Routing**: Coordinates routing to individual parser modules and sanitizes the output results to ensure strict contract compliance.

### 2. Decompression Layer (MAM/XPRESS Huffman)
Windows 10/11 Prefetch files are compressed inside a `MAM\x04` wrapper container. Before parsing, they are routed through the decompression layer:
* **[decompressMAM.js](src/parsers/prefetch/decompressMAM.js)**: A canonical XPRESS Huffman decompressor. It parses 256-byte code-length tables, builds binary decoding trees, and streams literals and match back-references out of the compressed payload.
* **Refill-Aware Stream Consumption**: Implements strict synchronization between MSB-first bit-accumulator consumption and raw byte reads from the underlying stream (critical for length extension parsing).

### 3. Parser Layer (Domain Logic)
Each parser is isolated in its own directory under `src/parsers/` and obeys defensive design principles:
* **LNK Parser ([src/parsers/lnk/parseLNK.js](src/parsers/lnk/parseLNK.js))**: Decodes the 76-byte fixed shortcut header, tracks target ID lists, extracts LinkInfo properties (like Volume Serial Numbers), and scans ExtraData blocks.
* **Prefetch Parser ([src/parsers/prefetch/parsePrefetch.js](src/parsers/prefetch/parsePrefetch.js))**: Validates the SCCA header, delegates to helper modules ([decompressMAM.js](src/parsers/prefetch/decompressMAM.js) for decompression and [parseFileInfo.js](src/parsers/prefetch/parseFileInfo.js) for version-dependent layout extraction), and parses loaded DLL pathways from the Filename Strings section.
* **Registry Parser ([src/parsers/registry/parseRegistry.js](src/parsers/registry/parseRegistry.js))**: Processes Registry hives (`regf` header), recursively traverses key (`nk`) and value (`vk`) cell arrays, and guards against cycles.
* **EVTX Parser ([src/parsers/evtx/parseEVTX.js](src/parsers/evtx/parseEVTX.js))**: Initializes a WebAssembly-compiled parser (`evtx_wasm.js`) to parse Windows Event Log files (`ElfF` magic bytes). It filters and extracts high-fidelity security events including successful/failed logon attempts, process execution, scheduled tasks, and service creation.

### 4. Utilities & Normalization Layer
* **Significance Lookup ([src/utils/significanceLookup.js](src/utils/significanceLookup.js))**: Decouples forensic domain knowledge from structural parsers. Field types are mapped to static analytical descriptions.
* **FILETIME Conversion ([src/utils/filetimeToEpochMs.js](src/utils/filetimeToEpochMs.js))**: Maps Windows 64-bit FILETIME structures (100ns intervals since Jan 1, 1601) to standard Unix millisecond epochs.
* **Defensive Boundary Guards**: Every parser read is wrapped in a bounds check (`inBounds`) to capture structural damage into an `errors` array, rather than throwing uncaught exceptions and crashing the main process thread.

### 5. Frontend UI Layer (React + Vite + Tailwind CSS)
The workbench features a responsive, clutter-free browser interface for analyzing artifacts client-side:
* **Full-Viewport Dropzone**: Drop files anywhere on the page to parse. The background dynamically transitions to a "Release to parse" visual overlay.
* **Unified Dispatcher Wiring**: Automatically identifies file formats, triggers Web Crypto SHA-256 computation, and routes to LNK/Prefetch/Registry/EVTX parser modules.
* **Minimalist JSON Viewer**: Replaces the landing state with formatted JSON output, detailing parsed headers, file hashes, and visual metadata with zero clutter.

---

## Data Seam: Unified ParseResult
All parsers return a normalized, contract-compliant JSON payload:

```json
{
  "status": "OK" | "PARTIAL" | "FAILED",
  "fileName": "string",
  "fileHash": "SHA-256 hex string",
  "artifactType": "LNK" | "PREFETCH" | "REGISTRY" | "EVTX",
  "findings": [
    {
      "timestamp": 1721330349000 | null,
      "artifactType": "PREFETCH",
      "field": "RunCount",
      "value": "42",
      "offset": 123692,
      "length": 4,
      "significance": "Execution frequency...",
      "confidence": "HIGH" | "LOW"
    }
  ],
  "errors": [
    { "field": "optionalField", "reason": "Reason for field failure..." }
  ]
}
```

---

## Utility Scripts

* **`./tester.sh <path-to-artifact>`**: Command-line verification tool. Invokes [test/tester.js](test/tester.js) to detect, parse, and output the strict contract-compliant JSON payload.
* **`npm run test:prefetch`**: Runs the Prefetch test suite ([test/test-prefetch.mjs](test/test-prefetch.mjs)) verifying structural branching across Windows versions.

---

## Running the Web App

The React-based frontend resides in the `UI` directory. To run it:

1. **Navigate to the frontend directory**:
   ```bash
   cd UI
   ```
2. **Install the dependencies**:
   ```bash
   npm install
   ```
3. **Start the development server**:
   ```bash
   npm run dev
   ```
4. **Access the workbench**: Open your browser at the address output by the terminal (typically `http://localhost:5173`).