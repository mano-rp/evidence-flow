import React, { useState, useMemo } from 'react';
import { 
  Activity, 
  Clock, 
  FileText, 
  ChevronUp, 
  Sparkles,
  BarChart3,
  Calendar
} from 'lucide-react';
import type { Finding } from '../services/mitreRecommendationEngine';
import { 
  deriveActivityDensity, 
  type BucketResolution 
} from '../utils/densityUtils';
import { getFindingId } from '../utils/findingUtils';
import { TechniqueBadge } from './TechniqueBadge';

interface DensityViewProps {
  findings: Finding[];
  selectedFindingId?: string | null;
  onSelectFinding?: (id: string, finding: Finding) => void;
  analystMetadata?: Record<string, { noteText: string; mitreTechniques: string[] }>;
}

export const DensityView: React.FC<DensityViewProps> = ({
  findings,
  selectedFindingId,
  onSelectFinding,
  analystMetadata = {},
}) => {
  const [resolutionOverride, setResolutionOverride] = useState<BucketResolution | undefined>(undefined);
  const [selectedArtifactFilter, setSelectedArtifactFilter] = useState<string>('ALL');
  const [selectedBucketId, setSelectedBucketId] = useState<string | null>(null);
  const [hoveredBucketId, setHoveredBucketId] = useState<string | null>(null);
  const [isUndatedExpanded, setIsUndatedExpanded] = useState(false);

  // Derive activity density data
  const densityData = useMemo(() => {
    return deriveActivityDensity(findings, analystMetadata, {
      resolutionOverride,
      artifactFilter: selectedArtifactFilter,
    });
  }, [findings, analystMetadata, resolutionOverride, selectedArtifactFilter]);

  // Selected bucket object
  const selectedBucket = useMemo(() => {
    if (!selectedBucketId) return densityData.buckets.find(b => b.totalCount > 0) || densityData.buckets[0] || null;
    return densityData.buckets.find(b => b.bucketId === selectedBucketId) || null;
  }, [densityData.buckets, selectedBucketId]);

  // Hovered bucket object
  const hoveredBucket = useMemo(() => {
    if (!hoveredBucketId) return null;
    return densityData.buckets.find(b => b.bucketId === hoveredBucketId) || null;
  }, [densityData.buckets, hoveredBucketId]);

  const getArtifactColor = (type: string) => {
    switch (type) {
      case 'LNK':
        return 'bg-emerald-500';
      case 'PREFETCH':
        return 'bg-amber-500';
      case 'EVTX':
        return 'bg-indigo-500';
      case 'REGISTRY':
        return 'bg-purple-500';
      default:
        return 'bg-sky-500';
    }
  };

  const getArtifactTextColor = (type: string) => {
    switch (type) {
      case 'LNK':
        return 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10';
      case 'PREFETCH':
        return 'text-amber-300 border-amber-500/30 bg-amber-500/10';
      case 'EVTX':
        return 'text-indigo-300 border-indigo-500/30 bg-indigo-500/10';
      case 'REGISTRY':
        return 'text-purple-300 border-purple-500/30 bg-purple-500/10';
      default:
        return 'text-text-secondary border-border-subtle bg-bg-panel';
    }
  };

  return (
    <div className="w-full h-full flex flex-col bg-bg-base overflow-hidden font-sans select-none">
      {/* 1. TOP CONTROL & SUMMARY TOOLBAR */}
      <div className="p-3 border-b border-border-subtle bg-bg-surface flex flex-wrap items-center justify-between gap-3 shrink-0">
        {/* Left: Resolution & Artifact Filter */}
        <div className="flex items-center gap-3 flex-wrap">
          {/* Resolution Selector */}
          <div className="flex items-center gap-1.5 font-mono text-xs">
            <span className="text-text-muted flex items-center gap-1">
              <BarChart3 className="w-3.5 h-3.5 text-indigo-400" />
              <span>Bucket Size:</span>
            </span>
            <select
              value={resolutionOverride || 'AUTO'}
              onChange={(e) => {
                const val = e.target.value;
                setResolutionOverride(val === 'AUTO' ? undefined : (val as BucketResolution));
              }}
              className="bg-bg-panel text-text-primary border border-border-subtle rounded-md px-2 py-1 focus:outline-none focus:border-indigo-500 cursor-pointer"
            >
              <option value="AUTO">Adaptive Auto ({densityData.resolution})</option>
              <option value="1m">1 Minute</option>
              <option value="15m">15 Minutes</option>
              <option value="1h">1 Hour</option>
              <option value="6h">6 Hours</option>
              <option value="1d">1 Day</option>
              <option value="1w">1 Week</option>
              <option value="1mo">1 Month</option>
            </select>
          </div>

          {/* Artifact Filter Pills */}
          <div className="flex items-center space-x-1 bg-bg-base p-1 rounded-lg border border-border-subtle font-mono text-[11px]">
            <button
              onClick={() => setSelectedArtifactFilter('ALL')}
              className={`px-2.5 py-0.5 rounded transition-colors cursor-pointer ${
                selectedArtifactFilter === 'ALL'
                  ? 'bg-bg-panel text-text-primary font-bold shadow-xs'
                  : 'text-text-muted hover:text-text-primary'
              }`}
            >
              All ({findings.length})
            </button>
            {Object.entries(densityData.artifactCounts).map(([type, count]) => (
              <button
                key={type}
                onClick={() => setSelectedArtifactFilter(type)}
                className={`px-2.5 py-0.5 rounded transition-colors cursor-pointer ${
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

        {/* Right: Metrics Stats Summary */}
        <div className="flex items-center gap-4 font-mono text-xs text-text-muted">
          <div className="flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-emerald-400" />
            <span>Peak: <strong className="text-text-primary">{densityData.maxBucketCount}</strong> events/bucket</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-indigo-400" />
            <span>Dated: <strong className="text-text-primary">{densityData.totalDatedFindings}</strong></span>
          </div>
          <div className="flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-amber-400" />
            <span>Undated: <strong className="text-text-primary">{densityData.totalUndatedFindings}</strong></span>
          </div>
        </div>
      </div>

      {/* 2. MAIN DENSITY HISTOGRAM CHART CANVAS */}
      <div className="p-4 border-b border-border-subtle bg-bg-panel/20 shrink-0 flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs font-mono">
          <span className="flex items-center gap-1.5 text-text-primary font-bold">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            <span>ACTIVITY INTENSITY DISTRIBUTION</span>
          </span>

          {densityData.timeRange.minMs && densityData.timeRange.maxMs ? (
            <span className="text-text-muted text-[11px]">
              Range: {new Date(densityData.timeRange.minMs).toISOString().slice(0, 16)} UTC
              {' → '}
              {new Date(densityData.timeRange.maxMs).toISOString().slice(0, 16)} UTC
            </span>
          ) : (
            <span className="text-text-muted text-[11px]">No temporal evidence range available</span>
          )}
        </div>

        {densityData.buckets.length === 0 ? (
          <div className="py-12 text-center text-text-muted font-mono text-xs space-y-2 bg-bg-base/50 rounded-lg border border-border-subtle">
            <Activity className="w-8 h-8 mx-auto opacity-30 stroke-[1.25]" />
            <p>No dated activity matching current filter criteria.</p>
          </div>
        ) : (
          <div className="relative">
            {/* Chart Grid Lines & Columns */}
            <div className="h-44 w-full bg-bg-base p-3 rounded-lg border border-border-subtle flex items-end gap-1.5 overflow-x-auto select-none">
              {densityData.buckets.map((bucket) => {
                const isSelected = selectedBucket?.bucketId === bucket.bucketId;
                const isHovered = hoveredBucketId === bucket.bucketId;
                const hasMitre = bucket.mitreTechniques.length > 0;

                return (
                  <div
                    key={bucket.bucketId}
                    onMouseEnter={() => setHoveredBucketId(bucket.bucketId)}
                    onMouseLeave={() => setHoveredBucketId(null)}
                    onClick={() => setSelectedBucketId(bucket.bucketId)}
                    className="flex-1 min-w-[12px] h-full flex flex-col justify-end items-center group cursor-pointer relative"
                  >
                    {/* MITRE Indicator Icon */}
                    {hasMitre && (
                      <div className="mb-1 text-[9px] font-mono text-amber-400 font-bold animate-pulse">
                        🛡️
                      </div>
                    )}

                    {/* Stacked Vertical Density Bar */}
                    <div
                      style={{ height: `${Math.max(bucket.densityRatio * 100, bucket.totalCount > 0 ? 10 : 3)}%` }}
                      className={`w-full rounded-t-xs transition-all duration-150 flex flex-col-reverse overflow-hidden ${
                        isSelected
                          ? 'ring-2 ring-emerald-400 shadow-lg shadow-emerald-500/20'
                          : isHovered
                          ? 'ring-1 ring-indigo-400 opacity-100'
                          : 'opacity-85 hover:opacity-100'
                      }`}
                    >
                      {bucket.totalCount === 0 ? (
                        <div className="w-full h-full bg-border-subtle/30" />
                      ) : (
                        Object.entries(bucket.artifactCounts).map(([artType, count]) => {
                          const segmentHeightPercent = (count / bucket.totalCount) * 100;
                          return (
                            <div
                              key={artType}
                              style={{ height: `${segmentHeightPercent}%` }}
                              className={`w-full ${getArtifactColor(artType)} border-t border-bg-base/30`}
                              title={`${artType}: ${count} findings`}
                            />
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Hover Tooltip Overlay */}
            {hoveredBucket && (
              <div className="mt-2 p-2.5 rounded-md bg-bg-surface border border-border-selected shadow-xl font-mono text-xs flex flex-wrap items-center justify-between gap-3 animate-fadeIn">
                <div className="flex items-center gap-2">
                  <Clock className="w-3.5 h-3.5 text-indigo-400" />
                  <span className="font-bold text-text-primary">{hoveredBucket.label}</span>
                  <span className="px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-300 font-bold border border-indigo-500/30">
                    {hoveredBucket.totalCount} finding{hoveredBucket.totalCount !== 1 ? 's' : ''}
                  </span>
                </div>

                <div className="flex items-center gap-2 text-[11px]">
                  {Object.entries(hoveredBucket.artifactCounts).map(([type, count]) => (
                    <span key={type} className={`px-1.5 py-0.5 rounded font-bold border ${getArtifactTextColor(type)}`}>
                      {type}: {count}
                    </span>
                  ))}
                  {hoveredBucket.mitreTechniques.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 font-bold border border-amber-500/30">
                      ATT&CK: {hoveredBucket.mitreTechniques.join(', ')}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. SELECTED BUCKET FINDINGS INSPECTION FEED */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden p-4">
        {selectedBucket ? (
          <div className="flex-1 min-h-0 flex flex-col space-y-3">
            {/* Bucket Header */}
            <div className="flex items-center justify-between font-mono text-xs pb-2 border-b border-border-subtle shrink-0">
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4 text-emerald-400" />
                <span className="font-bold text-text-primary">{selectedBucket.label}</span>
                <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 font-bold">
                  {selectedBucket.totalCount} event{selectedBucket.totalCount !== 1 ? 's' : ''} in window
                </span>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {selectedBucket.mitreTechniques.map(techId => (
                  <TechniqueBadge key={techId} techniqueId={techId} size="sm" />
                ))}
              </div>
            </div>

            {/* Findings List */}
            <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1 font-mono text-xs">
              {selectedBucket.findings.length === 0 ? (
                <div className="py-8 text-center text-text-muted">
                  No findings in this time bucket window.
                </div>
              ) : (
                selectedBucket.findings.map((finding) => {
                  const eventId = getFindingId(finding);
                  const isSelected = selectedFindingId === eventId;
                  const artType = (finding.artifactType || 'UNKNOWN').toUpperCase();
                  const meta = analystMetadata[eventId] || { noteText: '', mitreTechniques: [] };

                  return (
                    <div
                      key={eventId}
                      onClick={() => onSelectFinding?.(eventId, finding)}
                      className={`p-3 rounded-lg border transition-all cursor-pointer select-text ${
                        isSelected
                          ? 'bg-bg-selected border-border-selected shadow-md ring-1 ring-indigo-500/30'
                          : 'bg-bg-surface border-border-subtle hover:border-border-active hover:bg-bg-panel/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-2">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${getArtifactTextColor(artType)}`}>
                            {artType}
                          </span>
                          <span className="font-bold text-text-primary">{finding.field}</span>
                          {finding.fileName && (
                            <span className="text-[10px] text-text-muted truncate max-w-[160px]">
                              {finding.fileName}
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2 text-[10px] text-text-muted">
                          <span>Offset: {finding.offset}</span>
                          <span className={finding.confidence === 'HIGH' ? 'text-emerald-400 font-bold' : 'text-amber-400 font-bold'}>
                            {finding.confidence || 'HIGH'}
                          </span>
                        </div>
                      </div>

                      <div className="text-text-secondary bg-bg-base/70 p-2 rounded border border-border-subtle break-all font-mono">
                        {typeof finding.value === 'object' ? JSON.stringify(finding.value) : String(finding.value)}
                      </div>

                      {meta.mitreTechniques && meta.mitreTechniques.length > 0 && (
                        <div className="mt-2 flex items-center gap-1 flex-wrap">
                          {meta.mitreTechniques.map(techId => (
                            <TechniqueBadge key={techId} techniqueId={techId} size="sm" />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-center text-text-muted font-mono text-xs">
            Select a temporal bucket from the chart above to inspect underlying evidence findings.
          </div>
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
              Undated Evidence ({densityData.totalUndatedFindings} items)
            </span>
            <span className="text-[10px] text-text-muted">
              Excluded from density chart to preserve temporal accuracy
            </span>
          </div>

          <div className={`transition-transform duration-300 ${isUndatedExpanded ? 'rotate-180' : ''}`}>
            <ChevronUp className="w-4 h-4 text-text-muted" />
          </div>
        </button>

        <div className={`overflow-y-auto bg-bg-base font-mono text-xs space-y-2 divide-y divide-border-subtle transition-all duration-300 ease-in-out ${
          isUndatedExpanded ? 'max-h-52 opacity-100 p-3 border-t border-border-subtle' : 'max-h-0 opacity-0 p-0 overflow-hidden border-t-0'
        }`}>
          {densityData.undatedFindings.length === 0 ? (
            <div className="py-4 text-center text-text-muted text-[11px]">
              No undated findings matching filter.
            </div>
          ) : (
            densityData.undatedFindings.map((finding, idx) => {
              const eventId = getFindingId(finding);
              const isSelected = selectedFindingId === eventId;

              return (
                <div
                  key={`${eventId}-${idx}`}
                  onClick={() => onSelectFinding?.(eventId, finding)}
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
