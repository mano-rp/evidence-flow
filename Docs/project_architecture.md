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
├── scripts/                       # MITRE STIX acquisition & build pipeline scripts
│   ├── fetch-mitre-data.mjs       # Downloads official MITRE ATT&CK STIX 2.1 JSON
│   └── build-mitre-db.mjs         # Preprocesses STIX into compact runtime dataset
├── data/                          # Local MITRE STIX datasets & raw artifacts
│   └── mitre/
│       ├── raw/                   # Immutable raw STIX JSON files
│       └── generated/             # Preprocessed runtime JSON datasets
├── src/                           # Core parser logic & Web Worker infrastructure
│   ├── dispatcher.js              # Artifact magic byte detection & routing dispatcher
│   ├── worker.js                  # Web Worker entry point for offloaded parsing
│   ├── parsers/                   # Individual format parsers
│   │   ├── lnk/                   # Windows Shortcut (.lnk) binary parser
│   │   ├── prefetch/              # Prefetch (.pf) MAM/SCCA decompressor & parser
│   │   ├── registry/              # Windows Registry hive (regf) parser
│   │   ├── evtx/                  # EVTX log parser (WASM-accelerated)
│   │   └── steg/                  # Steganography & active payload extraction engine
│   │       ├── parseSteg.js       # Main steganography router & entry point
│   │       ├── extractMetadata.js # EXIF, TIFF, GPS, XMP, & PNG chunk parser
│   │       ├── analyzeLSB.js      # Chi-Square, Entropy, Bit Ratio, & Heatmap engine
│   │       └── decodeLSBPayload.js# Multi-probe active LSB payload extractor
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
│       ├── types/                 # TypeScript domain contracts
│       │   └── case.ts            # Canonical EFCase domain model (schema version 1)
│       ├── hooks/
│       │   ├── useArtifactParser.ts # Hook for drop/parsing/artifact state management
│       │   ├── useAnalystMetadata.ts# Hook for analyst notes & ATT&CK tagging state
│       │   ├── useCaseContext.ts  # Lifecycle hook for persistent case workspace management
│       │   └── useKeyboardShortcuts.ts # Keyboard shortcut mapping listener hook
│       ├── services/              # Pure analytical, reporting, & repository services
│       │   ├── analysisService.ts # Pure workspace analysis derivation engine
│       │   ├── caseRepository.ts  # Browser-native IndexedDB case repository
│       │   ├── dbService.ts       # IndexedDB low-level storage primitives
│       │   ├── mitreService.ts    # ATT&CK local search & indexing service
│       │   ├── mitreRecommendationEngine.ts # Rule-based technique recommendation engine
│       │   ├── reportService.ts   # Report configuration domain model & validator
│       │   ├── reportGenerator.ts # Pure ReportDocument intermediate document generator
│       │   └── reportExporter.ts  # Multi-format report exporter (MD, HTML, JSON, PDF)
│       └── components/            # React UI Components
│           ├── HomeScreen.tsx     # Home launchpad for case creation & recent case selection
│           ├── CaseContextPanel.tsx# Collapsible left sidebar for active case metadata & evidence
│           ├── CaseSettingsModal.tsx# Modal for editing active case properties
│           ├── TableView.tsx      # High-density, resizable tabular findings viewer
│           ├── ResultView.tsx     # JSON view & raw result display
│           ├── TimelineView.tsx   # Chronological timeline viewer with dated/undated drawers
│           ├── DensityView.tsx    # Adaptive activity density heatmap & time-bucket graph
│           ├── StatisticsView.tsx # Dashboard with executive summary, queue, & correlations
│           ├── StatisticsPrimitives.tsx # Dynamic hero graph primitives (Temporal, Distribution, Gauge)
│           ├── StegVisualizer.tsx # DFIR Steg visualizer with viewport, payload terminal, & heatmap
│           ├── ReportConfigModal.tsx# Multi-step report configuration workflow modal
│           ├── ReportPreviewModal.tsx# Interactive report document preview modal
│           ├── HexViewerModal.tsx # In-browser raw binary byte hex viewer modal
│           ├── DirectoryScanModal.tsx# Folder drop & batch Web Worker ingestion modal
│           ├── AdvancedFilterDropdown.tsx# Multi-criteria finding filter menu component
│           ├── ForensicInfoModal.tsx# Methodology & forensic mechanics educational modal
│           ├── MitrePickerModal.tsx# Manual MITRE ATT&CK technique search & selection modal
│           ├── ParsingAnalytics.tsx# Parse performance & file inventory analytics modal
│           ├── KeyboardShortcutsModal.tsx# Keyboard shortcuts reference overlay modal
│           ├── RecommendationBadge.tsx# Pending ATT&CK recommendation trigger badge
│           ├── TechniqueBadge.tsx # Attached ATT&CK technique pill badge
│           ├── UploadPrompt.tsx   # Drag and drop file ingestion prompt
│           ├── DropOverlay.tsx    # Fullscreen active drag overlay indicator
│           ├── ErrorView.tsx      # Error reporting notice panel
│           └── LoadingView.tsx    # Processing spinner overlay component
├── test/                          # Standalone Node/TSX test scripts & sample files
│   ├── test-lnk.mjs               # Standalone test runner for parseLNK
│   ├── test-prefetch.mjs          # Standalone test runner for parsePrefetch
│   ├── test-analysis-service.mjs  # Unit tests for analysisService pure derivation
│   ├── test-statistics-view.mjs   # Integration tests for StatisticsView data pipeline
│   ├── test-report-config.mjs     # Domain tests for report configuration modal
│   ├── test-report-generator.mjs  # Unit tests for report document generator
│   ├── test-report-previewer.mjs  # Canvas tests for report document rendering
│   ├── test-report-exporter.mjs   # Exporter tests for MD, HTML, & JSON report serialization
│   ├── test-case-domain.mjs       # Unit tests for case model serialization & repository
│   └── test-mitre-recommendations.mjs # Unit tests for ATT&CK recommendation engine
├── tester.sh                      # Shell test launcher script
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

