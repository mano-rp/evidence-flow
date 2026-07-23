import { useState, useEffect } from 'react';
import { 
  Activity, 
  Loader2, 
  Clock, 
  Moon, 
  Sun, 
  Upload, 
  ChevronUp, 
  ChevronDown, 
  BookOpen, 
  Tag, 
  Trash2, 
  Plus, 
  Download, 
  X, 
  Check, 
  Image,
  Table,
  Braces,
  Copy
} from 'lucide-react';
import { useArtifactParser } from './hooks/useArtifactParser';
import { DropOverlay } from './components/DropOverlay';
import { TableView } from './components/TableView';
import { StegVisualizer } from './components/StegVisualizer';
import { useRef as useReactRef } from 'react';

export default function App() {
  const {
    isDragging,
    isParsing,
    artifacts,
    selectedHashes,
    error,
    copied,
    fileInputRef,
    handleDragEnter,
    handleDragLeave,
    handleDragOver,
    handleDrop,
    handleFileChange,
    triggerFileSelect,
    handleCopy,
    handleReset,
    toggleArtifactSelect,
    removeArtifact,
  } = useArtifactParser();

  // Workbench view states
  const [activeView, setActiveView] = useState<'timeline' | 'density' | 'raw'>('raw');
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [isQueueExpanded, setIsQueueExpanded] = useState(true);
  const [isNotesExpanded, setIsNotesExpanded] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);

  // Steg-specific file input ref (filtered to image types)
  const stegInputRef = useReactRef<HTMLInputElement>(null);
  const triggerStegSelect = () => {
    stegInputRef.current?.click();
  };

  // Finding notes & selection states
  const [selectedFindingId, setSelectedFindingId] = useState<string | null>(null);
  const [activeFinding, setActiveFinding] = useState<any>(null);
  const [noteText, setNoteText] = useState('');
  const [notes, setNotes] = useState<Record<string, { noteText: string; tags: string[] }>>({});

  // View state within Raw Parsed view
  const [rawViewMode, setRawViewMode] = useState<'grid' | 'json'>('grid');

  // MITRE ATT&CK Options commented out per user request
  /*
  const availableMitreTags = [
    { code: 'T1204.002', name: 'User Execution: Malicious File' },
    { code: 'T1059.001', name: 'PowerShell Execution' },
    { code: 'T1036.005', name: 'Masquerading: Match Legitimate Name' },
    { code: 'T1547.001', name: 'Registry Run Keys / Startup Folder' },
    { code: 'T1071.001', name: 'Application Layer Protocol: Web Protocols' }
  ];
  */

  // Sync document class with theme
  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'light') {
      root.classList.add('light-theme');
    } else {
      root.classList.remove('light-theme');
    }
  }, [theme]);

  // Listen for Escape key to close the notes panel and reset active selected finding
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsNotesExpanded(false);
        setSelectedFindingId(null);
        setActiveFinding(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Aggregate selected artifacts and combined findings
  const selectedArtifacts = artifacts.filter(a => selectedHashes.has(a.fileHash));
  
  const combinedFindings = selectedArtifacts.flatMap(art => 
    (art.findings || []).map((f: any) => ({
      ...f,
      fileHash: art.fileHash,
      fileName: art.fileName
    }))
  );

  const [filterText, setFilterText] = useState('');

  const filteredFindings = combinedFindings.filter(finding => {
    if (!filterText) return true;
    const query = filterText.toLowerCase().trim();
    
    const timestampStr = finding.timestamp ? new Date(finding.timestamp).toISOString().toLowerCase() : '';
    const filenameStr = finding.fileName ? finding.fileName.toLowerCase() : '';
    const fieldStr = finding.field ? finding.field.toLowerCase() : '';
    const valueStr = finding.value ? String(typeof finding.value === 'object' ? JSON.stringify(finding.value) : finding.value).toLowerCase() : '';
    const significanceStr = finding.significance ? finding.significance.toLowerCase() : '';
    const confidenceStr = finding.confidence ? finding.confidence.toLowerCase() : '';
    const offsetLenStr = `${finding.offset} ${finding.length}`.toLowerCase();

    return (
      timestampStr.includes(query) ||
      filenameStr.includes(query) ||
      fieldStr.includes(query) ||
      valueStr.includes(query) ||
      significanceStr.includes(query) ||
      confidenceStr.includes(query) ||
      offsetLenStr.includes(query)
    );
  });

  // JSON viewer sync handled statically by mapping active artifacts

  const handleSelectFinding = (id: string, finding: any) => {
    setSelectedFindingId(id);
    setActiveFinding(finding);
    setNoteText(notes[id]?.noteText || '');
    setIsNotesExpanded(true); // Automatically expand the sidebar when clicked
  };

  const handleNoteTextChange = (text: string) => {
    setNoteText(text);
    if (selectedFindingId) {
      setNotes(prev => ({
        ...prev,
        [selectedFindingId]: {
          noteText: text,
          tags: prev[selectedFindingId]?.tags || []
        }
      }));
    }
  };

  /*
  const handleToggleTag = (tagCode: string) => {
    if (!selectedFindingId) return;
    setNotes(prev => {
      const existing = prev[selectedFindingId] || { noteText: '', tags: [] };
      const tags = existing.tags.includes(tagCode)
        ? existing.tags.filter(t => t !== tagCode)
        : [...existing.tags, tagCode];
      return {
        ...prev,
        [selectedFindingId]: { ...existing, tags }
      };
    });
  };
  */

  // Export handlers
  const exportJSON = () => {
    if (selectedArtifacts.length === 0) return;
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(selectedArtifacts, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `evidenceflow_export_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    setShowExportMenu(false);
  };

  const exportCSV = () => {
    if (selectedArtifacts.length === 0) return;
    const headers = ['Timestamp', 'Source File', 'Artifact Type', 'Field', 'Value', 'Significance', 'Confidence', 'Offset', 'Length'];
    const csvRows = [
      headers.join(','),
      ...combinedFindings.map(row => [
        `"${row.timestamp ? new Date(row.timestamp).toISOString() : ''}"`,
        `"${row.fileName}"`,
        `"${row.artifactType}"`,
        `"${row.field}"`,
        `"${String(row.value).replace(/"/g, '""')}"`,
        `"${row.significance.replace(/"/g, '""')}"`,
        `"${row.confidence}"`,
        row.offset,
        row.length
      ].join(','))
    ];
    
    const dataStr = "data:text/csv;charset=utf-8," + encodeURIComponent(csvRows.join('\n'));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `evidenceflow_export_${Date.now()}.csv`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    setShowExportMenu(false);
  };

  // activeJsonArtifact lookup removed as payloads are stacked together

  return (
    <div 
      className="h-screen w-full flex flex-col font-sans select-none bg-bg-base text-text-primary transition-colors duration-300 overflow-hidden"
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      <input 
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        className="hidden"
        multiple
        accept="*"
      />
      <input 
        type="file"
        ref={stegInputRef}
        onChange={handleFileChange}
        className="hidden"
        multiple
        accept="image/png,image/jpeg,image/bmp,image/gif,.png,.jpg,.jpeg,.bmp,.gif"
      />

      {/* 1. COMMAND BAR */}
      <header className="h-12 w-full bg-bg-surface border-b border-border-subtle grid grid-cols-3 items-center px-4 shrink-0 z-10">
        {/* Left: Branding */}
        <div className="flex items-center space-x-2">
          <span className="font-mono text-xs font-bold uppercase tracking-wider text-text-primary">
            EvidenceFlow
          </span>
          <span className="flex h-2 w-2 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
          </span>
        </div>

        {/* Center: View Switcher */}
        <div className="flex justify-center">
          <nav className="flex space-x-1 bg-bg-base p-0.5 rounded border border-border-subtle">
            <button 
              onClick={() => setActiveView('timeline')}
              className={`px-3 h-6 flex items-center justify-center font-mono text-[10px] uppercase tracking-wider font-bold rounded transition-all cursor-pointer ${
                activeView === 'timeline' 
                  ? 'bg-bg-panel text-text-primary border border-border-active' 
                  : 'text-text-muted hover:text-text-primary border border-transparent'
              }`}
            >
              Timeline
            </button>
            <button 
              onClick={() => setActiveView('density')}
              className={`px-3 h-6 flex items-center justify-center font-mono text-[10px] uppercase tracking-wider font-bold rounded transition-all cursor-pointer ${
                activeView === 'density' 
                  ? 'bg-bg-panel text-text-primary border border-border-active' 
                  : 'text-text-muted hover:text-text-primary border border-transparent'
              }`}
            >
              Activity Density
            </button>
            <button 
              onClick={() => setActiveView('raw')}
              className={`px-3 h-6 flex items-center justify-center font-mono text-[10px] uppercase tracking-wider font-bold rounded transition-all cursor-pointer ${
                activeView === 'raw' 
                  ? 'bg-bg-panel text-text-primary border border-border-active' 
                  : 'text-text-muted hover:text-text-primary border border-transparent'
              }`}
            >
              Raw Parsed
            </button>
          </nav>
        </div>

        {/* Right: Controls */}
        <div className="flex items-center justify-end space-x-2">
          {/* Steg Check — image-filtered file picker */}
          <button 
            onClick={triggerStegSelect}
            className="px-2 h-7 flex items-center justify-center space-x-1.5 font-mono text-[10px] uppercase tracking-wider border border-emerald-500/30 rounded text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20 transition-colors cursor-pointer"
            title="Upload image files for steganography analysis (PNG, JPEG, BMP, GIF)"
          >
            <Image className="w-3 h-3 text-emerald-400" />
            <span>Steg Check</span>
          </button>

          {/* Export Control */}
          <div className="relative">
            <button 
              onClick={() => setShowExportMenu(!showExportMenu)}
              disabled={selectedArtifacts.length === 0}
              className={`px-2 h-7 flex items-center justify-center space-x-1.5 font-mono text-[10px] uppercase tracking-wider border border-border-subtle rounded text-text-primary bg-bg-panel hover:bg-neutral-800 transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed`}
            >
              <Download className="w-3.5 h-3.5 text-text-muted" />
              <span>Export</span>
            </button>
            {showExportMenu && (
              <div className="absolute right-0 mt-1.5 w-36 bg-bg-surface border border-border-subtle rounded shadow-lg z-50 flex flex-col py-1 font-mono text-[10px]">
                <button 
                  onClick={exportJSON}
                  className="px-3 py-1.5 text-left hover:bg-bg-panel text-text-primary cursor-pointer"
                >
                  Export JSON
                </button>
                <button 
                  onClick={exportCSV}
                  className="px-3 py-1.5 text-left hover:bg-bg-panel text-text-primary cursor-pointer"
                >
                  Export CSV
                </button>
              </div>
            )}
          </div>

          {/* Theme Toggle */}
          <button 
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="p-1.5 border border-border-subtle rounded hover:bg-bg-panel text-text-muted hover:text-text-primary transition-colors cursor-pointer"
            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          >
            {theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-text-muted" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-text-muted" />
            )}
          </button>
        </div>
      </header>

      {/* Primary Workspace Box */}
      <main className="flex-1 flex relative overflow-hidden bg-bg-base">
        
        {/* 3. EVIDENCE VIEWPORT */}
        <div className="flex-1 overflow-hidden flex flex-col p-6 min-w-0">
          
          {/* Timeline View Empty State */}
          {activeView === 'timeline' && (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 max-w-lg mx-auto space-y-4 animate-fade-in">
              <Clock className="w-12 h-12 text-text-muted/40 stroke-[1.25] mb-2" />
              <h2 className="text-sm font-bold font-mono tracking-wider text-text-primary uppercase">
                Chronological Timeline
              </h2>
              <p className="text-xs text-text-muted font-light leading-relaxed">
                A unified timeline aggregating events from all selected forensic artifacts sorted by date.
              </p>
              <div className="text-[10px] font-mono text-amber-500 bg-amber-500/10 px-3 py-1.5 rounded border border-amber-500/20 max-w-sm">
                [STUB] Chronological analysis logic is pending implementation in a future phase.
              </div>
            </div>
          )}

          {/* Activity Density View Empty State */}
          {activeView === 'density' && (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 max-w-lg mx-auto space-y-4 animate-fade-in">
              <Activity className="w-12 h-12 text-text-muted/40 stroke-[1.25] mb-2" />
              <h2 className="text-sm font-bold font-mono tracking-wider text-text-primary uppercase">
                Activity Density Heatmap
              </h2>
              <p className="text-xs text-text-muted font-light leading-relaxed">
                Visual lanes showing burst execution cycles and clusters across the forensic activity timeline.
              </p>
              <div className="text-[10px] font-mono text-amber-500 bg-amber-500/10 px-3 py-1.5 rounded border border-amber-500/20 max-w-sm">
                [STUB] Activity density graphing is pending implementation in a future phase.
              </div>
            </div>
          )}

          {/* Raw Parsed View */}
          {activeView === 'raw' && (
            <div className="flex-1 flex flex-col space-y-6 animate-fade-in h-full">
              {artifacts.length === 0 ? (
                // Ingestion prompt
                <div 
                  onClick={triggerFileSelect}
                  className="flex-1 flex flex-col items-center justify-center text-center space-y-4 cursor-pointer hover:bg-bg-surface/10 rounded-xl border border-dashed border-border-subtle p-12 transition-colors group"
                >
                  <Upload className="w-12 h-12 text-text-muted stroke-[1.25] group-hover:scale-105 transition-transform" />
                  <div className="space-y-1">
                    <h2 className="text-sm font-mono uppercase tracking-wider text-text-primary">
                      Drop Forensic Artifacts Here
                    </h2>
                    <p className="text-xs text-text-muted font-light max-w-xs leading-relaxed">
                      Drag & drop LNK, Prefetch, EVTX, Registry, or image files anywhere or click to browse.
                    </p>
                  </div>
                </div>
              ) : (
                // Loaded Raw Table interface
                <div className="flex-1 flex flex-col space-y-4 min-h-0">

                  <div className="flex items-center justify-between space-x-4 shrink-0 h-8">
                    <div className="text-[10px] font-mono text-text-muted whitespace-nowrap">
                      Showing <span className="text-emerald-500 font-bold">{filteredFindings.length}</span> of <span className="text-text-primary font-bold">{combinedFindings.length}</span> findings across <span className="text-text-primary font-bold">{selectedArtifacts.length}</span> active files (<span className="text-text-primary font-bold">{artifacts.length}</span> files loaded)
                    </div>

                    {selectedArtifacts.length > 0 && (
                      <div className="relative flex items-center flex-1">
                        <input 
                          type="text"
                          value={filterText}
                          onChange={(e) => setFilterText(e.target.value)}
                          placeholder="Filter findings (smart search)..."
                          className="w-full bg-bg-panel border border-border-subtle hover:border-border-active focus:border-emerald-500 text-text-primary text-[11px] px-3 py-1.5 pr-8 rounded font-mono placeholder:text-text-muted/40 focus:outline-none focus:ring-1 focus:ring-emerald-500/20 transition-all h-8"
                        />
                        {filterText && (
                          <button 
                            onClick={() => setFilterText('')}
                            className="absolute right-2 text-text-muted hover:text-text-primary cursor-pointer p-0.5"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}

                    {selectedArtifacts.length > 0 && (
                      <div className="flex items-center space-x-1 shrink-0">
                        {/* Grid View toggle */}
                        <div className="relative group">
                          <button 
                            onClick={() => setRawViewMode('grid')}
                            className={`p-1.5 rounded transition-all cursor-pointer ${
                              rawViewMode === 'grid' 
                                ? 'bg-bg-surface text-text-primary border border-border-active' 
                                : 'text-text-muted hover:text-text-primary border border-transparent'
                            }`}
                          >
                            <Table className="w-3.5 h-3.5" />
                          </button>
                          <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 px-2 py-1 bg-neutral-950 border border-border-subtle text-[9px] font-mono rounded opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-200 whitespace-nowrap text-text-primary z-50 shadow-md">
                            Grid View
                          </div>
                        </div>

                        {/* JSON View toggle */}
                        <div className="relative group">
                          <button 
                            onClick={() => setRawViewMode('json')}
                            className={`p-1.5 rounded transition-all cursor-pointer ${
                              rawViewMode === 'json' 
                                ? 'bg-bg-surface text-text-primary border border-border-active' 
                                : 'text-text-muted hover:text-text-primary border border-transparent'
                            }`}
                          >
                            <Braces className="w-3.5 h-3.5" />
                          </button>
                          <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 px-2 py-1 bg-neutral-950 border border-border-subtle text-[9px] font-mono rounded opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-200 whitespace-nowrap text-text-primary z-50 shadow-md">
                            JSON Payload View
                          </div>
                        </div>

                        <span className="text-text-muted/40 select-none font-mono text-xs mx-1">|</span>

                        {/* Copy JSON */}
                        <div className="relative group">
                          <button 
                            onClick={handleCopy}
                            className="p-1.5 rounded border border-transparent text-text-muted hover:text-text-primary hover:bg-bg-surface/50 transition-colors cursor-pointer"
                          >
                            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                          </button>
                          <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 px-2 py-1 bg-neutral-950 border border-border-subtle text-[9px] font-mono rounded opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity duration-200 whitespace-nowrap text-text-primary z-50 shadow-md">
                            {copied ? 'Copied!' : 'Copy JSON'}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {selectedArtifacts.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-bg-surface border border-border-subtle rounded-lg">
                      <p className="text-xs text-text-muted font-light">
                        Select one or more loaded artifacts in the Evidence Queue at the bottom to analyze findings.
                      </p>
                    </div>
                  ) : rawViewMode === 'grid' ? (
                    <div className="flex-1 min-h-0 flex flex-col space-y-4 overflow-y-auto">
                      {/* Steg Visualizer — rendered when any selected artifact is IMAGE_STEG */}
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
                        showSourceColumn={combinedFindings.some((f: any) => f.fileName)}
                      />
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col space-y-4 overflow-y-auto p-4 bg-bg-panel rounded border border-border-subtle min-h-0">
                      {selectedArtifacts.map(art => {
                        const { stats, ...rest } = art;
                        return (
                          <div key={art.fileHash} className="space-y-1.5 select-text font-mono text-[11px]">
                            <div className="text-amber-500 font-bold italic border-b border-border-subtle pb-1 text-xs select-none">
                              {art.fileName}
                            </div>
                            <pre className="text-emerald-400/90 whitespace-pre-wrap select-all leading-relaxed pl-2 pb-3">
                              {JSON.stringify(rest, null, 2)}
                            </pre>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {error && (
                    <div className="bg-red-500/10 text-red-500 border border-red-500/20 px-3 py-2 rounded text-[11px] font-mono shrink-0">
                      {error}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 6. FLOATING NOTES PANEL OVERLAY */}
        {/* notes vertical tab handle */}
        {!isNotesExpanded && (
          <button 
            onClick={() => setIsNotesExpanded(true)}
            className="absolute right-0 top-1/2 -translate-y-1/2 bg-bg-panel hover:bg-bg-panel/80 border-l border-t border-b border-border-subtle text-text-primary px-1.5 py-4 rounded-l cursor-pointer flex flex-col items-center space-y-2 select-none shadow-lg z-20 group transition-all duration-300"
          >
            <BookOpen className="w-3.5 h-3.5 text-text-muted group-hover:text-text-primary transition-colors" />
            <span className="text-[9px] font-mono tracking-wider font-bold writing-vertical uppercase text-text-muted group-hover:text-text-primary">
              Notes
            </span>
          </button>
        )}

        {/* Right side floating panel */}
        <div className={`absolute top-0 right-0 h-full bg-bg-surface border-l border-border-subtle shadow-2xl transition-all duration-300 ease-in-out z-30 flex flex-col ${
          isNotesExpanded ? 'w-[400px]' : 'w-0 overflow-hidden border-l-0'
        }`}>
          <div className="flex items-center justify-between border-b border-border-subtle px-4 h-12 shrink-0">
            <div className="flex items-center space-x-2">
              <BookOpen className="w-3.5 h-3.5 text-text-muted" />
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-text-primary">
                Analyst Notes
              </span>
            </div>
            <button 
              onClick={() => setIsNotesExpanded(false)}
              className="p-1 hover:bg-bg-panel rounded text-text-muted hover:text-text-primary transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {activeFinding ? (
              // Selected finding notes editor
              <div className="space-y-4 animate-fade-in font-mono text-xs select-text">
                <div className="bg-bg-panel border border-border-subtle p-3 rounded space-y-2">
                  <div className="text-[10px] uppercase text-text-muted font-bold">Selected Finding</div>
                  <div className="text-text-primary font-bold truncate">{activeFinding.field}</div>
                  <div className="text-text-secondary text-[11px] leading-4 h-[36px] overflow-y-auto break-all bg-bg-base px-2 py-0.5 rounded border border-border-subtle">
                    {typeof activeFinding.value === 'object' ? JSON.stringify(activeFinding.value) : String(activeFinding.value)}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-text-muted pt-1">
                    <span>Offset: {activeFinding.offset}</span>
                    <span>Confidence: {activeFinding.confidence}</span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-[10px] uppercase tracking-wider font-bold text-text-muted">
                    Forensic Notes
                  </label>
                  <textarea 
                    value={noteText}
                    onChange={(e) => handleNoteTextChange(e.target.value)}
                    placeholder="Enter analyst observations, observations details, or forensic context..."
                    className="w-full h-32 bg-bg-panel border border-border-subtle text-text-primary text-[11px] p-2.5 rounded resize-none focus:outline-none focus:border-border-active placeholder:text-text-muted/40 leading-relaxed font-mono"
                  />
                  <div className="text-[10px] text-text-muted text-right">
                    Auto-saved
                  </div>
                </div>

                {/* MITRE ATT&CK Tagging commented out per user request
                <div className="space-y-2">
                  <label className="text-[10px] uppercase tracking-wider font-bold text-text-muted block">
                    MITRE ATT&CK Tagging
                  </label>
                  <div className="space-y-1">
                    {availableMitreTags.map(tag => {
                      const isChecked = notes[selectedFindingId!]?.tags?.includes(tag.code);
                      return (
                        <div 
                          key={tag.code}
                          onClick={() => handleToggleTag(tag.code)}
                          className={`flex items-start space-x-2 p-2 border rounded cursor-pointer transition-colors ${
                            isChecked 
                              ? 'bg-neutral-800/40 border-amber-500/40 text-text-primary' 
                              : 'bg-bg-panel border-border-subtle text-text-muted hover:text-text-primary'
                          }`}
                        >
                          <div className={`mt-0.5 w-3 h-3 rounded-sm border shrink-0 flex items-center justify-center ${
                            isChecked ? 'border-amber-500 bg-amber-500/20' : 'border-border-active'
                          }`}>
                            {isChecked && <Check className="w-2.5 h-2.5 text-amber-500" />}
                          </div>
                          <div className="text-[10px] font-sans leading-tight">
                            <span className="font-mono text-amber-500 font-bold block">{tag.code}</span>
                            <span>{tag.name}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
                */}
              </div>
            ) : (
              // Empty notes state
              <div className="flex flex-col items-center justify-center text-center p-6 h-64 text-text-muted/70 space-y-3 font-mono text-xs">
                <Tag className="w-8 h-8 text-text-muted/30 stroke-[1.25]" />
                <div className="space-y-1">
                  <p className="font-bold text-[10px] uppercase text-text-muted">No Selection</p>
                  <p className="text-[11px] font-light max-w-[200px] leading-relaxed">
                    Select a finding row in the Raw Parsed Grid view to attach observations and tags.
                  </p>
                </div>
              </div>
            )}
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
                          <button 
                            onClick={() => removeArtifact(art.fileHash)}
                            className="p-1 hover:bg-neutral-800 rounded text-red-400 hover:text-red-500 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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
    </div>
  );
}

