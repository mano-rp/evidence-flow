import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Activity,
  Loader2,
  Clock,
  Moon,
  Sun,
  Upload,
  FolderUp,
  ChevronUp,
  ChevronDown,
  BookOpen,
  Tag,
  Trash2,
  Plus,
  Download,
  X,
  Check,
  Table,
  Braces,
  Copy,
  ShieldAlert,
  Keyboard,
  Info,
  RotateCw,
  Binary,
  Eye,
  BarChart3,
  Image as ImageIcon,
  Home,
  Save,
} from 'lucide-react';
import { useArtifactParser } from './hooks/useArtifactParser';
import { useAnalystMetadata } from './hooks/useAnalystMetadata';
import { useCaseContext } from './hooks/useCaseContext';
import { HomeScreen } from './components/HomeScreen';
import { CaseContextPanel } from './components/CaseContextPanel';
import { useKeyboardShortcuts, type ShortcutHandlerMap } from './hooks/useKeyboardShortcuts';
import { DropOverlay } from './components/DropOverlay';
import { TableView } from './components/TableView';
import { ResultView } from './components/ResultView';
import { TimelineView } from './components/TimelineView';
import { DensityView } from './components/DensityView';
import { StatisticsView } from './components/StatisticsView';
import { StegVisualizer } from './components/StegVisualizer';
import { TechniqueBadge } from './components/TechniqueBadge';
import { RecommendationBadge } from './components/RecommendationBadge';
import { MitrePickerModal } from './components/MitrePickerModal';
import { DirectoryScanModal } from './components/DirectoryScanModal';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { ReportConfigModal } from './components/ReportConfigModal';
import { ReportPreviewModal } from './components/ReportPreviewModal';
import { type ReportConfig, type ReportType } from './services/reportService';
import { generateReportDocument, type ReportDocument } from './services/reportGenerator';
import { deriveWorkspaceAnalysis } from './services/analysisService';
import { useDebouncedValue } from './hooks/useDebouncedValue';
import { ForensicInfoModal } from './components/ForensicInfoModal';
import { HexViewerModal } from './components/HexViewerModal';
import { getTechniqueById } from './services/mitreService';
import { getRecommendationsForFinding } from './services/mitreRecommendationEngine';
import { getFindingId } from './utils/findingUtils';
import { AdvancedFilterDropdown, type AdvancedFilterState, type FilterMode } from './components/AdvancedFilterDropdown';

const INITIAL_FILTER_STATE: AdvancedFilterState = {
  recommendedMitre: false,
  attachedMitre: false,
  hasTimestamp: false,
  hasNotes: false,
  starredOnly: false,
};

const findingSearchTextCache = new WeakMap<object, string>();

function getFindingSearchText(finding: any): string {
  if (!finding || typeof finding !== 'object') return '';
  let cached = findingSearchTextCache.get(finding);
  if (cached !== undefined) return cached;

  const timestampStr = finding.timestamp ? (typeof finding.timestamp === 'number' ? new Date(finding.timestamp).toISOString() : String(finding.timestamp)) : '';
  const filenameStr = finding.fileName || '';
  const fieldStr = finding.field || '';
  const valueStr = finding.value !== undefined && finding.value !== null ? (typeof finding.value === 'object' ? JSON.stringify(finding.value) : String(finding.value)) : '';
  const significanceStr = finding.significance || '';
  const confidenceStr = finding.confidence || '';
  const offsetLenStr = `${finding.offset} ${finding.length}`;

  cached = `${timestampStr} ${filenameStr} ${fieldStr} ${valueStr} ${significanceStr} ${confidenceStr} ${offsetLenStr}`.toLowerCase();
  findingSearchTextCache.set(finding, cached);
  return cached;
}

