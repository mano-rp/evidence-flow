# Project Architecture Reference — DILE (EvidenceFlow) Workbench

> **Living Engineering Reference Document**  
> *Last Updated: July 2026*  
> *This document describes the exact current architecture, data lifecycle, UI patterns, and integration plans for the DILE Browser-Native Forensic Workbench.*

---

## 1. Project Purpose and Scope

### Current Implementation
DILE (EvidenceFlow) is a local-first, browser-native Digital Forensics and Incident Response (DFIR) artifact workbench. It enables forensic analysts to inspect raw host artifacts (.lnk, Prefetch, Registry hives, EVTX) directly inside the web browser without transmitting binary evidence to external servers.

### Scope Boundaries
- **In Scope (Current):**
  - In-browser magic-byte artifact identification.
  - Web Worker offloaded parsing for LNK, Prefetch (.pf), Registry hives (.dat/.hiv), and Windows EVTX event logs.
  - Standardized findings extraction with byte offsets, lengths, timestamps, confidence scores, and forensic significance annotations.
  - Interactive workbench UI with tabular view, JSON view, search/filtering, finding selection, and note annotations.
  - Dark/Light theme system with smooth CSS variable transitions.
- **In Scope (Planned - MITRE ATT&CK Integration):**
  - Offline, build-time acquisition and preprocessing of official MITRE ATT&CK enterprise STIX 2.1 datasets.
  - Highly optimized local typed search and lookup engine over techniques, sub-techniques, and tactics.
  - Finding-to-Technique manual association workflow.
  - Rule-based, deterministic possible-technique recommendation engine.
  - One-click "+" recommendation acceptance into persistent analyst metadata.
- **Strictly Out of Scope:**
  - Remote/cloud-based evidence upload or processing.
  - LLM / non-deterministic external AI integrations.
  - Backend modifications (all parsing and ATT&CK operations run entirely local-first in the browser).

---

## 2. Technology Stack

- **Core Logic & Parsers:** JavaScript (ESNext modules) / TypeScript.
- **UI Framework:** React 19 (`react`, `react-dom`).
- **Build & Development Tooling:** Vite 8, TypeScript 6.0 (`tsc`), Oxlint (`oxlint`).
- **Styling & Design System:** Tailwind CSS v4 (`@tailwindcss/vite`), Lucide React (`lucide-react`) icons, Vanilla CSS variable theme system.
- **HTTP Client (Optional / Utility):** Axios (`axios`).
- **Binary & Execution Environment:** Web Workers (`Worker` API), WebAssembly (`evtx_wasm_bg.wasm` for EVTX).

---

## 3. Repository Structure

```
EvidenceFlow/
├── Docs/                          # Team build contracts & living architecture documentation
│   ├── contract.md                # Shared parser return contracts & specifications
│   └── project_architecture.md    # THIS DOCUMENT
├── scripts/                       # (Planned) MITRE STIX acquisition & build pipeline scripts
├── data/                          # (Planned) Local MITRE STIX datasets & artifacts
│   ├── mitre/
│   │   ├── raw/                   # Immutable raw STIX JSON files
│   │   └── generated/             # Preprocessed, compact runtime JSON datasets
├── src/                           # Core parser logic & Web Worker infrastructure
│   ├── dispatcher.js              # Artifact magic byte detection & routing dispatcher
│   ├── worker.js                  # Web Worker entry point for offloaded parsing
│   ├── parsers/                   # Individual format parsers
│   │   ├── lnk/                   # Windows Shortcut (.lnk) binary parser
│   │   ├── prefetch/              # Prefetch (.pf) MAM/SCCA decompressor & parser
│   │   ├── registry/              # Windows Registry hive (regf) parser
│   │   └── evtx/                  # EVTX log parser (WASM-accelerated)
│   └── utils/                     # Binary & forensic utilities
│       ├── computeSHA256.js       # Web Crypto SHA-256 calculator
│       ├── detectArtifactType.js  # Magic byte & file extension inspector
│       ├── filetimeToEpochMs.js   # Windows FILETIME to Unix epoch conversion
│       └── significanceLookup.js  # Forensic significance static lookup map
├── UI/                            # Vite React Frontend Workbench
│   ├── package.json               # React application dependencies & scripts
│   ├── index.html                 # Main HTML container & meta headers
│   ├── vite.config.ts             # Vite plugins & build config
│   ├── tsconfig.json              # TypeScript root config
│   └── src/                       # React source directory
│       ├── main.tsx               # App mount point
│       ├── App.tsx                # Main Workbench layout shell & view state
│       ├── index.css              # Global styles, Tailwind directives & CSS theme tokens
│       ├── hooks/
│       │   └── useArtifactParser.ts # Custom hook for drop/parsing/artifact state management
│       └── components/
│           ├── TableView.tsx      # High-density, resizable tabular findings viewer
│           ├── ResultView.tsx     # JSON view & raw result display
│           ├── ParsingAnalytics.tsx # Parsing statistics modal & summary panel
│           ├── UploadPrompt.tsx   # File drag & drop prompt component
│           ├── DropOverlay.tsx    # Drag overlay indicator
│           ├── ErrorView.tsx      # Error reporting panel
│           └── LoadingView.tsx    # Processing spinner overlay
├── test/                          # Standalone Node test scripts & sample files
│   ├── sample_test.lnk            # Sample LNK binary file
│   └── test-lnk.mjs               # Standalone test runner for parseLNK
├── package.json                   # Root scripts & test commands
└── .gitignore                     # Git exclusions (.mitre_tracker.md, build outputs)
```

