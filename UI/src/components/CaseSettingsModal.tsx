import React, { useState, useEffect } from 'react';
import { Settings, X } from 'lucide-react';
import type { EFCase, CaseMetadata, CaseStatus } from '../types/case';

interface CaseSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentCase: EFCase | null;
  onUpdateMetadata: (updates: Partial<CaseMetadata>) => void;
}

export function CaseSettingsModal({
  isOpen,
  onClose,
  currentCase,
  onUpdateMetadata,
}: CaseSettingsModalProps) {
  const [editName, setEditName] = useState('');
  const [editInvestigator, setEditInvestigator] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editStatus, setEditStatus] = useState<CaseStatus>('draft');

  useEffect(() => {
    if (isOpen && currentCase) {
      setEditName(currentCase.metadata.name);
      setEditInvestigator(currentCase.metadata.investigator || '');
      setEditDescription(currentCase.metadata.description || '');
      setEditStatus(currentCase.metadata.status);
    }
  }, [isOpen, currentCase]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown, true);
    }
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen || !currentCase) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateMetadata({
      name: editName.trim() || currentCase.metadata.name,
      investigator: editInvestigator.trim(),
      description: editDescription.trim(),
      status: editStatus,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 font-mono select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm bg-bg-surface border border-border-subtle rounded-xl shadow-2xl overflow-hidden font-mono text-xs text-text-primary animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-3 border-b border-border-subtle bg-bg-panel flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-emerald-400" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-text-primary">
              Case Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-text-muted hover:text-text-primary rounded transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="space-y-1">
            <label className="block text-[11px] text-text-muted uppercase tracking-wider font-semibold">
              Case Title *
            </label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full bg-bg-base border border-border-subtle rounded-lg px-3 py-2 text-text-primary placeholder-text-muted focus:outline-none focus:border-emerald-500 font-mono text-xs transition-colors"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] text-text-muted uppercase tracking-wider font-semibold">
              Investigator
            </label>
            <input
              type="text"
              value={editInvestigator}
              onChange={(e) => setEditInvestigator(e.target.value)}
              placeholder="e.g. Lead Analyst"
              className="w-full bg-bg-base border border-border-subtle rounded-lg px-3 py-2 text-text-primary placeholder-text-muted focus:outline-none focus:border-emerald-500 font-mono text-xs transition-colors"
            />
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] text-text-muted uppercase tracking-wider font-semibold">
              Status
            </label>
            <select
              value={editStatus}
              onChange={(e) => setEditStatus(e.target.value as CaseStatus)}
              className="w-full bg-bg-base border border-border-subtle rounded-lg px-3 py-2 text-text-primary focus:outline-none focus:border-emerald-500 font-mono text-xs transition-colors cursor-pointer"
            >
              <option value="active">Active</option>
              <option value="draft">Draft</option>
              <option value="completed">Completed</option>
              <option value="archived">Archived</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="block text-[11px] text-text-muted uppercase tracking-wider font-semibold">
              Scope Notes
            </label>
            <textarea
              rows={3}
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
              placeholder="Case scope, objectives, or brief notes..."
              className="w-full bg-bg-base border border-border-subtle rounded-lg px-3 py-2 text-text-primary placeholder-text-muted focus:outline-none focus:border-emerald-500 font-mono text-xs resize-none transition-colors"
            />
          </div>

          {/* Form Actions */}
          <div className="pt-2 flex items-center justify-end gap-2 border-t border-border-subtle">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg bg-bg-panel border border-border-subtle text-text-muted hover:text-text-primary text-xs font-mono transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs font-mono transition-colors cursor-pointer"
            >
              Save Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
