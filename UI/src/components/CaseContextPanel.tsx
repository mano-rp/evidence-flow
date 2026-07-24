import React, { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Shield,
  Clock,
  User,
  Zap,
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

  if (isCollapsed) {
    return (
      <div className="w-10 h-full bg-bg-surface border-r border-border-subtle flex flex-col items-center py-3 gap-4 shrink-0 font-mono">
        <button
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
    );
  }

  return (
    <aside className="w-80 h-full bg-bg-surface border-r border-border-subtle flex flex-col shrink-0 select-none overflow-hidden font-mono">
      {/* Panel Header */}
      <div className="px-4 py-3 border-b border-border-subtle flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <Shield className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          <h3 className="text-xs font-semibold text-text-primary uppercase tracking-wider truncate">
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

      {/* Settings Modal */}
      {isSettingsOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-bg-surface border border-border-subtle rounded-lg w-full max-w-sm p-5 space-y-4 shadow-2xl animate-fade-in font-mono text-xs text-text-primary">
            <div className="flex items-center justify-between border-b border-border-subtle pb-2">
              <div className="flex items-center gap-2">
                <Settings className="w-4 h-4 text-emerald-400" />
                <span className="text-xs uppercase font-bold text-text-primary tracking-wider">
                  Case Settings
                </span>
              </div>
              <button
                onClick={() => setIsSettingsOpen(false)}
                className="text-text-muted hover:text-text-primary p-0.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSettingsSubmit} className="space-y-3">
              <div className="space-y-1">
                <label className="block text-text-muted">Case Title *</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  className="w-full bg-bg-base border border-border-subtle rounded px-2.5 py-1.5 text-text-primary placeholder-text-muted focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-text-muted">Investigator</label>
                <input
                  type="text"
                  value={editInvestigator}
                  onChange={e => setEditInvestigator(e.target.value)}
                  className="w-full bg-bg-base border border-border-subtle rounded px-2.5 py-1.5 text-text-primary placeholder-text-muted focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-text-muted">Status</label>
                <select
                  value={editStatus}
                  onChange={e => setEditStatus(e.target.value as CaseStatus)}
                  className="w-full bg-bg-base border border-border-subtle rounded px-2.5 py-1.5 text-text-primary focus:outline-none focus:border-emerald-500"
                >
                  <option value="active">Active</option>
                  <option value="draft">Draft</option>
                  <option value="completed">Completed</option>
                  <option value="archived">Archived</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-text-muted">Scope Notes</label>
                <textarea
                  rows={3}
                  value={editDescription}
                  onChange={e => setEditDescription(e.target.value)}
                  className="w-full bg-bg-base border border-border-subtle rounded px-2.5 py-1.5 text-text-primary placeholder-text-muted focus:outline-none focus:border-emerald-500 resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(false)}
                  className="px-3 py-1 rounded bg-bg-panel text-text-muted hover:text-text-primary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold cursor-pointer"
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
