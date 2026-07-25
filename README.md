# EvidenceFlow — Browser-Native DFIR Workbench & Artifact Engine

EvidenceFlow is a **100% browser-native Digital Forensics and Incident Response (DFIR)** workbench. It parses Windows system artifacts and forensic images **entirely client-side** inside the browser using JavaScript, WebAssembly (WASM), and Web Workers — with zero server uploads, zero cloud dependencies, and zero sensitive data leaving the investigator's local machine.

---

## 🚀 Hackathon Presentation Cheat-Sheet

* **The Problem**: Traditional DFIR web tools require uploading confidential enterprise logs, registry hives, and memory artifacts to third-party cloud servers, risking data leaks, privacy violations, and long processing latency.
* **The Solution**: **EvidenceFlow** performs deep binary parsing, SHA-256 hashing, timeline correlation, active LSB steganography payload extraction, case persistent storage, and MITRE ATT&CK mapping **directly inside the browser DOM, Web Workers, and IndexedDB**.
* **Key Innovations**:
  1. **Zero-Cloud Forensic Hygiene**: 100% client-side binary execution with offline capabilities.
  2. **Multi-Threaded Web Workers**: Offloads heavy binary parsing and decompression to background worker threads to maintain smooth 60 FPS UI interaction.
  3. **Custom Pure Binary Parsers**: Native JS/WASM parsers for LNK, Prefetch (MAM XPRESS Huffman), Registry (REGF/HBIN), EVTX (ElfFile/ElfChnk WASM), and Steganography (EXIF/GPS/LSB Chi-Square & Multi-Probe Payload Extractor).
  4. **Phase 1 Investigation & Case Management Layer**: Persistent IndexedDB local storage for case metadata, evidence tracking, notes, and auto-save without server databases.
  5. **Forensic Statistics & Deterministic Reporting Engine**: Shared analytical derivation model and structured intermediate document generator exporting Markdown, standalone HTML, JSON, and publication-ready PDF/Print reports.
  6. **Unified Analytical Contract**: Normalizes disparate Windows artifacts into a single unified JSON contract (`ParseResult`) for instant cross-artifact timeline visualization.

---

## 🏗️ System Architecture & Execution Pipeline

```mermaid
graph TD
    A[File Drop / Ingestion / Directory Scan] --> B[Home Screen & Case Manager: caseRepository.ts]
    B --> C[Web Worker Thread: worker.js]
    C --> D[Single-Pass Web Crypto SHA-256]
    C --> E[Magic Byte Inspector: detectArtifactType.js]
    E --> F{Artifact Router: dispatcher.js}
    
    F -->|0x4C000000 / .lnk| G[LNK Parser: parseLNK.js]
    F -->|MAM\x04 / .pf| H[MAM Decompressor: decompressMAM.js]
    H --> I[Prefetch Parser: parsePrefetch.js]
    F -->|SCCA / .pf| I
    F -->|regf / .dat| K[Registry Parser: parseRegistry.js]
    F -->|ElfFile / .evtx| L[EVTX Parser: parseEVTX.js / WASM]
    F -->|PNG/JPEG/BMP/GIF| M[Steg Engine: parseSteg.js]
    
    M --> M1[extractMetadata.js - EXIF / GPS / XMP]
    M --> M2[analyzeLSB.js - Chi-Square / Entropy / EOF]
    M --> M3[decodeLSBPayload.js - Multi-Probe Payload Extractor]
    
    G --> N[Unified ParseResult Contract]
    I --> N
    K --> N
    L --> N
    M1 --> N
    M2 --> N
    M3 --> N
    
    N --> O[React UI Views: Raw Table/JSON, Timeline, Activity Density, Statistics Dashboard, Steg Visualizer]
    O --> P[Analyst Inspector & MITRE ATT&CK Recommendation Engine]
    O --> Q[Reporting Framework: reportGenerator.ts & reportExporter.ts]
    Q --> R[Exports: Markdown, HTML, JSON, PDF/Print]
```

### 1. Ingestion & Web Worker Dispatcher ([src/worker.js](src/worker.js))
* When an investigator drops a file or batch directory, the UI main thread spawns dedicated HTML5 Web Workers (`worker.js`).
* The worker executes the entire parsing pipeline in a background thread, preventing UI freezes or main-thread lag when processing multi-megabyte EVTX logs or Registry hives.
* Progress, parsing status, and result payloads are streamed back to the main thread via structured `postMessage` events.