---

## 4. Application Entry Points

1. **Browser Workbench UI:** `UI/src/main.tsx` → `UI/src/App.tsx`
   Mounts the React tree, initializes theme states, listens for global drag-and-drop events, and renders the top navigation, workspace queue, main view canvas (Raw Parsed / Timeline / Density), and analyst inspector drawer.
2. **Worker Parsing Pipeline:** `src/worker.js`
   Operates inside a Web Worker thread. Listens for `PARSE` messages containing `File` objects, invokes `parseArtifact` from `src/dispatcher.js`, and posts `PROGRESS`, `RESULT`, or `ERROR` messages back to the UI thread.
3. **Standalone CLI / Test Entry Point:** `test/test-lnk.mjs`
   Invoked via `node test/test-lnk.mjs <path-to-file>`, enabling headless execution and validation of core parser modules outside the DOM environment.

---

## 5. Frontend Architecture

The frontend is structured around a central reactive workspace state defined in `UI/src/App.tsx` and encapsulated by `UI/src/hooks/useArtifactParser.ts`.

- **Component Tree:**
  - `App.tsx`: Workbench Shell (Header, Navigation Tabs, Workspace Sidebar, Main Content, Finding Notes Panel).
    - `UploadPrompt.tsx`: Drop zone displayed when no files are loaded.
    - `DropOverlay.tsx`: Full-screen overlay triggered during active file drag.
    - `TableView.tsx`: Custom virtual-ready table with column width resizing, sticky headers, confidence badges, and row selection handlers.
    - `ResultView.tsx`: Tabular and syntax-highlighted raw JSON view of selected artifacts.
    - `ParsingAnalytics.tsx`: Modal displaying parse durations, byte counts, and field metrics.

---

## 6. State Management

The application currently relies on React local state (`useState`, `useRef`, custom hooks) without external state management libraries (such as Redux or Zustand), minimizing bundle size and execution overhead.

- **Workspace Artifacts State (`artifacts`):** Array of parsed artifact result objects containing file metadata, SHA-256 hash, findings list, and parser errors.
- **Selection State (`selectedHashes`):** Set of active file hashes selected by the analyst for combined viewing in TableView or JSON export.
- **Active Finding State (`selectedFindingId`, `activeFinding`):** Unique identifier (`${fileHash}-${field}-${offset}`) and reference to the selected row, driving the analyst inspector panel.
- **Analyst Notes & Metadata State (`notes`):** Object mapping `findingId` to analyst notes (`noteText`) and tags (`tags[]`).
- **View Configuration State (`activeView`, `rawViewMode`, `theme`, `isQueueExpanded`, `isNotesExpanded`):** Controls visual layout toggles, theme classes (`light-theme`), and sidebar collapse states.

