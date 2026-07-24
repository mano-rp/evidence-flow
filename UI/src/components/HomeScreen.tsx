import React, { useState } from 'react';
import {
  ShieldAlert,
  Plus,
  Zap,
  Clock,
  FolderOpen,
  Trash2,
  ChevronRight,
  FileText,
  Search,
  User,
  Database,
  CheckCircle2,
} from 'lucide-react';
import type { RecentCaseHeader, CreateCaseParams, CaseStatus } from '../types/case';

interface HomeScreenProps {
  recentCases: RecentCaseHeader[];
  isLoading: boolean;
  onStartNewCase: (params: CreateCaseParams) => void;
  onStartTemporaryInvestigation: () => void;
  onOpenCase: (id: string) => void;
  onDeleteCase: (id: string) => void;
}

export function HomeScreen({
  recentCases,
  isLoading,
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
  const [searchFilter, setSearchFilter] = useState('');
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

  const filteredCases = recentCases.filter(c =>
    c.name.toLowerCase().includes(searchFilter.toLowerCase()) ||
    (c.investigator && c.investigator.toLowerCase().includes(searchFilter.toLowerCase()))
  );

  const formatTimestamp = (ts: number) => {
    if (!ts) return 'Unknown';
    const now = Date.now();
    const diffMs = now - ts;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const getStatusBadge = (statusVal: CaseStatus) => {
    switch (statusVal) {
      case 'active':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded bg-emerald-950/80 text-emerald-400 border border-emerald-800/60">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
            Active
          </span>
        );
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded bg-blue-950/80 text-blue-400 border border-blue-800/60">
            <CheckCircle2 className="w-3 h-3" />
            Completed
          </span>
        );
      case 'archived':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded bg-zinc-900 text-zinc-400 border border-zinc-700/60">
            Archived
          </span>
        );
      case 'draft':
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded bg-amber-950/80 text-amber-400 border border-amber-800/60">
            Draft
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col font-sans select-none">
      {/* Top Brand Bar */}
      <header className="border-b border-zinc-800/80 bg-zinc-900/60 backdrop-blur-md px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-950 border border-emerald-500/40 flex items-center justify-center text-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.15)]">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-mono text-lg font-semibold tracking-wider text-zinc-100">
                EVIDENCE<span className="text-emerald-400">FLOW</span>
              </h1>
              <span className="text-[10px] uppercase font-mono tracking-widest px-1.5 py-0.5 rounded bg-emerald-950/80 text-emerald-400 border border-emerald-800/50">
                v0.2 Case Engine
              </span>
            </div>
            <p className="text-xs text-zinc-400">Browser-native DFIR artifact workbench & persistent investigation environment</p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-mono text-zinc-400 bg-zinc-900/80 px-3 py-1.5 rounded-md border border-zinc-800">
          <Database className="w-3.5 h-3.5 text-emerald-400" />
          <span>Local IndexedDB Persistence</span>
        </div>
      </header>

      {/* Main Content Body */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-6 py-10 flex flex-col gap-10">
        {/* Hero & Quick Actions */}
        <section className="flex flex-col md:flex-row gap-6 justify-between items-start md:items-center bg-gradient-to-br from-zinc-900/80 to-zinc-950 border border-zinc-800/80 rounded-xl p-6 shadow-xl relative overflow-hidden">
          <div className="absolute -top-24 -left-24 w-60 h-60 bg-emerald-500/5 rounded-full blur-3xl pointer-events-none"></div>

          <div className="space-y-1 max-w-xl z-10">
            <h2 className="text-xl font-semibold text-zinc-100 flex items-center gap-2">
              Start an Investigation
            </h2>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Create a persistent case saved automatically in your browser, or launch an immediate in-memory session for scratch analysis.
            </p>
          </div>

          <div className="flex items-center gap-3 z-10 w-full md:w-auto">
            <button
              onClick={() => {
                setCaseName(`Incident ${new Date().toISOString().slice(0, 10)}`);
                setIsModalOpen(true);
              }}
              className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-medium text-sm transition-all shadow-[0_0_20px_rgba(16,185,129,0.25)] hover:shadow-[0_0_25px_rgba(16,185,129,0.4)] cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              New Case
            </button>

            <button
              onClick={onStartTemporaryInvestigation}
              className="flex-1 md:flex-none inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-zinc-100 border border-zinc-700/80 font-medium text-sm transition-all cursor-pointer"
              title="Launch instant in-memory investigation session"
            >
              <Zap className="w-4 h-4 text-amber-400" />
              Temporary Session
            </button>
          </div>
        </section>

        {/* Recent Cases Section */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-4 border-b border-zinc-800/80 pb-3">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-semibold text-zinc-200 uppercase tracking-wider font-mono">
                Recent Cases ({recentCases.length})
              </h3>
            </div>

            {recentCases.length > 0 && (
              <div className="relative w-64">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter cases..."
                  value={searchFilter}
                  onChange={e => setSearchFilter(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-md pl-8 pr-3 py-1 text-xs text-zinc-200 placeholder-zinc-500 focus:outline-none focus:border-emerald-500/60"
                />
              </div>
            )}
          </div>

          {isLoading ? (
            <div className="py-16 text-center text-zinc-500 font-mono text-xs flex items-center justify-center gap-2">
              <div className="w-4 h-4 border-2 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
              Loading recent cases...
            </div>
          ) : filteredCases.length === 0 ? (
            <div className="py-14 border border-dashed border-zinc-800/80 rounded-xl text-center bg-zinc-900/30 flex flex-col items-center justify-center gap-3">
              <div className="w-10 h-10 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center text-zinc-500">
                <FolderOpen className="w-5 h-5" />
              </div>
              <div className="space-y-1 max-w-sm">
                <p className="text-sm text-zinc-300 font-medium">
                  {recentCases.length === 0 ? 'No persistent cases found' : 'No matching cases'}
                </p>
                <p className="text-xs text-zinc-500">
                  {recentCases.length === 0
                    ? 'Create a new case to start building a browser-local persistent investigation.'
                    : 'Try clearing your filter text.'}
                </p>
              </div>
              {recentCases.length === 0 && (
                <button
                  onClick={() => setIsModalOpen(true)}
                  className="mt-2 text-xs text-emerald-400 hover:text-emerald-300 font-medium underline flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Create First Case
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredCases.map(c => (
                <div
                  key={c.id}
                  className="group bg-zinc-900/60 hover:bg-zinc-900 border border-zinc-800/80 hover:border-emerald-500/50 rounded-xl p-4 transition-all duration-150 flex flex-col justify-between gap-4 shadow-md relative"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <h4
                        onClick={() => onOpenCase(c.id)}
                        className="font-medium text-zinc-100 text-sm group-hover:text-emerald-300 transition-colors cursor-pointer flex items-center gap-2 line-clamp-1"
                      >
                        <FileText className="w-4 h-4 text-emerald-500/80 shrink-0" />
                        {c.name}
                      </h4>
                      {getStatusBadge(c.status)}
                    </div>

                    {c.investigator && (
                      <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                        <User className="w-3 h-3 text-zinc-500" />
                        <span>{c.investigator}</span>
                      </div>
                    )}
                  </div>

                  {/* Case Metrics Row */}
                  <div className="pt-3 border-t border-zinc-800/60 flex items-center justify-between text-xs text-zinc-400 font-mono">
                    <div className="flex items-center gap-4">
                      <span><strong className="text-zinc-200">{c.evidenceCount}</strong> files</span>
                      <span><strong className="text-zinc-200">{c.findingCount}</strong> findings</span>
                      {c.noteCount > 0 && <span><strong className="text-emerald-400">{c.noteCount}</strong> notes</span>}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-zinc-500">{formatTimestamp(c.updatedAt)}</span>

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
                        className={`p-1.5 rounded transition-colors cursor-pointer ${
                          deletingId === c.id
                            ? 'bg-rose-950 text-rose-400 border border-rose-800'
                            : 'text-zinc-500 hover:text-rose-400 hover:bg-zinc-800'
                        }`}
                        title={deletingId === c.id ? 'Click again to confirm deletion' : 'Delete case'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        onClick={() => onOpenCase(c.id)}
                        className="inline-flex items-center gap-1 text-xs text-emerald-400 hover:text-emerald-300 font-medium px-2.5 py-1 rounded bg-emerald-950/60 hover:bg-emerald-950 border border-emerald-800/60 transition-colors cursor-pointer"
                      >
                        Open
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      {/* New Case Creation Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl w-full max-w-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 border-b border-zinc-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-emerald-400" />
                <h3 className="font-mono text-sm font-semibold text-zinc-100 uppercase tracking-wider">
                  Create New Case
                </h3>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-zinc-400 hover:text-zinc-200 text-xs font-mono p-1 rounded hover:bg-zinc-800"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-6 space-y-4 text-sm">
              <div className="space-y-1">
                <label className="block text-xs font-mono text-zinc-400">
                  Case Name <span className="text-emerald-400">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Incident 2026-07-25: Workstation Alpha"
                  value={caseName}
                  onChange={e => setCaseName(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-emerald-500"
                  autoFocus
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-mono text-zinc-400">
                  Investigator / Lead Analyst
                </label>
                <input
                  type="text"
                  placeholder="e.g. Lead Analyst Jane Doe"
                  value={investigator}
                  onChange={e => setInvestigator(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-emerald-500"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-mono text-zinc-400">
                  Status
                </label>
                <select
                  value={status}
                  onChange={e => setStatus(e.target.value as CaseStatus)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100 focus:outline-none focus:border-emerald-500"
                >
                  <option value="active">Active Investigation</option>
                  <option value="draft">Draft</option>
                  <option value="completed">Completed</option>
                  <option value="archived">Archived</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-mono text-zinc-400">
                  Scope / Description
                </label>
                <textarea
                  rows={3}
                  placeholder="Brief context regarding affected assets, timeframe, or target systems..."
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-emerald-500 resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-3 border-t border-zinc-800/80">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 text-xs font-medium transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!caseName.trim()}
                  className="px-5 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 text-xs font-semibold transition-all shadow-[0_0_15px_rgba(16,185,129,0.2)] cursor-pointer"
                >
                  Create & Open Case
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