---

## 23. Timeline View Architecture

### Distinction & Purpose
- **Timeline View:** Visualizes *what happened in chronological order*.
- **Temporal Derivation:** Maps findings via `deriveTimelineData` into dated events and undated findings without mutating original `Finding` objects.
- **Honest Temporal Precision:** Null or invalid timestamps are placed in an explicit Undated Evidence drawer to avoid false temporal precision.

---

## 24. Activity Density View Architecture

### Distinction & Purpose
- **Activity Density View:** Visualizes *when activity was concentrated, how intense it was, and which artifact types contributed*.
- **Adaptive Bucketing Engine:** Calculates optimal bucket resolution (`1m`, `15m`, `1h`, `6h`, `1d`, `1w`, `1mo`) based on temporal range duration (`maxMs - minMs`).
- **Interactive Provenance:** Selecting a bucket highlights its intensity ratio and populates the underlying evidence feed. Clicking an individual finding opens the unified Analyst Inspector drawer without duplicating state or inspectors.

---

## 25. View Switcher Order & Statistics / Reporting Architecture

### Primary View Ordering
The top Workbench shell navigation switcher follows the canonical DFIR analytical workflow:
1. **Raw (`raw`, Shortcut 1):** Detailed tabular evidence inspection & raw JSON view.
2. **Timeline (`timeline`, Shortcut 2):** Chronological event reconstruction & dated vs undated evidence analysis.
3. **Activity Density (`density`, Shortcut 3):** Temporal concentration heatmaps & adaptive activity bucketing.
4. **Statistics (`stats`, Shortcut 4):** Deterministic forensic workspace analytics, artifact inventory, ATT&CK tactic/technique coverage, and prioritized finding indicators.
5. **Steganography (`steganography`, Shortcut 5):** Visually distinct media analysis module.

### Analytical & Reporting Layer Architecture
- **Shared Derivation Engine (`analysisService.ts`):** Single source of truth for workspace analytics, deriving reusable statistics, temporal coverage, ATT&CK coverage, cross-artifact context, and prioritized findings from current evidence and analyst metadata without duplicating data models.
- **Deterministic Reporting Engine (`reportGenerator.ts`):** Generates structured reports across four distinct report types (Investigation Summary, Forensic Findings, ATT&CK Analysis, Timeline/Activity) with clear boundary attribution (Parser Evidence vs Analyst Notes vs Auto-Generated Prose).
- **Browser-Native Export & Preview:** Extensible preview and multi-format export (Markdown, HTML/PDF print, JSON) operating entirely offline in the browser.

---

## 26. Shared Workspace Analysis Derivation Model

### Pure Derivation Seam
The analysis layer (`UI/src/services/analysisService.ts`) operates as a pure, deterministic, React-independent derivation function:
```typescript
function deriveWorkspaceAnalysis(
  artifacts: ParserResultInput[],
  analystMetadata: Record<string, AnalystFindingMetadata>
): WorkspaceAnalysisResult
```

