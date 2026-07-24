import { useState, useMemo } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Clock,
  User,
  Zap,
  Save,
  Settings,
  Plus,
} from 'lucide-react';
import type { EFCase, CaseStatus } from '../types/case';
import { deriveWorkspaceAnalysis } from '../services/analysisService';

interface CaseContextPanelProps {
  currentCase: EFCase;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onSaveTemporaryAsCase: () => void;
  onOpenSettings?: () => void;
  onOpenFileSelect?: () => void;
}

export function CaseContextPanel({
  currentCase,
  isCollapsed,
  onToggleCollapse,
  onSaveTemporaryAsCase,
  onOpenSettings,
  onOpenFileSelect,
}: CaseContextPanelProps) {
  const [isEvidenceExpanded, setIsEvidenceExpanded] = useState(true);

  // Derive quantitative metrics from the case state (memoized for performance)
  const analysis = useMemo(
    () =>
      deriveWorkspaceAnalysis(
        currentCase.findingsData?.artifacts || [],
        currentCase.analystNotes || {}
      ),
    [currentCase.findingsData?.artifacts, currentCase.analystNotes]
  );

  const totalFiles = currentCase.evidence?.length || 0;
  const totalFindings = analysis.findings.totalFindings;
  const uniqueTechniquesCount = analysis.mitre.uniqueTechniquesCount;
  const noteCount = analysis.analyst.annotatedFindingsCount;
  const starredCount = analysis.analyst.starredFindingsCount;
  const highSignalCount = analysis.highSignalQueue.length;

  const getStatusBadge = (statusVal: CaseStatus) => {
    switch (statusVal) {
      case 'active':
        return (
          <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-emerald-400">
            Active
          </span>
        );
      case 'completed':
        return (
          <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-emerald-400">
            Completed
          </span>
        );
      case 'archived':
        return (
          <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-text-muted">
            Archived
          </span>
        );
      case 'draft':
      default:
        return (
          <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-emerald-400/80">
            Draft
          </span>
        );
    }
  };

  return (
    <aside className="w-80 h-full bg-bg-surface flex flex-col shrink-0 select-none overflow-hidden font-mono relative">
      {/* Collapsed Bar Overlay (fades in when panel shrinks to w-10) */}
      <div
        className={`absolute inset-y-0 left-0 w-10 bg-bg-surface flex flex-col items-center py-3 gap-4 z-20 transition-opacity duration-200 ${
          isCollapsed ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          className="p-1 rounded text-text-muted hover:text-text-primary transition-colors cursor-pointer"
          title="Expand Case Context Panel"
        >
          <ChevronRight className="w-4 h-4 text-emerald-400" />
        </button>

        <div className="w-4 h-px bg-border-subtle"></div>

        <div
          onClick={onToggleCollapse}
          className="flex flex-col items-center gap-3 cursor-pointer group"
          title={`Active Case: ${currentCase.metadata.name}`}
        >
          <span className="text-[10px] text-text-muted uppercase tracking-widest [writing-mode:vertical-lr] rotate-180 py-2 group-hover:text-emerald-400 transition-colors">
            {currentCase.isTemporary ? 'TEMPORARY' : 'CASE CONTEXT'}
          </span>
        </div>
      </div>

      {/* Expanded Content Wrapper (fades smoothly during collapse & expand) */}
      <div
        className={`w-80 h-full flex flex-col shrink-0 transition-opacity duration-200 ${
          isCollapsed ? 'opacity-0 pointer-events-none' : 'opacity-100 pointer-events-auto'
        }`}
      >
        {/* Panel Header */}
        <div className="px-4 py-3 border-b border-border-subtle flex items-center justify-between">
          <h3 className="text-xs font-semibold text-text-primary uppercase tracking-wider truncate">
            Case Context
          </h3>

          <div className="flex items-center gap-1">
            <button
              onClick={onOpenSettings}
              className="p-1 rounded text-text-muted hover:text-text-primary transition-colors cursor-pointer"
              title="Case Settings"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={onToggleCollapse}
              className="p-1 rounded text-text-muted hover:text-text-primary transition-colors cursor-pointer"
              title="Collapse Case Context Panel"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>

      {/* Case Identity & Status */}
      <div className="p-4 border-b border-border-subtle space-y-3">
        <div className="space-y-1">
          <div className="flex items-start justify-between gap-2">
            <h4 className="font-bold text-text-primary text-xs leading-tight line-clamp-2">
              {currentCase.metadata.name}
            </h4>
            {getStatusBadge(currentCase.metadata.status)}
          </div>

          {currentCase.metadata.investigator && (
            <div className="flex items-center gap-1.5 text-[11px] text-text-muted pt-0.5">
              <User className="w-3 h-3 text-text-muted shrink-0" />
              <span className="truncate">{currentCase.metadata.investigator}</span>
            </div>
          )}
        </div>

        {/* Temporary Investigation Alert & Conversion Action */}
        {currentCase.isTemporary ? (
          <div className="pt-2 border-t border-border-subtle/50 space-y-2">
            <div className="flex items-center justify-between text-xs text-text-muted">
              <span className="flex items-center gap-1 font-medium">
                <Zap className="w-3.5 h-3.5 text-emerald-400" />
                Temporary Session
              </span>
              <span className="text-[10px] text-text-muted">In-Memory</span>
            </div>
            <button
              onClick={onSaveTemporaryAsCase}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs transition-colors cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Save as Case
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between text-[11px] text-text-muted font-mono pt-1">
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3 text-emerald-400" />
              {new Date(currentCase.metadata.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
            <span className="text-emerald-400">Persisted</span>
          </div>
        )}
      </div>

      {/* Case Metrics Dashboard Grid */}
      <div className="p-4 border-b border-border-subtle space-y-2">
        <span className="text-[10px] uppercase tracking-widest text-text-muted">
          Overview
        </span>

        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between text-text-secondary">
            <span>Evidence Files</span>
            <span className="font-bold text-text-primary">{totalFiles}</span>
          </div>

          <div className="flex items-center justify-between text-text-secondary">
            <span>Total Findings</span>
            <span className="font-bold text-text-primary">{totalFindings}</span>
          </div>

          <div className="flex items-center justify-between text-text-secondary">
            <span>ATT&CK Techniques</span>
            <span className="font-bold text-emerald-400">{uniqueTechniquesCount}</span>
          </div>

          <div className="flex items-center justify-between text-text-secondary">
            <span>Notes & Starred</span>
            <span className="font-bold text-emerald-400">{noteCount} / {starredCount}</span>
          </div>

          {highSignalCount > 0 && (
            <div className="flex items-center justify-between text-emerald-400 pt-1.5 border-t border-border-subtle/50 font-semibold">
              <span>High-Signal Findings</span>
              <span>{highSignalCount}</span>
            </div>
          )}
        </div>
      </div>

      {/* Case Evidence Inventory List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
        <div
          onClick={() => setIsEvidenceExpanded(!isEvidenceExpanded)}
          className="flex items-center justify-between text-[11px] uppercase tracking-widest text-text-muted cursor-pointer hover:text-text-primary"
        >
          <span>Evidence Inventory ({totalFiles})</span>
          <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isEvidenceExpanded ? 'rotate-90' : ''}`} />
        </div>

        {isEvidenceExpanded && (
          <div className="space-y-1">
            {totalFiles === 0 ? (
              <div className="py-4 text-center space-y-1">
                <p className="text-xs text-text-muted">No evidence loaded.</p>
                {onOpenFileSelect && (
                  <button
                    onClick={onOpenFileSelect}
                    className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 font-mono cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Evidence
                  </button>
                )}
              </div>
            ) : (
              currentCase.evidence.map(item => (
                <div
                  key={item.id}
                  className="py-2 border-b border-border-subtle/40 flex items-center justify-between text-xs"
                >
                  <div className="space-y-0.5 truncate pr-2">
                    <div className="font-medium text-text-primary truncate" title={item.fileName}>
                      {item.fileName}
                    </div>
                    <div className="text-[10px] text-text-muted">
                      {(item.fileSize / 1024).toFixed(1)} KB · SHA: {item.fileHash.slice(0, 8)}...
                    </div>
                  </div>
                  <span className="text-[10px] uppercase font-mono px-1 py-0.5 rounded bg-bg-panel text-text-muted shrink-0">
                    {item.fileType}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
      </div>
    </aside>
  );
}
