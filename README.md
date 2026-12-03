<div align="center">

# EvidenceFlow

Browser-native DFIR workbench for Windows artifacts and image steganography.

[![Live](https://img.shields.io/badge/Live-GitHub_Pages-10b981?style=flat-square)](https://mano-rp.github.io/evidence-flow/)
[![License](https://img.shields.io/badge/License-MIT-1c1c1c?style=flat-square)](LICENSE)
[![Runtime](https://img.shields.io/badge/Runtime-Browser_%2B_WASM-1c1c1c?style=flat-square)](#architecture)

**[mano-rp.github.io/evidence-flow](https://mano-rp.github.io/evidence-flow/)**

</div>

---

## Screenshots

<table>
  <tr>
    <td align="center" width="50%">
      <strong>Workbench</strong><br/><br/>
      <img src="screenshots/case-workbench.png" alt="Workbench" />
    </td>
    <td align="center" width="50%">
      <strong>Steganography</strong><br/><br/>
      <img src="screenshots/steganography-inspector.png" alt="Steganography" />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <strong>Statistics</strong><br/><br/>
      <img src="screenshots/statistics-view.png" alt="Statistics" />
    </td>
    <td align="center" width="50%">
      <strong>Finding Inspector</strong><br/><br/>
      <img src="screenshots/analyst-inspector.png" alt="Finding Inspector" />
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <strong>Home</strong><br/><br/>
      <img src="screenshots/home-screen.png" alt="Home" />
    </td>
    <td align="center" width="50%">
      <strong>Shortcuts</strong><br/><br/>
      <img src="screenshots/keyboard-shortcuts.png" alt="Shortcuts" />
    </td>
  </tr>
</table>

## Capabilities

* **Zero-upload execution**: Parsing, SHA-256 hashing, correlation, and storage stay local.
* **Magic-byte detection**: Header-based routing with recursive directory ingestion.
* **Views**: Table, JSON, Timeline, Activity Density, Statistics, Hex Viewer, LSB Steg Inspector.
* **MITRE ATT&CK**: Offline Enterprise dataset, rule-based recommendations, finding tags.
* **Case management**: IndexedDB persistence (`EFCase`), analyst notes, temporary sessions.
* **Reports**: Markdown, standalone HTML, JSON, and Print/PDF exports.

## Supported Artifacts

| Artifact | Signatures | Extracted |
|---|---|---|
| **LNK** (`.lnk`) | `4C 00 00 00` | Target paths, MACB timestamps, volume info, `LinkTargetIDList`, `TrackerDataBlock` (`MachineID`, MAC). |
| **Prefetch** (`.pf`) | `MAM\x04`, `SCCA` | XPRESS Huffman decompression, executable name, hash, run count, up to 8 run times, loaded files. |
| **Registry Hive** | `regf` | `HBIN` cell walk (`nk`, `vk`, `lf`/`lh`/`ri`), key timestamps, `Run`/`USBSTOR`/`UserAssist` keys. |
| **EVTX** (`.evtx`) | `ElfFile` | WASM chunk decoding for high-signal events (`4624`, `4625`, `4688`, `4698`, `4720`, `7045`). |
| **Images** | PNG, JPEG, BMP, GIF | EXIF/TIFF/XMP, GPS, PNG chunks, EOF overlays, Chi-Square/entropy LSB tests, payload extraction. |

## Samples

* [`samples/lnk/`](samples/lnk/): `example.lnk`, `NeroInfoTool.lnk`, `synthetic_shortcut.lnk`
* [`samples/prefetch/`](samples/prefetch/): `CMD.EXE-D269B812.pf`, `CALC.EXE-3FBEF7FD.pf`, `NOTEPAD.EXE-D8414F97.pf`
* [`samples/registry/`](samples/registry/): `NTUSER-RunTests.DAT`
* [`samples/evtx/`](samples/evtx/): `logon_4624_4625.evtx`, `wmi_process_4624_4688.evtx`, `scheduled_task_4698.evtx`, `service_install_7045.evtx`
* [`samples/steg/`](samples/steg/): `lsb_payload_rgb.png`, `eof_appended_zip.png`, `exif_gps_sample.jpg`

## Quick Start

Node `>= 20.19.0` ([`.nvmrc`](.nvmrc)):

```bash
cd UI
npm install
npm run dev
```

<details>
<summary>Build & Tests</summary>

```bash
npm run lint --prefix UI
npm run build --prefix UI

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

./tester.sh samples/lnk/synthetic_shortcut.lnk
```

</details>

## Architecture

```mermaid
flowchart TD
    A[File Drop / Directory Scan] --> B[Case Manager & IndexedDB]
    B --> C[src/dispatcher.js]
    C --> D[Web Crypto SHA-256]
    C --> E[Magic-Byte Detector]
    E --> F{Router}

    F -->|.lnk| G[parseLNK]
    F -->|.pf| H[decompressMAM + parsePrefetch]
    F -->|regf| I[parseRegistry]
    F -->|.evtx| J[parseEVTX + WASM]
    F -->|Image| K[parseSteg]

    G & H & I & J & K --> L[ParseResult]
    L --> M[Table / Timeline / Density / Stats / Hex / Steg]
    M --> N[MITRE ATT&CK]
    M --> O[Report Exporter]
```

* `src/`: `dispatcher.js`, `worker.js`, utilities, `parsers/`
* `UI/`: React components (`src/components/`), services (`src/services/`), ATT&CK data (`src/data/mitre/`)

## Tech Stack

React 19, TypeScript, Vite 8, Tailwind CSS v4, WebAssembly, Web Crypto, IndexedDB

## License

[MIT](LICENSE)
