# Windows EVTX WebAssembly Integration Details

This document outlines how the EVTX WebAssembly parser was integrated into the client-side EvidenceFlow application.

## Integration Architecture

We followed the project's existing modular design, adding EVTX as a native forensic artifact parsing option alongside LNK and Prefetch:

```mermaid
graph TD
    A[Drag and Drop File] --> B[detectArtifactType.js]
    B -->|Magic Bytes 0x456c6646 / .evtx| C[dispatcher.js]
    C --> D[parseEVTX.js]
    D -->|Initialize WASM| E[evtx_wasm.js]
    E -->|Parse All Logs| F[Filter Event IDs]
    F -->|Return conformant JSON| G[findings[]]
```

## Supported Event IDs

Per the project specification, only the following Event IDs are extracted and presented in the timeline. All other events are ignored:

| Event ID | Description | Forensic Significance |
|---|---|---|
| **4624** | Successful Logon | Confirms a successful authentication attempt by a user account. |
| **4625** | Failed Logon | Identifies brute-force or credential guessing attempts. |
| **4688** | New Process Created | Logs process creation events, showing program execution and command lines. |
| **4698** | Scheduled Task Created | Common persistence mechanism used by attackers to maintain host access. |
| **4720** | User Account Created | Logs when a new user account is created on a host. |
| **7045** | Service Installed | Logs when a new system service is installed, identifying driver loads or persistent execution. |

## Normalization & Adapter Pattern

The Rust-compiled WebAssembly library parses EVTX records into JS objects containing ES6 `Map` nodes. 

An adapter `parseEVTX.js` performs the following:
1. Detects whether it is running in Node.js (test environments) or a Web Browser (Vite dev/production servers).
2. Dynamically imports Node modules (`fs`, `path`, `url`) in Node.js to load the WASM binary without triggering bundler errors in Vite.
3. Recursively deserializes ES6 `Map` structures to plain JSON objects.
4. Normalizes target events into the shared findings contract:
   - `timestamp`: Normalized to epoch milliseconds.
   - `artifactType`: set to `'EVTX'`.
   - `field`: set to the `EventID` (e.g. `'4624'`).
   - `value`: Stringified JSON containing `EventID`, `ProviderName`, and `EventData`.
   - `offset`: Evaluates to `EventRecordID` for logical reference in the file.