### 2. Single-Pass Cryptographic Hashing ([src/utils/computeSHA256.js](src/utils/computeSHA256.js))
* Before parsing, the worker invokes the browser's native `crypto.subtle.digest('SHA-256', buffer)` API.
* The SHA-256 hex string is computed once at ingestion and bound to the artifact's metadata, guaranteeing chain-of-custody integrity.

### 3. Magic Byte Detection ([src/utils/detectArtifactType.js](src/utils/detectArtifactType.js))
* File extensions can be spoofed or renamed by attackers. EvidenceFlow inspects the raw binary magic bytes at offset `0`:

| Artifact | Magic Bytes (Hex) | ASCII / Signature | Offset |
|---|---|---|---|
| **LNK** | `4C 00 00 00` | HeaderSize `0x4C` (76 bytes) | 0 |
| **Prefetch (Compressed)** | `4D 41 4D 04` | `"MAM\x04"` (XPRESS Huffman) | 0 |
| **Prefetch (Raw)** | `53 43 43 41` | `"SCCA"` | 0 |
| **Registry Hive** | `72 65 67 66` | `"regf"` | 0 |
| **EVTX Log** | `45 6C 66 46` | `"ElfFile"` | 0 |
| **PNG Image** | `89 50 4E 47` | `"\x89PNG"` | 0 |
| **JPEG Image** | `FF D8 FF` | JPEG SOI Marker | 0 |
| **BMP Image** | `42 4D` | `"BM"` | 0 |
| **GIF Image** | `47 49 46 38` | `"GIF8"` | 0 |

---

## 🔬 Deep-Dive: How Every Parser Works (Binary Layouts & Offsets)

### 1. LNK (Windows Shortcut) Parser ([src/parsers/lnk/parseLNK.js](src/parsers/lnk/parseLNK.js))
Parses Windows `.lnk` binary shortcut files to uncover file creation history, target paths, drive serial numbers, and NetBIOS machine names.

* **Header Offset (`0` to `76`)**:
  - `HeaderSize` (4 bytes at `offset 0`): Must equal `0x0000004C` (76 bytes).
  - `LinkCLSID` (16 bytes at `offset 4`): Must match `{00021401-0000-0000-C000-000000000046}`.
  - `LinkFlags` (4 bytes at `offset 20`): Bitmask determining optional structures (`HasLinkTargetIDList`, `HasLinkInfo`, `HasName`, `HasRelativePath`, `HasWorkingDir`, `HasArguments`, `HasExtraData`).
  - `FileAttributes` (4 bytes at `offset 24`).
  - **Timestamps** (8 bytes each at offsets `28`, `36`, `44`): 64-bit Windows `FILETIME` integers for Creation, Access, and Write times of the target file.
  - `FileSize` (4 bytes at `offset 52`): Target file size in bytes.
* **LinkTargetIDList Section**:
  - Located at `offset 76` if `HasLinkTargetIDList` flag is set. Walks Shell ItemID list arrays to extract namespace folder paths.
* **LinkInfo Section**:
  - Contains `VolumeSerialNumber` (4 bytes), `DriveType` (Removable, Fixed, Network), `VolumeLabel`, and `LocalBasePath` (ASCII string pointing to original location).
* **ExtraData Blocks**:
  - Walks extra data structures ending with terminal block `0x00000000`.
  - **`TrackerDataBlock` (Signature `0xA0000003`)**: Extracts `MachineID` (NetBIOS hostname) and `MACAddress` (NIC physical address of originating machine).

---

### 2. Prefetch Parser ([src/parsers/prefetch/parsePrefetch.js](src/parsers/prefetch/parsePrefetch.js) & [decompressMAM.js](src/parsers/prefetch/decompressMAM.js))
Parses Windows execution prefetch (`.pf`) files to prove program execution frequency, timestamps, and loaded DLL dependencies.

