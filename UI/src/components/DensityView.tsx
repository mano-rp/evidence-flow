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
  // Active Visible Time Range Viewport [minMs, maxMs]
  const [viewRange, setViewRange] = useState<{ minMs: number; maxMs: number } | null>(null);
  const [selectedBucketId, setSelectedBucketId] = useState<string | null>(null);
  const [isUndatedExpanded, setIsUndatedExpanded] = useState(false);

  // Hover & Mouse Position State
  const [hoveredBucket, setHoveredBucket] = useState<any | null>(null);
  const [mousePos, setMousePos] = useState<{ x: number; y: number } | null>(null);

  // Drag Panning State
  const [isDragging, setIsDragging] = useState(false);
  const [dragStartX, setDragStartX] = useState(0);
  const [dragStartRange, setDragStartRange] = useState<{ minMs: number; maxMs: number } | null>(null);

  // Scrollbar Dragging State
  const [isScrollDragging, setIsScrollDragging] = useState(false);
  const [scrollDragStartX, setScrollDragStartX] = useState(0);
  const [scrollDragStartRange, setScrollDragStartRange] = useState<{ minMs: number; maxMs: number } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const scrollTrackRef = useRef<HTMLDivElement>(null);

  // Derive activity density data
  const densityData = useMemo(() => {
    return deriveActivityDensity(findings, analystMetadata, {
      resolutionOverride,
      artifactFilter: selectedArtifactFilter,
    });
  }, [findings, analystMetadata, resolutionOverride, selectedArtifactFilter]);

  // Overall dataset range bounds
  const totalMinMs = useMemo(() => {
    if (!densityData.timeRange.minMs || !densityData.timeRange.maxMs) return 0;
    const span = densityData.timeRange.maxMs - densityData.timeRange.minMs || 86400000;
    return densityData.timeRange.minMs - span * 0.05; // 5% padding start
  }, [densityData.timeRange.minMs, densityData.timeRange.maxMs]);

  const totalMaxMs = useMemo(() => {
    if (!densityData.timeRange.minMs || !densityData.timeRange.maxMs) return 1;
    const span = densityData.timeRange.maxMs - densityData.timeRange.minMs || 86400000;
    return densityData.timeRange.maxMs + span * 0.05; // 5% padding end
  }, [densityData.timeRange.minMs, densityData.timeRange.maxMs]);

  const totalSpan = useMemo(() => Math.max(totalMaxMs - totalMinMs, 1000), [totalMinMs, totalMaxMs]);

  // Initialize View Range when dataset loads
  useEffect(() => {
    if (densityData.timeRange.minMs && densityData.timeRange.maxMs) {
      const min = densityData.timeRange.minMs;
      const max = densityData.timeRange.maxMs;
      const span = max - min || 86400000;
      const pad = span * 0.05;
      setViewRange(prev => prev ? prev : { minMs: min - pad, maxMs: max + pad });
    }
  }, [densityData.timeRange.minMs, densityData.timeRange.maxMs]);

  const activeViewRange = useMemo(() => {
    return viewRange || { minMs: totalMinMs, maxMs: totalMaxMs };
  }, [viewRange, totalMinMs, totalMaxMs]);

  const currentSpan = Math.max(activeViewRange.maxMs - activeViewRange.minMs, 1000);
  const zoomScale = Math.min(Math.max(totalSpan / currentSpan, 1), 15);

  const approxResolutionLabel = useMemo(() => {
    if (!densityData.timeRange.minMs || !densityData.timeRange.maxMs) return densityData.resolution;
    const approxBucketMs = currentSpan / 35;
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
  }, [densityData.timeRange.minMs, densityData.timeRange.maxMs, densityData.resolution, currentSpan]);

  const handleResolutionSelect = (res: BucketResolution) => {
    setResolutionOverride(res);
  };

  // Exact Timestamp Mouse-Anchored Wheel Zooming
  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (e.shiftKey) {
      e.preventDefault();
      const panMs = (e.deltaY || e.deltaX) * (currentSpan / 1000);
      setViewRange({ minMs: activeViewRange.minMs + panMs, maxMs: activeViewRange.maxMs + panMs });
      return;
    }

    if (e.ctrlKey || Math.abs(e.deltaY) > 0) {
      e.preventDefault();
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;

      const mouseX = e.clientX - rect.left;
      const width = rect.width || 1;
      const mouseRatio = Math.max(0, Math.min(1, mouseX / width));

      // Exact timestamp under cursor
      const targetTimeMs = activeViewRange.minMs + currentSpan * mouseRatio;

      const zoomFactor = e.deltaY < 0 ? 0.85 : 1.18;
      const minSpan = 60 * 1000; // 1 min min span
      const maxSpan = totalSpan * 3; // 3x dataset span into empty space

      const newSpan = Math.min(Math.max(currentSpan * zoomFactor, minSpan), maxSpan);

      // Recalculate range so targetTimeMs stays at EXACT SAME mouseX pixel position!
      const newMinMs = targetTimeMs - newSpan * mouseRatio;
      const newMaxMs = newMinMs + newSpan;

      setViewRange({ minMs: newMinMs, maxMs: newMaxMs });
    }
  };

  // Button Zoom Control
  const handleZoomChange = (targetScale: number) => {
    const clampedScale = Math.min(Math.max(targetScale, 1), 15);
    const newSpan = totalSpan / clampedScale;
    const centerMs = (activeViewRange.minMs + activeViewRange.maxMs) / 2;
    setViewRange({ minMs: centerMs - newSpan / 2, maxMs: centerMs + newSpan / 2 });
  };

  // Global Window Event Listeners for 60FPS Drag Panning
  useEffect(() => {
    const onWindowMouseMove = (e: MouseEvent) => {
      if (isDragging && dragStartRange && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const width = rect.width || 1;
        const dx = e.clientX - dragStartX;
        const span = dragStartRange.maxMs - dragStartRange.minMs;
        const msShift = -dx * (span / width);
        setViewRange({ minMs: dragStartRange.minMs + msShift, maxMs: dragStartRange.maxMs + msShift });
      }
      if (isScrollDragging && scrollDragStartRange && scrollTrackRef.current) {
        const rect = scrollTrackRef.current.getBoundingClientRect();
        const trackWidth = rect.width || 1;
        const dx = e.clientX - scrollDragStartX;
        const ratioShift = dx / trackWidth;
        const msShift = ratioShift * totalSpan;
        setViewRange({
          minMs: scrollDragStartRange.minMs + msShift,
          maxMs: scrollDragStartRange.maxMs + msShift,
        });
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
  }, [isDragging, isScrollDragging, dragStartX, dragStartRange, scrollDragStartX, scrollDragStartRange, totalSpan]);

  // Canvas Mouse Down Panning
  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    setIsDragging(true);
    setDragStartX(e.clientX);
    setDragStartRange(activeViewRange);
  };

  // Custom Scrollbar Track Drag Start
  const handleScrollThumbMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    setIsScrollDragging(true);
    setScrollDragStartX(e.clientX);
    setScrollDragStartRange(activeViewRange);
  };

  // Custom Scrollbar Track Click
  const handleScrollTrackClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!scrollTrackRef.current) return;
    const rect = scrollTrackRef.current.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickRatio = clickX / rect.width;
    const targetCenterMs = totalMinMs + totalSpan * clickRatio;
    const halfSpan = currentSpan / 2;
    setViewRange({ minMs: targetCenterMs - halfSpan, maxMs: targetCenterMs + halfSpan });
  };

  const getArtifactFillHex = (type: string) => {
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

  // Selected bucket object
  const selectedBucket = useMemo(() => {
    if (!selectedBucketId) return densityData.buckets.find(b => b.totalCount > 0) || densityData.buckets[0] || null;
    return densityData.buckets.find(b => b.bucketId === selectedBucketId) || null;
  }, [densityData.buckets, selectedBucketId]);

  // High-DPI 60FPS Canvas 2D Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !containerRef.current) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = containerRef.current.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const width = rect.width;
    const height = rect.height;

    ctx.clearRect(0, 0, width, height);

    if (densityData.buckets.length === 0) return;

    const viewMin = activeViewRange.minMs;
    const viewMax = activeViewRange.maxMs;
    const viewSpan = Math.max(viewMax - viewMin, 1);
    const maxCount = Math.max(densityData.maxBucketCount, 1);

    densityData.buckets.forEach((bucket) => {
      const startRatio = (bucket.startTimeMs - viewMin) / viewSpan;
      const endRatio = (bucket.endTimeMs - viewMin) / viewSpan;

      const x = startRatio * width;
      const bucketW = Math.max((endRatio - startRatio) * width - 1.5, 2);

      // Frustum Culling
      if (x + bucketW < -30 || x > width + 30) return;

      const isSelected = selectedBucket?.bucketId === bucket.bucketId;
      const isHovered = hoveredBucket?.bucketId === bucket.bucketId;
      const barH = Math.max((bucket.totalCount / maxCount) * (height - 30), bucket.totalCount > 0 ? 12 : 4);
      const y = height - barH;

      if (bucket.totalCount === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
        if (ctx.roundRect && bucketW >= 4) {
          ctx.beginPath();
          ctx.roundRect(x, height - 4, bucketW, 4, [2, 2, 0, 0]);
          ctx.fill();
        } else {
          ctx.fillRect(x, height - 4, bucketW, 4);
        }
      } else {
        let currentY = height;
        const artEntries = Object.entries(bucket.artifactCounts);

        artEntries.forEach(([artType, count], idx) => {
          const segH = (count / bucket.totalCount) * barH;
          const segY = currentY - segH;
          const isTop = idx === artEntries.length - 1;

          ctx.fillStyle = getArtifactFillHex(artType);
          ctx.beginPath();
          if (isTop && ctx.roundRect && bucketW >= 4) {
            ctx.roundRect(x, segY, bucketW, segH, [4, 4, 0, 0]);
          } else {
            ctx.rect(x, segY, bucketW, segH);
          }
          ctx.fill();

          if (isSelected || isHovered) {
            ctx.strokeStyle = isSelected ? '#34d399' : '#818cf8';
            ctx.lineWidth = isSelected ? 2 : 1;
            ctx.stroke();
          }

          currentY = segY;
        });
      }

      // Draw MITRE Technique Badge Indicator
      if (bucket.mitreTechniques.length > 0) {
        ctx.font = '10px monospace';
        ctx.fillStyle = '#fbbf24';
        ctx.textAlign = 'center';
        ctx.fillText('🛡️', x + bucketW / 2, Math.max(y - 6, 12));
      }
    });
  }, [densityData, activeViewRange, selectedBucket, hoveredBucket]);

  // Mouse Move over Canvas to Detect Hovered Bucket
  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || !densityData.buckets.length) return;

    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    setMousePos({ x: mouseX, y: mouseY });

    const width = rect.width || 1;
    const mouseRatio = Math.max(0, Math.min(1, mouseX / width));
    const targetMs = activeViewRange.minMs + currentSpan * mouseRatio;

    const hitBucket = densityData.buckets.find(b => targetMs >= b.startTimeMs && targetMs <= b.endTimeMs);
    setHoveredBucket(hitBucket || null);
  };

  const handleCanvasMouseLeave = () => {
    setHoveredBucket(null);
    setMousePos(null);
  };

  const handleCanvasClick = () => {
    if (hoveredBucket) {
      setSelectedBucketId(hoveredBucket.bucketId);
    }
  };

  // Generate Dynamic Ticks for CURRENTLY VISIBLE Time Window
  const timelineTicks = useMemo(() => {
    if (!activeViewRange.minMs || !activeViewRange.maxMs) return [];

    const min = activeViewRange.minMs;
    const max = activeViewRange.maxMs;
    const visibleDuration = Math.max(max - min, 1000);

    const count = 6;
    const step = visibleDuration / (count - 1 || 1);
    const ticks = [];

    for (let i = 0; i < count; i++) {
      const t = min + step * i;
      const dateObj = new Date(t);
      const label = dateObj.toISOString().slice(0, 10);
      const subLabel = dateObj.toISOString().slice(11, 16) + ' UTC';
      ticks.push({ timeMs: t, label, subLabel });
    }
    return ticks;
  }, [activeViewRange]);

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
          <div className="relative flex flex-col gap-2">
            {/* 60FPS High-DPI Canvas 2D Viewport */}
            <div 
              ref={containerRef}
              className="h-44 w-full bg-bg-base rounded-lg border border-border-subtle overflow-hidden select-none relative"
            >
              <canvas
                ref={canvasRef}
                onWheel={handleWheel}
                onMouseDown={handleCanvasMouseDown}
                onMouseMove={handleCanvasMouseMove}
                onMouseLeave={handleCanvasMouseLeave}
                onClick={handleCanvasClick}
                className={`w-full h-full ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
              />

              {/* Floating Tooltip Badge for Hovered Bucket */}
              {hoveredBucket && mousePos && (
                <div
                  style={{
                    left: `${Math.min(Math.max(mousePos.x - 90, 10), (containerRef.current?.clientWidth || 800) - 210)}px`,
                    top: `${Math.max(mousePos.y - 65, 10)}px`,
                  }}
                  className="absolute z-20 pointer-events-none bg-bg-surface/95 border border-emerald-500/40 rounded-lg p-2 shadow-xl shadow-black/40 font-mono text-[11px] backdrop-blur-md transition-all duration-75 flex flex-col gap-1 min-w-[180px]"
                >
                  <div className="flex items-center justify-between text-text-primary font-bold border-b border-border-subtle pb-1">
                    <span>{hoveredBucket.label}</span>
                    <span className="text-emerald-400">{hoveredBucket.totalCount} event{hoveredBucket.totalCount !== 1 ? 's' : ''}</span>
                  </div>
                  {hoveredBucket.mitreTechniques.length > 0 && (
                    <div className="text-[10px] text-amber-400 flex items-center gap-1 font-bold">
                      <span>🛡️ ATT&CK:</span>
                      <span>{hoveredBucket.mitreTechniques.join(', ')}</span>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1 text-[10px] text-text-muted pt-0.5">
                    {Object.entries(hoveredBucket.artifactCounts).map(([type, count]) => (
                      <span key={type} className="px-1 py-0.2 rounded bg-bg-panel border border-border-subtle">
                        {type}: <strong className="text-text-primary">{count as number}</strong>
                      </span>
                    ))}
                  </div>
                </div>
              )}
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
                  onMouseDown={handleScrollThumbMouseDown}
                  style={{
                    width: `${Math.min(Math.max((currentSpan / totalSpan) * 100, 4), 100)}%`,
                    left: `${Math.min(Math.max(((activeViewRange.minMs - totalMinMs) / totalSpan) * 100, 0), 96)}%`,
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