### Derived Schema Sub-Models
1. **Inventory (`inventory`):** File totals, parsed vs failed counts, aggregate byte size, parse durations, and artifact-type breakdown.
2. **Findings (`findings`):** Finding counts by artifact type, forensic significance distribution, confidence distribution (HIGH/LOW/UNKNOWN), and top fields.
3. **Temporal (`temporal`):** Dated vs undated finding counts/ratios, investigation timespan bounds (`minTimestampMs`, `maxTimestampMs`), ISO format strings, and embedded activity density derivation.
4. **MITRE ATT&CK (`mitre`):** Total & unique attached techniques, tactic distribution, and distinction between manually attached vs recommendation-accepted techniques.
5. **Analyst Metadata (`analyst`):** Annotated vs unannotated finding ratios, starred findings, and list of analyst notes with field context.
6. **Recommendations (`recommendations`):** Unresolved pending technique recommendations, unique recommended techniques, and rule-based match distribution.
7. **High-Signal Queue (`highSignalQueue`):** Quantitative priority scoring (`CRITICAL`, `HIGH`, `MEDIUM`, `INFORMATIONAL`) ranking findings by execution anomalies, attached ATT&CK tags, analyst stars, and pending recommendations.
8. **Cross-Artifact Correlations (`crossArtifact`):** Deterministic cross-artifact relationships, including executable matches (LNK target matching Prefetch execution), NetBIOS `MachineID` correlations, and `VolumeSerialNumber` correlations across media.

---

## 27. Statistics View UI Component Architecture

### Component Seam & Purpose
`StatisticsView.tsx` (`UI/src/components/StatisticsView.tsx`) serves as the primary analytical dashboard of EvidenceFlow, consuming `deriveWorkspaceAnalysis` without performing ad-hoc calculations in the render tree.

### Visual Hierarchy & Section Layout
1. **Executive Forensic Overview (Top Cards):** Evidence analyzed, Total findings & confidence distribution, Investigation timespan, Unique ATT&CK techniques, and Analyst note coverage ratios.
2. **Evidence Composition & Parser Health:** Artifact distribution progress bar, loaded file inventory table with parse status badges, sizes, parse durations, and detection methods.
3. **Temporal Coverage & Activity Concentration:** Earliest/latest event timestamps, total investigation timespan, and peak activity density window.
4. **ATT&CK Techniques & Tactics Matrix:** Unique technique cards with tactic tags, finding counts, and badges indicating manually attached vs recommendation-accepted techniques.
5. **Analyst Workflow Completeness Indicators:** Annotation coverage %, ATT&CK association coverage %, and Temporal precision coverage % progress bars without generating speculative confidence scores.
6. **Prioritized High-Signal Findings Queue:** Ranked finding cards displaying priority tier badges (`CRITICAL`, `HIGH`, `MEDIUM`), forensic execution indicators, attached technique badges, and pending recommendation badges. Clicking any item invokes `onSelectFinding` and `onFocusInspector`, binding directly to the unified Analyst Inspector drawer.
7. **Cross-Artifact Correlations:** Interactive correlation chips (LNK target matching Prefetch execution, NetBIOS `MachineID`, `VolumeSerialNumber`) that highlight participating files and allow one-click finding inspection in the Analyst Inspector without implying speculative causation.

---

## 28. Information Architecture & Analyst Completeness Model

### Design Seam & Principles
- **No Speculative Causation:** Cross-artifact relationships and high-signal queues present empirical evidence provenance and explicit match reasons rather than black-box AI scores.
- **Workflow Completeness vs. Fake Confidence:** Metric progress bars focus strictly on actionable analyst workflow parameters (Annotation %, ATT&CK Coverage %, Temporal Precision %) to guide investigation completeness.
- **Unified Inspector Synchronization:** Selecting any finding in the Statistics view (whether from high-signal queue or cross-artifact chips) directly synchronizes `selectedFindingId` and triggers `onFocusInspector`, maintaining a single unified inspector state across all 4 workbench views.

---

## 29. Report Domain Model & Configuration System Architecture

### Report Domain Model (`reportService.ts`)
The report domain model establishes strong TypeScript contracts for report types, case metadata, section inclusion flags, and analytical data options:

```typescript
export type ReportType =
  | 'OVERALL_INVESTIGATION'
  | 'INVESTIGATION_SUMMARY'
  | 'FORENSIC_FINDINGS'
  | 'ATTACK_ANALYSIS'
  | 'TIMELINE_ACTIVITY';

export interface ReportConfig {
  id: string;
  reportType: ReportType;
  title: string;
  format: 'MARKDOWN' | 'HTML_PRINT' | 'JSON';
  scope: 'ALL_WORKSPACE' | 'SELECTED_FILES_ONLY';
  caseMetadata: CaseMetadata;
  sections: Record<ReportSectionId, boolean>;
  options: ReportConfigOptions;
}
```