---

## 7. Core Data Models and Types

### Normalized Finding Schema (`Finding`)
Every parser returns individual findings adhering to this exact contract:

```typescript
interface Finding {
  timestamp: number | string | null; // Epoch milliseconds (JS Date compatible) or null
  artifactType: 'LNK' | 'PREFETCH' | 'REGISTRY' | 'EVTX';
  field: string;               // e.g. "VolumeSerialNumber", "ExecutableName", "KeyLastWriteTime"
  value: any;                  // Display-ready string, number, or serializable object
  offset: number;              // Byte offset in original binary file
  length: number;              // Byte length of field
  significance: string;        // Static forensic significance description
  confidence: 'HIGH' | 'LOW';  // Extraction confidence level
  fileHash?: string;           // Injected SHA-256 hash of parent file
  fileName?: string;           // Injected filename of parent file
}
```

### Top-Level Parser Result (`ParserResult`)

```typescript
interface ParserResult {
  status: 'OK' | 'PARTIAL' | 'FAILED' | 'UNSUPPORTED';
  fileName: string;
  fileHash: string;            // SHA-256 hex string
  artifactType: 'LNK' | 'PREFETCH' | 'REGISTRY' | 'EVTX' | null;
  detectionMethod: 'MAGIC_BYTES' | 'EXTENSION_FALLBACK' | 'NONE';
  findings: Finding[];
  errors: Array<{ field: string | null; reason: string }>;
  stats?: {
    durationMs: number;
    fileSize: number;
    fileName: string;
    detectionMethod: string;
    artifactType: string;
    status: string;
    findingsCount: number;
    errorsCount: number;
  };
}
```

---

## 8. Complete Artifact Lifecycle

```
[ User File Drag & Drop / File Selector ]
                   │
                   ▼
[ UI Thread: useArtifactParser Hook ]
                   │ (ArrayBuffer / File object)
                   ▼
[ Dispatcher: detectArtifactType() ] ── (Magic Bytes Check: 0x4C000000, MAM\x04, SCCA, regf, ElfFile)
                   │
                   ├──► High Confidence: Direct Parser Routing
                   └──► Magic Fail: Extension Fallback (Low Confidence Warning Injected)
                   │
                   ▼
[ Hash Computation: computeSHA256() ]
                   │
                   ▼
[ Dedicated Format Parser execution ]
  ├── parseLNK()
  ├── parsePrefetch() (MAM XPRESS Decompress -> Header -> Referenced Files)
  ├── parseRegistry() (regf Header -> HBIN Walk -> nk/vk Cells)
  └── parseEVTX()     (WASM Chunk Parser)
                   │
                   ▼
[ Significance Enrichment: getSignificance(artifactType, field) ]
                   │
                   ▼
[ Normalized Output Return ] ──► [ React State: setArtifacts / setSelectedHashes ]
                                          │
                                          ▼
                                [ Render in TableView / JSON View ]
```

---

## 9. Parser Architecture

### Parser Responsibilities
1. **Defensive Validation:** Inspect byte length and magic header before reading fields.
2. **Bounds Checking:** Every read operation must verify `offset + length <= buffer.byteLength`. On failure, push an entry to `errors[]` and continue without throwing.
3. **Timestamp Normalization:** Convert Windows `FILETIME` struct (64-bit integer) to Unix epoch milliseconds using `filetimeToEpochMs`.
4. **Significance Lookups:** Retrieve static forensic significance descriptions from `src/utils/significanceLookup.js`.

---

## 10. Worker Architecture

- **Primary Entry File:** `src/worker.js`
- **Worker Message Protocol:**
  - Incoming: `{ type: 'PARSE', file: File }`
  - Outgoing: `{ type: 'PROGRESS', message: string }`, `{ type: 'RESULT', payload: ParserResult }`, `{ type: 'ERROR', message: string }`
- **Current Runtime Behavior:** `useArtifactParser.ts` directly invokes `parseArtifact` from `src/dispatcher.js` synchronously/asynchronously on the main thread for quick evaluation while maintaining Web Worker compatibility through `src/worker.js`.