* **MAM Decompression Layer ([decompressMAM.js](src/parsers/prefetch/decompressMAM.js))**:
  - Windows 10/11 prefetch files start with `MAM\x04`. They are compressed using Microsoft's proprietary **XPRESS Huffman algorithm**.
  - Reads 256-byte code-length tables to construct binary Huffman decoding trees.
  - Uses an MSB-first 32-bit bit accumulator to decode literal bytes and match back-references (offset + length copies) out of the stream.
* **SCCA Header Verification**:
  - Uncompressed payload starts with `"SCCA"` signature (`0x53434341`) at `offset 0`.
  - Version check (4 bytes at `offset 4`): `17` (WinXP), `23` (Vista/Win7), `26` (Win8.1), `30` (Win10), `31` (Win11).
* **Execution Metrics**:
  - `ExecutableName` (UTF-16LE string at `offset 16`).
  - `PrefetchHash` (4 bytes at `offset 76`).
  - `RunCount` (4 bytes at `offset 120` or `124` depending on version).
  - **8 Historical Execution Timestamps**: Windows 8+ stores up to 8 64-bit `FILETIME` execution timestamps in an array at `offset 128`, providing complete execution frequency timelines.
* **Loaded File & DLL Strings**:
  - Reads `FilenamesStringOffset` and `FilenamesStringLength`.
  - Parses UTF-16LE string arrays listing every DLL, configuration file, and device handle loaded during the binary's first 10 seconds of execution.

---

### 3. Windows Registry Hive Parser ([src/parsers/registry/parseRegistry.js](src/parsers/registry/parseRegistry.js))
Parses Windows REGF Registry Hive files (`NTUSER.DAT`, `SYSTEM`, `SOFTWARE`, `SAM`, `SECURITY`, `DEFAULT`).

* **REGF Header Block (`offset 0` to `4096`)**:
  - Signature `0x72656766` (`"regf"`).
  - Primary & Secondary Sequence Numbers (`offset 4` and `8`).
  - Hive Last Written Timestamp (8-byte `FILETIME` at `offset 12`).
  - `RootCellOffset` (4 bytes at `offset 36`): Offset relative to `4096` data base (`4096 + rootCellOffset`).
  - `HiveName` (UTF-16LE string at `offset 48`).
* **HBIN Block & Cell Structure (`offset 4096` onwards)**:
  - Divides data into 4096-byte aligned `hbin` blocks (`0x6862696E`).
  - Cell Size (4 bytes): Negative integer = **Allocated cell** (`size = -cellSize`); Positive = **Free cell**.
* **Cell Types**:
  - **`nk` (Named Key Cell, `0x6B6E`)**:
    - Flags (`offset 6`): `0x0020` = Root key / ASCII name.
    - Key Last Write Timestamp (8-byte `FILETIME` at `offset 8`).
    - Subkey Count & Subkey List Offset (`offset 20` and `28`).
    - Value Count & Value List Offset (`offset 36` and `40`).
    - Key Name Length & Key Name string (`offset 72` and `76`).
  - **`vk` (Value Key Cell, `0x6B76`)**:
    - Value Name Length (`offset 6`).
    - Data Size (`offset 8`): Bit 31 set (`0x80000000`) indicates inline data stored directly inside the `DataOffset` field.
    - Data Offset / Inline Payload (`offset 12`).
    - Data Type (`offset 16`): `REG_SZ` (1), `REG_EXPAND_SZ` (2), `REG_BINARY` (3), `REG_DWORD` (4), `REG_MULTI_SZ` (7), `REG_QWORD` (11).
  - **Index Lists (`lf` / `lh` / `ri`)**:
    - `"lf"` (`0x666C`) / `"lh"` (`0x686C`): Hash/Fast leaf arrays of 8-byte entries (subkey cell offset + name hash).
    - `"ri"` (`0x6972`): Index root arrays pointing to child `lf`/`lh` list cells.
* **Targeted Forensic Key Extraction**:
  - Automatically isolates high-priority registry keys: Computer Name, OS `CurrentVersion`, Auto-start persistence (`Run`/`RunOnce`), USB devices (`USBSTOR`), Services, and execution history (`UserAssist`).

---

### 4. EVTX Windows Event Log Parser ([src/parsers/evtx/parseEVTX.js](src/parsers/evtx/parseEVTX.js))
Parses Windows XML Event Log files (`.evtx`).