### Supported Report Types & Default Section Profiles
1. **`OVERALL_INVESTIGATION`:** Comprehensive end-to-end report containing all 11 sections.
2. **`INVESTIGATION_SUMMARY`:** Compact executive summary containing executive summary, evidence inventory, key statistics, temporal scope, ATT&CK overview, analyst observations, and workflow completeness.
3. **`FORENSIC_FINDINGS`:** Technical evidence report containing inventory, itemized findings with byte offsets, cross-artifact correlations, and analyst notes.
4. **`ATTACK_ANALYSIS`:** Threat-centric report containing executive summary, ATT&CK technique & tactic matrix, detailed findings, pending recommendations, and workflow coverage.
5. **`TIMELINE_ACTIVITY`:** Chronological activity report containing executive summary, temporal scope, activity density peaks, detailed findings, and cross-artifact correlations.

### Configuration Workflow (`ReportConfigModal.tsx`)
- **Interactive Multi-Tab Workflow:** Allows analysts to select report type, enter case metadata (case number, investigator name, team name, caveats), toggle individual sections, and configure analytical filtering options (analyst notes, ATT&CK tags, recommendations, undated evidence).
- **Validation & Sanitization:** Pure function `validateReportConfig()` enforces non-empty title and at least one active section, falling back deterministically to safe defaults if invalid.
- **Full Serialization:** `serializeReportConfig()` and `deserializeReportConfig()` allow saving and restoring report configurations cleanly.

---

## 30. Deterministic Report Generator Engine & Structured Document Model

### Pure Derivation Engine (`reportGenerator.ts`)
The report generator engine functions as a pure, React-independent function:
```typescript
function generateReportDocument(
  analysis: WorkspaceAnalysisResult,
  config: ReportConfig,
  artifacts?: ParserResultInput[],
  analystMetadata?: Record<string, AnalystFindingMetadata>
): ReportDocument
```

### Intermediate Document Representation (`ReportDocument` & `ReportBlock`)
To avoid fragile, immediate string concatenation, `generateReportDocument` constructs an intermediate, typed document object containing `ReportSectionDocument` items composed of strongly typed `ReportBlock` nodes:
- `HEADING`: Document or section headers (levels 1–4).
- `PARAGRAPH`: Text blocks tagged with explicit `AttributionType` (`PARSER_FACT`, `ANALYST_INTERPRETATION`, `ATTACK_REFERENCE`, `RECOMMENDATION`, `GENERATED_SUMMARY`).
- `CALLOUT`: Informational, warning, or caveat boxes.
- `METRICS_GRID`: Multi-column key metric value summaries.
- `EVIDENCE_TABLE`: Tabular data rows with explicit column headers and captions.
- `FINDING_RECORD`: Detailed finding cards preserving full provenance (file hash, source file, artifact type, field, raw value, byte offset, confidence, significance, analyst notes, attached ATT&CK tags).
- `TECHNIQUE_RECORD`: MITRE technique items distinguishing `MANUAL`, `ACCEPTED_RECOMMENDATION`, and `PENDING_RECOMMENDATION` associations.
- `CORRELATION_RECORD`: Cross-artifact correlation items detailing participating files and matching evidence details.

### Strict Forensic Principles Enforced
1. **Provenance Preservation:** Every finding record retains explicit file hash, file name, artifact type, field, and byte offset provenance.
2. **Attribution Integrity:** Parser facts, analyst notes, ATT&CK reference data, candidate recommendations, and auto-generated descriptive prose are explicitly tagged and never merged or misrepresented.
3. **Temporal Honesty:** Undated findings are never assigned fake timestamps; dated and undated findings remain strictly separated.
4. **ATT&CK Honesty:** Manually attached techniques and accepted recommendations are clearly distinguished from pending candidate recommendations.
5. **Determinism:** Identical input evidence and metadata produce 100% identical document structures without input mutation.

---

## 31. Interactive Report Previewer & Rendering Canvas Architecture

