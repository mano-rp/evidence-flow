# EvidenceFlow — Browser-Native DFIR Workbench & Artifact Engine

EvidenceFlow is a **100% browser-native Digital Forensics and Incident Response (DFIR)** workbench. It parses Windows system artifacts and forensic images **entirely client-side** inside the browser using JavaScript, WebAssembly (WASM), and Web Workers — with zero server uploads, zero cloud dependencies, and zero sensitive data leaving the investigator's local machine.

---

## 🚀 Hackathon Presentation Cheat-Sheet

* **The Problem**: Traditional DFIR web tools require uploading confidential enterprise logs, registry hives, and memory artifacts to third-party cloud servers, risking data leaks, privacy violations, and long processing latency.
* **The Solution**: **EvidenceFlow** performs deep binary parsing, SHA-256 hashing, timeline correlation, LSB steganography detection, and MITRE ATT&CK mapping **directly inside the browser DOM and Web Workers**.
* **Key Innovations**:
  1. **Zero-Cloud Forensic Hygiene**: 100% client-side binary execution.
  2. **Multi-Threaded Web Workers**: Offloads binary parsing to background threads to keep the UI smooth at 60 FPS.
  3. **Custom Pure Binary Parsers**: Native JS/WASM parsers for LNK, Prefetch (MAM XPRESS Huffman), Registry (REGF/HBIN), EVTX (ElfFile/ElfChnk), and Steganography (EXIF/GPS/LSB Chi-Square).
  4. **Unified Analytical Contract**: Normalizes disparate Windows artifacts into a single unified JSON contract (`ParseResult`) for instant cross-artifact timeline visualization.

---

## 🏗️ System Architecture & Execution Pipeline

```mermaid
graph TD
    A[File Drop / Ingestion] --> B[Web Worker Thread: worker.js]
    B --> C[Single-Pass Web Crypto SHA-256]
    B --> D[Magic Byte Inspector: detectArtifactType.js]
    D --> E{Artifact Router: dispatcher.js}
    
    E -->|0x4C000000 / .lnk| F[LNK Parser: parseLNK.js]
    E -->|MAM\x04 / .pf| G[MAM Decompressor: decompressMAM.js]
    G --> H[Prefetch Parser: parsePrefetch.js]
    E -->|SCCA / .pf| H
    E -->|regf / .dat| I[Registry Parser: parseRegistry.js]
    E -->|ElfFile / .evtx| K[EVTX Parser: parseEVTX.js / WASM]
    E -->|PNG/JPEG/BMP/GIF| L[Steg Engine: parseSteg.js]
    
    L --> L1[extractMetadata.js - EXIF / GPS / XMP]
    L --> L2[analyzeLSB.js - Chi-Square / Entropy / EOF]
    
    F --> M[Unified ParseResult Contract]
    H --> M
    I --> M
    K --> M
    L1 --> M
    L2 --> M
    
    M --> N[React UI: Timeline, Table, Density Chart, MITRE ATT&CK, Map Pin]
```

### 1. Ingestion & Web Worker Dispatcher ([src/worker.js](src/worker.js))
* When an investigator drops a file, the UI main thread spawns a dedicated HTML5 Web Worker (`worker.js`).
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

### 5. Steganography & Image Analysis Engine ([src/parsers/steg/](src/parsers/steg/))

A 3-part engine for extracting image metadata, detecting LSB steganography, and checking for appended payloads.

```mermaid
graph LR
    A[Raw Image Buffer] --> B[parseSteg.js]
    B --> C[extractMetadata.js]
    B --> D[Canvas API / OffscreenCanvas]
    D --> E[analyzeLSB.js]
    
    C --> C1[EXIF / TIFF Tag Reader]
    C --> C2[GPS DMS Rational Converter]
    C --> C3[EOF Appended Payload Checker]
    
    E --> E1[Chi-Square Pair Test]
    E --> E2[Shannon Entropy H]
    E --> E3[Sequential Bit Ratio]
    E --> E4[32x32 Block Heatmap]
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

Run the automated test suites from the project root:

```bash
# Run LNK parser tests
node test/test-lnk.mjs

# Run Prefetch parser tests
npm run test:prefetch

# Run Steganography & Metadata parser tests
npm run test:steg

# Run Windows Registry Hive parser tests
node test/test-registry.mjs

# Command-line test launcher
./tester.sh <path-to-artifact>

# Build production bundle
npm run build --prefix UI
```

---

## 💻 Tech Stack

* **Core**: HTML5, JavaScript (ES2022+), WebAssembly (WASM), Web Workers API, Web Crypto API
* **UI**: React 18, Vite 8, Tailwind CSS, Lucide Icons, Recharts (Activity Density & Timeline)
* **Design Philosophy**: Zero server dependencies, zero telemetry, 100% client-side privacy.