import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Search, X, Plus, Check, ExternalLink, ShieldAlert, Filter, ChevronDown } from 'lucide-react';
import { 
  searchTechniques, 
  getAllTactics, 
  type MitreTechnique 
} from '../services/mitreService';
import { useDebouncedValue } from '../hooks/useDebouncedValue';

interface MitrePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  attachedTechniqueIds: string[];
  onAttachTechnique: (techniqueId: string) => void;
  onDetachTechnique: (techniqueId: string) => void;
  findingField?: string;
}

// ─── Technique Picker Item ───────────────────────────────────────────────────
interface TechniquePickerItemProps {
  tech: MitreTechnique;
  isAttached: boolean;
  isExpanded: boolean;
  onToggleExpand: (techId: string) => void;
  onAttachTechnique: (id: string) => void;
  onDetachTechnique: (id: string) => void;
}

const TechniquePickerItem = React.memo<TechniquePickerItemProps>(({
  tech,
  isAttached,
  isExpanded,
  onToggleExpand,
  onAttachTechnique,
  onDetachTechnique,
}) => {
  const handleToggle = useCallback(() => onToggleExpand(tech.id), [onToggleExpand, tech.id]);
  const handleAttach = useCallback(() => onAttachTechnique(tech.id), [onAttachTechnique, tech.id]);
  const handleDetach = useCallback(() => onDetachTechnique(tech.id), [onDetachTechnique, tech.id]);

  return (
    <div 
      style={{ contain: 'content' }}
      className={`p-3 rounded-lg border border-border-subtle/60 transition-colors ${
        isAttached ? 'bg-indigo-950/20 border-indigo-500/40' : 'bg-bg-panel/40 hover:bg-bg-panel/80'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          {/* ID and Name */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 text-xs font-mono font-bold rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              {tech.id}
            </span>
            <span className="font-semibold text-xs text-text-primary">
              {tech.fullName}
            </span>
            {tech.isSubtechnique && (
              <span className="text-[10px] font-mono text-text-muted bg-bg-base px-1.5 py-0.5 rounded border border-border-subtle">
                Sub-technique of {tech.parentId}
              </span>
            )}
          </div>

          {/* Tactics & Platforms */}
          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            {tech.tacticNames.map(tName => (
              <span key={tName} className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-bg-base text-text-secondary border border-border-subtle">
                {tName}
              </span>
            ))}
            {tech.platforms.length > 0 && (
              <span className="text-[10px] font-mono text-text-muted">
                Platforms: {tech.platforms.join(', ')}
              </span>
            )}
          </div>

          {/* Description Preview / Expanded */}
          {tech.description && (
            <div className="mt-2 text-xs text-text-muted leading-relaxed font-sans">
              {isExpanded ? (
                <p>{tech.description}</p>
              ) : (
                <p className="line-clamp-2">{tech.description}</p>
              )}
              <button
                type="button"
                onClick={handleToggle}
                className="mt-1 text-[11px] font-mono text-indigo-400 hover:underline cursor-pointer"
              >
                {isExpanded ? 'Show less' : 'Show description'}
              </button>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 shrink-0">
          {tech.url && (
            <a
              href={tech.url}
              target="_blank"
              rel="noopener noreferrer"
              className="p-1.5 text-text-muted hover:text-indigo-400 transition-colors"
              title="Open official MITRE ATT&CK reference"
            >
              <ExternalLink className="w-4 h-4" />
            </a>
          )}

          {isAttached ? (
            <button
              type="button"
              onClick={handleDetach}
              className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-mono font-medium rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/30 transition-colors cursor-pointer"
              title="Click to remove technique"
            >
              <Check className="w-3.5 h-3.5" />
              Attached
            </button>
          ) : (
            <button
              type="button"
              onClick={handleAttach}
              className="flex items-center gap-1 px-3 py-1.5 text-xs font-mono font-medium rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white shadow-xs transition-all active:scale-95 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Attach
            </button>
          )}
        </div>
      </div>
    </div>
  );
});

// ─── Modal Inner ─────────────────────────────────────────────────────────────
const MitrePickerModalInner: React.FC<MitrePickerModalProps> = ({
  isOpen,
  onClose,
  attachedTechniqueIds,
  onAttachTechnique,
  onDetachTechnique,
  findingField
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 80);
  const [selectedTactic, setSelectedTactic] = useState<string>('');
  const [expandedTechId, setExpandedTechId] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);

  const tactics = useMemo(() => getAllTactics(), []);

  // Pre-filter search results (fast local search, max 50 items)
  const searchResults = useMemo(() => {
    return searchTechniques(debouncedSearchQuery, {
      limit: 50,
      tactic: selectedTactic || undefined,
    });
  }, [debouncedSearchQuery, selectedTactic]);

  // Stable callback for expanding item description
  const handleToggleExpand = useCallback((techId: string) => {
    setExpandedTechId(prev => prev === techId ? null : techId);
  }, []);

  const attachedSet = useMemo(() => new Set(attachedTechniqueIds), [attachedTechniqueIds]);

  // ── Keyboard shortcuts ─────────────────────────────────────────────────────
  const isTextInputFocused = (e: KeyboardEvent): boolean => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if ((e.target as HTMLElement)?.isContentEditable) return true;
    return false;
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === 'Escape') {
        if (isTextInputFocused(e)) {
          (e.target as HTMLElement)?.blur();
          (document.activeElement as HTMLElement)?.blur();
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      const isModK = (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey));
      const isSlash = (e.key === '/' && !isTextInputFocused(e));
      if (isModK || isSlash) {
        e.preventDefault();
        e.stopPropagation();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 font-sans"
      onClick={onClose}
    >
      <div 
        className="w-full max-w-3xl bg-bg-surface border border-border-subtle rounded-xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden font-sans animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-border-subtle bg-bg-panel flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-indigo-400" />
            <div>
              <h2 className="text-sm font-semibold text-text-primary">
                Search &amp; Attach MITRE ATT&amp;CK Technique
              </h2>
              {findingField && (
                <p className="text-xs text-text-muted">
                  Associating technique for finding: <span className="font-mono text-indigo-300 font-medium">{findingField}</span>
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-text-muted hover:text-text-primary rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Controls */}
        <div className="p-4 border-b border-border-subtle bg-bg-surface/50 flex flex-wrap gap-3">
          {/* Search Bar */}
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-text-muted pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by ID (e.g. T1204), Name, Keyword..."
              className="w-full pl-9 pr-8 py-2 bg-bg-panel border border-border-subtle rounded-lg text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-indigo-500 transition-colors font-mono"
              autoFocus
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-2.5 text-text-muted hover:text-text-primary cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Tactic Filter Dropdown */}
          <div className="relative flex items-center min-w-[180px]">
            <Filter className="absolute left-3 w-3.5 h-3.5 text-text-muted pointer-events-none z-10" />
            <select
              value={selectedTactic}
              onChange={(e) => setSelectedTactic(e.target.value)}
              className="w-full pl-8 pr-8 py-2 bg-bg-panel text-text-primary border border-border-subtle rounded-lg text-xs focus:outline-none focus:border-indigo-500 cursor-pointer appearance-none font-mono transition-colors"
            >
              <option value="" className="bg-bg-panel text-text-primary font-mono">
                All Tactics ({tactics.length})
              </option>
              {tactics.map(t => (
                <option 
                  key={t.shortName} 
                  value={t.shortName}
                  className="bg-bg-panel text-text-primary font-mono"
                >
                  {t.name}
                </option>
              ))}
            </select>
            <ChevronDown className="absolute right-2.5 w-3.5 h-3.5 text-text-muted pointer-events-none z-10" />
          </div>
        </div>

        {/* Results List — standard clean scrollable container */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
          {searchResults.length === 0 ? (
            <div className="py-12 text-center text-text-muted font-mono text-xs">
              No matching ATT&amp;CK techniques found for &quot;{searchQuery}&quot;.
            </div>
          ) : (
            searchResults.map((tech: MitreTechnique) => (
              <TechniquePickerItem
                key={tech.id}
                tech={tech}
                isAttached={attachedSet.has(tech.id)}
                isExpanded={expandedTechId === tech.id}
                onToggleExpand={handleToggleExpand}
                onAttachTechnique={onAttachTechnique}
                onDetachTechnique={onDetachTechnique}
              />
            ))
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-border-subtle bg-bg-panel flex items-center justify-between text-xs text-text-muted font-mono">
          <span>Showing {searchResults.length} ATT&amp;CK techniques</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-bg-panel border border-border-subtle text-text-primary hover:bg-bg-surface transition-colors cursor-pointer font-bold"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

export const MitrePickerModal = React.memo(MitrePickerModalInner);