### Component Seam (`ReportPreviewModal.tsx`)
`ReportPreviewModal.tsx` serves as the interactive rendering canvas for `ReportDocument` instances:
- **Consistent DFIR Visual Identity:** Uses EvidenceFlow's signature green (`emerald-500` / `emerald-400`) accent theme for primary controls, title banners, active section navigation, and finding card hover highlights.
- **Section Navigation Index:** Sticky/scrollable left sidebar listing all rendered sections in the report for one-click smooth scrolling to target sections.
- **Attribution Badging:** Paragraph blocks display subtle attribution badges (`PARSER FACT`, `ANALYST NOTE`, `ATT&CK REF`, `RECOMMENDATION`, `DERIVED SUMMARY`) maintaining explicit provenance transparency.
- **Analyst Inspector Binding:** Clicking any `FINDING_RECORD` card or cross-artifact evidence chip directly triggers `onSelectFinding` and `onFocusInspector`, maintaining complete synchronization with the Analyst Inspector drawer.
- **Configuration Feedback Loop:** Toolbar includes an "Edit Config" button that smoothly transitions back to `ReportConfigModal` with `initialConfig` preserved.

---

## 32. Report Provenance Hardening & Multi-Format Export Architecture

### Provenance Metadata Preservation (`ReportProvenanceMetadata`)
To make generated reports independently reproducible and forensically self-contained, `ReportDocument` records complete provenance:
- **Generation Timestamp:** `generatedAtIso` in UTC ISO format.
- **Source File Array:** `sourceFiles` list containing `fileName`, `fileHash` (SHA-256), `artifactType`, `status`, `fileSize`, and `findingsCount`.
- **System Identity:** `toolName` (`"EvidenceFlow Digital Forensic Workbench"`) and `mitreDatabaseVersion` (`"v14.1"`).
- **Scope & Temporal Metrics:** `scope` (`'ALL_WORKSPACE'` | `'SELECTED_FILES_ONLY'`), `totalDatedFindings`, `totalUndatedFindings`, and `totalByteSize`.

### Single Source of Truth Export Architecture (`reportExporter.ts`)
Multi-format report exporters consume `ReportDocument` as the single canonical source of truth—never independently re-deriving metrics:
```
Workspace evidence
  → analysisService
  → ReportConfig
  → reportGenerator
  → ReportDocument (Single Source of Truth)
      ├── Markdown Exporter (`exportReportToMarkdown`) → .md file
      ├── HTML Exporter (`exportReportToHtml`) → standalone .html file (XSS-escaped)
      ├── JSON Exporter (`exportReportToJson`) → .json payload
      └── Print / PDF Renderer → browser-native window.print()
```

### Format Specifications
1. **Markdown (`.md`):** GFM-compliant markdown file containing document title, case metadata table, evidence source provenance table, itemized finding cards with byte offset markers, and footer provenance notice.
2. **HTML (`.html`):** Standalone, offline-ready HTML5 document with dark/light high-contrast styling, `@media print` rules, HTML entity escaping (`escapeHtml`), and table formatting.
3. **JSON (`.json`):** Formatted JSON payload containing the complete `ReportDocument` block node tree.
4. **Print / PDF:** Browser-native print trigger with `@media print` rules hiding modal UI chrome and optimizing report layout for physical printing or PDF saving.

---

## 33. UX & Analyst-Quality Refinement Architecture

### Information Overload & Noise Reduction
1. **Decision-Oriented Executive Summaries:** `generateExecutiveSummarySection` includes a dedicated "Analyst Assessment & Recommended Next Steps" callout block summarizing critical findings, confidence ratings, pending ATT&CK recommendations, and unresolved investigative questions.
2. **Report Type Differentiation & Finding Tailoring:**
   - `INVESTIGATION_SUMMARY`: Executive briefing displaying top 5 high-signal findings with no raw table dumps.
   - `FORENSIC_FINDINGS`: Technical inventory displaying top 20 high-signal findings with clear truncation notices for remaining findings.
   - `ATTACK_ANALYSIS`: Threat-centric mapping highlighting technique association types (`MANUAL`, `ACCEPTED`, `PENDING`).
   - `TIMELINE_ACTIVITY`: Chronological event sequencing with peak activity concentration windows.
3. **Print Layout Perfection:** `@media print` CSS rules in `reportExporter.ts` enforce `page-break-inside: avoid` on finding cards, sections, and tables, ensuring clean, publication-ready printouts on white paper backgrounds.
4. **Visual Hierarchy & Clutter Reduction:** Removed generic prose ("workspace contains X...", "this section describes Y..."), streamlined report configuration modal tabs, and anchored primary controls in EvidenceFlow's green (`emerald-500` / `emerald-400`) terminal design system.

---

## 34. Final Milestone Validation & System Architecture Verification

