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
  Image as ImageIcon,
} from 'lucide-react';
import { useArtifactParser } from './hooks/useArtifactParser';
import { useAnalystMetadata } from './hooks/useAnalystMetadata';
import { useKeyboardShortcuts, type ShortcutHandlerMap } from './hooks/useKeyboardShortcuts';
import { DropOverlay } from './components/DropOverlay';
import { TableView } from './components/TableView';
import { ResultView } from './components/ResultView';
import { TimelineView } from './components/TimelineView';
import { DensityView } from './components/DensityView';
import { StegVisualizer } from './components/StegVisualizer';
import { TechniqueBadge } from './components/TechniqueBadge';
import { RecommendationBadge } from './components/RecommendationBadge';
import { MitrePickerModal } from './components/MitrePickerModal';
import { DirectoryScanModal } from './components/DirectoryScanModal';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { useDebouncedValue } from './hooks/useDebouncedValue';
import { ForensicInfoModal } from './components/ForensicInfoModal';
import { HexViewerModal } from './components/HexViewerModal';
import { getTechniqueById } from './services/mitreService';
import { getRecommendationsForFinding } from './services/mitreRecommendationEngine';
import { getFindingId } from './utils/findingUtils';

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
    removeArtifact,
    handleReparse,
    handleReparseAll,
  } = useArtifactParser(onImageDetected);

  // Analyst Metadata (Notes & MITRE ATT&CK Associations)
  const {
    metadata: analystMetadata,
    getMetadata,
    updateNote,
    attachTechnique,
    detachTechnique,
    resetAllMetadata,
  } = useAnalystMetadata();

  // Workbench view states
  const [activeView, setActiveView] = useState<'timeline' | 'density' | 'raw' | 'steganography'>('raw');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [isQueueExpanded, setIsQueueExpanded] = useState(true);
  const [isNotesExpanded, setIsNotesExpanded] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);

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

  const filteredFindings = useMemo(() => combinedFindings.filter((finding) => {
    if (!debouncedFilterText) return true;
    const query = debouncedFilterText.toLowerCase().trim();
    
    const timestampStr = finding.timestamp ? new Date(finding.timestamp).toISOString().toLowerCase() : '';
    const filenameStr = finding.fileName ? finding.fileName.toLowerCase() : '';
    const fieldStr = finding.field ? finding.field.toLowerCase() : '';
    const valueStr = finding.value ? String(typeof finding.value === 'object' ? JSON.stringify(finding.value) : finding.value).toLowerCase() : '';
    const significanceStr = finding.significance ? finding.significance.toLowerCase() : '';
    const confidenceStr = finding.confidence ? finding.confidence.toLowerCase() : '';
    const offsetLenStr = `${finding.offset} ${finding.length}`.toLowerCase();

    // MITRE ATT&CK Attached Tag Filtering
    const rowKey = getFindingId(finding);
    const meta = analystMetadata[rowKey];
    let mitreMatch = false;

    if (meta && meta.mitreTechniques && meta.mitreTechniques.length > 0) {
      for (const techId of meta.mitreTechniques) {
        if (techId.toLowerCase().includes(query)) {
          mitreMatch = true;
          break;
        }
        const tech = getTechniqueById(techId);
        if (tech) {
          if (
            tech.name.toLowerCase().includes(query) ||
            tech.fullName.toLowerCase().includes(query) ||
            tech.tacticNames.some(t => t.toLowerCase().includes(query))
          ) {
            mitreMatch = true;
            break;
          }
        }
      }
    }

    return (
      timestampStr.includes(query) ||
      filenameStr.includes(query) ||
      fieldStr.includes(query) ||
      valueStr.includes(query) ||
      significanceStr.includes(query) ||
      confidenceStr.includes(query) ||
      offsetLenStr.includes(query) ||
      mitreMatch
    );
  }), [combinedFindings, debouncedFilterText, analystMetadata]);

  // View-scoped filtered findings state
  const [timelineFilteredFindings, setTimelineFilteredFindings] = useState<any[] | null>(null);
  const [densityFilteredFindings, setDensityFilteredFindings] = useState<any[] | null>(null);

  const currentViewFilteredFindings = useMemo(() => {
    if (activeView === 'timeline' && timelineFilteredFindings !== null) {
      return timelineFilteredFindings;
    }
    if (activeView === 'density' && densityFilteredFindings !== null) {
      return densityFilteredFindings;
    }
    return filteredFindings;
  }, [activeView, timelineFilteredFindings, densityFilteredFindings, filteredFindings]);

  const handleSelectFinding = useCallback((id: string, finding: any) => {
    setSelectedFindingId(id);
    setActiveFinding(finding);
    setIsNotesExpanded(true); // Automatically expand the sidebar when clicked
  }, []);

  const handleOpenMitrePicker = useCallback((id?: string, finding?: any) => {
    const targetId = id || selectedFindingId;
    const targetFinding = finding || activeFinding;
    if (targetId) {
      setMitrePickerFindingId(targetId);
      setMitrePickerFindingField(targetFinding?.field || '');
      setIsMitrePickerOpen(true);
    }
  }, [selectedFindingId, activeFinding]);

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

  // ── Keyboard Shortcuts ──────────────────────────────────────────────────────
  const shortcutHandlers: ShortcutHandlerMap = useMemo(() => ({
    'view-timeline':  () => setActiveView('timeline'),
    'view-density':   () => setActiveView('density'),
    'view-raw':       () => setActiveView('raw'),
    'view-steg':      () => setActiveView('steganography'),
    'load-files':     () => triggerFileSelect(),
    'load-directory': () => triggerDirectorySelect(),
    'clear-all':      () => { if (artifacts.length > 0) handleReset(); },
    'toggle-queue':   () => setIsQueueExpanded(prev => !prev),
    'focus-filter':   () => {
      if (isHexOpen || isMitrePickerOpen || isShortcutsOpen || isInfoOpen) return;
      filterInputRef.current?.focus();
    },
    'focus-filter-alt': () => {
      if (isHexOpen || isMitrePickerOpen || isShortcutsOpen || isInfoOpen) return;
      filterInputRef.current?.focus();
    },
    'toggle-notes':   () => setIsNotesExpanded(prev => !prev),
    'close-panel':    () => {
      if (isMitrePickerOpen) return; // Let MitrePicker handle its own Escape
      if (isShortcutsOpen) { setIsShortcutsOpen(false); return; }
      setIsNotesExpanded(false);
      setSelectedFindingId(null);
      setActiveFinding(null);
    },
    'export-json':    () => handleExport('active', 'json'),
    'export-csv':     () => handleExport('active', 'csv'),
    'copy-json':      () => handleCopy(),
    'toggle-theme':   () => setTheme(prev => prev === 'dark' ? 'light' : 'dark'),
    'show-shortcuts': () => setIsShortcutsOpen(prev => !prev),
  }), [isHexOpen, isMitrePickerOpen, isShortcutsOpen, isInfoOpen, artifacts.length, handleReset, triggerFileSelect, triggerDirectorySelect, handleExport, handleCopy]);

  useKeyboardShortcuts(shortcutHandlers);

  const currentFindingMeta = useMemo(() => selectedFindingId ? getMetadata(selectedFindingId) : { noteText: '', mitreTechniques: [] }, [selectedFindingId, getMetadata]);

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
        {/* Brand */}
        <div className="flex items-center space-x-2.5">
          <div className="w-7.5 h-7.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center shrink-0">
            <Activity className="w-4.5 h-4.5 text-emerald-500" />
          </div>
          <h1 className="text-base font-extrabold font-mono uppercase tracking-wider text-text-primary">
            EvidenceFlow
          </h1>
        </div>

        {/* Center: View Switcher */}
        <div className="absolute left-1/2 -translate-x-1/2 flex items-center space-x-1 bg-bg-base p-1 rounded-lg border border-border-subtle">
          <button 
            onClick={() => setActiveView('timeline')}
            className={`px-3 py-1 text-xs font-mono rounded flex items-center space-x-1.5 transition-colors cursor-pointer ${
              activeView === 'timeline' 
                ? 'bg-bg-panel text-text-primary font-bold shadow-xs' 
                : 'text-text-muted hover:text-text-primary'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>Timeline</span>
          </button>
          
          <button 
            onClick={() => setActiveView('density')}
            className={`px-3 py-1 text-xs font-mono rounded flex items-center space-x-1.5 transition-colors cursor-pointer ${
              activeView === 'density' 
                ? 'bg-bg-panel text-text-primary font-bold shadow-xs' 
                : 'text-text-muted hover:text-text-primary'
            }`}
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Activity Density</span>
          </button>

          <button 
            onClick={() => setActiveView('raw')}
            className={`px-3 py-1 text-xs font-mono rounded flex items-center space-x-1.5 transition-colors cursor-pointer ${
              activeView === 'raw' 
                ? 'bg-bg-panel text-text-primary font-bold shadow-xs' 
                : 'text-text-muted hover:text-text-primary'
            }`}
          >
            <Table className="w-3.5 h-3.5" />
            <span>Raw Parsed</span>
          </button>

          {/* Subtle vertical separator */}
          <span className="text-text-muted/40 select-none font-mono text-xs mx-1">|</span>

          <button 
            onClick={() => setActiveView('steganography')}
            className={`px-3 py-1 text-xs font-mono rounded flex items-center space-x-1.5 transition-colors cursor-pointer ${
              activeView === 'steganography' 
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
              className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                artifacts.length > 0 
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
        
        {/* LEFT COLUMN: ACTIVE VIEW + EVIDENCE QUEUE */}
        <div className="flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden">
          {/* VIEW 1: RAW PARSED VIEW */}
          {activeView === 'raw' && (
            <div className="flex-1 flex flex-col min-h-0 min-w-0 p-4 space-y-3 overflow-hidden">
              {/* View Sub-header / Filter Toolbar */}
              <div className="flex items-center justify-between shrink-0 font-mono">
                <div className="flex items-center space-x-3">
                  <div className="flex items-center space-x-1 bg-bg-panel p-0.5 rounded border border-border-subtle">
                    <button
                      onClick={() => setRawViewMode('grid')}
                      className={`px-2.5 py-1 text-xs rounded flex items-center space-x-1 ${
                        rawViewMode === 'grid' 
                          ? 'bg-bg-surface text-text-primary font-bold shadow-xs' 
                          : 'text-text-muted hover:text-text-primary'
                      }`}
                    >
                      <Table className="w-3 h-3" />
                      <span>Table View</span>
                    </button>
                    <button
                      onClick={() => setRawViewMode('json')}
                      className={`px-2.5 py-1 text-xs rounded flex items-center space-x-1 ${
                        rawViewMode === 'json' 
                          ? 'bg-bg-surface text-text-primary font-bold shadow-xs' 
                          : 'text-text-muted hover:text-text-primary'
                      }`}
                    >
                      <Braces className="w-3 h-3" />
                      <span>JSON View</span>
                    </button>
                  </div>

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
                  <div className="flex-1 min-h-0 flex flex-col space-y-4 overflow-y-auto">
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
                      selectedFindingId={selectedFindingId}
                      onSelectFinding={handleSelectFinding}
                      showSourceColumn={selectedHashes.size > 1}
                      analystMetadata={analystMetadata}
                      onOpenMitrePicker={handleOpenMitrePicker}
                      onAttachTechnique={attachTechnique}
                      onDetachTechnique={detachTechnique}
                    />
                  </div>
                ) : (
                  <ResultView artifacts={selectedArtifacts} />
                )}
              </div>
            </div>
          )}

          {/* VIEW 2: TIMELINE VIEW */}
          {activeView === 'timeline' && (
            <div className="flex-1 flex flex-col min-h-0 min-w-0 h-full overflow-hidden">
              <TimelineView 
                findings={combinedFindings}
                selectedFindingId={selectedFindingId}
                onSelectFinding={handleSelectFinding}
                analystMetadata={analystMetadata}
                onOpenMitrePicker={handleOpenMitrePicker}
                onAttachTechnique={attachTechnique}
                onDetachTechnique={detachTechnique}
                onFilteredFindingsChange={setTimelineFilteredFindings}
              />
            </div>
          )}

          {/* VIEW 3: DENSITY VIEW */}
          {activeView === 'density' && (
            <div className="flex-1 flex flex-col min-h-0 min-w-0 h-full overflow-hidden">
              <DensityView 
                findings={combinedFindings}
                selectedFindingId={selectedFindingId}
                onSelectFinding={handleSelectFinding}
                analystMetadata={analystMetadata}
                onFilteredFindingsChange={setDensityFilteredFindings}
              />
            </div>
          )}

          {/* VIEW 4: STEGANOGRAPHY VIEW */}
          {activeView === 'steganography' && (
            <div className="flex-1 flex flex-col min-h-0 min-w-0 p-4 space-y-4 overflow-y-auto">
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
                          className={`px-3 py-1.5 rounded-lg border flex items-center space-x-2 transition-all cursor-pointer whitespace-nowrap ${
                            (selectedStegHash === art.fileHash || !selectedStegHash)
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
          )}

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
                  {artifacts.length} Files Loaded
                </span>
                {isParsing && (
                  <span className="flex items-center space-x-1 ml-2 text-[9px] font-mono text-emerald-500 animate-pulse bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded">
                    <Loader2 className="w-2.5 h-2.5 animate-spin mr-1 text-emerald-500" />
                    <span>PARSING</span>
                  </span>
                )}
              </div>

              <div className="flex items-center space-x-3 text-[10px] font-mono text-text-muted" onClick={e => e.stopPropagation()}>
                {/* Intake browse control */}
                <button 
                  onClick={triggerFileSelect}
                  className="flex items-center space-x-1 hover:text-text-primary transition-colors cursor-pointer bg-bg-panel px-2 py-0.5 border border-border-subtle rounded"
                >
                  <Plus className="w-3 h-3 text-text-muted" />
                  <span>Load Files</span>
                </button>

                {/* Reparse All control */}
                {artifacts.length > 0 && (
                  <button 
                    onClick={handleReparseAll}
                    className="flex items-center space-x-1 hover:text-text-primary transition-colors cursor-pointer bg-bg-panel px-2 py-0.5 border border-border-subtle rounded text-emerald-500"
                    title="Reparse all currently loaded evidence files"
                  >
                    <RotateCw className="w-3 h-3 text-emerald-500" />
                    <span>Reparse All</span>
                  </button>
                )}

                {/* Clear control */}
                {artifacts.length > 0 && (
                  <button 
                    onClick={handleReset}
                    className="flex items-center space-x-1 text-red-400 hover:text-red-500 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3 text-red-400" />
                    <span>Clear All</span>
                  </button>
                )}
              </div>
            </div>

            {/* Queue body content */}
            <div className={`overflow-y-auto transition-all duration-300 ease-in-out ${
              isQueueExpanded ? 'h-40 p-3' : 'h-0 overflow-hidden'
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
                        <th className="w-8 pb-1.5">Active</th>
                        <th className="pb-1.5">Artifact Name</th>
                        <th className="pb-1.5">Format</th>
                        <th className="pb-1.5">File Size</th>
                        <th className="pb-1.5">Latency</th>
                        <th className="pb-1.5">Detection</th>
                        <th className="pb-1.5">Findings</th>
                        <th className="pb-1.5">Errors</th>
                        <th className="pb-1.5">Status</th>
                        <th className="w-12 pb-1.5 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle/50 text-text-primary">
                      {artifacts.map((art) => {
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
                              <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                art.status === 'OK' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' :
                                art.status === 'PARTIAL' ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20' :
                                'bg-red-500/10 text-red-500 border border-red-500/20'
                              }`}>
                                {art.status}
                              </span>
                            </td>
                            <td className="py-2 text-right" onClick={(e) => e.stopPropagation()}>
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
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </footer>
        </div>

        {/* 3. RIGHT INSPECTOR / NOTES DRAWER */}
        <div className={`border-l bg-bg-surface flex flex-col z-10 shrink-0 transition-all duration-300 ease-in-out will-change-[width] ${
          isNotesExpanded ? 'w-80 border-border-subtle' : 'w-0 border-transparent overflow-hidden'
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
                    <span className={`px-1.5 py-0.2 rounded font-bold ${
                      activeFinding.confidence === 'HIGH' ? 'text-emerald-500' : 'text-amber-500'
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
                    initialValue={currentFindingMeta.noteText}
                    onSave={(val) => updateNote(selectedFindingId!, val)}
                  />
                  <div className="text-[10px] text-text-muted text-right">
                    Saved in local state
                  </div>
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
              {artifacts.length} Files Loaded
            </span>
            {isParsing && (
              <span className="flex items-center space-x-1 ml-2 text-[9px] font-mono text-emerald-500 animate-pulse bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded">
                <Loader2 className="w-2.5 h-2.5 animate-spin mr-1 text-emerald-500" />
                <span>PARSING</span>
              </span>
            )}
          </div>

          <div className="flex items-center space-x-3 text-[10px] font-mono text-text-muted" onClick={e => e.stopPropagation()}>
            {/* Intake browse control */}
            <button 
              onClick={triggerFileSelect}
              className="flex items-center space-x-1 hover:text-text-primary transition-colors cursor-pointer bg-bg-panel px-2 py-0.5 border border-border-subtle rounded"
            >
              <Plus className="w-3 h-3 text-text-muted" />
              <span>Load Files</span>
            </button>

            {/* Reparse All control */}
            {artifacts.length > 0 && (
              <button 
                onClick={handleReparseAll}
                className="flex items-center space-x-1 hover:text-text-primary transition-colors cursor-pointer bg-bg-panel px-2 py-0.5 border border-border-subtle rounded text-emerald-500"
                title="Reparse all currently loaded evidence files"
              >
                <RotateCw className="w-3 h-3 text-emerald-500" />
                <span>Reparse All</span>
              </button>
            )}

            {/* Clear control */}
            {artifacts.length > 0 && (
              <button 
                onClick={handleReset}
                className="flex items-center space-x-1 text-red-400 hover:text-red-500 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3 h-3 text-red-400" />
                <span>Clear All</span>
              </button>
            )}
          </div>
        </div>

        {/* Queue body content */}
        <div className={`overflow-y-auto transition-all duration-300 ease-in-out ${
          isQueueExpanded ? 'h-40 p-3' : 'h-0 overflow-hidden'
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
                    <th className="w-8 pb-1.5">Active</th>
                    <th className="pb-1.5">Artifact Name</th>
                    <th className="pb-1.5">Format</th>
                    <th className="pb-1.5">File Size</th>
                    <th className="pb-1.5">Latency</th>
                    <th className="pb-1.5">Detection</th>
                    <th className="pb-1.5">Findings</th>
                    <th className="pb-1.5">Errors</th>
                    <th className="pb-1.5">Status</th>
                    <th className="w-12 pb-1.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle/50 text-text-primary">
                  {artifacts.map((art) => {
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
                          <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                            art.status === 'OK' ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' :
                            art.status === 'PARTIAL' ? 'bg-amber-500/10 text-amber-500 border border-amber-500/20' :
                            'bg-red-500/10 text-red-500 border border-red-500/20'
                          }`}>
                            {art.status}
                          </span>
                        </td>
                        <td className="py-2 text-right" onClick={(e) => e.stopPropagation()}>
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
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </footer>

      {/* Global circular loading spinner in bottom-right corner when parsing is active */}
      {isParsing && (
        <div className="fixed bottom-14 right-4 bg-bg-surface/90 border border-border-subtle p-2.5 rounded-full shadow-2xl flex items-center justify-center z-50 animate-pulse">
          <Loader2 className="w-4 h-4 text-emerald-500 animate-spin" />
        </div>
      )}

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
          attachedTechniqueIds={getMetadata(mitrePickerFindingId).mitreTechniques}
          onAttachTechnique={(techId) => attachTechnique(mitrePickerFindingId, techId)}
          onDetachTechnique={(techId) => detachTechnique(mitrePickerFindingId, techId)}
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
    </div>
  );
}

interface NotesTextAreaProps {
  initialValue: string;
  onSave: (val: string) => void;
}

const NotesTextArea: React.FC<NotesTextAreaProps> = ({ initialValue, onSave }) => {
  const [val, setVal] = useState(initialValue);

  useEffect(() => {
    setVal(initialValue);
  }, [initialValue]);

  return (
    <textarea 
      value={val}
      onChange={(e) => setVal(e.target.value)}
      onBlur={() => onSave(val)}
      placeholder="Enter analyst observations, forensic context, or hypothesis..."
      className="w-full h-32 bg-bg-panel border border-border-subtle text-text-primary text-[11px] p-2.5 rounded-lg resize-none focus:outline-none focus:border-indigo-500 placeholder:text-text-muted/40 leading-relaxed font-mono"
    />
  );
};