---

## 11. Raw Parsed View

- **Data Flow:** Filters `combinedFindings` based on user search query (`filterText`).
- **Table Mode:** Rendered by `TableView.tsx`. Supports dynamic column resizers (`startResize`), row selection, sticky header, confidence badges, and inline offset/length indicators.
- **JSON Mode:** Rendered by `ResultView.tsx`. Formats selected parsed objects with indentation and copy-to-clipboard functionality.
- **Search Filtering:** Performs multi-field case-insensitive substring matching against timestamp, source filename, field name, value, significance text, confidence rating, and offset/length text.
- **Export Behavior:** Supports full workspace JSON download (`exportJSON`) and formatted CSV table download (`exportCSV`).

---

## 12. UI Shell

- **Theme System:** CSS custom properties in `UI/src/index.css` toggled via `light-theme` class on root HTML document element.
- **Color Tokens:**
  - Backgrounds: `bg-bg-dark`, `bg-bg-surface`, `bg-bg-panel`, `bg-bg-selected`.
  - Borders: `border-border-subtle`, `border-border-selected`.
  - Accent / Status: `emerald-500` (High confidence / success), `amber-500` (Low confidence / partial), `cyan-500` / `blue-500` (Interactive actions).
- **Collapsible Regions:** Workspace File Queue drawer (bottom left / top) and Inspector/Notes panel (right side).

---

## 13. Data Ownership

| Category | Owner | Mutability | Lifecycle |
|---|---|---|---|
| **Parser Evidence** | Parsers (`src/parsers/`) | Immutable | Created once during file parsing |
| **Application State** | `useArtifactParser` / `App.tsx` | Mutable | Retained in-memory during session |
| **Analyst Metadata** | Workbench User | Mutable | Analyst notes & ATT&CK technique tags |
| **Generated MITRE Data** | Data Transformation Pipeline | Immutable | Prebuilt JSON bundle shipped with app |
| **Upstream MITRE Data** | MITRE ATT&CK STIX 2.1 | Immutable | Downloaded raw STIX JSON in `data/mitre/raw/` |

---

## 14. Build and Development Workflows

- **Development Server:** `cd UI && npm run dev` (launches Vite dev server).
- **Production Build:** `cd UI && npm run build` (executes TypeScript `tsc -b` type checking followed by Vite production bundling).
- **Linter:** `cd UI && npm run lint` (runs Oxlint).
- **Headless Parser Test:** `node test/test-lnk.mjs test/sample_test.lnk`.

---

## 15. Data-Generation Workflows (Implemented)

1. **Acquisition:** Executed via `npm run fetch:mitre` (`node scripts/fetch-mitre-data.mjs`). Downloads official MITRE ATT&CK Enterprise STIX 2.1 JSON into `data/mitre/raw/enterprise-attack.json` (44.5 MB) and generates `data/mitre/raw/version.json`.
2. **Transformation:** Executed via `npm run build:mitre` (`node scripts/build-mitre-db.mjs`). Parses STIX 2.1 objects, resolves tactics, strips raw STIX graphs, sanitizes descriptions, and extracts 697 techniques across 15 tactics into `UI/src/data/mitre/attack-data.json` (476 KB, 99% size reduction).

---

## 16. MITRE ATT&CK Integration Architecture (Implemented: Local Pipeline + Manual Tagging)

```
Official MITRE ATT&CK STIX 2.1 Source (github.com/mitre-attack/attack-stix-data)
                ↓
Immutable Raw Copy (data/mitre/raw/enterprise-attack.json)
                ↓
Build-Time Cleaning & Compact Transformation Pipeline (scripts/build-mitre-db.mjs)
                ↓
Compact Generated Runtime Dataset (UI/src/data/mitre/attack-data.json)
                ↓
Typed Local Search & Data Access Layer (UI/src/services/mitreService.ts)
                ↓
Manual Technique Picker Modal (MitrePickerModal.tsx)
                ↓
Analyst Finding Association State (useAnalystMetadata.ts)
                ↓
Integrated Badge Display in TableView & Inspector Drawer (TechniqueBadge.tsx)
```