### End-to-End System Integration Verified
The Statistics & Forensic Reporting milestone is fully integrated across all EvidenceFlow subsystems:
1. **View Switcher & Shortcuts:** Raw (`1`), Timeline (`2`), Activity Density (`3`), Statistics (`4`), and Steganography (`5`).
2. **Pure Derivation Layer:** `analysisService.ts` derives complete workspace analysis deterministically over evidence artifacts and analyst metadata without input mutation.
3. **Forensic Statistics Workbench:** `StatisticsView.tsx` displays executive cards, parser health breakdown, temporal precision, ATT&CK coverage, high-signal queue, analyst completeness indicators, and interactive cross-artifact correlations.
4. **Configuration & Generation Engine:** `reportService.ts` & `ReportConfigModal.tsx` allow configuring report profiles, while `reportGenerator.ts` produces typed `ReportDocument` block node trees.
5. **Interactive Previewer & Multi-Format Exporter:** `ReportPreviewModal.tsx` renders structured report blocks with Inspector bindings, and `reportExporter.ts` exports Markdown (`.md`), HTML (`.html`), JSON (`.json`), and publication-grade Print/PDF layouts.

### Complete Test & Verification Coverage
- **Derived Statistics Tests (`test:analysis`):** 30/30 passed.
- **Statistics Workbench View Tests (`test:stats`):** 22/22 passed.
- **Report Domain Model & Config Tests (`test:report-config`):** 25/25 passed.
- **Report Generator Engine Tests (`test:report-generator`):** 34/34 passed.
- **Report Preview Canvas Tests (`test:report-previewer`):** 14/14 passed.
- **Report Multi-Format Exporter Tests (`test:report-exporter`):** 19/19 passed.
- **LNK & Prefetch Parser Tests:** All 10 passed.
- **MITRE ATT&CK Recommendation Engine Tests (`test:mitre`):** 8/8 passed.
- **Static Code Analysis (`oxlint`):** 0 errors.
- **Production Build (`tsc -b && vite build`):** Clean build succeeded.

---

## 35. Report UI Information Architecture Redesign Architecture

### Structural Redesign Highlights
1. **Report Configuration Workflow (`ReportConfigModal.tsx`):**
   - Streamlined into a 3-step progressive workflow (`1. Report Purpose` → `2. Case Context` → `3. Sections & Filtering`).
   - Removed redundant text wrappers, decorative borders, and verbose descriptions.
2. **Report Canvas & Document Flow (`ReportPreviewModal.tsx`):**
   - Paragraph blocks render as clean document text with minimalist inline tags (`[SUMMARY]`, `[FACT]`, `[NOTE]`, `[ATT&CK]`, `[REC]`), replacing heavy bordered card containers.
   - Detailed finding records feature progressive disclosure: clicking a finding row expands detailed byte offsets, hashes, and analyst notes, while offering direct "Inspect in Workbench" synchronization.
3. **Publication-Grade Print Output (`reportExporter.ts`):**
   - `@media print` CSS rules enforce 15mm margins, high-contrast 11pt typography on white paper backgrounds, `page-break-after: avoid` on headings, and `page-break-inside: avoid` on sections and finding rows.

---

---

## 37. Phase 1 Persistent Investigation Layer Architecture

### Architectural Overview
Phase 1 introduces an investigation/case management layer above the existing EvidenceFlow workbench while leaving working forensic parsers, Raw/Timeline/Density/Stats views, Analyst Inspector, MITRE ATT&CK associations, and report generation systems fully intact.

### Component & Data Hierarchy
```
HOME SCREEN (No active case selected)
  ├── New Case Modal (creates persistent IndexedDB Case -> Workspace)
  ├── Temporary Investigation Action (opens in-memory Workbench)
  └── Recent Cases List (lists local IndexedDB cases with quick resume & delete)
        ↓
CASE WORKSPACE (Active case or temporary investigation open)
  ├── Case Navigation Header (Home button, Case badge, View switcher, Save as Case action)
  ├── Collapsible Case Context Panel (Left sidebar: Case metadata, metrics, evidence list, settings)
  └── Existing Workbench
        ├── Top/Bottom Evidence Queue (Active evidence selection for analysis)
        ├── Multi-View Workspace (Raw, Timeline, Activity Density, Statistics, Steganography)
        ├── Analyst Inspector & Notes Drawer (Notes & MITRE ATT&CK tagging)
        └── Report Generation System (Config, Preview, Multi-format Exporter)
```

