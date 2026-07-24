import React, { useState, useMemo, useRef, useEffect } from 'react';
import { 
  Clock, 
  Calendar, 
  Search, 
  ChevronUp, 
  ArrowUpDown, 
  ShieldAlert, 
  FileText, 
  Layers,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import type { Finding } from '../services/mitreRecommendationEngine';
import { deriveTimelineData, type TimelineEvent } from '../utils/timelineUtils';
import { TechniqueBadge } from './TechniqueBadge';
import { RecommendationBadge } from './RecommendationBadge';
import { getRecommendationsForFinding } from '../services/mitreRecommendationEngine';
import { getTechniqueById } from '../services/mitreService';
import { getFindingId } from '../utils/findingUtils';

interface TimelineViewProps {
  findings: Finding[];
  selectedFindingId?: string | null;
  onSelectFinding?: (id: string, finding: Finding) => void;
  onFocusInspector?: (id: string, finding: Finding) => void;
  analystMetadata?: Record<string, { noteText: string; mitreTechniques: string[]; starred?: boolean }>;
  getMetadata?: (id: string) => { noteText: string; mitreTechniques: string[] };
  onOpenMitrePicker?: (findingId: string, finding: Finding) => void;
  onAttachTechnique?: (findingId: string, techId: string) => void;
  onDetachTechnique?: (findingId: string, techId: string) => void;
  isActive?: boolean;
}

const EMPTY_META = Object.freeze({ noteText: '', mitreTechniques: [] as string[] });

const TimelineViewInner: React.FC<TimelineViewProps> = ({
  findings,
  selectedFindingId,
  onSelectFinding,
  onFocusInspector,
  analystMetadata,
  getMetadata,
  onOpenMitrePicker,
  onAttachTechnique,
  onDetachTechnique,
  isActive = true,
}) => {
  const activeSelectedIdRef = useRef(selectedFindingId);
  if (isActive) {
    activeSelectedIdRef.current = selectedFindingId;
  }
  const effectiveSelectedId = isActive ? selectedFindingId : activeSelectedIdRef.current;

  // Stable fallback so we never do object-prop lookups in hot paths
  const getMeta = useMemo(() => getMetadata || (() => EMPTY_META), [getMetadata]);

  const [filterText, setFilterText] = useState('');
  const [selectedArtifactFilter, setSelectedArtifactFilter] = useState<string>('ALL');
  const [sortOrder, setSortOrder] = useState<'ASC' | 'DESC'>('ASC');
  const [isUndatedExpanded, setIsUndatedExpanded] = useState(false);
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);

  const containerRef = useRef<HTMLDivElement>(null);
  const eventRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isTextInputFocused = (e: KeyboardEvent): boolean => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if ((e.target as HTMLElement)?.isContentEditable) return true;
    return false;
  };

  // Keyboard shortcut listener for search focus (/ or Ctrl+K) and Escape defocus
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isTextInputFocused(e)) {
        (e.target as HTMLElement)?.blur();
        (document.activeElement as HTMLElement)?.blur();
        e.preventDefault();
        e.stopPropagation();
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
  }, []);

  // Derive timeline data
  const derivedData = useMemo(() => deriveTimelineData(findings), [findings]);

  // Filter dated events
  const filteredEvents = useMemo(() => {
    let list = derivedData.datedEvents;

    if (selectedArtifactFilter !== 'ALL') {
      list = list.filter(e => e.artifactType === selectedArtifactFilter);
    }

    if (filterText.trim()) {
      const q = filterText.toLowerCase().trim();
      list = list.filter(e => {
        const timeMatch = e.isoString.toLowerCase().includes(q);
        const fileMatch = (e.fileName || '').toLowerCase().includes(q);
        const fieldMatch = e.field.toLowerCase().includes(q);
        const valueMatch = String(typeof e.value === 'object' ? JSON.stringify(e.value) : e.value).toLowerCase().includes(q);
        const sigMatch = e.significance.toLowerCase().includes(q);

        // MITRE tag match — read through stable fn, not captured object
        const meta = analystMetadata ? (analystMetadata[e.eventId] || EMPTY_META) : getMeta(e.eventId);
        let mitreMatch = false;
        if (meta && meta.mitreTechniques) {
          for (const techId of meta.mitreTechniques) {
            if (techId.toLowerCase().includes(q)) {
              mitreMatch = true;
              break;
            }
            const tech = getTechniqueById(techId);
            if (tech && (tech.name.toLowerCase().includes(q) || tech.tacticNames.some(t => t.toLowerCase().includes(q)))) {
              mitreMatch = true;
              break;
            }
          }
        }

        return timeMatch || fileMatch || fieldMatch || valueMatch || sigMatch || mitreMatch;
      });
    }

    if (sortOrder === 'DESC') {
      return [...list].reverse();
    }

    return list;
  }, [derivedData.datedEvents, selectedArtifactFilter, filterText, sortOrder, getMeta, analystMetadata]);

  // Filter undated findings
  const filteredUndated = useMemo(() => {
    let list = derivedData.undatedFindings;

    if (selectedArtifactFilter !== 'ALL') {
      list = list.filter(f => (f.artifactType || '').toUpperCase() === selectedArtifactFilter);
    }

    if (filterText.trim()) {
      const q = filterText.toLowerCase().trim();
      list = list.filter(f => {
        const fileMatch = (f.fileName || '').toLowerCase().includes(q);
        const fieldMatch = f.field.toLowerCase().includes(q);
        const valueMatch = String(typeof f.value === 'object' ? JSON.stringify(f.value) : f.value).toLowerCase().includes(q);
        return fileMatch || fieldMatch || valueMatch;
      });
    }

    return list;
  }, [derivedData.undatedFindings, selectedArtifactFilter, filterText]);



  // Group events by YYYY-MM-DD Date headers
  const groupedEvents = useMemo(() => {
    const groups: Array<{ date: string; events: TimelineEvent[] }> = [];
    let currentDate = '';
    let currentEvents: TimelineEvent[] = [];

    filteredEvents.forEach(e => {
      if (e.formattedDate !== currentDate) {
        if (currentEvents.length > 0) {
          groups.push({ date: currentDate, events: currentEvents });
        }
        currentDate = e.formattedDate;
        currentEvents = [e];
      } else {
        currentEvents.push(e);
      }
    });

    if (currentEvents.length > 0) {
      groups.push({ date: currentDate, events: currentEvents });
    }

    return groups;
  }, [filteredEvents]);

  // Generate density map histogram columns (30 buckets)
  const densityHistogram = useMemo(() => {
    if (derivedData.datedEvents.length === 0 || !derivedData.timeRange.minMs || !derivedData.timeRange.maxMs) {
      return [];
    }

    const BUCKETS = 30;
    const minMs = derivedData.timeRange.minMs;
    const maxMs = derivedData.timeRange.maxMs;
    const range = Math.max(maxMs - minMs, 1);
    const bucketSize = range / BUCKETS;

    const buckets = Array.from({ length: BUCKETS }, (_, i) => ({
      index: i,
      startMs: minMs + i * bucketSize,
      endMs: minMs + (i + 1) * bucketSize,
      count: 0,
    }));

    derivedData.datedEvents.forEach(e => {
      const idx = Math.min(Math.floor((e.timestampMs - minMs) / bucketSize), BUCKETS - 1);
      if (idx >= 0 && idx < BUCKETS) {
        buckets[idx].count++;
      }
    });

    const maxCount = Math.max(...buckets.map(b => b.count), 1);

    return buckets.map(b => ({
      ...b,
      heightPercent: Math.max((b.count / maxCount) * 100, b.count > 0 ? 15 : 4),
    }));
  }, [derivedData]);

  // Jump handlers
  const handleJumpToStart = () => {
    if (filteredEvents.length === 0) return;
    const firstId = filteredEvents[0].eventId;
    eventRefs.current[firstId]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleJumpToEnd = () => {
    if (filteredEvents.length === 0) return;
    const lastId = filteredEvents[filteredEvents.length - 1].eventId;
    eventRefs.current[lastId]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const handleJumpToBucket = (startMs: number) => {
    const target = filteredEvents.find(e => e.timestampMs >= startMs);
    if (target && eventRefs.current[target.eventId]) {
      eventRefs.current[target.eventId]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const getArtifactBadgeStyle = (type: string) => {
    switch (type) {
      case 'LNK':
        return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
      case 'PREFETCH':
        return 'bg-amber-500/10 text-amber-300 border-amber-500/30';
      case 'EVTX':
        return 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30';
      case 'REGISTRY':
        return 'bg-purple-500/10 text-purple-300 border-purple-500/30';
      default:
        return 'bg-bg-panel text-text-secondary border-border-subtle';
    }
  };

  return (
    <div className="w-full h-full flex flex-col bg-bg-base overflow-hidden font-sans select-none">
      {/* 1. TOP CONTROL TOOLBAR */}
      <div className="p-3 border-b border-border-subtle bg-bg-surface flex flex-wrap items-center justify-between gap-3 shrink-0">
        {/* Left: Search & Filter */}
        <div className="flex items-center gap-2 flex-1 min-w-[280px]">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-text-muted" />
            <input
              ref={searchInputRef}
              type="text"
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter timeline by keyword, field, or ATT&CK tag..."
              className="w-full pl-8 pr-3 py-1.5 bg-bg-panel border border-border-subtle rounded-lg text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-indigo-500 transition-colors font-mono"
            />
          </div>

          {/* Artifact Type Filter Pills */}
          <div className="flex items-center space-x-1 bg-bg-base p-1 rounded-lg border border-border-subtle font-mono text-[11px]">
            <button
              onClick={() => setSelectedArtifactFilter('ALL')}
              className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                selectedArtifactFilter === 'ALL'
                  ? 'bg-bg-panel text-text-primary font-bold shadow-xs'
                  : 'text-text-muted hover:text-text-primary'
              }`}
            >
              All ({derivedData.totalFindings})
            </button>
            {Object.entries(derivedData.artifactCounts).map(([type, count]) => (
              <button
                key={type}
                onClick={() => setSelectedArtifactFilter(type)}
                className={`px-2 py-0.5 rounded transition-colors cursor-pointer ${
                  selectedArtifactFilter === type
                    ? 'bg-bg-panel text-text-primary font-bold shadow-xs'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                {type} ({count})
              </button>
            ))}
          </div>
        </div>

        {/* Right: Controls & Sort Order */}
        <div className="flex items-center gap-2 font-mono text-xs">
          <button
            onClick={() => setSortOrder(prev => prev === 'ASC' ? 'DESC' : 'ASC')}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-bg-panel border border-border-subtle text-text-primary hover:bg-bg-surface transition-colors cursor-pointer"
            title="Toggle chronological sort order"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-indigo-400" />
            <span>{sortOrder === 'ASC' ? 'Earliest First' : 'Latest First'}</span>
          </button>

          <div className="flex items-center space-x-1 bg-bg-panel border border-border-subtle rounded-lg p-0.5">
            <button
              onClick={handleJumpToStart}
              className="p-1 text-text-muted hover:text-text-primary rounded cursor-pointer"
              title="Jump to earliest event"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleJumpToEnd}
              className="p-1 text-text-muted hover:text-text-primary rounded cursor-pointer"
              title="Jump to latest event"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* 2. DENSITY MAP HISTOGRAM BAR */}
      {densityHistogram.length > 0 && (
        <div className="px-4 py-2 border-b border-border-subtle bg-bg-panel/40 shrink-0 flex flex-col gap-1">
          <div className="flex items-center justify-between text-[10px] font-mono text-text-muted">
            <span className="flex items-center gap-1">
              <Layers className="w-3 h-3 text-emerald-400" />
              <span>TEMPORAL DENSITY MAP</span>
            </span>
            <span>
              {derivedData.timeRange.minMs && new Date(derivedData.timeRange.minMs).toISOString().slice(0, 10)}
              {' → '}
              {derivedData.timeRange.maxMs && new Date(derivedData.timeRange.maxMs).toISOString().slice(0, 10)}
            </span>
          </div>

          <div className="h-6 flex items-end gap-1 bg-bg-base/80 p-1 rounded border border-border-subtle overflow-hidden">
            {densityHistogram.map((b) => (
              <div
                key={b.index}
                onClick={() => handleJumpToBucket(b.startMs)}
                style={{ height: `${b.heightPercent}%` }}
                className={`flex-1 rounded-xs transition-all cursor-pointer ${
                  b.count > 0 ? 'bg-emerald-500/60 hover:bg-emerald-400' : 'bg-border-subtle/30'
                }`}
                title={`Time bucket: ${new Date(b.startMs).toISOString().slice(0, 16)} (${b.count} events)`}
              />
            ))}
          </div>
        </div>
      )}

      {/* 3. MAIN CHRONOLOGICAL EVENT STREAM */}
      <div ref={containerRef} className="flex-1 min-h-0 overflow-y-auto p-4 space-y-6">
        {filteredEvents.length === 0 ? (
          <div className="py-16 text-center text-text-muted font-mono text-xs space-y-2">
            <Clock className="w-8 h-8 mx-auto opacity-30 stroke-[1.25]" />
            <p>No dated timeline events matching current filter criteria.</p>
          </div>
        ) : (
          groupedEvents.map((group) => (
            <div key={group.date} className="space-y-3">
              {/* Date Group Header */}
              <div className="sticky top-0 z-10 flex items-center gap-2 py-1 bg-bg-base font-mono text-xs">
                <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 font-bold">
                  <Calendar className="w-3.5 h-3.5 text-indigo-400" />
                  <span>{group.date}</span>
                </span>
                <div className="flex-1 h-px bg-border-subtle" />
                <span className="text-[10px] text-text-muted">
                  {group.events.length} event{group.events.length > 1 ? 's' : ''}
                </span>
              </div>

              {/* Events List */}
              <div className="space-y-2 pl-2 border-l-2 border-border-subtle ml-3">
                {group.events.map((evt) => {
                  const isSelected = effectiveSelectedId === evt.eventId;
                  const isExpanded = expandedEventId === evt.eventId;
                  const meta = analystMetadata ? (analystMetadata[evt.eventId] || EMPTY_META) : getMeta(evt.eventId);
                  const attachedTechs = meta.mitreTechniques || [];
                  const recommendations = getRecommendationsForFinding(evt.rawFinding, evt.eventId, attachedTechs);

                  return (
                    <div
                      key={evt.eventId}
                      ref={el => { eventRefs.current[evt.eventId] = el; }}
                      onClick={() => {
                        if (onFocusInspector) {
                          onFocusInspector(evt.eventId, evt.rawFinding);
                        } else {
                          onSelectFinding?.(evt.eventId, evt.rawFinding);
                        }
                      }}
                      className={`group relative p-3 rounded-lg border transition-all cursor-pointer select-text font-mono text-xs ${
                        isSelected
                          ? 'bg-bg-selected border-border-selected shadow-md ring-1 ring-indigo-500/30'
                          : 'bg-bg-surface border-border-subtle hover:border-border-active hover:bg-bg-panel/50'
                      }`}
                    >
                      {/* Top Row: Time, Badge, Provenance */}
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-text-primary flex items-center gap-1">
                            <Clock className="w-3 h-3 text-text-muted" />
                            <span>{evt.formattedTime} UTC</span>
                          </span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border uppercase ${getArtifactBadgeStyle(evt.artifactType)}`}>
                            {evt.artifactType}
                          </span>
                          {evt.fileName && (
                            <span className="text-[10px] text-text-muted truncate max-w-[180px]" title={evt.fileName}>
                              {evt.fileName}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 text-[10px] text-text-muted">
                          <span>Offset: {evt.offset}</span>
                          <span className={`px-1.5 py-0.2 rounded font-bold ${
                            evt.confidence === 'HIGH' ? 'text-emerald-400' : 'text-amber-400'
                          }`}>
                            {evt.confidence}
                          </span>
                        </div>
                      </div>

                      {/* Event Field & Value */}
                      <div className="space-y-1">
                        <div className="font-bold text-xs text-text-primary flex items-center gap-2">
                          <span>{evt.field}</span>
                          {evt.significance && (
                            <span className="text-[10px] font-sans font-normal text-text-muted italic truncate max-w-sm">
                              — {evt.significance}
                            </span>
                          )}
                        </div>

                        <div className="text-text-secondary text-xs bg-bg-base/70 p-2 rounded border border-border-subtle break-all font-mono leading-relaxed">
                          {isExpanded ? (
                            <span>{typeof evt.value === 'object' ? JSON.stringify(evt.value, null, 2) : String(evt.value)}</span>
                          ) : (
                            <span className="line-clamp-2">
                              {typeof evt.value === 'object' ? JSON.stringify(evt.value) : String(evt.value)}
                            </span>
                          )}
                          {String(evt.value).length > 120 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setExpandedEventId(isExpanded ? null : evt.eventId);
                              }}
                              className="mt-1 block text-[10px] text-indigo-400 hover:underline font-mono"
                            >
                              {isExpanded ? 'Show less' : 'Show full value'}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Bottom Row: ATT&CK Badges & Candidate Recommendations */}
                      <div className="mt-2.5 flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-border-subtle/50">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {attachedTechs.map(techId => (
                            <TechniqueBadge
                              key={techId}
                              techniqueId={techId}
                              size="sm"
                              onRemove={onDetachTechnique ? () => onDetachTechnique(evt.eventId, techId) : undefined}
                            />
                          ))}

                          {recommendations.map(rec => (
                            <RecommendationBadge
                              key={rec.techniqueId}
                              recommendation={rec}
                              size="sm"
                              onAccept={onAttachTechnique ? () => onAttachTechnique(evt.eventId, rec.techniqueId) : () => {}}
                            />
                          ))}

                          {attachedTechs.length === 0 && recommendations.length === 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectFinding?.(evt.eventId, evt.rawFinding);
                                onOpenMitrePicker?.(evt.eventId, evt.rawFinding);
                              }}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono text-text-muted hover:text-indigo-400 hover:bg-indigo-500/10 rounded border border-transparent hover:border-indigo-500/20 transition-all"
                              title="Attach ATT&CK technique"
                            >
                              <ShieldAlert className="w-2.5 h-2.5" />
                              <span>Attach ATT&CK</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* 4. UNDATED EVIDENCE DRAWER */}
      <div className="border-t border-border-subtle bg-bg-surface shrink-0">
        <button
          type="button"
          onClick={() => setIsUndatedExpanded(!isUndatedExpanded)}
          className="w-full px-4 py-2 flex items-center justify-between font-mono text-xs text-text-muted hover:text-text-primary bg-bg-panel/60 hover:bg-bg-panel transition-colors cursor-pointer select-none"
        >
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-amber-400" />
            <span className="font-bold text-text-primary uppercase tracking-wider">
              Undated Evidence ({filteredUndated.length} items)
            </span>
            <span className="text-[10px] text-text-muted">
              Findings without usable timestamps
            </span>
          </div>

          <div className={`transition-transform duration-300 ${isUndatedExpanded ? 'rotate-180' : ''}`}>
            <ChevronUp className="w-4 h-4 text-text-muted" />
          </div>
        </button>

        <div className={`overflow-y-auto bg-bg-base font-mono text-xs space-y-2 divide-y divide-border-subtle transition-all duration-300 ease-in-out ${
          isUndatedExpanded ? 'max-h-60 opacity-100 p-3 border-t border-border-subtle' : 'max-h-0 opacity-0 p-0 overflow-hidden border-t-0'
        }`}>
          {filteredUndated.length === 0 ? (
            <div className="py-4 text-center text-text-muted text-[11px]">
              No undated findings matching filter.
            </div>
          ) : (
            filteredUndated.map((finding, idx) => {
              const eventId = getFindingId(finding);
              const isSelected = effectiveSelectedId === eventId;

              return (
                <div
                  key={`${eventId}-${idx}`}
                  onClick={() => {
                    if (onFocusInspector) {
                      onFocusInspector(eventId, finding);
                    } else {
                      onSelectFinding?.(eventId, finding);
                    }
                  }}
                  className={`py-2 px-2 rounded flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isSelected ? 'bg-bg-selected' : 'hover:bg-bg-panel/50'
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-bg-panel border border-border-subtle text-text-muted">
                      {finding.artifactType || 'N/A'}
                    </span>
                    <span className="font-bold text-text-primary">{finding.field}</span>
                    <span className="text-text-secondary truncate max-w-sm">
                      {typeof finding.value === 'object' ? JSON.stringify(finding.value) : String(finding.value)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 text-[10px] text-text-muted">
                    <span>Offset: {finding.offset}</span>
                    <span className="text-amber-400 font-bold">UNDATED</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

export const TimelineView = React.memo(TimelineViewInner);
