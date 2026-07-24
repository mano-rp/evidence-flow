import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Activity, 
  Clock,
  FileText, 
  ChevronUp, 
  Sparkles,
  BarChart3,
  Calendar,
  ZoomIn,
  ZoomOut,
  RotateCcw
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
  onFilteredFindingsChange?: (findings: Finding[]) => void;
}

const DURATION_MS: Record<BucketResolution, number> = {
  '1m': 60 * 1000,
  '15m': 15 * 60 * 1000,
  '1h': 60 * 60 * 1000,
  '6h': 6 * 60 * 60 * 1000,
  '1d': 24 * 60 * 60 * 1000,
  '1w': 7 * 24 * 60 * 60 * 1000,
  '1mo': 30 * 24 * 60 * 60 * 1000,
};

const BUCKET_RESOLUTIONS_ORDER: BucketResolution[] = ['1m', '15m', '1h', '6h', '1d', '1w', '1mo'];

const DensityViewInner: React.FC<DensityViewProps> = ({
  findings,
  selectedFindingId,
  onSelectFinding,
  analystMetadata = {},
  onFilteredFindingsChange,
}) => {
  const [resolutionOverride, setResolutionOverride] = useState<BucketResolution | undefined>(undefined);
  const [selectedArtifactFilter, setSelectedArtifactFilter] = useState<string>('ALL');
  const [selectedBucketId, setSelectedBucketId] = useState<string | null>(null);
  const [isUndatedExpanded, setIsUndatedExpanded] = useState(false);
  const [zoomScale, setZoomScale] = useState<number>(1);
  const [zoomOriginX, setZoomOriginX] = useState<number>(0);
  const [panOffset, setPanOffset] = useState<number>(0);

  const [isDragging, setIsDragging] = useState(false);
  const [dragStartX, setDragStartX] = useState(0);
  const [dragStartPan, setDragStartPan] = useState(0);

  const chartScrollRef = useRef<HTMLDivElement>(null);

  // Derive activity density data
  const densityData = useMemo(() => {
    return deriveActivityDensity(findings, analystMetadata, {
      resolutionOverride,
      artifactFilter: selectedArtifactFilter,
    });
  }, [findings, analystMetadata, resolutionOverride, selectedArtifactFilter]);

  // Clamp Pan Offset within valid bounds
  const clampPan = (pan: number, scale: number) => {
    if (!chartScrollRef.current) return 0;
    const width = chartScrollRef.current.clientWidth;
    const maxPan = (width * (scale - 1)) / (2 * scale);
    return Math.min(Math.max(pan, -maxPan), maxPan);
  };

  // Calculate approximate resolution display label based on zoom scale
  const approxResolutionLabel = useMemo(() => {
    if (!densityData.timeRange.minMs || !densityData.timeRange.maxMs) return densityData.resolution;
    const totalRange = densityData.timeRange.maxMs - densityData.timeRange.minMs;
    const approxBucketMs = totalRange / (35 * zoomScale);
    let closestRes: BucketResolution = '1w';
    let minDiff = Infinity;

    for (const res of BUCKET_RESOLUTIONS_ORDER) {
      const diff = Math.abs(DURATION_MS[res] - approxBucketMs);
      if (diff < minDiff) {
        minDiff = diff;
        closestRes = res;
      }
    }
    return closestRes;
  }, [densityData.timeRange.minMs, densityData.timeRange.maxMs, densityData.resolution, zoomScale]);

  const handleZoomChange = (newScale: number) => {
    const clampedScale = Math.min(Math.max(parseFloat(newScale.toFixed(2)), 1), 15);
    if (chartScrollRef.current && zoomOriginX === 0) {
      setZoomOriginX(chartScrollRef.current.clientWidth / 2);
    }
    setZoomScale(clampedScale);
    setPanOffset(prev => clampPan(prev, clampedScale));
  };

  // Mouse Drag Panning Handlers (GPU translateX)
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    setDragStartX(e.clientX);
    setDragStartPan(panOffset);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartX;
    setPanOffset(clampPan(dragStartPan + dx / zoomScale, zoomScale));
  };

  const handleMouseUp = () => {
    if (isDragging) {
      setIsDragging(false);
    }
  };

  // Handle Wheel Zoom Gestures with GPU transform-origin scaleX
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.shiftKey) {
      e.preventDefault();
      const panDelta = -(e.deltaY || e.deltaX) / zoomScale;
      setPanOffset(prev => clampPan(prev + panDelta, zoomScale));
      return;
    }

    if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      const container = chartScrollRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;

      const zoomFactor = e.deltaY < 0 ? 1.15 : 0.85;
      const newScale = Math.min(Math.max(parseFloat((zoomScale * zoomFactor).toFixed(2)), 1), 15);

      if (newScale === zoomScale) return;

      // Anchor zoom origin to exact cursor position
      setZoomOriginX(mouseX);
      setZoomScale(newScale);
      setPanOffset(prev => clampPan(prev, newScale));
    }
  };

  // When dropdown selection changes, update resolution and reset scale
  const handleResolutionSelect = (res: BucketResolution) => {
    setResolutionOverride(res);
    setZoomScale(1);
    setPanOffset(0);
    if (chartScrollRef.current) {
      setZoomOriginX(chartScrollRef.current.clientWidth / 2);
    }
  };

  // Generate Dynamic Ticks for CURRENTLY VISIBLE Time Window
  const timelineTicks = useMemo(() => {
    if (!densityData.timeRange.minMs || !densityData.timeRange.maxMs) return [];

    const min = densityData.timeRange.minMs;
    const max = densityData.timeRange.maxMs;
    const totalDuration = max - min;

    const containerWidth = chartScrollRef.current?.clientWidth || 800;
    const originRatio = Math.max(0, Math.min(1, (zoomOriginX - panOffset) / containerWidth));
    const halfWindowRatio = 0.5 / zoomScale;

    const visibleMinMs = min + totalDuration * Math.max(0, originRatio - halfWindowRatio);
    const visibleMaxMs = min + totalDuration * Math.min(1, originRatio + halfWindowRatio);
    const visibleDuration = Math.max(visibleMaxMs - visibleMinMs, 1000);

    const count = 6;
    const step = visibleDuration / (count - 1 || 1);
    const ticks = [];

    for (let i = 0; i < count; i++) {
      const t = visibleMinMs + step * i;
      const dateObj = new Date(t);
      const label = dateObj.toISOString().slice(0, 10);
      const subLabel = dateObj.toISOString().slice(11, 16) + ' UTC';
      ticks.push({ timeMs: t, label, subLabel });
    }
    return ticks;
  }, [densityData.timeRange.minMs, densityData.timeRange.maxMs, zoomScale, zoomOriginX, panOffset]);

  // Selected bucket object
  const selectedBucket = useMemo(() => {
    if (!selectedBucketId) return densityData.buckets.find(b => b.totalCount > 0) || densityData.buckets[0] || null;
    return densityData.buckets.find(b => b.bucketId === selectedBucketId) || null;
  }, [densityData.buckets, selectedBucketId]);

  const currentFilteredFindings = useMemo(() => {
    let list = findings;
    if (selectedArtifactFilter !== 'ALL') {
      list = list.filter(f => (f.artifactType || 'OTHER').toUpperCase() === selectedArtifactFilter.toUpperCase());
    }
    if (selectedBucket) {
      const bucketFindingIds = new Set(selectedBucket.findings.map(bf => getFindingId(bf)));
      list = list.filter(f => bucketFindingIds.has(getFindingId(f)));
    }
    return list;
  }, [findings, selectedArtifactFilter, selectedBucket]);

  useEffect(() => {
    if (onFilteredFindingsChange) {
      onFilteredFindingsChange(currentFilteredFindings);
    }
  }, [currentFilteredFindings, onFilteredFindingsChange]);

  const getArtifactFill = (type: string) => {
    switch (type) {
      case 'LNK':
        return '#10b981';
      case 'PREFETCH':
        return '#f59e0b';
      case 'EVTX':
        return '#6366f1';
      case 'REGISTRY':
        return '#a855f7';
      default:
        return '#0ea5e9';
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
              value={resolutionOverride || approxResolutionLabel}
              onChange={(e) => handleResolutionSelect(e.target.value as BucketResolution)}
              className="bg-bg-panel text-text-primary border border-border-subtle rounded-md px-2 py-1 focus:outline-none focus:border-indigo-500 cursor-pointer font-bold"
            >
              <option value="1m">1 Minute</option>
              <option value="15m">15 Minutes</option>
              <option value="1h">1 Hour</option>
              <option value="6h">6 Hours</option>
              <option value="1d">1 Day</option>
              <option value="1w">1 Week</option>
              <option value="1mo">1 Month</option>
            </select>
            {resolutionOverride && densityData.resolution !== resolutionOverride && (
              <span className="text-amber-500 text-[10px] animate-pulse ml-2 font-mono">
                (Adjusted to {densityData.resolution} to prevent freeze)
              </span>
            )}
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
            {Object.entries(densityData.overallArtifactCounts).map(([type, count]) => (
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
            {zoomScale > 1 && (
              <span className="px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-bold">
                {zoomScale.toFixed(1)}x Zoom
              </span>
            )}
          </span>

          <div className="flex items-center space-x-3">
            {densityData.timeRange.minMs && densityData.timeRange.maxMs ? (
              <span className="text-text-muted text-[11px]">
                Range: {new Date(densityData.timeRange.minMs).toISOString().slice(0, 16)} UTC
                {' → '}
                {new Date(densityData.timeRange.maxMs).toISOString().slice(0, 16)} UTC
              </span>
            ) : (
              <span className="text-text-muted text-[11px]">No temporal evidence range available</span>
            )}

            {/* Zoom Control Buttons */}
            <div className="flex items-center space-x-1 bg-bg-panel p-0.5 rounded border border-border-subtle">
              <button
                type="button"
                onClick={() => handleZoomChange(zoomScale * 1.25)}
                title="Zoom In (Scroll Wheel Up)"
                className="p-1 hover:bg-bg-surface text-text-muted hover:text-text-primary rounded transition-colors cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleZoomChange(zoomScale * 0.8)}
                title="Zoom Out (Scroll Wheel Down)"
                className="p-1 hover:bg-bg-surface text-text-muted hover:text-text-primary rounded transition-colors cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={zoomScale <= 1}
                onClick={() => handleZoomChange(1)}
                title={zoomScale > 1 ? "Reset Zoom Scale" : "Scale is 1.0x (Default)"}
                className={`p-1 rounded transition-colors ${
                  zoomScale > 1
                    ? 'text-amber-400 hover:bg-bg-surface cursor-pointer'
                    : 'text-text-muted/30 cursor-not-allowed disabled:opacity-40'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {densityData.buckets.length === 0 ? (
          <div className="py-12 text-center text-text-muted font-mono text-xs space-y-2 bg-bg-base/50 rounded-lg border border-border-subtle">
            <Activity className="w-8 h-8 mx-auto opacity-30 stroke-[1.25]" />
            <p>No dated activity matching current filter criteria.</p>
          </div>
        ) : (
          <div className="relative">
            {/* Chart Canvas Outer Window */}
            <div 
              ref={chartScrollRef}
              onWheel={handleWheel}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
              className={`h-44 w-full bg-bg-base rounded-lg border border-border-subtle overflow-hidden select-none relative ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              {/* GPU Hardware-Accelerated ScaleX Inner Layer with Crisp Edge Vector Rendering */}
              <div 
                style={{
                  transformOrigin: `${zoomOriginX}px 50%`,
                  transform: `scaleX(${zoomScale}) translateX(${panOffset}px)`,
                }}
                className="w-full h-full p-3 flex items-end gap-1.5 transition-transform duration-75 ease-out will-change-transform [image-rendering:pixelated]"
              >
                <svg 
                  className="w-full h-full overflow-visible"
                  style={{ shapeRendering: 'crispEdges' }}
                >
                  {densityData.buckets.map((bucket, index) => {
                    const isSelected = selectedBucket?.bucketId === bucket.bucketId;
                    const hasMitre = bucket.mitreTechniques.length > 0;
                    const tooltipHint = `${bucket.label} — ${bucket.totalCount} finding${bucket.totalCount !== 1 ? 's' : ''}${
                      hasMitre ? ` • ATT&CK: ${bucket.mitreTechniques.join(', ')}` : ''
                    }`;

                    const totalBuckets = Math.max(densityData.buckets.length, 1);
                    // Calculate exact vector width percent
                    const bucketWidthPercent = 100 / totalBuckets;
                    const xPercent = index * bucketWidthPercent;
                    const heightPercent = Math.max(bucket.densityRatio * 90, bucket.totalCount > 0 ? 8 : 2);
                    const yPercent = 100 - heightPercent;

                    return (
                      <g 
                        key={bucket.bucketId} 
                        onClick={() => setSelectedBucketId(bucket.bucketId)}
                        className="cursor-pointer group"
                      >
                        <title>{tooltipHint}</title>

                        {/* MITRE Indicator Icon */}
                        {hasMitre && (
                          <text 
                            x={`${xPercent + bucketWidthPercent / 2}%`} 
                            y={`${yPercent - 4}%`} 
                            textAnchor="middle" 
                            className="fill-amber-400 text-[10px] font-mono font-bold"
                          >
                            🛡️
                          </text>
                        )}

                        {/* Vector Histogram Bar Rectangle (Stacked Artifact Fills) */}
                        {bucket.totalCount === 0 ? (
                          <rect
                            x={`${xPercent + 0.2}%`}
                            y={`${yPercent}%`}
                            width={`${Math.max(bucketWidthPercent - 0.4, 0.2)}%`}
                            height={`${heightPercent}%`}
                            rx="1"
                            ry="1"
                            shapeRendering="crispEdges"
                            className="fill-border-subtle/30 hover:fill-border-subtle/50"
                          />
                        ) : (
                          <g>
                            {Object.entries(bucket.artifactCounts).reduce<{ elements: React.ReactNode[]; currentY: number }>((acc, [artType, count]) => {
                              const segmentHeightPercent = (count / bucket.totalCount) * heightPercent;
                              const segY = acc.currentY - segmentHeightPercent;
                              acc.elements.push(
                                <rect
                                  key={artType}
                                  x={`${xPercent + 0.2}%`}
                                  y={`${segY}%`}
                                  width={`${Math.max(bucketWidthPercent - 0.4, 0.2)}%`}
                                  height={`${segmentHeightPercent}%`}
                                  fill={getArtifactFill(artType)}
                                  stroke={isSelected ? '#6ee7b7' : '#059669'}
                                  strokeWidth="0.5"
                                  shapeRendering="crispEdges"
                                  className="transition-all duration-150 opacity-90 hover:opacity-100"
                                />
                              );
                              acc.currentY = segY;
                              return acc;
                            }, { elements: [], currentY: 100 }).elements}
                          </g>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>

            {/* VISUAL TIMELINE SCALE AXIS DIRECTLY BELOW GRAPH */}
            {timelineTicks.length > 0 && (
              <div className="mt-1 pt-1.5 border-t border-border-subtle/60 flex items-center justify-between text-[10px] font-mono text-text-muted bg-bg-base/40 rounded px-3 py-1">
                {timelineTicks.map((tick, idx) => (
                  <div key={idx} className="flex flex-col items-center text-center">
                    <div className="w-px h-1.5 bg-border-subtle mb-0.5" />
                    <span className="font-bold text-text-secondary">{tick.label}</span>
                    <span className="text-[9px] text-text-muted/70">{tick.subLabel}</span>
                  </div>
                ))}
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

export const DensityView = React.memo(DensityViewInner);