### Case Domain Model (`EFCase`)
- **Versioned Domain Schema (`schemaVersion: 1`)**: Standardized serializable model used by in-memory state, IndexedDB storage, and future `.evow` file bundles.
- **Model Structure**:
  - `metadata`: `id`, `name`, `status` ('active' | 'archived' | 'completed' | 'draft'), `createdAt`, `updatedAt`, `investigator`, `description`, `tags`.
  - `evidence`: File metadata inventory (`id`, `fileName`, `fileSize`, `fileType`, `fileHash`, `addedAt`, `isSteg`).
  - `findingsData`: Parsed forensic artifacts (`artifacts`, `stegArtifacts`, `selectedHashes`, `selectedStegHash`).
  - `analystNotes`: Notes, stars, and attached ATT&CK technique IDs per finding (`Record<string, AnalystFindingMetadata>`).
  - `mitreAssociations`: Attached & recommended MITRE ATT&CK technique mappings.
  - `reportConfig`: Optional saved report configuration.
  - `isTemporary`: Flag distinguishing in-memory temporary investigations from persistent cases.

### Browser-Native Local Persistence Layer (`caseRepository.ts` & `caseService.ts`)
- **IndexedDB Database (`EvidenceFlowCasesDB`, store `cases`)**:
  - `createCase(params)`: Initializes a new persistent case in IndexedDB.
  - `saveCase(efCase)`: Saves/updates serializable case data in IndexedDB.
  - `loadCase(id)`: Retrieves serializable case data by ID.
  - `listRecentCases()`: Retrieves sorted recent case headers (sorted by `updatedAt` desc).
  - `deleteCase(id)`: Removes case record from IndexedDB.
- **Temporary Investigation Handling**:
  - Operates exclusively in memory.
  - Features explicit "Save as Case" workflow which converts in-memory state into a persistent IndexedDB Case without losing evidence, findings, analyst notes, or ATT&CK associations.

---

## 38. Active LSB Steganography Payload Extraction & DFIR Steg Visualizer Architecture

### Architectural Seam & Purpose
The Steganography Engine (`src/parsers/steg/`) provides comprehensive image forensic analysis, including metadata/EXIF extraction, LSB statistical detection, and active payload extraction.

### Multi-Probe Active Payload Extraction Engine (`decodeLSBPayload.js`)
1. **Parallel Extraction Scheme Probing**:
   - **RGB Interleaved**: Default 1 bit per RGB channel LSB in scan order (`steganography.js` algorithm).
   - **Single-Channel (R / G / B / A)**: Probes red-only, green-only, blue-only, or alpha-only LSB streams for targeted channel hiding.
   - **Wideband 4-bit per Pixel**: Probes R+G+B+A LSBs simultaneously for high-density payloads.
2. **Heuristic Text & Magic Byte Scoring (`scoreMeaningfulness`)**:
   - Calculates printable ASCII ratios (codes 32–126 and control characters `\n`, `\r`, `\t`).
   - Scans byte stream headers for known archive and binary signatures:
     - ZIP Archive: `0x50 0x4B` (`PK`)
     - PDF Document: `0x25 0x50` (`%P`)
     - PNG Image: `0x89 0x50`
     - ELF Binary: `0x7F 0x45`
   - Assigns confidence scores from `0.0` (random noise) to `0.95` (matched file magic header / high printable ratio).
3. **Execution Safety Caps**:
   - `MAX_PROBE_PIXELS = 500000`: Caps maximum probed pixel count to prevent main thread blocking on gigapixel images.
   - `MIN_READABLE_LENGTH = 6`: Discards false positive noise sequences under 6 bytes.

### Steg Visualizer UI Architecture (`StegVisualizer.tsx`)
- **50/50 Equal Top Grid**:
  - **Left Viewport**: High-resolution image canvas with zoom controls, pan navigation, and dark pitch-black background (`bg-bg-base`).
  - **Right Payload Terminal**: Interactive terminal displaying decoded ASCII string payloads and raw Hex dumps with quick copy actions and method badges.
- **Bottom Full-Width Analytics Section**:
  - **Statistical Metrics Card**: Real-time display of Chi-Square $\chi^2$ p-value, Shannon Entropy $H(X)$, Sequential Bit Ratio, and EOF Appended Data status.
  - **$32 \times 32$ Block Heatmap Canvas**: Interactive visual canvas displaying spatial distribution of LSB entropy/Chi-square anomalies overlaying image coordinates.
- **Visual Design System Alignment**:
  - Anchored in EvidenceFlow's dark terminal theme with emerald accent borders (`emerald-500`), high-likelihood alert banners (`amber-500` / `red-500`), and dark mode harmony.

