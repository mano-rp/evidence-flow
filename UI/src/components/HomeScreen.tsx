import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  ChevronRight,
  Sun,
  Moon,
  X,
  Activity,
} from 'lucide-react';
import type { RecentCaseHeader, CreateCaseParams, CaseStatus } from '../types/case';

interface HomeScreenProps {
  recentCases: RecentCaseHeader[];
  isLoading: boolean;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onStartNewCase: (params: CreateCaseParams) => void;
  onStartTemporaryInvestigation: () => void;
  onOpenCase: (id: string) => void;
  onDeleteCase: (id: string) => void;
}

function IncognitoIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2 10h20" />
      <path d="M6 10v-1a6 6 0 0 1 12 0v1" />
      <circle cx="8" cy="16" r="3" />
      <circle cx="16" cy="16" r="3" />
      <path d="M11 16h2" />
    </svg>
  );
}

export function HomeScreen({
  recentCases,
  isLoading,
  theme,
  onToggleTheme,
  onStartNewCase,
  onStartTemporaryInvestigation,
  onOpenCase,
  onDeleteCase,
}: HomeScreenProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [caseName, setCaseName] = useState('');
  const [investigator, setInvestigator] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<CaseStatus>('active');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!caseName.trim()) return;

    onStartNewCase({
      name: caseName.trim(),
      investigator: investigator.trim(),
      description: description.trim(),
      status,
    });

    setIsModalOpen(false);
    setCaseName('');
    setInvestigator('');
    setDescription('');
    setStatus('active');
  };

  const formatDate = (ts: number) => {
    if (!ts) return '';
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  };

  return (
    <div className="min-h-screen w-full bg-bg-base text-text-primary font-mono select-none flex flex-col items-center justify-center p-6">
      {/* Centered Main Stack */}
      <div className="w-full max-w-sm flex flex-col items-center text-center space-y-8 animate-fade-in">
        
        {/* Brand Header */}
        <div className="space-y-1">
          <div className="flex items-center justify-center gap-2">
            <Activity className="w-5 h-5 text-emerald-500" />
            <h1 className="text-xl font-bold tracking-widest uppercase text-text-primary">
              EVIDENCE<span className="text-emerald-400">FLOW</span>
            </h1>
          </div>
          <p className="text-[11px] text-text-muted tracking-wider uppercase">
            DFIR Artifact Workbench
          </p>
        </div>

        <div className="w-12 h-px bg-border-subtle"></div>

        {/* Vertically Stacked Actions (Liney, No outline boxes or glows) */}
        <div className="flex flex-col items-center gap-4 w-full">
          <button
            onClick={() => {
              setCaseName(`Incident ${new Date().toISOString().slice(0, 10)}`);
              setIsModalOpen(true);
            }}
            className="group flex items-center gap-2 text-sm font-medium text-text-primary hover:text-emerald-400 transition-colors cursor-pointer py-1"
          >
            <Plus className="w-4 h-4 text-emerald-500 group-hover:scale-110 transition-transform" />
            <span>New Case</span>
          </button>

          <button
            onClick={onStartTemporaryInvestigation}
            className="group flex items-center gap-2 text-sm font-medium text-text-primary hover:text-emerald-400 transition-colors cursor-pointer py-1"
          >
            <IncognitoIcon className="w-4 h-4 text-text-muted group-hover:text-emerald-400 transition-colors" />
            <span>Temporary Session</span>
          </button>
        </div>

        <div className="w-12 h-px bg-border-subtle"></div>

        {/* Minimal Recent Cases Section */}
        <div className="w-full space-y-3 pt-1">
          <div className="text-[11px] uppercase tracking-widest text-text-muted">
            Recent Cases
          </div>

          {isLoading ? (
            <div className="text-xs text-text-muted py-2">Loading...</div>
          ) : recentCases.length === 0 ? (
            <div className="text-xs text-text-muted py-1">None</div>
          ) : (
            <div className="flex flex-col divide-y divide-border-subtle/50 text-xs text-left w-full">
              {recentCases.slice(0, 5).map(c => (
                <div
                  key={c.id}
                  className="py-2 flex items-center justify-between gap-3 group hover:text-emerald-400 transition-colors"
                >
                  <button
                    onClick={() => onOpenCase(c.id)}
                    className="flex-1 min-w-0 p-0 flex items-center text-left text-xs font-medium text-text-primary group-hover:text-emerald-400 cursor-pointer leading-none"
                  >
                    <span className="truncate leading-none">{c.name}</span>
                  </button>

                  <div className="flex items-center gap-3 shrink-0 text-xs text-text-muted leading-none">
                    <span className="inline-flex items-center tabular-nums leading-none">
                      {formatDate(c.updatedAt)}
                    </span>

                    <button
                      onClick={e => {
                        e.stopPropagation();
                        if (deletingId === c.id) {
                          onDeleteCase(c.id);
                          setDeletingId(null);
                        } else {
                          setDeletingId(c.id);
                        }
                      }}
                      onMouseLeave={() => setDeletingId(null)}
                      className={`p-0 inline-flex items-center justify-center -translate-y-[1.5px] hover:text-rose-400 transition-colors cursor-pointer leading-none ${
                        deletingId === c.id ? 'text-rose-400 font-bold translate-y-0' : ''
                      }`}
                      title={deletingId === c.id ? 'Confirm delete' : 'Delete case'}
                    >
                      {deletingId === c.id ? 'confirm?' : <Trash2 className="w-3 h-3 block" />}
                    </button>

                    <button
                      onClick={() => onOpenCase(c.id)}
                      className="p-0 inline-flex items-center justify-center -translate-y-[1.5px] hover:text-emerald-400 cursor-pointer leading-none"
                      title="Open case"
                    >
                      <ChevronRight className="w-3 h-3 block" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="w-12 h-px bg-border-subtle"></div>

        {/* Minimal Theme Toggle in Center */}
        <button
          onClick={onToggleTheme}
          className="flex items-center gap-2 text-xs text-text-muted hover:text-text-primary transition-colors cursor-pointer py-1"
          title="Toggle Light / Dark mode (Shortcut: T)"
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          <span>{theme === 'dark' ? 'Dark' : 'Light'} Mode (T)</span>
        </button>
      </div>

      {/* Minimal New Case Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-bg-surface border border-border-subtle rounded-lg w-full max-w-sm p-5 space-y-4 shadow-2xl animate-fade-in">
            <div className="flex items-center justify-between border-b border-border-subtle pb-2">
              <span className="text-xs uppercase font-bold text-text-primary tracking-wider">
                New Case
              </span>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-text-muted hover:text-text-primary p-0.5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="block text-text-muted">Case Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Incident Alpha"
                  value={caseName}
                  onChange={e => setCaseName(e.target.value)}
                  className="w-full bg-bg-base border border-border-subtle rounded px-2.5 py-1.5 text-text-primary placeholder-text-muted focus:outline-none focus:border-emerald-500"
                  autoFocus
                />
              </div>

              <div className="space-y-1">
                <label className="block text-text-muted">Investigator</label>
                <input
                  type="text"
                  placeholder="e.g. Analyst"
                  value={investigator}
                  onChange={e => setInvestigator(e.target.value)}
                  className="w-full bg-bg-base border border-border-subtle rounded px-2.5 py-1.5 text-text-primary placeholder-text-muted focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-border-subtle">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3 py-1 rounded bg-bg-panel text-text-muted hover:text-text-primary cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!caseName.trim()}
                  className="px-3.5 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold disabled:opacity-50 cursor-pointer"
                >
                  Create & Open
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
