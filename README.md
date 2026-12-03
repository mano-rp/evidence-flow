# EvidenceFlow

Client-side Digital Forensics and Incident Response (DFIR) workbench. Parses Windows host artifacts and forensic images directly in the browser using JavaScript and WebAssembly, with zero server uploads and full offline operation.

## Capabilities

* **Zero-Upload Processing**: Binary parsing, SHA-256 hashing, correlation, and storage run locally in the browser via Web Crypto, WebAssembly, and IndexedDB.
* **Magic-Byte Identification**: Detects artifact types from file headers rather than trusting file extensions, with recursive directory batch ingestion.
* **Multi-View Investigation**:
  * **Table & Filtering**: Search, filter, and inspect normalized findings with byte offsets, field lengths, timestamps, and forensic significance notes.
  * **Timeline & Activity Density**: Chronological event reconstruction and temporal clustering across all ingested artifacts.
  * **Statistics & Cross-Artifact Correlation**: Evidence inventory, parser health, high-signal finding queues, and automated cross-artifact matches.
  * **In-Browser Hex Viewer**: 16-byte hex/ASCII inspection with direct navigation to finding offsets.
  * **Steganography Visualizer**: Image viewport, interactive 32x32 Chi-Square anomaly heatmap, and extracted payload terminal.
* **MITRE ATT&CK Mapping**: Offline Enterprise ATT&CK dataset with rule-based technique recommendations and manual technique tagging per finding.
* **Local Case Management**: Persistent IndexedDB case storage (`EFCase`) for case metadata, evidence files, analyst notes, and temporary in-memory sessions.
* **Deterministic Reporting**: Generates structured forensic reports with source provenance (SHA-256 hashes, offsets, attribution) and exports to **Markdown**, standalone **HTML**, **JSON**, or browser **Print/PDF**.

## Supported Artifacts

| Artifact | Magic Bytes / Signatures | Extracted Data & Analysis |
|---|---|---|
| **Windows Shortcut (`.lnk`)** | `4C 00 00 00` | Target paths, MACB `FILETIME` timestamps, file size, drive serial/type, `LinkTargetIDList`, and `TrackerDataBlock` (`MachineID` NetBIOS name, MAC address). |
| **Windows Prefetch (`.pf`)** | `4D 41 4D 04` (`MAM\x04`), `53 43 43 41` (`SCCA`) | Built-in XPRESS Huffman (MAM) decompression for Win10/11, executable name, prefetch hash, run count, up to 8 execution timestamps, and loaded DLL/file strings. |
| **Windows Registry Hive** | `72 65 67 66` (`regf`) | Header metadata, `HBIN` cell traversal (`nk`, `vk`, `lf`/`lh`/`ri`), key last-write timestamps, and targeted key extraction (`CurrentVersion`, `Run`/`RunOnce`, `USBSTOR`, Services, `UserAssist`). |
| **Windows Event Log (`.evtx`)** | `45 6C 66 46` (`ElfFile`) | WebAssembly (`evtx_wasm`) chunk/record decoding with highlighting for high-signal events (`4624`, `4625`, `4688`, `4698`, `4720`, `7045`). |
| **Images / Steganography** | PNG, JPEG, BMP, GIF | EXIF/TIFF/XMP and PNG `tEXt`/`iTXt`/`eXIf` metadata, GPS DMS-to-decimal coordinates, EOF appended archive/payload detection, LSB Chi-Square / Shannon entropy / bit-ratio tests, and multi-channel LSB payload extraction. |

## Sample Artifacts

Ready-to-test sample files are included under [`samples/`](samples/) (sourced from public DFIR test corpora and synthetic generators, free of personal data):

* [`samples/lnk/`](samples/lnk/): `example.lnk`, `NeroInfoTool.lnk`, `synthetic_shortcut.lnk`
* [`samples/prefetch/`](samples/prefetch/): Win10 MAM-compressed (`CMD.EXE-D269B812.pf`, `CALC.EXE-3FBEF7FD.pf`) and SCCA (`NOTEPAD.EXE-D8414F97.pf`)
* [`samples/registry/`](samples/registry/): `NTUSER-RunTests.DAT`
* [`samples/evtx/`](samples/evtx/): `logon_4624_4625.evtx`, `wmi_process_4624_4688.evtx`, `scheduled_task_4698.evtx`, `service_install_7045.evtx`
* [`samples/steg/`](samples/steg/): `lsb_payload_rgb.png` (embedded LSB payload), `eof_appended_zip.png` (appended ZIP after `IEND`), `exif_gps_sample.jpg` (synthetic EXIF + GPS coordinates)

## Quick Start

### Prerequisites

* **Node.js** `>= 20.19.0` (or `>= 22.12.0`)
* **npm**

### Run Locally

```bash
cd UI
npm install
npm run dev
```

Open `http://localhost:5173/` and drop files from `samples/` (or any supported artifact/directory) to begin analysis.

### Build & Tests

```bash
# Production UI build & lint
npm run build --prefix UI
npm run lint --prefix UI

# Parser & domain tests (run from repo root; TypeScript tests require tsx)
npm run test:lnk -- samples/lnk/synthetic_shortcut.lnk
npm run test:prefetch
npm run test:case
npm run test:mitre
npm run test:analysis
npm run test:stats
npm run test:report-config
npm run test:report-generator
npm run test:report-previewer
npm run test:report-exporter

# CLI artifact parser check
./tester.sh samples/lnk/synthetic_shortcut.lnk
```

## Architecture

```mermaid
flowchart TD
    A[File Drop / Directory Scan] --> B[Case Manager & IndexedDB]
    B --> C[Parser Hook & Dispatcher: src/dispatcher.js]
    C --> D[Web Crypto SHA-256]
    C --> E[Magic-Byte Detector]
    E --> F{Artifact Router}

    F -->|.lnk| G[parseLNK]
    F -->|.pf MAM / SCCA| H[decompressMAM + parsePrefetch]
    F -->|regf| I[parseRegistry]
    F -->|.evtx| J[parseEVTX + WASM]
    F -->|PNG/JPEG/BMP/GIF| K[parseSteg: EXIF / LSB / Payload]

    G & H & I & J & K --> L[Unified ParseResult Contract]
    L --> M[Workbench Views: Table, Timeline, Density, Statistics, Hex, Steg]
    M --> N[MITRE ATT&CK Mapper & Recommendations]
    M --> O[Report Generator & Exporter: MD / HTML / JSON / PDF]
```

* **`src/`**: Artifact dispatcher (`dispatcher.js`), standalone Web Worker entrypoint (`worker.js`), SHA-256 and timestamp utilities, and JS/WASM parsers under `src/parsers/`.
* **`UI/`**: React + TypeScript workbench (`UI/src/components/`), analytical derivation and reporting services (`UI/src/services/`), and offline MITRE ATT&CK data (`UI/src/data/mitre/`).
* **`Docs/project_architecture.md`**: Detailed internal architecture specification.

## Tech Stack

* **Core**: JavaScript (ES2022+), WebAssembly, Web Crypto API, IndexedDB
* **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons

## License

MIT