* **File Header (`ElfFile`, `0x456c6646`)**:
  - `FirstChunkNumber`, `LastChunkNumber`, `NextRecordID`, `HeaderChecksum`.
* **Chunk Header (`ElfChnk`, `0x456c6643`)**:
  - Each 64 KB chunk has a 512-byte header containing record count, string table offset, and template table offset.
* **WebAssembly Engine (`evtx_wasm.js`)**:
  - Utilizes WebAssembly binary record decoding for maximum throughput.
* **Targeted High-Fidelity Event Identifiers**:

| Event ID | Category | Forensic Significance |
|---|---|---|
| **4624** | Logon | Successful account logon — establishes interactive, network, or RDP session. |
| **4625** | Logon Failure | Failed logon — key indicator of brute-force or credential-guessing attempts. |
| **4688** | Process Creation | New process execution — logs executable name, PID, parent PID, and command line. |
| **4698** | Scheduled Task | Task created — primary persistence mechanism used by threat actors. |
| **4720** | User Creation | Local user account created — backdoor account creation indicator. |
| **7045** | Service Install | System service installed — privilege escalation and persistence vector. |

---

### 5. Steganography Engine & Active LSB Payload Extractor ([src/parsers/steg/](src/parsers/steg/))

A 4-part engine for extracting image metadata, detecting LSB steganography, extracting hidden payloads, and visualizing payload distributions.

```mermaid
graph LR
    A[Raw Image Buffer] --> B[parseSteg.js]
    B --> C[extractMetadata.js]
    B --> D[Canvas API / OffscreenCanvas]
    D --> E[analyzeLSB.js]
    D --> F[decodeLSBPayload.js]
    
    C --> C1[EXIF / TIFF Tag Reader]
    C --> C2[GPS DMS Rational Converter]
    C --> C3[EOF Appended Payload Checker]
    
    E --> E1[Chi-Square Pair Test]
    E --> E2[Shannon Entropy H]
    E --> E3[Sequential Bit Ratio]
    E --> E4[32x32 Block Heatmap]

    F --> F1[RGB Interleaved Probe]
    F --> F2[Single-Channel R/G/B/A Probe]
    F --> F3[Wideband 4-bit Probe]
    F --> F4[File Header Magic & Text Scoring]
```

#### A. Metadata & EXIF Parser ([extractMetadata.js](src/parsers/steg/extractMetadata.js))
* **Dynamic TIFF Header Locator**:
  - Scans APP1 segment for `II\x2A\x00` (`0x49 0x49 0x2A 0x00`, Little-Endian) or `MM\x00\x2A` (`0x4D 0x4D 0x00 0x2A`, Big-Endian) to dynamically locate `tiffBase` regardless of header variations (`Exif\0\0`, `Exif\0`, or raw TIFF).
* **Dual Sub-IFD GPS Extractor**:
  - Scans `IFD0` and `Exif Sub-IFD` for tag `0x8825` (`_GPSIFDPointer`).
  - Reads 3 Rationals $[D, M, S]$ for `GPSLatitude` and `GPSLongitude`.
  - Converts $[D, M, S]$ to decimal degrees:
    $$\text{Decimal Degrees} = D + \frac{M}{60} + \frac{S}{3600}$$
  - Applies `GPSLatitudeRef` ('N'/'S') and `GPSLongitudeRef` ('E'/'W') signs and generates clickable Google Maps pin links (`https://www.google.com/maps?q=Lat,Lon`).
* **50+ EXIF Tags & PNG Chunks**:
  - Parses camera make/model, timestamps (`DateTimeOriginal`), software, focal length, Windows UTF-16LE XP tags (`XPTitle`, `XPComment`), PNG text chunks (`tEXt`/`iTXt`), and PNG embedded EXIF (`eXIf`) chunks.

#### B. LSB Statistical Analysis Engine ([analyzeLSB.js](src/parsers/steg/analyzeLSB.js))
Decodes image pixels via `Canvas API` / `OffscreenCanvas` into RGBA byte arrays (`Uint8ClampedArray`) and runs three statistical tests across R, G, B channels:

1. **Chi-Square Pair Distribution Test ($\chi^2$)**:
   - Natural un-stegged images exhibit unequal frequency pairs between adjacent color values $(2k, 2k+1)$.
   - LSB steganographic embedding randomizes the least significant bit, equalizing $(2k, 2k+1)$ frequencies.
   - Computes Chi-Square statistic across 128 pair bins:
     $$\chi^2 = \sum_{k=0}^{127} \frac{(O_{2k} - E_k)^2}{E_k} + \frac{(O_{2k+1} - E_k)^2}{E_k} \quad \text{where } E_k = \frac{O_{2k} + O_{2k+1}}{2}$$
   - Evaluates p-value using normal approximation. Strongly equalized distributions ($p > 0.85$) signal active LSB steganography.

2. **Shannon Entropy of LSB Plane ($H(X)$)**:
   - Measures randomness of the LSB plane:
     $$H(X) = -p_0 \log_2(p_0) - p_1 \log_2(p_1)$$
   - Natural images have correlated LSB planes ($H < 0.95$). Steganographic payloads push entropy toward maximum randomness ($H > 0.985$).

3. **Sequential Bit Ratio**:
   - Measures spatial correlation of consecutive LSBs. Natural images have ~55–65% identical adjacent LSB pairs due to color gradients. Random embedded data destroys correlation, pushing the ratio toward 50%.

4. **32×32 Block Heatmap Analysis**:
   - Divides the image into $32 \times 32$ pixel blocks and computes local Chi-Square scores per block.
   - Generates a visual red/amber anomaly overlay in the UI to pinpoint localized steganographic payloads.

5. **EOF Appended Payload / Overlay Checker**:
   - Inspects bytes after format trailer markers (`IEND` for PNG, `0xFFD9` EOI for JPEG, declared size for BMP, `0x3B` for GIF).
   - Identifies trailing ZIP archives (`PK\x03\x04`), 7z archives (`37 7A BC AF`), RAR archives (`Rar!`), or appended plain text payloads, flagging `AppendedData` with **`HIGH`** severity.

#### C. Active LSB Payload Extractor ([decodeLSBPayload.js](src/parsers/steg/decodeLSBPayload.js) & [StegVisualizer.tsx](UI/src/components/StegVisualizer.tsx))
* **Multi-Channel Probing Engine**:
  - Probes multiple LSB steganography schemes in parallel: RGB Interleaved (`steganography.js` algorithm), Single-Channel Red/Green/Blue/Alpha, and 4-bit per pixel wideband.
* **Heuristic Meaningfulness & File Header Scoring (`scoreMeaningfulness`)**:
  - Computes printable ASCII ratio and scans byte prefix for archive & binary magic headers (ZIP `PK`, PDF `%PDF`, PNG `\x89PNG`, ELF `\x7FELF`).
* **DFIR Steg Visualizer Workbench UI**:
  - 50/50 Equal Top Grid: Image Viewport with zoom/pan controls alongside an interactive **Payload Terminal** displaying extracted ASCII strings and raw Hex dumps.
  - Bottom Full-Width Analytics: Statistical indicators card (Chi-Square p-value, Entropy, Bit Ratio, EOF status) and interactive $32 \times 32$ Heatmap overlay canvas.

---

## 💼 Phase 1 Investigation & Case Management Layer

EvidenceFlow features a complete, local-first investigation and case management system (`UI/src/services/caseRepository.ts` & `UI/src/types/case.ts`):

* **Canonical Domain Model (`EFCase`, Schema Version 1)**:
  - Preserves case metadata (Case ID, Title, Status, Investigator, Description, Tags), evidence file inventory, parsed findings state, analyst notes, and MITRE ATT&CK associations.
* **Browser-Local Persistence (`EvidenceFlowCasesDB`)**:
  - Built on browser-native IndexedDB (`cases` object store).
  - Fully offline, supporting auto-saving, case loading, metadata editing, and case deletion.
* **Home Screen & Context Panel**:
  - `HomeScreen.tsx`: Launchpad featuring quick actions for New Case, Temporary In-Memory Investigation, and Recent Cases list.
  - `CaseContextPanel.tsx`: Collapsible sidebar displaying real-time case status, metadata, artifact counts, and case configuration options.

---

## 📊 Forensic Statistics & Report Generator Engine

EvidenceFlow includes a multi-format, deterministic forensic reporting framework (`UI/src/services/reportGenerator.ts` & `UI/src/services/reportExporter.ts`):