---

## 17. Important Architectural Constraints

1. **Local-First & Offline Runtime:** No network requests during runtime. All ATT&CK data and parsers must operate completely offline.
2. **Fact vs. Interpretation Separation:** Parser-generated `Finding` objects are strictly immutable facts. ATT&CK tags and analyst notes are stored in separate state keyed by finding ID.
3. **No Unnecessary Dependencies:** Heavy external search engines or LLM wrappers are forbidden. Lightweight, custom array lookup routines must be used for search.

---

## 18. Known Technical Debt

1. **Registry Hive Parser (`parseRegistry.js`):** Basic stub implementation. Full recursive cell walking (`nk`, `vk`, `sk`) is scheduled for future enhancement.
2. **Event Log WASM Dependency (`evtx_wasm_bg.wasm`):** Relies on compiled WASM binary. Ensure proper MIME-type handling during static distribution.

---

## 19. Future Extension Points

1. **Timeline & Activity Density Views:** Abstract finding timestamp visualization layers using the existing `Finding` array.
2. **Export Enhancement:** Include attached ATT&CK techniques in exported CSV and JSON reports.

---

## 20. Important Architectural Decisions and Reasoning

1. **Decision:** Build-time preprocessing of STIX data into compact JSON.
   - **Reasoning:** STIX 2.1 bundles exceed 15MB with full relationship graphs. Stripping unnecessary fields reduces browser dataset size to <600KB, optimizing startup time and memory footprint.
2. **Decision:** Key analyst metadata by compound finding ID (`${fileHash}-${field}-${offset}`).
   - **Reasoning:** Ensures analyst annotations survive view switching, table sorting, and filtering without mutating parser evidence contracts.

---

## 21. End-to-End Data-Flow Diagram

```mermaid
sequenceDiagram
    autonumber
    actor Analyst
    participant UI as Workbench UI (App.tsx)
    participant Worker as Web Worker / Dispatcher
    participant Parser as Format Parser (LNK/PF/REG/EVTX)
    participant MitreService as Local ATT&CK Index
    participant RecEngine as ATT&CK Recommendation Engine

    Analyst->>UI: Drop Forensic File (.lnk / .pf / .dat)
    UI->>Worker: Dispatch File Object
    Worker->>Worker: Detect Magic Bytes & Compute SHA-256
    Worker->>Parser: Parse File Buffer
    Parser-->>Worker: Return Normalized Findings Array
    Worker-->>UI: Deliver ParserResult Payload
    UI->>RecEngine: Evaluate Findings against Local Rules
    RecEngine-->>UI: Return Deterministic Technique Recommendations
    UI->>Analyst: Render Table View with Recommendation Badges
    Analyst->>UI: Click "+" to Accept Recommendation or Search Manually
    UI->>MitreService: Query Local ATT&CK Technique Index
    MitreService-->>UI: Return Search Results
    UI->>UI: Store Technique ID in Analyst Metadata State
    UI->>Analyst: Update Finding Row & Inspector Drawer with Attached Technique
```

---

## 22. MITRE ATT&CK Recommendation Engine Architecture

### Overview
The recommendation engine (`UI/src/services/mitreRecommendationEngine.ts`) provides deterministic, local-first candidate technique suggestions based on evidence matched in parsed findings.

### Data Flow & Execution Contract
1. **Input:** Takes a normalized `Finding`, compound finding ID (`${fileHash}-${field}-${offset}`), and array of currently attached technique IDs.
2. **Rule Evaluation:** Evaluates finding against active deterministic rules (e.g., LNK command arguments, Prefetch execution run counts, EVTX event IDs).
3. **Exclusion & Validation:** Filters out techniques already manually attached by the analyst and validates recommended technique IDs against the local ATT&CK database (`mitreService.ts`).
4. **Deduplication:** Merges multiple rule matches for the same technique ID into a single recommendation object with combined evidence explanations.
5. **One-Click Acceptance:** When the analyst clicks `(+)`, `attachTechnique` stores the technique ID in the standard `analystMetadata` state. The recommendation vanishes from pending recommendations and renders immediately as an attached technique badge.