---

## 39. Workbench Utilities — In-Browser Hex Viewer, Directory Batch Ingestion & Hero Analytics

### In-Browser Raw Binary Hex Viewer (`HexViewerModal.tsx`)
- **Byte-Level Inspection Canvas**:
  - Renders 16-byte aligned binary hex inspection modal with offset address column (`00000000`), hex byte representation (`4C 00 00 00 ...`), and ASCII decoding column.
  - Supports direct offset jumping, byte selection, and text/hex string search.

### Recursive Directory Batch Ingestion (`DirectoryScanModal.tsx`)
- **Folder Ingestion & Web Worker Dispatching**:
  - Accepts full folder tree drag-and-drop via HTML5 Webkit File System API.
  - Filters supported forensic extensions (`.lnk`, `.pf`, `.dat`, `.evtx`, `.png`, `.jpg`, `.bmp`, `.gif`).
  - Dispatches parallel Web Worker parsing tasks, showing aggregate progress bars and file inventory summaries.

### Hero Analytics Section & Graph Primitives (`StatisticsPrimitives.tsx` & `StatisticsView.tsx`)
- **Dynamic Hero View Layout**:
  - **`TemporalDensityGraph`**: Top full-width timeline graph rendering event frequency distribution over time.
  - **`ArtifactDistributionGraph`**: Visual breakdown of parsed artifact categories (LNK, Prefetch, Registry, EVTX, Steg).
  - **`CompletenessGaugeCard`**: Analyst workflow progress indicators tracking note coverage, ATT&CK tagging ratio, and temporal precision.
  - **Viewport Fold Optimization**: Height styling (`min-h-[calc(100vh-8.5rem)]`) positions hero graphs cleanly in the viewport fold, placing collapsible attention queues and correlation cards immediately below.

---

## 40. Comprehensive Architecture & System Feature Summary Matrix

| Subsystem / Layer | Primary Modules / Components | Core Architectural Role | Test Suite & Assertions |
|---|---|---|---|
| **Case & Persistence** | `EFCase`, `caseRepository.ts`, `HomeScreen.tsx`, `CaseContextPanel.tsx` | Browser-local IndexedDB storage, case metadata, recent cases, temporary investigations. | `test-case-domain.mjs` (5/5 passed) |
| **Worker Parser Pipeline** | `worker.js`, `dispatcher.js`, `parseLNK`, `parsePrefetch`, `parseRegistry`, `parseEVTX` | Web Worker offloaded binary parsing, magic byte detection, SHA-256 computation. | `test-lnk.mjs`, `test-prefetch.mjs` (Passed) |
| **Steganography Engine** | `parseSteg.js`, `extractMetadata.js`, `analyzeLSB.js`, `decodeLSBPayload.js`, `StegVisualizer.tsx` | EXIF/GPS parser, $\chi^2$ / Entropy statistical tests, multi-probe LSB payload extractor, 50/50 visualizer UI. | Embedded in `parseSteg` & Vite build |
| **Analysis Derivation** | `analysisService.ts` | Pure derivation engine calculating inventory, temporal coverage, ATT&CK tactics, queues, cross-artifact correlations. | `test-analysis-service.mjs` (30/30 passed) |
| **Statistics Workbench** | `StatisticsView.tsx`, `StatisticsPrimitives.tsx` | Executive forensic dashboard, hero density/distribution graphs, high-signal queue, correlation chips. | `test-statistics-view.mjs` (22/22 passed) |
| **ATT&CK Engine** | `mitreService.ts`, `mitreRecommendationEngine.ts`, `MitrePickerModal.tsx` | Preprocessed local STIX STIX database, deterministic technique recommendations, manual tagging. | `test-mitre-recommendations.mjs` (8/8 passed) |
| **Reporting Framework** | `reportService.ts`, `reportGenerator.ts`, `ReportConfigModal.tsx`, `ReportPreviewModal.tsx`, `reportExporter.ts` | Structured `ReportDocument` intermediate block tree generator and Markdown, HTML, JSON, PDF exporter. | `test-report-config.mjs` (25/25), `test-report-generator.mjs` (34/34), `test-report-previewer.mjs` (14/14), `test-report-exporter.mjs` (21/21) |
| **Forensic Utilities** | `HexViewerModal.tsx`, `DirectoryScanModal.tsx`, `AdvancedFilterDropdown.tsx` | Byte-level raw hex inspection, folder batch Web Worker ingestion, multi-criteria filtering. | Clean production build (`tsc -b && vite build`) |