* **Shared Analysis Derivation Engine (`analysisService.ts`)**:
  - Pure derivation seam (`deriveWorkspaceAnalysis`) computing workspace inventory, finding distributions, temporal coverage, ATT&CK coverage, high-signal finding queues, and deterministic cross-artifact correlations.
* **Structured Document Representation (`ReportDocument` & `ReportBlock`)**:
  - Constructs intermediate block trees (`HEADING`, `PARAGRAPH`, `CALLOUT`, `METRICS_GRID`, `EVIDENCE_TABLE`, `FINDING_RECORD`, `TECHNIQUE_RECORD`, `CORRELATION_RECORD`).
  - Enforces strict forensic attribution (`PARSER_FACT`, `ANALYST_INTERPRETATION`, `ATTACK_REFERENCE`, `RECOMMENDATION`, `GENERATED_SUMMARY`) and provenance preservation (file hashes, offsets, fields).
* **Multi-Format Off-Line Exporter ([reportExporter.ts](UI/src/services/reportExporter.ts))**:
  - **Markdown (`.md`)**: GitHub Flavored Markdown formatted for technical reports.
  - **HTML (`.html`)**: Standalone, dark/light styled HTML file with embedded CSS and printer rules.
  - **JSON (`.json`)**: Raw intermediate document payload for automated ingestion.
  - **Browser-Native PDF / Print**: Formatted layout with page-break protection for printing or saving as PDF via browser print window.

---

## 🛠️ Workbench Utilities

* **In-Browser Hex Viewer ([HexViewerModal.tsx](UI/src/components/HexViewerModal.tsx))**:
  - Interactive hex viewer featuring 16-byte hex grids, ASCII decoding columns, byte range selection, and offset navigation.
* **Directory Batch Scanner ([DirectoryScanModal.tsx](UI/src/components/DirectoryScanModal.tsx))**:
  - Drag and drop entire folder trees for automatic recursive file scanning and batch Web Worker parsing.
* **MITRE ATT&CK Recommendation Engine ([mitreRecommendationEngine.ts](UI/src/services/mitreRecommendationEngine.ts))**:
  - Evaluates findings against deterministic forensic rules to suggest relevant techniques with one-click analyst acceptance.

---

## 📄 Unified Output Contract: `ParseResult`

Every parser outputs the exact same JSON schema:

```json
{
  "status": "OK",
  "fileName": "NTUSER.DAT",
  "fileHash": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "artifactType": "REGISTRY",
  "findings": [
    {
      "timestamp": "2024-01-15T14:30:00.000Z",
      "artifactType": "REGISTRY",
      "field": "KeyLastWriteTime",
      "value": "Software\\Microsoft\\Windows\\CurrentVersion\\Run [Modified: 2024-01-15T14:30:00.000Z]",
      "offset": 4256,
      "length": 8,
      "significance": "Timestamp when the registry key was last modified — critical for timeline analysis...",
      "confidence": "HIGH"
    }
  ],
  "errors": []
}
```

---

## 🛠️ Verification & Test Suite

Run the automated test matrix from the root directory:

```bash
# Run LNK parser tests
npm run test:lnk

# Run Prefetch parser tests
npm run test:prefetch

# Run MITRE ATT&CK recommendation engine tests
npm run test:mitre

# Run shared analysis service derivation tests
npm run test:analysis

# Run Statistics View integration tests
npm run test:stats

# Run report configuration domain tests
npm run test:report-config

# Run report generator engine tests
npm run test:report-generator

# Run report previewer tests
npm run test:report-previewer

# Run multi-format report exporter tests
npm run test:report-exporter

# Run Phase 1 case domain & serialization tests
npm run test:case

# Command-line test launcher
./tester.sh <path-to-artifact>

# Build production bundle
npm run build --prefix UI
```

---

## 💻 Tech Stack

* **Core**: HTML5, JavaScript (ES2022+), WebAssembly (WASM), Web Workers API, Web Crypto API, IndexedDB API
* **UI**: React 19, Vite 8, Tailwind CSS v4, Lucide Icons, Recharts (Activity Density & Timeline Visualizations)
* **Design Philosophy**: Zero server dependencies, zero telemetry, 100% client-side privacy.