export default function App() {
  const onImageDetected = useCallback(() => {
    setActiveView('steganography');
  }, []);

  const {
    isDragging,
    isParsing,
    artifacts,
    selectedHashes,
    stegArtifacts,
    selectedStegHash,
    setSelectedStegHash,
    removeStegArtifact,
    clearStegArtifacts,
    processFile,
    error,
    copied,
    fileInputRef,
    directoryInputRef,
    isDirModalOpen,
    pendingDirName,
    handleDragEnter,
    handleDragLeave,
    handleDragOver,
    handleDrop,
    handleFileChange,
    handleDirectoryInputChange,
    triggerFileSelect,
    triggerDirectorySelect,
    closeDirModal,
    handleScanTopLevel,
    handleScanRecursive,
    handleCopy,
    handleReset: resetArtifacts,
    toggleArtifactSelect,
    toggleSelectFilteredArtifacts,
    removeArtifact,
    handleReparse,
    handleReparseAll,
    restoreWorkspace,
  } = useArtifactParser(onImageDetected);

  // Analyst Metadata (Notes & MITRE ATT&CK Associations)
  const {
    metadata: analystMetadata,
    getMetadata,
    updateNote,
    toggleStar,
    attachTechnique,
    detachTechnique,
    resetAllMetadata,
    restoreMetadata,
  } = useAnalystMetadata();

  // Case context lifecycle & storage
  const {
    currentCase,
    recentCases,
    isLoadingCases,
    startNewCase,
    startTemporaryInvestigation,
    loadCase,
    closeCase,
    saveTemporaryAsCase,
    deleteCase,
    updateMetadata: updateCaseMetadata,
    syncWorkbenchState,
  } = useCaseContext();

  const [isCasePanelCollapsed, setIsCasePanelCollapsed] = useState(false);
  const activeCaseIdRef = useRef<string | null>(null);

  // Synchronize case data when active case changes (e.g. opened or created)
  useEffect(() => {
    if (!currentCase) {
      activeCaseIdRef.current = null;
      resetArtifacts();
      resetAllMetadata();
      return;
    }

    if (activeCaseIdRef.current !== currentCase.metadata.id) {
      activeCaseIdRef.current = currentCase.metadata.id;
      if (currentCase.findingsData) {
        restoreWorkspace(
          currentCase.findingsData.artifacts || [],
          currentCase.findingsData.selectedHashes || [],
          currentCase.findingsData.stegArtifacts || [],
          currentCase.findingsData.selectedStegHash || null
        );
      }
      if (currentCase.analystNotes) {
        restoreMetadata(currentCase.analystNotes);
      }
    }
  }, [currentCase, restoreWorkspace, restoreMetadata, resetArtifacts, resetAllMetadata]);

  // Synchronize changes from workbench (artifacts, analystNotes) back to case state
  useEffect(() => {
    if (currentCase) {
      syncWorkbenchState(
        artifacts,
        stegArtifacts,
        selectedHashes,
        selectedStegHash,
        analystMetadata
      );
    }
  }, [artifacts, stegArtifacts, selectedHashes, selectedStegHash, analystMetadata, currentCase, syncWorkbenchState]);

  const [activeView, setActiveView] = useState<'raw' | 'timeline' | 'density' | 'stats' | 'steganography'>('raw');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  // Synchronize document light-theme class
  useEffect(() => {
    if (theme === 'light') {
      document.documentElement.classList.add('light-theme');
    } else {
      document.documentElement.classList.remove('light-theme');
    }
  }, [theme]);
  const [isQueueExpanded, setIsQueueExpanded] = useState(true);
  const [isNotesExpanded, setIsNotesExpanded] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [isReportConfigOpen, setIsReportConfigOpen] = useState(false);
  const [isReportPreviewOpen, setIsReportPreviewOpen] = useState(false);
  const [reportConfigType, setReportConfigType] = useState<ReportType>('OVERALL_INVESTIGATION');
  const [activeReportConfig, setActiveReportConfig] = useState<ReportConfig | null>(null);
  const [activeReportDocument, setActiveReportDocument] = useState<ReportDocument | null>(null);

  // Global Ctrl+V Paste Event Handler (works for both images and forensic files in any view)
  useEffect(() => {
    const handlePaste = async (e: ClipboardEvent) => {
      const activeEl = document.activeElement as HTMLElement;
      if (activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable)) {
        return;
      }

      if (!e.clipboardData) return;

      const items = Array.from(e.clipboardData.items);
      const filesToProcess: File[] = [];

      for (const item of items) {
        if (item.kind === 'file') {
          const file = item.getAsFile();
          if (file) {
            filesToProcess.push(file);
          }
        }
      }

      if (filesToProcess.length > 0) {
        e.preventDefault();
        await Promise.all(filesToProcess.map(f => processFile(f)));
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [processFile]);

  // Steg-specific file input ref (filtered to image types)
  const stegInputRef = useRef<HTMLInputElement>(null);
  const triggerStegSelect = () => {
    stegInputRef.current?.click();
  };

  // Finding notes & selection states
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [activeFinding, setActiveFinding] = useState<any>(null);

  // MITRE ATT&CK Search/Picker Modal state
  const [isMitrePickerOpen, setIsMitrePickerOpen] = useState(false);
  const [mitrePickerFindingId, setMitrePickerFindingId] = useState<string | null>(null);
  const [mitrePickerFindingField, setMitrePickerFindingField] = useState<string>('');

  // View state within Raw Parsed view
  const [rawViewMode, setRawViewMode] = useState<'grid' | 'json'>('grid');

  // Keyboard shortcuts help modal state
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);

  // Filter input ref for keyboard focus shortcut
  const filterInputRef = useRef<HTMLInputElement>(null);

  // Export menu ref for click outside detection
  const exportMenuRef = useRef<HTMLDivElement>(null);

  // Forensic Info Modal state
  const [isInfoOpen, setIsInfoOpen] = useState(false);
  const [infoArtifact, setInfoArtifact] = useState<any>(null);

  // Hex Viewer Modal state
  const [isHexOpen, setIsHexOpen] = useState(false);
  const [hexArtifact, setHexArtifact] = useState<any>(null);

  const handleOpenInfo = useCallback((art: any) => {
    setInfoArtifact(art);
    setIsInfoOpen(true);
  }, []);

  const handleOpenHex = useCallback((art: any) => {
    setHexArtifact(art);
    setIsHexOpen(true);
  }, []);

  // Sync document class with theme
  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'light') {
      root.classList.add('light-theme');
    } else {
      root.classList.remove('light-theme');
    }
  }, [theme]);

  // Click outside listener for export menu
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(event.target as Node)) {
        setShowExportMenu(false);
      }
    };
    if (showExportMenu) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showExportMenu]);

  // Reset workspace
  const handleReset = useCallback(() => {
    resetArtifacts();
    resetAllMetadata();
    setSelectedFindingId(null);
    setActiveFinding(null);
    setIsNotesExpanded(false);
  }, [resetArtifacts, resetAllMetadata]);

  // Aggregate selected artifacts and combined findings
  const selectedArtifacts = useMemo(() => artifacts.filter(a => selectedHashes.has(a.fileHash)), [artifacts, selectedHashes]);

  const combinedFindings = useMemo(() => selectedArtifacts.flatMap(art =>
    (art.findings || []).map((f: any) => ({
      ...f,
      fileHash: art.fileHash,
      fileName: art.fileName
    }))
  ), [selectedArtifacts]);

  const [filterText, setFilterText] = useState('');
  const debouncedFilterText = useDebouncedValue(filterText, 150);
  const [advancedFilters, setAdvancedFilters] = useState<AdvancedFilterState>(INITIAL_FILTER_STATE);
  const [filterMode, setFilterMode] = useState<FilterMode>('union');

  const [queueFilterText, setQueueFilterText] = useState('');

  const filteredQueueArtifacts = useMemo(() => {
    if (!queueFilterText.trim()) return artifacts;
    const q = queueFilterText.toLowerCase().trim();
    return artifacts.filter(art => (art.fileName || '').toLowerCase().includes(q));
  }, [artifacts, queueFilterText]);

  const filteredFindings = useMemo(() => combinedFindings.filter((finding) => {
    const rowKey = getFindingId(finding);
    const meta = analystMetadata[rowKey];
    const attachedTechs = meta?.mitreTechniques || [];

    const activeFilterCount = Object.values(advancedFilters).filter(Boolean).length;

    // Advanced Filters evaluation:
    if (activeFilterCount > 0) {
      const activeMatches: boolean[] = [];

      if (advancedFilters.recommendedMitre) {
        const recs = getRecommendationsForFinding(finding, rowKey, attachedTechs);
        activeMatches.push(recs.length > 0);
      }

      if (advancedFilters.attachedMitre) {
        activeMatches.push(attachedTechs.length > 0);
      }

      if (advancedFilters.hasTimestamp) {
        const ts = finding.timestamp;
        activeMatches.push(ts !== null && ts !== undefined && ts !== '' && ts !== '-');
      }

      if (advancedFilters.hasNotes) {
        activeMatches.push(Boolean(meta?.noteText && meta.noteText.trim().length > 0));
      }

      if (advancedFilters.starredOnly) {
        activeMatches.push(Boolean(meta?.starred));
      }

      if (filterMode === 'union') {
        if (!activeMatches.some(Boolean)) return false;
      } else {
        if (!activeMatches.every(Boolean)) return false;
      }
    }

    if (!debouncedFilterText) return true;
    const query = debouncedFilterText.toLowerCase().trim();

    // Check cached search text representation
    const searchText = getFindingSearchText(finding);
    if (searchText.includes(query)) return true;

    // MITRE ATT&CK Attached Tag Filtering
    if (meta && meta.mitreTechniques && meta.mitreTechniques.length > 0) {
      for (let i = 0; i < meta.mitreTechniques.length; i++) {
        const techId = meta.mitreTechniques[i];
        if (techId.toLowerCase().includes(query)) {
          return true;
        }
        const tech = getTechniqueById(techId);
        if (tech) {
          if (
            tech.name.toLowerCase().includes(query) ||
            tech.fullName.toLowerCase().includes(query) ||
            tech.tacticNames.some(t => t.toLowerCase().includes(query))
          ) {
            return true;
          }
        }
      }
    }

    return false;
  }), [combinedFindings, debouncedFilterText, advancedFilters, filterMode, analystMetadata]);

  const currentViewFilteredFindings = filteredFindings;

  const handleSelectFinding = useCallback((id: string, finding: any) => {
    setSelectedFindingId(id);
    setActiveFinding(finding);
  }, []);

  const handleFocusInspector = useCallback((id: string, finding: any) => {
    setSelectedFindingId(id);
    setActiveFinding(finding);
    setIsNotesExpanded(true);
  }, []);

  const selectedFindingIdRef = useRef(selectedFindingId);
  selectedFindingIdRef.current = selectedFindingId;
  const activeFindingRef = useRef(activeFinding);
  activeFindingRef.current = activeFinding;

  const handleOpenMitrePicker = useCallback((id?: string, finding?: any) => {
    const targetId = id || selectedFindingIdRef.current;
    const targetFinding = finding || activeFindingRef.current;
    if (targetId) {
      setMitrePickerFindingId(targetId);
      setMitrePickerFindingField(targetFinding?.field || '');
      setIsMitrePickerOpen(true);
    }
  }, []);

  const handleAttachTechniqueInModal = useCallback((techId: string) => {
    if (mitrePickerFindingId) {
      attachTechnique(mitrePickerFindingId, techId);
    }
  }, [mitrePickerFindingId, attachTechnique]);

  const handleDetachTechniqueInModal = useCallback((techId: string) => {
    if (mitrePickerFindingId) {
      detachTechnique(mitrePickerFindingId, techId);
    }
  }, [mitrePickerFindingId, detachTechnique]);

  // Helper for JSON download
  const downloadJSON = useCallback((artifactsList: any[], filename: string) => {
    const enrichedArtifacts = artifactsList.map(art => {
      const enrichedFindings = art.findings.map((f: any) => {
        const rowKey = getFindingId({
          fileHash: art.fileHash,
          artifactType: art.artifactType,
          field: f.field,
          offset: f.offset
        });
        const meta = analystMetadata[rowKey];
        if (meta) {
          return {
            ...f,
            analystNote: meta.noteText || '',
            mitreTechniques: meta.mitreTechniques || []
          };
        }
        return f;
      });
      return {
        ...art,
        findings: enrichedFindings
      };
    });

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(enrichedArtifacts, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", filename);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    setShowExportMenu(false);
  }, [analystMetadata]);

  // Helper for flat findings JSON download
  const downloadFindingsJSON = useCallback((findingsList: any[], filename: string) => {
    const enrichedFindings = findingsList.map(f => {
      const rowKey = getFindingId(f);
      const meta = analystMetadata[rowKey];
      if (meta) {
        return {
          ...f,
          analystNote: meta.noteText || '',
          mitreTechniques: meta.mitreTechniques || []
        };
      }
      return f;
    });

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(enrichedFindings, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", filename);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    setShowExportMenu(false);
  }, [analystMetadata]);

  // Helper for CSV download
  const downloadCSV = useCallback((findingsList: any[], filename: string) => {
    const headers = ['Timestamp', 'Source File', 'Artifact Type', 'Field', 'Value', 'MITRE ATT&CK', 'Significance', 'Confidence', 'Offset', 'Length', 'Analyst Note'];
    const csvRows = [
      headers.join(','),
      ...findingsList.map((row) => {
        const rowKey = getFindingId(row);
        const meta = analystMetadata[rowKey] || { noteText: '', mitreTechniques: [] };
        const mitreStr = (meta.mitreTechniques || []).join('; ');
        const noteStr = meta.noteText || '';

        return [
          `"${row.timestamp ? new Date(row.timestamp).toISOString() : ''}"`,
          `"${row.fileName}"`,
          `"${row.artifactType}"`,
          `"${row.field}"`,
          `"${String(row.value).replace(/"/g, '""')}"`,
          `"${mitreStr}"`,
          `"${row.significance.replace(/"/g, '""')}"`,
          `"${row.confidence}"`,
          row.offset,
          row.length,
          `"${noteStr.replace(/"/g, '""')}"`
        ].join(',');
      })
    ];

    const dataStr = "data:text/csv;charset=utf-8," + encodeURIComponent(csvRows.join('\n'));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", filename);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    setShowExportMenu(false);
  }, [analystMetadata]);

  // Advanced export options handler
  const handleExport = useCallback((scope: 'active' | 'all' | 'filtered', format: 'json' | 'csv') => {
    const timestamp = Date.now();
    if (scope === 'active') {
      if (format === 'json') {
        downloadJSON(selectedArtifacts, `evidenceflow_active_export_${timestamp}.json`);
      } else {
        downloadCSV(combinedFindings, `evidenceflow_active_export_${timestamp}.csv`);
      }
    } else if (scope === 'all') {
      if (format === 'json') {
        downloadJSON(artifacts, `evidenceflow_all_export_${timestamp}.json`);
      } else {
        const allFindingsList = artifacts.flatMap(art =>
          art.findings.map((f: any) => ({
            ...f,
            fileHash: art.fileHash,
            fileName: art.fileName
          }))
        );
        downloadCSV(allFindingsList, `evidenceflow_all_export_${timestamp}.csv`);
      }
    } else if (scope === 'filtered') {
      if (format === 'json') {
        downloadFindingsJSON(currentViewFilteredFindings, `evidenceflow_filtered_export_${timestamp}.json`);
      } else {
        downloadCSV(currentViewFilteredFindings, `evidenceflow_filtered_export_${timestamp}.csv`);
      }
    }
  }, [selectedArtifacts, combinedFindings, artifacts, currentViewFilteredFindings, downloadJSON, downloadFindingsJSON, downloadCSV]);

  const modalStateRef = useRef({ isHexOpen, isMitrePickerOpen, isShortcutsOpen, isInfoOpen, hasArtifacts: artifacts.length > 0 });
  modalStateRef.current = { isHexOpen, isMitrePickerOpen, isShortcutsOpen, isInfoOpen, hasArtifacts: artifacts.length > 0 };

  // ── Keyboard Shortcuts ──────────────────────────────────────────────────────
  const shortcutHandlers: ShortcutHandlerMap = useMemo(() => ({
    'view-raw': () => setActiveView('raw'),
    'view-timeline': () => setActiveView('timeline'),
    'view-density': () => setActiveView('density'),
    'view-stats': () => setActiveView('stats'),
    'view-steg': () => setActiveView('steganography'),
    'load-files': () => triggerFileSelect(),
    'load-directory': () => triggerDirectorySelect(),
    'clear-all': () => { if (modalStateRef.current.hasArtifacts) handleReset(); },
    'toggle-queue': () => setIsQueueExpanded(prev => !prev),
    'focus-filter': () => {
      const { isHexOpen: h, isMitrePickerOpen: m, isShortcutsOpen: s, isInfoOpen: i } = modalStateRef.current;
      if (h || m || s || i) return;
      filterInputRef.current?.focus();
    },
    'focus-filter-alt': () => {
      const { isHexOpen: h, isMitrePickerOpen: m, isShortcutsOpen: s, isInfoOpen: i } = modalStateRef.current;
      if (h || m || s || i) return;
      filterInputRef.current?.focus();
    },
    'toggle-notes': () => setIsNotesExpanded(prev => !prev),
    'close-panel': () => {
      const { isMitrePickerOpen: m, isShortcutsOpen: s } = modalStateRef.current;
      if (m) return; // Let MitrePicker handle its own Escape
      if (s) { setIsShortcutsOpen(false); return; }
      setIsNotesExpanded(false);
      setSelectedFindingId(null);
      setActiveFinding(null);
    },
    'export-json': () => handleExport('active', 'json'),
    'export-csv': () => handleExport('active', 'csv'),
    'copy-json': () => handleCopy(),
    'toggle-theme': () => setTheme(prev => prev === 'dark' ? 'light' : 'dark'),
    'show-shortcuts': () => setIsShortcutsOpen(prev => !prev),
  }), [handleReset, triggerFileSelect, triggerDirectorySelect, handleExport, handleCopy]);

  useKeyboardShortcuts(shortcutHandlers);

  const currentFindingMeta = selectedFindingId ? (analystMetadata[selectedFindingId] || { noteText: '', mitreTechniques: [] }) : { noteText: '', mitreTechniques: [] };

  if (!currentCase) {
    return (
      <HomeScreen
        recentCases={recentCases}
        isLoading={isLoadingCases}
        theme={theme}
        onToggleTheme={() => setTheme(prev => prev === 'dark' ? 'light' : 'dark')}
        onStartNewCase={startNewCase}
        onStartTemporaryInvestigation={startTemporaryInvestigation}
        onOpenCase={loadCase}
        onDeleteCase={deleteCase}
      />
    );
  }

  return (
    <div
      className="h-screen w-full flex flex-col font-sans select-none bg-bg-base text-text-primary transition-colors duration-300 overflow-hidden"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* Hidden file input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        multiple
        className="hidden"
      />
      <input
        type="file"
        ref={stegInputRef}
        onChange={handleFileChange}
        className="hidden"
        multiple
        accept="image/png,image/jpeg,image/bmp,image/gif,.png,.jpg,.jpeg,.bmp,.gif"
      />

      {/* 1. TOP NAVBAR / HEADER */}
      <header className="h-13 border-b border-border-subtle bg-bg-surface flex items-center justify-between px-4 shrink-0 z-20 relative">
        {/* Brand & Case Context Header */}
        <div className="flex items-center space-x-3">
          <button
            onClick={closeCase}
            className="p-1.5 rounded-lg bg-bg-panel hover:bg-bg-surface text-text-muted hover:text-text-primary border border-border-subtle transition-colors flex items-center gap-1.5 text-xs font-mono cursor-pointer"
            title="Return to Home Screen"
          >
            <Home className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Home</span>
          </button>

          <div className="w-px h-4 bg-border-subtle"></div>

          <div className="flex items-center space-x-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <Activity className="w-4 h-4 text-emerald-500" />
            </div>
            <h1 className="text-sm font-extrabold font-mono uppercase tracking-wider text-text-primary">
              EvidenceFlow
            </h1>
          </div>

          <div className="hidden lg:flex items-center gap-2 px-2.5 py-1 rounded-lg bg-bg-panel border border-border-subtle text-xs font-mono">
            <span className="text-text-primary font-bold truncate max-w-[150px]" title={currentCase.metadata.name}>
              {currentCase.metadata.name}
            </span>
            {currentCase.isTemporary ? (
              <button
                onClick={() => saveTemporaryAsCase()}
                className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold transition-all shadow-xs cursor-pointer"
                title="Save temporary investigation as persistent Case"
              >
                <Save className="w-3 h-3" />
                Save as Case
              </button>
            ) : (
              <span className="text-[10px] text-emerald-400 border border-emerald-800/60 bg-emerald-950/60 px-1.5 py-0.2 rounded">
                Saved Case
              </span>
            )}
          </div>
        </div>

        {/* Center: View Switcher */}
        <div className="absolute left-1/2 -translate-x-1/2 flex items-center space-x-1 bg-bg-base p-1 rounded-lg border border-border-subtle">
          <button
            onClick={() => setActiveView('raw')}
            title="Switch to Raw view (Press 1)"
            className={`px-3 py-1 text-xs font-mono rounded flex items-center space-x-1.5 transition-colors cursor-pointer ${activeView === 'raw'
              ? 'bg-bg-panel text-text-primary font-bold shadow-xs'
              : 'text-text-muted hover:text-text-primary'
              }`}
          >
            <Table className="w-3.5 h-3.5" />
            <span>Raw</span>
          </button>

          <button
            onClick={() => setActiveView('timeline')}
            title="Switch to Timeline view (Press 2)"
            className={`px-3 py-1 text-xs font-mono rounded flex items-center space-x-1.5 transition-colors cursor-pointer ${activeView === 'timeline'
              ? 'bg-bg-panel text-text-primary font-bold shadow-xs'
              : 'text-text-muted hover:text-text-primary'
              }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Timeline</span>
          </button>

          <button
            onClick={() => setActiveView('density')}
            title="Switch to Activity Density view (Press 3)"
            className={`px-3 py-1 text-xs font-mono rounded flex items-center space-x-1.5 transition-colors cursor-pointer ${activeView === 'density'
              ? 'bg-bg-panel text-text-primary font-bold shadow-xs'
              : 'text-text-muted hover:text-text-primary'
              }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Activity Density</span>
          </button>

          <button
            onClick={() => setActiveView('stats')}
            title="Switch to Statistics view (Press 4)"
            className={`px-3 py-1 text-xs font-mono rounded flex items-center space-x-1.5 transition-colors cursor-pointer ${activeView === 'stats'
              ? 'bg-bg-panel text-text-primary font-bold shadow-xs'
              : 'text-text-muted hover:text-text-primary'
              }`}
          >
            <BarChart3 className="w-3.5 h-3.5 text-cyan-400" />
            <span>Statistics</span>
          </button>

          {/* Subtle vertical separator */}
          <span className="text-text-muted/40 select-none font-mono text-xs mx-1">|</span>

          <button
            onClick={() => setActiveView('steganography')}
            title="Switch to Steganography view (Press 5)"
            className={`px-3 py-1 text-xs font-mono rounded flex items-center space-x-1.5 transition-colors cursor-pointer ${activeView === 'steganography'
              ? 'bg-bg-panel text-text-primary font-bold shadow-xs'
              : 'text-text-muted hover:text-text-primary'
              }`}
          >
            <Eye className="w-3.5 h-3.5 text-emerald-400" />
            <span>Steganography</span>
          </button>
        </div>

        {/* Right Action Controls */}
        <div className="flex items-center space-x-2">
          {/* Directory Intake Button */}
          <button
            onClick={triggerDirectorySelect}
            className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition-colors shadow-xs cursor-pointer"
            title="Load Directory"
          >
            <FolderUp className="w-4 h-4" />
          </button>

          {/* Export Dropdown */}
          <div className="relative" ref={exportMenuRef}>
            <button
              onClick={() => setShowExportMenu(!showExportMenu)}
              disabled={artifacts.length === 0}
              className={`p-2 rounded-lg border transition-colors cursor-pointer ${artifacts.length > 0
                ? 'bg-bg-panel border-border-subtle text-text-primary hover:border-border-active'
                : 'bg-bg-base border-border-subtle text-text-muted opacity-50 cursor-not-allowed'
                }`}
              title="Export forensic findings"
            >
              <Download className="w-4 h-4" />
            </button>

            {showExportMenu && (
              <div className="absolute right-0 mt-1 w-56 bg-bg-surface border border-border-subtle rounded-lg shadow-xl py-1.5 z-30 font-mono text-xs text-text-primary divide-y divide-border-subtle">
                {/* Section 1: Active Queue Items */}
                <div className="py-1">
                  <div className="px-3 py-0.5 text-[9px] uppercase tracking-wider font-bold text-text-muted select-none">
                    Active Queue ({selectedArtifacts.length})
                  </div>
                  <button
                    onClick={() => handleExport('active', 'json')}
                    disabled={selectedArtifacts.length === 0}
                    className="w-full text-left px-3 py-1.5 hover:bg-bg-panel flex items-center space-x-2 disabled:opacity-40 disabled:hover:bg-transparent"
                  >
                    <Braces className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Export JSON</span>
                  </button>
                  <button
                    onClick={() => handleExport('active', 'csv')}
                    disabled={selectedArtifacts.length === 0}
                    className="w-full text-left px-3 py-1.5 hover:bg-bg-panel flex items-center space-x-2 disabled:opacity-40 disabled:hover:bg-transparent"
                  >
                    <Table className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Export CSV</span>
                  </button>
                </div>

                {/* Section 2: All Loaded Artifacts */}
                <div className="py-1">
                  <div className="px-3 py-0.5 text-[9px] uppercase tracking-wider font-bold text-text-muted select-none">
                    All Ingested ({artifacts.length})
                  </div>
                  <button
                    onClick={() => handleExport('all', 'json')}
                    className="w-full text-left px-3 py-1.5 hover:bg-bg-panel flex items-center space-x-2"
                  >
                    <Braces className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Export All JSON</span>
                  </button>
                  <button
                    onClick={() => handleExport('all', 'csv')}
                    className="w-full text-left px-3 py-1.5 hover:bg-bg-panel flex items-center space-x-2"
                  >
                    <Table className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Export All CSV</span>
                  </button>
                </div>

                {/* Section 3: Current Filtered Results */}
                <div className="py-1">
                  <div className="px-3 py-0.5 text-[9px] uppercase tracking-wider font-bold text-text-muted select-none">
                    Current Filtered ({currentViewFilteredFindings.length})
                  </div>
                  <button
                    onClick={() => handleExport('filtered', 'json')}
                    disabled={currentViewFilteredFindings.length === 0}
                    className="w-full text-left px-3 py-1.5 hover:bg-bg-panel flex items-center space-x-2 disabled:opacity-40 disabled:hover:bg-transparent"
                  >
                    <Braces className="w-3.5 h-3.5 text-amber-500" />
                    <span>Export Filtered JSON</span>
                  </button>
                  <button
                    onClick={() => handleExport('filtered', 'csv')}
                    disabled={currentViewFilteredFindings.length === 0}
                    className="w-full text-left px-3 py-1.5 hover:bg-bg-panel flex items-center space-x-2 disabled:opacity-40 disabled:hover:bg-transparent"
                  >
                    <Table className="w-3.5 h-3.5 text-amber-500" />
                    <span>Export Filtered CSV</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Keyboard Shortcuts Button */}
          <button
            onClick={() => setIsShortcutsOpen(true)}
            className="p-2 rounded-lg bg-bg-panel border border-border-subtle text-text-muted hover:text-text-primary transition-colors cursor-pointer"
            title="Keyboard shortcuts (Ctrl+/)"
          >
            <Keyboard className="w-4 h-4" />
          </button>

          {/* Theme Toggle */}
          <button
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="p-2 rounded-lg bg-bg-panel border border-border-subtle text-text-muted hover:text-text-primary transition-colors cursor-pointer"
            title="Toggle theme"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Parsing Error Notification Banner */}
      {error && (
        <div className="bg-red-500/10 text-red-400 border-b border-red-500/20 px-4 py-2 font-mono text-xs flex items-center justify-between shrink-0">
          <span>{error}</span>
        </div>
      )}

      {/* 2. MAIN WORKBENCH CANVAS */}
      <main className="flex-1 flex min-h-0 relative overflow-hidden">
        {/* COLLAPSIBLE CASE CONTEXT PANEL */}
        <CaseContextPanel
          currentCase={currentCase}
          isCollapsed={isCasePanelCollapsed}
          onToggleCollapse={() => setIsCasePanelCollapsed(prev => !prev)}
          onSaveTemporaryAsCase={saveTemporaryAsCase}
          onUpdateMetadata={updateCaseMetadata}
          onOpenFileSelect={triggerFileSelect}
        />

        {/* LEFT COLUMN: ACTIVE VIEW + EVIDENCE QUEUE */}
        <div className="flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden">
          {/* VIEW 1: RAW PARSED VIEW */}
          <div className={`flex-1 flex flex-col min-h-0 min-w-0 p-4 space-y-3 overflow-hidden ${activeView === 'raw' ? '' : 'hidden'
            }`}>
            {/* View Sub-header / Filter Toolbar */}
            <div className="flex items-center justify-between shrink-0 font-mono">
              <div className="flex items-center space-x-3">
                <div className="flex items-center space-x-1 bg-bg-panel p-0.5 rounded border border-border-subtle">
                  <button
                    onClick={() => setRawViewMode('grid')}
                    className={`px-2.5 py-1 text-xs rounded flex items-center space-x-1 ${rawViewMode === 'grid'
                      ? 'bg-bg-surface text-text-primary font-bold shadow-xs'
                      : 'text-text-muted hover:text-text-primary'
                      }`}
                  >
                    <Table className="w-3 h-3" />
                    <span>Table View</span>
                  </button>
                  <button
                    onClick={() => setRawViewMode('json')}
                    className={`px-2.5 py-1 text-xs rounded flex items-center space-x-1 ${rawViewMode === 'json'
                      ? 'bg-bg-surface text-text-primary font-bold shadow-xs'
                      : 'text-text-muted hover:text-text-primary'
                      }`}
                  >
                    <Braces className="w-3 h-3" />
                    <span>JSON View</span>
                  </button>
                </div>

                <AdvancedFilterDropdown
                  filters={advancedFilters}
                  onFilterChange={setAdvancedFilters}
                  filterMode={filterMode}
                  onFilterModeChange={setFilterMode}
                />

                <div className="text-xs text-text-muted">
                  Showing <span className="text-text-primary font-bold">{filteredFindings.length}</span> of {combinedFindings.length} findings
                </div>
              </div>

              {/* Search / Filter Input */}
              <div className="flex items-center space-x-2">
                <input
                  ref={filterInputRef}
                  type="text"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Filter findings by text, value, field..."
                  className="w-64 px-3 py-1 bg-bg-panel border border-border-subtle rounded text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-border-active font-mono"
                />

                {selectedArtifacts.length > 0 && (
                  <button
                    onClick={handleCopy}
                    className="p-1.5 bg-bg-panel border border-border-subtle hover:border-border-active rounded text-text-primary transition-colors cursor-pointer"
                    title="copy json"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5 text-text-muted" />}
                  </button>
                )}
              </div>
            </div>

            {/* Content Area */}
            <div className="flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden">
              {artifacts.length === 0 ? (
                <div
                  onClick={triggerFileSelect}
                  className="w-full h-full flex-1 flex flex-col items-center justify-center p-8 border-2 border-dashed border-border-subtle rounded-xl bg-bg-surface text-center space-y-5 cursor-pointer hover:border-emerald-500/40 hover:bg-bg-surface/80 transition-all group select-none"
                >
                  <div className="w-14 h-14 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center group-hover:scale-110 group-hover:bg-emerald-500/20 transition-all">
                    <Upload className="w-7 h-7 text-emerald-500" />
                  </div>
                  <div className="space-y-1.5 font-mono">
                    <h3 className="text-sm font-bold text-text-primary uppercase tracking-wider group-hover:text-emerald-400 transition-colors">
                      No Forensic Evidence Loaded
                    </h3>
                    <p className="text-xs text-text-muted max-w-md leading-relaxed">
                      Drag & drop .lnk, Prefetch (.pf), Registry hive (.dat/.hiv), EVTX event logs, or image files onto this window to begin local parsing.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      triggerFileSelect();
                    }}
                    className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-mono text-xs font-bold transition-all shadow-md active:scale-95 cursor-pointer"
                  >
                    Browse Local Files
                  </button>
                </div>
              ) : rawViewMode === 'grid' ? (
                <div className="flex-1 min-h-0 flex flex-col space-y-4 overflow-hidden">
                  {selectedArtifacts
                    .filter((a: any) => a.artifactType === 'IMAGE_STEG' && a._stegData)
                    .map((a: any) => (
                      <StegVisualizer
                        key={a.fileHash}
                        stegData={a._stegData}
                        findings={a.findings || []}
                      />
                    ))
                  }
                  <TableView
                    findings={filteredFindings}
                    selectedFindingId={activeView === 'raw' ? selectedFindingId : null}
                    onSelectFinding={handleSelectFinding}
                    onFocusInspector={handleFocusInspector}
                    showSourceColumn={selectedHashes.size > 1}
                    analystMetadata={activeView === 'raw' ? analystMetadata : undefined}
                    getMetadata={getMetadata}
                    onOpenMitrePicker={handleOpenMitrePicker}
                    onAttachTechnique={attachTechnique}
                    onDetachTechnique={detachTechnique}
                    onToggleStar={toggleStar}
                  />
                </div>
              ) : (
                <ResultView artifacts={selectedArtifacts} />
              )}
            </div>
          </div>

          {/* VIEW 2: TIMELINE VIEW */}
          <div className={`flex-1 flex flex-col min-h-0 min-w-0 h-full overflow-hidden ${activeView === 'timeline' ? '' : 'hidden'
            }`}>
            <TimelineView
              findings={combinedFindings}
              selectedFindingId={activeView === 'timeline' ? selectedFindingId : null}
              onSelectFinding={handleSelectFinding}
              onFocusInspector={handleFocusInspector}
              analystMetadata={activeView === 'timeline' ? analystMetadata : undefined}
              getMetadata={getMetadata}
              onOpenMitrePicker={handleOpenMitrePicker}
              onAttachTechnique={attachTechnique}
              onDetachTechnique={detachTechnique}
              isActive={activeView === 'timeline'}
            />
          </div>

          {/* VIEW 3: DENSITY VIEW */}
          <div className={`flex-1 flex flex-col min-h-0 min-w-0 h-full overflow-hidden ${activeView === 'density' ? '' : 'hidden'
            }`}>
            <DensityView
              findings={combinedFindings}
              selectedFindingId={activeView === 'density' ? selectedFindingId : null}
              onSelectFinding={handleSelectFinding}
              onFocusInspector={handleFocusInspector}
              analystMetadata={activeView === 'density' ? analystMetadata : undefined}
              getMetadata={getMetadata}
              isActive={activeView === 'density'}
            />
          </div>

          {/* VIEW 4: STATISTICS VIEW */}
          <div className={`flex-1 flex flex-col min-h-0 min-w-0 h-full overflow-hidden ${activeView === 'stats' ? '' : 'hidden'
            }`}>
            <StatisticsView
              artifacts={artifacts}
              analystMetadata={analystMetadata}
              selectedFindingId={activeView === 'stats' ? selectedFindingId : null}
              onSelectFinding={handleSelectFinding}
              onFocusInspector={handleFocusInspector}
              onOpenMitrePicker={handleOpenMitrePicker}
              onAttachTechnique={attachTechnique}
              onDetachTechnique={detachTechnique}
              onToggleStar={toggleStar}
              onSwitchView={setActiveView}
              onOpenReportConfig={() => {
                setReportConfigType('OVERALL_INVESTIGATION');
                setIsReportConfigOpen(true);
              }}
              isActive={activeView === 'stats'}
            />
          </div>

          {/* VIEW 5: STEGANOGRAPHY VIEW */}
          <div className={`flex-1 flex flex-col min-h-0 min-w-0 p-4 space-y-4 overflow-y-auto ${activeView === 'steganography' ? '' : 'hidden'
            }`}>
            {/* View Sub-header */}
            <div className="flex items-center justify-between font-mono shrink-0">
              <div className="flex items-center space-x-2">
                <Eye className="w-4 h-4 text-emerald-400" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-text-primary">
                  Steganography Analysis & LSB Bit Plane Inspector
                </h2>
              </div>
              <div className="flex items-center space-x-2">
                {stegArtifacts.length > 0 && (
                  <button
                    onClick={clearStegArtifacts}
                    className="px-2.5 py-1 text-xs font-mono rounded bg-bg-panel border border-border-subtle hover:border-red-500/40 text-red-400 hover:text-red-300 transition-colors cursor-pointer flex items-center space-x-1"
                    title="Clear temporal image artifacts"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Clear Images</span>
                  </button>
                )}
                <button
                  onClick={triggerStegSelect}
                  className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-xs rounded transition-colors cursor-pointer flex items-center space-x-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Load Image Artifact</span>
                </button>
              </div>
            </div>

            {/* Steganography Content */}
            {stegArtifacts.length > 0 ? (
              <div className="space-y-6">
                {/* Multi-image tab pills if more than 1 temporal image loaded */}
                {stegArtifacts.length > 1 && (
                  <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 font-mono text-xs">
                    {stegArtifacts.map((art) => (
                      <button
                        key={art.fileHash}
                        onClick={() => setSelectedStegHash(art.fileHash)}
                        className={`px-3 py-1.5 rounded-lg border flex items-center space-x-2 transition-all cursor-pointer whitespace-nowrap ${(selectedStegHash === art.fileHash || !selectedStegHash)
                          ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400 font-bold'
                          : 'bg-bg-panel border-border-subtle text-text-muted hover:text-text-primary'
                          }`}
                      >
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>{art.fileName}</span>
                        <span
                          onClick={(e) => {
                            e.stopPropagation();
                            removeStegArtifact(art.fileHash);
                          }}
                          className="hover:text-red-400 p-0.5 rounded"
                        >
                          <X className="w-3 h-3" />
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {stegArtifacts
                  .filter((a: any) => !selectedStegHash || a.fileHash === selectedStegHash || stegArtifacts.length === 1)
                  .map((a: any) => (
                    <div key={a.fileHash} className="space-y-2">
                      <div className="flex items-center justify-between font-mono text-xs font-bold text-emerald-400 border-b border-border-subtle pb-1">
                        <span>{a.fileName} ({(a.fileSize / 1024).toFixed(1)} KB)</span>
                        <button
                          onClick={() => removeStegArtifact(a.fileHash)}
                          className="text-text-muted hover:text-red-400 font-mono text-[10px] font-normal cursor-pointer flex items-center space-x-1"
                        >
                          <X className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      </div>
                      <StegVisualizer
                        stegData={a._stegData}
                        findings={a.findings || []}
                      />
                    </div>
                  ))
                }
              </div>
            ) : (
              <div
                onClick={triggerStegSelect}
                className="w-full flex-1 min-h-[300px] flex flex-col items-center justify-center p-8 border-2 border-dashed border-border-subtle rounded-xl bg-bg-surface text-center space-y-4 cursor-pointer hover:border-emerald-500/40 transition-all group select-none"
              >
                <div className="w-14 h-14 rounded-full bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center group-hover:scale-110 transition-all">
                  <Eye className="w-7 h-7 text-emerald-400" />
                </div>
                <div className="space-y-1 font-mono">
                  <h3 className="text-sm font-bold text-text-primary uppercase tracking-wider group-hover:text-emerald-400 transition-colors">
                    No Image Loaded for Steganography Analysis
                  </h3>
                  <p className="text-xs text-text-muted max-w-md leading-relaxed">
                    Drag & drop, browse, or press <kbd className="px-1 py-0.5 rounded bg-bg-base border border-border-subtle text-emerald-400 text-[10px] font-mono mx-1">Ctrl+V</kbd> to paste PNG, JPEG, BMP, or GIF images to inspect LSB bit planes, Chi-square statistical anomalies, EXIF location metadata, and EOF appended payloads.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    triggerStegSelect();
                  }}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg font-mono text-xs font-bold transition-all shadow-md active:scale-95 cursor-pointer"
                >
                  Select Image File
                </button>
              </div>
            )}
          </div>

          {/* 4. EVIDENCE QUEUE (COLLAPSIBLE BOTTOM AREA) */}
          <footer className="border-t border-border-subtle bg-bg-surface flex flex-col shrink-0 z-10 select-none">

            {/* Toggle bar / header */}
            <div
              onClick={() => setIsQueueExpanded(!isQueueExpanded)}
              className="h-10 px-4 flex items-center justify-between border-b border-border-subtle cursor-pointer hover:bg-bg-panel/40 transition-colors"
            >
              <div className="flex items-center space-x-2">
                {isQueueExpanded ? (
                  <ChevronDown className="w-3.5 h-3.5 text-text-muted" />
                ) : (
                  <ChevronUp className="w-3.5 h-3.5 text-text-muted" />
                )}
                <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-text-primary">
                  Evidence Queue
                </span>
                <span className="px-1.5 py-0.5 rounded bg-bg-panel text-text-muted text-[9px] font-mono border border-border-subtle">
                  Showing {filteredQueueArtifacts.length} of {artifacts.length} Files Loaded
                </span>
                {isParsing && (
                  <span className="flex items-center space-x-1 ml-2 text-[9px] font-mono text-emerald-500 animate-pulse bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded">
                    <Loader2 className="w-2.5 h-2.5 animate-spin mr-1 text-emerald-500" />
                    <span>PARSING</span>
                  </span>
                )}
              </div>

              <div className="flex items-center space-x-2 text-[10px] font-mono text-text-muted" onClick={e => e.stopPropagation()}>
                {/* Evidence Queue Filter Input */}
                {artifacts.length > 0 && (
                  <input
                    type="text"
                    value={queueFilterText}
                    onChange={(e) => setQueueFilterText(e.target.value)}
                    placeholder="Filter by file name..."
                    className="px-2 py-0.5 bg-bg-panel border border-border-subtle rounded text-[10px] font-mono text-text-primary placeholder:text-text-muted focus:outline-none focus:border-border-active w-36 sm:w-44"
                  />
                )}

                {/* Intake browse control */}
                <button
                  onClick={triggerFileSelect}
                  className="p-1 hover:text-text-primary transition-colors cursor-pointer bg-bg-panel border border-border-subtle rounded text-text-muted hover:border-border-active flex items-center justify-center"
                  title="Load Files"
                >
                  <Plus className="w-3.5 h-3.5 text-text-muted" />
                </button>

                {/* Reparse All control */}
                {artifacts.length > 0 && (
                  <button
                    onClick={handleReparseAll}
                    className="p-1 hover:text-text-primary transition-colors cursor-pointer bg-bg-panel border border-border-subtle rounded text-emerald-500 hover:border-emerald-500/50 flex items-center justify-center"
                    title="Reparse All"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-emerald-500" />
                  </button>
                )}

                {/* Clear control */}
                {artifacts.length > 0 && (
                  <button
                    onClick={handleReset}
                    className="p-1 hover:text-red-500 transition-colors cursor-pointer bg-bg-panel border border-border-subtle rounded text-red-400 hover:border-red-500/50 flex items-center justify-center"
                    title="Clear All"
                  >
                    <Trash2 className="w-3.5 h-3.5 text-red-400" />
                  </button>
                )}
              </div>
            </div>

            {/* Queue body content */}
            <div className={`overflow-y-auto transition-all duration-300 ease-in-out ${isQueueExpanded ? 'h-40 p-3' : 'h-0 overflow-hidden'
              }`}>
              {artifacts.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center text-text-muted font-mono text-[10px]">
                  No evidence artifacts loaded. Drag & drop files or click 'Load Files' to begin ingestion.
                </div>
              ) : (
                <div className="overflow-x-auto h-full">
                  <table className="w-full border-collapse text-left text-[11px] font-mono">
                    <thead>
                      <tr className="border-b border-border-subtle text-text-muted uppercase text-[9px] tracking-wider sticky top-0 bg-bg-surface pb-1.5">
                        <th className="w-8 pb-1.5">
                          {filteredQueueArtifacts.length > 0 && (
                            <input
                              type="checkbox"
                              checked={filteredQueueArtifacts.length > 0 && filteredQueueArtifacts.every(art => selectedHashes.has(art.fileHash))}
                              onChange={() => toggleSelectFilteredArtifacts(filteredQueueArtifacts.map(a => a.fileHash))}
                              title={filteredQueueArtifacts.length > 0 && filteredQueueArtifacts.every(art => selectedHashes.has(art.fileHash)) ? "Deselect All" : "Select All"}
                              className="w-3.5 h-3.5 rounded border border-border-active bg-bg-panel accent-emerald-500 text-emerald-500 cursor-pointer focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                          )}
                        </th>
                        <th className="pb-1.5">ACTIVE ARTIFACT NAME</th>
                        <th className="pb-1.5">Format</th>
                        <th className="pb-1.5">File Size</th>
                        <th className="pb-1.5">Latency</th>
                        <th className="pb-1.5">Detection</th>
                        <th className="pb-1.5">Findings</th>
                        <th className="pb-1.5">Errors</th>
                        <th className="pb-1.5">Status</th>
                        <th className="pb-1.5 text-right pr-3">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle/50 text-text-primary">
                      {filteredQueueArtifacts.length === 0 ? (
                        <tr>
                          <td colSpan={10} className="py-4 text-center text-text-muted text-[10px]">
                            No evidence files matching "{queueFilterText}"
                          </td>
                        </tr>
                      ) : (
                        filteredQueueArtifacts.map((art) => {
                          const isChecked = selectedHashes.has(art.fileHash);
                          const formatSize = (bytes: number) => {
                            if (bytes === 0) return '0 B';
                            const k = 1024;
                            const sizes = ['B', 'KB', 'MB'];
                            const i = Math.floor(Math.log(bytes) / Math.log(k));
                            return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
                          };
                          const formatLatency = (ms?: number) => {
                            if (ms === undefined || ms === null) return '-';
                            if (ms < 1) {
                              return `${Math.round(ms * 1000).toLocaleString()} μs`;
                            }
                            return `${ms.toFixed(2)} ms`;
                          };
                          return (
                            <tr
                              key={art.fileHash}
                              onClick={() => toggleArtifactSelect(art.fileHash)}
                              className="hover:bg-bg-panel/40 select-none cursor-pointer"
                            >
                              <td className="py-2">
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => toggleArtifactSelect(art.fileHash)}
                                  onClick={(e) => e.stopPropagation()}
                                  className="w-3.5 h-3.5 rounded border border-border-active bg-bg-panel accent-emerald-500 text-emerald-500 cursor-pointer focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                />
                              </td>
                              <td className="py-2 max-w-[200px] truncate font-medium" title={art.fileName}>
                                {art.fileName}
                              </td>
                              <td className="py-2 text-[10px] text-text-muted uppercase">{art.artifactType || 'Unknown'}</td>
                              <td className="py-2 text-text-muted">{formatSize(art.fileSize)}</td>
                              <td className="py-2 text-text-muted">{formatLatency(art.stats?.durationMs)}</td>
                              <td className="py-2 text-text-muted text-[10px]">{art.detectionMethod || 'N/A'}</td>
                              <td className="py-2 text-text-secondary">{art.findings?.length || 0}</td>
                              <td className="py-2">
                                <span className={art.errors?.length > 0 ? 'text-red-500' : 'text-text-muted'}>
                                  {art.errors?.length || 0}
                                </span>
                              </td>
                              <td className="py-2">
                                <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${art.status === 'OK' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' :
                                  art.status === 'PARTIAL' ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20' :
                                    'bg-red-500/10 text-red-500 border border-red-500/20'
                                  }`}>
                                  {art.status}
                                </span>
                              </td>
                              <td className="py-2 text-right pr-3" onClick={(e) => e.stopPropagation()}>
                                <div className="flex items-center justify-end space-x-1.5">
                                  {/* Info */}
                                  <button
                                    onClick={() => handleOpenInfo(art)}
                                    className="p-1 hover:bg-bg-panel rounded text-text-muted hover:text-indigo-400 transition-colors cursor-pointer"
                                    title="Forensic file information"
                                  >
                                    <Info className="w-3.5 h-3.5" />
                                  </button>

                                  {/* Reparse */}
                                  <button
                                    onClick={() => handleReparse(art.fileHash)}
                                    className="p-1 hover:bg-bg-panel rounded text-text-muted hover:text-emerald-400 transition-colors cursor-pointer"
                                    title="Reparse file"
                                  >
                                    <RotateCw className="w-3.5 h-3.5" />
                                  </button>

                                  {/* Hex Viewer */}
                                  <button
                                    onClick={() => handleOpenHex(art)}
                                    className="p-1 hover:bg-bg-panel rounded text-text-muted hover:text-indigo-400 transition-colors cursor-pointer"
                                    title="View raw hex"
                                  >
                                    <Binary className="w-3.5 h-3.5" />
                                  </button>

                                  {/* Delete */}
                                  <button
                                    onClick={() => removeArtifact(art.fileHash)}
                                    className="p-1 hover:bg-bg-panel rounded text-red-400 hover:text-red-500 transition-colors cursor-pointer"
                                    title="Delete artifact"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        }))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </footer>
        </div>

        {/* 3. RIGHT INSPECTOR / NOTES DRAWER */}
        <div className={`border-l bg-bg-surface flex flex-col z-10 shrink-0 transition-[width] duration-200 ease-out overflow-hidden ${isNotesExpanded ? 'w-80 border-border-subtle' : 'w-0 border-transparent'
          }`}>
          <div className="w-80 h-full flex flex-col overflow-hidden shrink-0">
            {/* Panel Header */}
            <div className="h-10 px-4 border-b border-border-subtle bg-bg-panel flex items-center justify-between font-mono text-xs shrink-0 select-none">
              <div className="flex items-center space-x-2">
                <BookOpen className="w-3.5 h-3.5 text-emerald-500" />
                <span className="font-bold text-[10px] uppercase tracking-wider text-text-primary">Analyst Inspector</span>
              </div>
              <button
                onClick={() => setIsNotesExpanded(false)}
                className="p-1 hover:bg-bg-surface rounded text-text-muted hover:text-text-primary transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              {activeFinding ? (
                <div className="space-y-5 animate-fade-in font-mono text-xs select-text">
                  {/* Selected Finding Detail Card */}
                  <div className="bg-bg-panel border border-border-subtle p-3 rounded-lg space-y-2">
                    <div className="text-[10px] uppercase text-text-muted font-bold tracking-wider">Selected Finding</div>
                    <div className="text-text-primary font-bold truncate text-xs">{activeFinding.field}</div>
                    <div className="text-text-secondary text-[11px] leading-4 max-h-[80px] overflow-y-auto break-all bg-bg-base p-2 rounded border border-border-subtle">
                      {typeof activeFinding.value === 'object' ? JSON.stringify(activeFinding.value) : String(activeFinding.value)}
                    </div>
                    <div className="flex items-center justify-between text-[10px] text-text-muted pt-1">
                      <span>Offset: {activeFinding.offset} ({activeFinding.length} B)</span>
                      <span className={`px-1.5 py-0.2 rounded font-bold ${activeFinding.confidence === 'HIGH' ? 'text-emerald-500' : 'text-amber-500'
                        }`}>
                        {activeFinding.confidence}
                      </span>
                    </div>
                    {activeFinding.significance && (
                      <div className="pt-2 border-t border-border-subtle text-[11px] font-sans text-text-muted leading-relaxed">
                        {activeFinding.significance}
                      </div>
                    )}
                  </div>

                  {/* MITRE ATT&CK Techniques Section */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] uppercase tracking-wider font-bold text-indigo-400 flex items-center gap-1.5">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Attached ATT&CK Techniques
                      </label>
                      <button
                        type="button"
                        onClick={() => handleOpenMitrePicker()}
                        className="px-2 py-0.5 text-[10px] font-mono text-indigo-400 hover:bg-indigo-500/10 rounded border border-indigo-500/20 transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        Attach
                      </button>
                    </div>

                    {currentFindingMeta.mitreTechniques.length === 0 ? (
                      <div className="p-2.5 border border-dashed border-border-subtle rounded-lg bg-bg-panel/40 text-center text-text-muted text-[11px] font-mono">
                        No ATT&CK techniques attached yet.
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {currentFindingMeta.mitreTechniques.map(techId => (
                          <TechniqueBadge
                            key={techId}
                            techniqueId={techId}
                            onRemove={() => detachTechnique(selectedFindingId!, techId)}
                          />
                        ))}
                      </div>
                    )}

                    {/* Candidate Recommendations */}
                    {activeFinding && selectedFindingId && (() => {
                      const recs = getRecommendationsForFinding(
                        activeFinding,
                        selectedFindingId,
                        currentFindingMeta.mitreTechniques
                      );

                      if (recs.length === 0) return null;

                      return (
                        <div className="space-y-2 pt-2 border-t border-border-subtle">
                          <label className="text-[10px] uppercase tracking-wider font-bold text-amber-400 flex items-center gap-1.5">
                            <span>⚡</span>
                            <span>Candidate Recommendations ({recs.length})</span>
                          </label>
                          <div className="space-y-2">
                            {recs.map(rec => (
                              <RecommendationBadge
                                key={rec.techniqueId}
                                recommendation={rec}
                                onAccept={(techId) => attachTechnique(selectedFindingId, techId)}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Forensic Notes Section */}
                  <div className="space-y-1.5">
                    <label className="text-[10px] uppercase tracking-wider font-bold text-text-muted">
                      Analyst Observations & Notes
                    </label>
                    <NotesTextArea
                      key={selectedFindingId || 'empty'}
                      initialValue={currentFindingMeta.noteText}
                      onSave={(val) => updateNote(selectedFindingId!, val)}
                    />
                  </div>
                </div>
              ) : (
                // Empty notes state
                <div className="flex flex-col items-center justify-center text-center p-6 h-64 text-text-muted/70 space-y-3 font-mono text-xs">
                  <Tag className="w-8 h-8 text-text-muted/30 stroke-[1.25]" />
                  <div className="space-y-1">
                    <p className="font-bold text-[10px] uppercase text-text-muted">No Selection</p>
                    <p className="text-[11px] font-light max-w-[200px] leading-relaxed">
                      Select a finding row in the Raw Parsed Grid view to attach MITRE ATT&CK techniques and observations.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>





      {/* Drag & Drop Visual Overlay */}
      <DropOverlay isDragging={isDragging} />

      {/* Hidden Directory Input */}
      <input
        type="file"
        ref={directoryInputRef}
        onChange={handleDirectoryInputChange}
        className="hidden"
        {...({ webkitdirectory: '', directory: '', multiple: true } as any)}
      />

      {/* Directory Scan Scope Options Modal */}
      <DirectoryScanModal
        isOpen={isDirModalOpen}
        dirName={pendingDirName}
        onClose={closeDirModal}
        onScanTopLevel={handleScanTopLevel}
        onScanRecursive={handleScanRecursive}
      />

      {/* Keyboard Shortcuts Help Modal */}
      <KeyboardShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
      />

      {/* MITRE ATT&CK Technique Picker Modal */}
      {mitrePickerFindingId && (
        <MitrePickerModal
          isOpen={isMitrePickerOpen}
          onClose={() => setIsMitrePickerOpen(false)}
          attachedTechniqueIds={(analystMetadata[mitrePickerFindingId]?.mitreTechniques) || []}
          onAttachTechnique={handleAttachTechniqueInModal}
          onDetachTechnique={handleDetachTechniqueInModal}
          findingField={mitrePickerFindingField}
        />
      )}
      {/* Forensic Info Modal */}
      <ForensicInfoModal
        isOpen={isInfoOpen}
        onClose={() => {
          setIsInfoOpen(false);
          setInfoArtifact(null);
        }}
        artifact={infoArtifact}
      />

      {/* Hex Viewer Modal */}
      <HexViewerModal
        isOpen={isHexOpen}
        onClose={() => {
          setIsHexOpen(false);
          setHexArtifact(null);
        }}
        artifact={hexArtifact}
      />

      {/* Forensic Report Configuration Modal */}
      <ReportConfigModal
        isOpen={isReportConfigOpen}
        onClose={() => setIsReportConfigOpen(false)}
        initialType={reportConfigType}
        initialConfig={activeReportConfig}
        onGenerateReport={(config) => {
          setActiveReportConfig(config);
          const workspaceAnalysis = deriveWorkspaceAnalysis(artifacts, analystMetadata);
          const doc = generateReportDocument(workspaceAnalysis, config, artifacts, analystMetadata);
          setActiveReportDocument(doc);
          setIsReportConfigOpen(false);
          setIsReportPreviewOpen(true);
        }}
      />

      {/* Forensic Report Interactive Previewer Modal */}
      <ReportPreviewModal
        isOpen={isReportPreviewOpen}
        onClose={() => setIsReportPreviewOpen(false)}
        document={activeReportDocument}
        onEditConfig={() => {
          setIsReportPreviewOpen(false);
          setIsReportConfigOpen(true);
        }}
        onSelectFinding={handleSelectFinding}
        onFocusInspector={handleFocusInspector}
      />
    </div>
  );
}

interface NotesTextAreaProps {
  initialValue: string;
  onSave: (val: string) => void;
}

const NotesTextArea: React.FC<NotesTextAreaProps> = ({ initialValue, onSave }) => {
  const [val, setVal] = useState(initialValue);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'unsaved' | 'saving'>('saved');
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const valueRef = useRef(initialValue);
  const onSaveRef = useRef(onSave);
  const lastSavedValueRef = useRef(initialValue);

  onSaveRef.current = onSave;

  const flushSave = (showStatus = true) => {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (valueRef.current !== lastSavedValueRef.current) {
      if (showStatus) setSaveStatus('saving');
      lastSavedValueRef.current = valueRef.current;
      onSaveRef.current(valueRef.current);
      if (showStatus) setSaveStatus('saved');
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const text = e.target.value;
    valueRef.current = text;
    setVal(text);
    setSaveStatus('unsaved');
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      flushSave();
    }, 300);
  };

  useEffect(() => () => flushSave(false), []);

  return (
    <div className="space-y-1.5">
      <textarea
        value={val}
        onChange={handleChange}
        onBlur={() => flushSave()}
        placeholder="Enter analyst observations, forensic context, or hypothesis..."
        className="w-full h-32 bg-bg-panel border border-border-subtle text-text-primary text-[11px] p-2.5 rounded-lg resize-none focus:outline-none focus:border-indigo-500 placeholder:text-text-muted/40 leading-relaxed font-mono"
      />
      <div className={`flex items-center justify-end gap-1 text-[10px] font-mono ${saveStatus === 'unsaved' ? 'text-amber-400' : 'text-text-muted'
        }`} aria-live="polite">
        {saveStatus === 'saving' && <Loader2 className="w-3 h-3 animate-spin" />}
        {saveStatus === 'saved' && <Check className="w-3 h-3 text-emerald-400" />}
        <span>{saveStatus === 'unsaved' ? 'Unsaved changes' : saveStatus === 'saving' ? 'Saving…' : 'Saved'}</span>
      </div>
    </div>
  );
};
