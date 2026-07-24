import React, { useState, useMemo, useEffect, useLayoutEffect, useRef } from 'react';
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
  const [zoomLevel, setZoomLevel] = useState<number>(1);

  const [isDragging, setIsDragging] = useState(false);
  const [dragStartX, setDragStartX] = useState(0);
  const [dragScrollLeft, setDragScrollLeft] = useState(0);

  const [scrollMetrics, setScrollMetrics] = useState({ scrollLeft: 0, scrollWidth: 1, clientWidth: 1 });
  const [isScrollDragging, setIsScrollDragging] = useState(false);
  const [scrollDragStartX, setScrollDragStartX] = useState(0);
  const [scrollDragStartLeft, setScrollDragStartLeft] = useState(0);

  const chartViewportRef = useRef<HTMLDivElement>(null);
  const scrollTrackRef = useRef<HTMLDivElement>(null);
  const scrollThumbRef = useRef<HTMLDivElement>(null);
  const pendingZoomAnchor = useRef<{ mouseX: number; oldScrollLeft: number; oldZoom: number } | null>(null);

  // Derive activity density data
  const densityData = useMemo(() => {
    return deriveActivityDensity(findings, analystMetadata, {
      resolutionOverride,
      artifactFilter: selectedArtifactFilter,
    });
  }, [findings, analystMetadata, resolutionOverride, selectedArtifactFilter]);

  // Synchronize scroll metrics with direct DOM style mutation for 0-latency thumb dragging
  const updateScrollMetrics = () => {
    if (!chartViewportRef.current) return;
    const { scrollLeft, scrollWidth, clientWidth } = chartViewportRef.current;
    const sWidth = scrollWidth || 1;
    const cWidth = clientWidth || 1;

    // Mutate custom scrollbar thumb DOM style directly
    if (scrollThumbRef.current) {
      const totalScrollable = Math.max(sWidth - cWidth, 1);
      const thumbWidthPercent = Math.min(Math.max((cWidth / sWidth) * 100, 4), 100);
      const maxLeftPercent = 100 - thumbWidthPercent;
      const scrollRatio = scrollLeft / totalScrollable;
      const thumbLeftPercent = Math.min(Math.max(scrollRatio * maxLeftPercent, 0), maxLeftPercent);

      scrollThumbRef.current.style.width = `${thumbWidthPercent}%`;
      scrollThumbRef.current.style.left = `${thumbLeftPercent}%`;
    }

    setScrollMetrics({ scrollLeft, scrollWidth: sWidth, clientWidth: cWidth });
  };

  // Synchronous Mouse-Anchored Zoom Alignment before Repaint
  useLayoutEffect(() => {
    if (pendingZoomAnchor.current && chartViewportRef.current) {
      const { mouseX, oldScrollLeft, oldZoom } = pendingZoomAnchor.current;
      const container = chartViewportRef.current;

      const scaleChange = zoomLevel / oldZoom;
      const contentMouseX = oldScrollLeft + mouseX;
      const targetScrollLeft = contentMouseX * scaleChange - mouseX;

      container.scrollLeft = Math.max(0, targetScrollLeft);
      pendingZoomAnchor.current = null;
      updateScrollMetrics();
    }
  }, [zoomLevel]);

  // Sync scroll metrics on data or zoom change
  useEffect(() => {
    updateScrollMetrics();
  }, [densityData, zoomLevel]);

  // Calculate approximate resolution display label based on zoom scale
  const approxResolutionLabel = useMemo(() => {
    if (!densityData.timeRange.minMs || !densityData.timeRange.maxMs) return densityData.resolution;
    const totalRange = densityData.timeRange.maxMs - densityData.timeRange.minMs;
    const approxBucketMs = totalRange / (35 * zoomLevel);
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
  }, [densityData.timeRange.minMs, densityData.timeRange.maxMs, densityData.resolution, zoomLevel]);

  const handleZoomChange = (newZoom: number) => {
    const clampedZoom = Math.min(Math.max(parseFloat(newZoom.toFixed(2)), 1), 15);
    setZoomLevel(clampedZoom);
  };

  // Global Window Event Listeners for Responsive Mouse Dragging
  useEffect(() => {
    const onWindowMouseMove = (e: MouseEvent) => {
      if (isDragging && chartViewportRef.current) {
        const dx = e.clientX - dragStartX;
        chartViewportRef.current.scrollLeft = dragScrollLeft - dx;
        updateScrollMetrics();
      }
      if (isScrollDragging && chartViewportRef.current && scrollTrackRef.current) {
        const trackWidth = scrollTrackRef.current.clientWidth || 1;
        const scrollWidth = chartViewportRef.current.scrollWidth || 1;
        const dx = e.clientX - scrollDragStartX;
        const scrollRatioDelta = dx / trackWidth;
        chartViewportRef.current.scrollLeft = scrollDragStartLeft + scrollRatioDelta * scrollWidth;
        updateScrollMetrics();
      }
    };

    const onWindowMouseUp = () => {
      if (isDragging) setIsDragging(false);
      if (isScrollDragging) setIsScrollDragging(false);
    };

    if (isDragging || isScrollDragging) {
      window.addEventListener('mousemove', onWindowMouseMove);
      window.addEventListener('mouseup', onWindowMouseUp);
    }

    return () => {
      window.removeEventListener('mousemove', onWindowMouseMove);
      window.removeEventListener('mouseup', onWindowMouseUp);
    };
  }, [isDragging, isScrollDragging, dragStartX, dragScrollLeft, scrollDragStartX, scrollDragStartLeft]);

  // Mouse Drag Panning Handlers for Chart Viewport
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !chartViewportRef.current) return;
    setIsDragging(true);
    setDragStartX(e.clientX);
    setDragScrollLeft(chartViewportRef.current.scrollLeft);
  };

  // Handle Wheel Zoom Gestures with Mouse-Anchored Scroll
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (e.shiftKey) {
      if (chartViewportRef.current) {
        chartViewportRef.current.scrollLeft += e.deltaY || e.deltaX;
        updateScrollMetrics();
      }
      return;
    }

    if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      const container = chartViewportRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;

      const zoomFactor = e.deltaY < 0 ? 1.15 : 0.85;
      const oldZoom = zoomLevel;
      const newZoom = Math.min(Math.max(parseFloat((oldZoom * zoomFactor).toFixed(2)), 1), 15);

      if (newZoom === oldZoom) return;

      pendingZoomAnchor.current = {
        mouseX,
        oldScrollLeft: container.scrollLeft,
        oldZoom,
      };

      setZoomLevel(newZoom);
    }
  };

  // When dropdown selection changes, update resolution and reset scale
  const handleResolutionSelect = (res: BucketResolution) => {
    setResolutionOverride(res);
    setZoomLevel(1);
    if (chartViewportRef.current) {
      chartViewportRef.current.scrollLeft = 0;
      updateScrollMetrics();
    }
  };

  // Custom Scrollbar Track Drag Start Handler
  const handleScrollThumbMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.button !== 0 || !chartViewportRef.current) return;
    setIsScrollDragging(true);
    setScrollDragStartX(e.clientX);
    setScrollDragStartLeft(chartViewportRef.current.scrollLeft);
  };

  // Custom Scrollbar Track Click Handler
  const handleScrollTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!scrollTrackRef.current || !chartViewportRef.current) return;
    const rect = scrollTrackRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickRatio = clickX / rect.width;
    const { scrollWidth, clientWidth } = chartViewportRef.current;
    chartViewportRef.current.scrollLeft = clickRatio * scrollWidth - clientWidth / 2;
    updateScrollMetrics();
  };

  // Generate Dynamic Ticks for CURRENTLY VISIBLE Time Window
  const timelineTicks = useMemo(() => {
    if (!densityData.timeRange.minMs || !densityData.timeRange.maxMs) return [];

    const min = densityData.timeRange.minMs;
    const max = densityData.timeRange.maxMs;
    const totalDuration = max - min;

    const startRatio = Math.max(0, scrollMetrics.scrollLeft / (scrollMetrics.scrollWidth || 1));
    const endRatio = Math.min(1, (scrollMetrics.scrollLeft + scrollMetrics.clientWidth) / (scrollMetrics.scrollWidth || 1));

    const visibleMinMs = min + totalDuration * startRatio;
    const visibleMaxMs = min + totalDuration * endRatio;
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
  }, [densityData.timeRange.minMs, densityData.timeRange.maxMs, scrollMetrics]);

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
            {zoomLevel > 1 && (
              <span className="px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-bold">
                {zoomLevel.toFixed(1)}x Zoom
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
                onClick={() => handleZoomChange(zoomLevel * 1.25)}
                title="Zoom In (Scroll Wheel Up)"
                className="p-1 hover:bg-bg-surface text-text-muted hover:text-text-primary rounded transition-colors cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleZoomChange(zoomLevel * 0.8)}
                title="Zoom Out (Scroll Wheel Down)"
                className="p-1 hover:bg-bg-surface text-text-muted hover:text-text-primary rounded transition-colors cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={zoomLevel <= 1}
                onClick={() => handleZoomChange(1)}
                title={zoomLevel > 1 ? "Reset Zoom Scale" : "Scale is 1.0x (Default)"}
                className={`p-1 rounded transition-colors ${
                  zoomLevel > 1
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
          <div className="relative flex flex-col gap-2">
            {/* Scrollable Chart Columns Viewport */}
            <div 
              ref={chartViewportRef}
              onScroll={updateScrollMetrics}
              onWheel={handleWheel}
              onMouseDown={handleMouseDown}
              className={`h-44 w-full bg-bg-base px-36 py-3 rounded-lg border border-border-subtle flex items-end gap-1.5 overflow-x-hidden select-none relative ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              {densityData.buckets.map((bucket) => {
                const isSelected = selectedBucket?.bucketId === bucket.bucketId;
                const hasMitre = bucket.mitreTechniques.length > 0;
                const tooltipHint = `${bucket.label} — ${bucket.totalCount} finding${bucket.totalCount !== 1 ? 's' : ''}${
                  hasMitre ? ` • ATT&CK: ${bucket.mitreTechniques.join(', ')}` : ''
                }`;

                const columnWidth = Math.max(14 * zoomLevel, 14);

                return (
                  <div
                    key={bucket.bucketId}
                    onClick={() => setSelectedBucketId(bucket.bucketId)}
                    title={tooltipHint}
                    style={{ minWidth: `${columnWidth}px`, width: `${columnWidth}px` }}
                    className="flex-1 h-full flex flex-col justify-end items-center group cursor-pointer relative shrink-0"
                  >
                    {/* MITRE Indicator Icon */}
                    {hasMitre && (
                      <div className="mb-1 text-[9px] font-mono text-amber-400 font-bold animate-pulse">
                        🛡️
                      </div>
                    )}

                    {/* Vertical Stacked Bar Container with Crisp 4px Curved Top Cap */}
                    <div
                      style={{ height: `${Math.max(bucket.densityRatio * 100, bucket.totalCount > 0 ? 10 : 3)}%` }}
                      className={`w-full rounded-t-md transition-all duration-150 flex flex-col-reverse overflow-hidden ${
                        isSelected
                          ? 'ring-2 ring-emerald-400 shadow-lg shadow-emerald-500/20'
                          : 'opacity-90 hover:opacity-100 hover:ring-1 hover:ring-indigo-400'
                      }`}
                    >
                      {bucket.totalCount === 0 ? (
                        <div className="w-full h-full bg-border-subtle/30 rounded-t-md" />
                      ) : (
                        Object.entries(bucket.artifactCounts).map(([artType, count], idx, arr) => {
                          const segmentHeightPercent = (count / bucket.totalCount) * 100;
                          const isTopSegment = idx === arr.length - 1;
                          return (
                            <div
                              key={artType}
                              style={{ height: `${segmentHeightPercent}%` }}
                              className={`w-full ${getArtifactColor(artType)} ${
                                isTopSegment ? 'rounded-t-md' : ''
                              } border-t border-bg-base/30`}
                              title={`${artType}: ${count} finding${count !== 1 ? 's' : ''} (${bucket.label})`}
                            />
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* DEDICATED CUSTOM INTERACTIVE TIMELINE SCROLLBAR TRACK */}
            <div className="w-full flex flex-col gap-1">
              <div
                ref={scrollTrackRef}
                onClick={handleScrollTrackClick}
                className="h-1.5 w-full bg-bg-panel/40 border border-border-subtle/40 rounded-full relative cursor-pointer overflow-hidden transition-all hover:border-emerald-500/40"
              >
                {/* Custom Emerald Scrollbar Thumb */}
                <div
                  ref={scrollThumbRef}
                  onMouseDown={handleScrollThumbMouseDown}
                  style={{
                    width: `${Math.min(Math.max((scrollMetrics.clientWidth / scrollMetrics.scrollWidth) * 100, 4), 100)}%`,
                    left: `${Math.min(Math.max((scrollMetrics.scrollLeft / scrollMetrics.scrollWidth) * 100, 0), 96)}%`,
                  }}
                  className={`absolute top-0 bottom-0 rounded-full bg-emerald-500/60 hover:bg-emerald-400 border border-emerald-400/80 shadow-sm shadow-emerald-500/20 transition-colors ${
                    isScrollDragging ? 'cursor-grabbing bg-emerald-400' : 'cursor-grab'
                  }`}
                />
              </div>

              {/* VISUAL TIMELINE SCALE AXIS DIRECTLY BELOW GRAPH */}
              {timelineTicks.length > 0 && (
                <div className="pt-1 flex items-center justify-between text-[10px] font-mono text-text-muted bg-bg-base/40 rounded px-3 py-1">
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
