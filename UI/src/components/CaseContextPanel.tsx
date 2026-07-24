import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Shield,
  FileText,
  Clock,
  User,
  Zap,
  CheckCircle2,
  BookOpen,
  Star,
  ShieldAlert,
  Save,
  Settings,
  X,
  Plus,
} from 'lucide-react';
import type { EFCase, CaseMetadata, CaseStatus } from '../types/case';
import { deriveWorkspaceAnalysis } from '../services/analysisService';

interface CaseContextPanelProps {
  currentCase: EFCase;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onSaveTemporaryAsCase: () => void;
  onUpdateMetadata: (updates: Partial<CaseMetadata>) => void;
  onOpenFileSelect?: () => void;
}

export function CaseContextPanel({
  currentCase,
  isCollapsed,
  onToggleCollapse,
  onSaveTemporaryAsCase,
  onUpdateMetadata,
  onOpenFileSelect,
}: CaseContextPanelProps) {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [editName, setEditName] = useState(currentCase.metadata.name);
  const [editInvestigator, setEditInvestigator] = useState(currentCase.metadata.investigator || '');
  const [editDescription, setEditDescription] = useState(currentCase.metadata.description || '');
  const [editStatus, setEditStatus] = useState<CaseStatus>(currentCase.metadata.status);
  const [isEvidenceExpanded, setIsEvidenceExpanded] = useState(true);

  // Derive quantitative metrics from the case state
  const analysis = deriveWorkspaceAnalysis(
    currentCase.findingsData?.artifacts || [],
    currentCase.analystNotes || {}
  );

  const totalFiles = currentCase.evidence?.length || 0;
  const totalFindings = analysis.findings.totalFindings;
  const uniqueTechniquesCount = analysis.mitre.uniqueTechniquesCount;
  const noteCount = analysis.analyst.annotatedFindingsCount;
  const starredCount = analysis.analyst.starredFindingsCount;
  const highSignalCount = analysis.highSignalQueue.length;

  const handleSettingsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateMetadata({
      name: editName.trim() || currentCase.metadata.name,
      investigator: editInvestigator.trim(),
      description: editDescription.trim(),
      status: editStatus,
    });
    setIsSettingsOpen(false);
  };

  const getStatusBadge = (statusVal: CaseStatus) => {
    switch (statusVal) {
      case 'active':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-950/80 text-emerald-400 border border-emerald-800/60 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
            Active
          </span>
        );
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-blue-950/80 text-blue-400 border border-blue-800/60 shrink-0">
            <CheckCircle2 className="w-2.5 h-2.5" />
            Done
          </span>
        );
      case 'archived':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-zinc-900 text-zinc-400 border border-zinc-700/60 shrink-0">
            Archived
          </span>
        );
      case 'draft':
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-950/80 text-amber-400 border border-amber-800/60 shrink-0">
            Draft
          </span>
        );
    }
  };

  if (isCollapsed) {
    return (
      <div className="w-12 bg-zinc-900/90 border-r border-zinc-800/80 flex flex-col items-center py-3 gap-4 shrink-0 transition-all">
        <button
          onClick={onToggleCollapse}
          className="p-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors cursor-pointer"
          title="Expand Case Context Panel"
        >
          <ChevronRight className="w-4 h-4 text-emerald-400" />
        </button>

        <div className="w-6 h-px bg-zinc-800"></div>

        <div
          onClick={onToggleCollapse}
          className="flex flex-col items-center gap-3 cursor-pointer group"
          title={`Active Case: ${currentCase.metadata.name}`}
        >
          <div className="w-7 h-7 rounded-md bg-emerald-950/80 border border-emerald-500/30 flex items-center justify-center text-emerald-400 group-hover:border-emerald-400 transition-colors">
            <Shield className="w-3.5 h-3.5" />
          </div>
          <span className="font-mono text-[10px] text-zinc-400 uppercase tracking-widest [writing-mode:vertical-lr] rotate-180 py-2">
            {currentCase.isTemporary ? 'TEMPORARY' : 'CASE CONTEXT'}
          </span>
        </div>
      </div>
    );
  }

  return (
    <aside className="w-80 bg-zinc-900/95 border-r border-zinc-800/80 flex flex-col shrink-0 select-none overflow-hidden transition-all shadow-xl">
      {/* Panel Header */}
      <div className="px-4 py-3 border-b border-zinc-800/80 bg-zinc-950/60 flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6 h-6 rounded bg-emerald-950 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shrink-0">
            <Shield className="w-3.5 h-3.5" />
          </div>
          <h3 className="font-mono text-xs font-semibold text-zinc-200 uppercase tracking-wider truncate">
            Case Context
          </h3>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              setEditName(currentCase.metadata.name);
              setEditInvestigator(currentCase.metadata.investigator || '');
              setEditDescription(currentCase.metadata.description || '');
              setEditStatus(currentCase.metadata.status);
              setIsSettingsOpen(true);
            }}
            className="p-1 rounded text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Case Settings"
          >
            <Settings className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={onToggleCollapse}
            className="p-1 rounded text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors cursor-pointer"
            title="Collapse Case Context Panel"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Case Identity & Temporary Banner */}
      <div className="p-4 border-b border-zinc-800/60 bg-gradient-to-b from-zinc-900 to-zinc-950/80 space-y-3">
        <div className="space-y-1">
          <div className="flex items-start justify-between gap-2">
            <h4 className="font-semibold text-zinc-100 text-sm leading-tight line-clamp-2">
              {currentCase.metadata.name}
            </h4>
            {getStatusBadge(currentCase.metadata.status)}
          </div>

          {currentCase.metadata.investigator && (
            <div className="flex items-center gap-1.5 text-xs text-zinc-400 pt-0.5">
              <User className="w-3 h-3 text-zinc-500 shrink-0" />
              <span className="truncate">{currentCase.metadata.investigator}</span>
            </div>
          )}
        </div>

        {/* Temporary Investigation Alert & Conversion Action */}
        {currentCase.isTemporary ? (
          <div className="p-2.5 rounded-lg bg-amber-950/40 border border-amber-800/60 space-y-2">
            <div className="flex items-center justify-between text-amber-300 text-xs">
              <span className="flex items-center gap-1.5 font-mono font-medium">
                <Zap className="w-3.5 h-3.5 text-amber-400" />
                Temporary Session
              </span>
              <span className="text-[10px] text-amber-400/80 font-mono">In-Memory</span>
            </div>
            <p className="text-[11px] text-zinc-400 leading-tight">
              Unsaved changes will be discarded on close.
            </p>
            <button
              onClick={onSaveTemporaryAsCase}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs transition-all shadow-[0_0_12px_rgba(16,185,129,0.2)] cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Save as Case
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between text-[11px] text-zinc-500 font-mono">
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3 text-emerald-400" />
              {new Date(currentCase.metadata.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
            <span className="text-emerald-400/90">Persisted Local DB</span>
          </div>
        )}
      </div>

      {/* Case Metrics Dashboard Grid */}
      <div className="p-4 border-b border-zinc-800/60 space-y-2">
        <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-500">
          Investigation Overview
        </span>

        <div className="grid grid-cols-2 gap-2">
          <div className="bg-zinc-950/80 border border-zinc-800/80 rounded-lg p-2.5 flex flex-col gap-0.5">
            <span className="text-[10px] font-mono text-zinc-400">Evidence Files</span>
            <div className="flex items-center justify-between">
              <span className="font-mono text-base font-bold text-zinc-100">{totalFiles}</span>
              <FileText className="w-3.5 h-3.5 text-emerald-400" />
            </div>
          </div>

          <div className="bg-zinc-950/80 border border-zinc-800/80 rounded-lg p-2.5 flex flex-col gap-0.5">
            <span className="text-[10px] font-mono text-zinc-400">Total Findings</span>
            <div className="flex items-center justify-between">
              <span className="font-mono text-base font-bold text-zinc-100">{totalFindings}</span>
              <BookOpen className="w-3.5 h-3.5 text-zinc-400" />
            </div>
          </div>

          <div className="bg-zinc-950/80 border border-zinc-800/80 rounded-lg p-2.5 flex flex-col gap-0.5">
            <span className="text-[10px] font-mono text-zinc-400">ATT&CK Techniques</span>
            <div className="flex items-center justify-between">
              <span className="font-mono text-base font-bold text-emerald-400">{uniqueTechniquesCount}</span>
              <ShieldAlert className="w-3.5 h-3.5 text-emerald-400" />
            </div>
          </div>

          <div className="bg-zinc-950/80 border border-zinc-800/80 rounded-lg p-2.5 flex flex-col gap-0.5">
            <span className="text-[10px] font-mono text-zinc-400">Notes & Starred</span>
            <div className="flex items-center justify-between">
              <span className="font-mono text-base font-bold text-amber-400">
                {noteCount} / {starredCount}
              </span>
              <Star className="w-3.5 h-3.5 text-amber-400" />
            </div>
          </div>
        </div>

        {highSignalCount > 0 && (
          <div className="px-2.5 py-1.5 rounded bg-rose-950/40 border border-rose-800/50 flex items-center justify-between text-xs font-mono">
            <span className="text-rose-300">High-Signal Findings</span>
            <span className="font-bold text-rose-400">{highSignalCount}</span>
          </div>
        )}
      </div>

      {/* Case Evidence Inventory List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
        <div
          onClick={() => setIsEvidenceExpanded(!isEvidenceExpanded)}
          className="flex items-center justify-between text-[11px] font-mono uppercase tracking-widest text-zinc-400 cursor-pointer hover:text-zinc-200"
        >
          <span>Evidence Inventory ({totalFiles})</span>
          <ChevronRight className={`w-3.5 h-3.5 transition-transform ${isEvidenceExpanded ? 'rotate-90' : ''}`} />
        </div>

        {isEvidenceExpanded && (
          <div className="space-y-2">
            {totalFiles === 0 ? (
              <div className="py-6 px-3 border border-dashed border-zinc-800 rounded-lg text-center space-y-2 bg-zinc-950/40">
                <p className="text-xs text-zinc-500">No evidence ingested yet.</p>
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
                  className="p-2.5 rounded-lg bg-zinc-950/60 border border-zinc-800/80 hover:border-zinc-700 transition-colors space-y-1"
                >
                  <div className="flex items-center justify-between text-xs text-zinc-200">
                    <span className="font-medium truncate max-w-[170px]" title={item.fileName}>
                      {item.fileName}
                    </span>
                    <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-zinc-800 text-zinc-400">
                      {item.fileType}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                    <span>{(item.fileSize / 1024).toFixed(1)} KB</span>
                    <span className="truncate max-w-[110px]" title={item.fileHash}>
                      SHA: {item.fileHash.slice(0, 8)}...
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Settings Modal */}
      {isSettingsOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in duration-150">
            <div className="px-5 py-3 border-b border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-emerald-400" />
                <h3 className="font-mono text-xs font-semibold text-zinc-100 uppercase tracking-wider">
                  Case Settings
                </h3>
              </div>
              <button
                onClick={() => setIsSettingsOpen(false)}
                className="text-zinc-400 hover:text-zinc-200 p-1 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSettingsSubmit} className="p-5 space-y-4 text-sm">
              <div className="space-y-1">
                <label className="block text-xs font-mono text-zinc-400">Case Title</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-mono text-zinc-400">Investigator</label>
                <input
                  type="text"
                  value={editInvestigator}
                  onChange={e => setEditInvestigator(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-mono text-zinc-400">Status</label>
                <select
                  value={editStatus}
                  onChange={e => setEditStatus(e.target.value as CaseStatus)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100 focus:outline-none focus:border-emerald-500"
                >
                  <option value="active">Active</option>
                  <option value="draft">Draft</option>
                  <option value="completed">Completed</option>
                  <option value="archived">Archived</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-mono text-zinc-400">Scope Notes</label>
                <textarea
                  rows={3}
                  value={editDescription}
                  onChange={e => setEditDescription(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100 focus:outline-none focus:border-emerald-500 resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3 border-t border-zinc-800/80">
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg bg-zinc-800 text-zinc-300 text-xs font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-semibold cursor-pointer"
                >
                  Save Settings
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </aside>
  );
}
