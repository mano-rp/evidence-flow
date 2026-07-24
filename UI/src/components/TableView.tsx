import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import { 
  ShieldAlert, 
  Plus, 
  ChevronDown, 
  ChevronRight, 
  ChevronUp, 
  Copy, 
  Check, 
  FileCode,
  Star,
  Pencil
} from 'lucide-react';
import { TechniqueBadge } from './TechniqueBadge';
import { RecommendationBadge } from './RecommendationBadge';
import { getFindingId } from '../utils/findingUtils';
import { getRecommendationsForFinding } from '../services/mitreRecommendationEngine';
import type { AnalystFindingMetadata } from '../hooks/useAnalystMetadata';

export interface Finding {
  timestamp: number | string | null;
  artifactType: string;
  field: string;
  value: any;
  offset: number;
  length: number;
  significance: string;
  confidence: string;
  fileHash?: string;
  fileName?: string;
}

interface TableViewProps {
  findings: Finding[];
  selectedFindingId?: string | null;
  onSelectFinding?: (id: string, finding: Finding) => void;
  onFocusInspector?: (id: string, finding: Finding) => void;
  showSourceColumn?: boolean;
  analystMetadata?: Record<string, AnalystFindingMetadata>;
  getMetadata?: (id: string) => AnalystFindingMetadata;
  onOpenMitrePicker?: (findingId: string, finding: Finding) => void;
  onAttachTechnique?: (findingId: string, techId: string) => void;
  onDetachTechnique?: (findingId: string, techId: string) => void;
  onToggleStar?: (findingId: string) => void;
}

const ESTIMATED_ROW_HEIGHT = 44; // Estimated height of each table row in px
const BUFFER_ROWS = 8; // Buffer rows rendered above and below viewport

const formatTimestampRaw = (ts: number | string | null): string => {
  if (!ts) return '-';
  if (typeof ts === 'number') return new Date(ts).toISOString();
  return String(ts);
};

const formatValueRaw = (val: any): string => {
  if (val === null || val === undefined) return '-';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
};

const formatValueTruncated = (val: any): string => {
  const raw = formatValueRaw(val);
  if (raw.length > 55) {
    return raw.slice(0, 52) + '...';
  }
  return raw;
};

// Map confidence levels to dot colors & tooltips
const getConfidenceDot = (confidence?: string | null) => {
  const conf = (confidence || 'HIGH').toUpperCase();
  if (conf === 'HIGH') {
    return {
      colorClass: 'bg-emerald-400 shadow-[0_0_5px_rgba(52,211,153,0.7)]',
      label: 'High Confidence',
    };
  }
  if (conf === 'MEDIUM') {
    return {
      colorClass: 'bg-amber-400 shadow-[0_0_5px_rgba(251,191,36,0.7)]',
      label: 'Medium Confidence',
    };
  }
  if (conf === 'LOW') {
    return {
      colorClass: 'bg-rose-500 shadow-[0_0_5px_rgba(244,63,94,0.7)]',
      label: 'Low Confidence',
    };
  }
  return {
    colorClass: 'bg-gray-400',
    label: `Confidence: ${confidence || 'Unknown'}`,
  };
};

// Forensics-optimized multi-line Timestamp Cell
const TimestampCell: React.FC<{ timestamp: number | string | null }> = React.memo(({ timestamp }) => {
  if (!timestamp) return <span className="text-text-muted/60 font-mono text-[11px]">-</span>;

  let dateObj: Date | null = null;
  let rawStr = '';

  if (typeof timestamp === 'number') {
    dateObj = new Date(timestamp);
  } else {
    rawStr = String(timestamp).trim();
    const parsed = Date.parse(rawStr);
    if (!isNaN(parsed)) {
      dateObj = new Date(parsed);
    }
  }

  if (dateObj && !isNaN(dateObj.getTime())) {
    const iso = dateObj.toISOString(); // e.g. "2026-04-11T02:38:30.405Z"
    const datePart = iso.slice(0, 10); // "2026-04-11"
    const timePart = iso.slice(11, 19); // "02:38:30"
    const msPart = iso.slice(19, 23);  // ".405"
    const tzPart = iso.slice(23) || 'Z'; // "Z"

    return (
      <div className="flex flex-col leading-tight font-mono py-0.5 select-text">
        <div className="flex items-center gap-1">
          <span className="text-text-primary font-bold text-[11px] tracking-tight">{timePart}</span>
          <span className="text-emerald-400 font-extrabold text-[10px]">{msPart}</span>
          <span className="text-text-muted text-[9px] opacity-70 ml-0.5">{tzPart}</span>
        </div>
        <div className="text-text-muted text-[10px] font-medium tracking-tight">
          {datePart}
        </div>
      </div>
    );
  }

  return (
    <div className="text-text-secondary font-mono text-[11px] truncate" title={rawStr}>
      {rawStr}
    </div>
  );
});

// Single-Click Quick Copy Wrapper for Table Cells
const CellWithCopy: React.FC<{
  valueToCopy: string;
  className?: string;
  title?: string;
  children: React.ReactNode;
}> = React.memo(({ valueToCopy, className = '', title, children }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!valueToCopy || valueToCopy === '-') return;
    navigator.clipboard.writeText(valueToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 3000);
  };

  return (
    <div className={`group/cell relative flex items-center justify-between gap-1.5 w-full overflow-hidden ${className}`} title={title}>
      <div className="truncate flex-1">
        {children}
      </div>
      {valueToCopy && valueToCopy !== '-' && (
        <button
          type="button"
          onClick={handleCopy}
          className={`transition-all duration-300 p-0.5 rounded shrink-0 cursor-pointer ${
            copied 
              ? 'opacity-100 text-emerald-400' 
              : 'opacity-0 group-hover/cell:opacity-100 text-text-muted hover:text-white'
          }`}
          title={copied ? "Copied!" : "Copy cell value"}
        >
          {copied ? (
            <div className="relative flex items-center justify-center">
              <Copy className="w-3 h-3 text-emerald-400" />
              <Check className="w-2.5 h-2.5 text-emerald-400 absolute -bottom-1 -right-1 bg-bg-surface rounded-full p-0.2 stroke-[3]" />
            </div>
          ) : (
            <Copy className="w-3 h-3" />
          )}
        </button>
      )}
    </div>
  );
});

// Interactive Collapsible Syntax-Highlighted JSON Tree Node
interface JsonTreeNodeProps {
  name?: string;
  value: any;
  isLast?: boolean;
  depth?: number;
}

const JsonTreeNode: React.FC<JsonTreeNodeProps> = React.memo(({ name, value, isLast = true, depth = 0 }) => {
  const [isCollapsed, setIsCollapsed] = useState(depth > 1);

  const isObject = value !== null && typeof value === 'object' && !Array.isArray(value);
  const isArray = Array.isArray(value);
  const isComplex = isObject || isArray;

  if (isComplex) {
    const keys = isObject ? Object.keys(value) : [];
    const length = isArray ? value.length : keys.length;
    const openChar = isObject ? '{' : '[';
    const closeChar = isObject ? '}' : ']';

    return (
      <div className="font-mono text-xs leading-relaxed select-text">
        <div 
          onClick={(e) => { e.stopPropagation(); setIsCollapsed(!isCollapsed); }}
          className="inline-flex items-center gap-1 cursor-pointer hover:bg-bg-panel/60 px-1 py-0.5 rounded transition-colors group/json select-none"
        >
          <span className="text-text-muted group-hover/json:text-text-primary">
            {isCollapsed ? <ChevronRight className="w-3 h-3 text-indigo-400" /> : <ChevronDown className="w-3 h-3 text-indigo-400" />}
          </span>
          {name && <span className="text-indigo-300 font-semibold">{name}: </span>}
          <span className="text-text-secondary font-bold">{openChar}</span>
          {isCollapsed && (
            <span className="text-text-muted text-[10px] italic px-1.5 py-0.2 bg-bg-base/80 rounded border border-border-subtle/40 mx-1">
              {length} {isArray ? 'items' : 'keys'}
            </span>
          )}
          {isCollapsed && <span className="text-text-secondary font-bold">{closeChar}{!isLast && ','}</span>}
        </div>

        {!isCollapsed && (
          <div className="ml-3 pl-2.5 border-l border-border-subtle/30 space-y-0.5 my-0.5">
            {isArray
              ? value.map((item: any, idx: number) => (
                  <JsonTreeNode 
                    key={idx} 
                    value={item} 
                    isLast={idx === value.length - 1} 
                    depth={depth + 1} 
                  />
                ))
              : keys.map((key: string, idx: number) => (
                  <JsonTreeNode 
                    key={key} 
                    name={key} 
                    value={value[key]} 
                    isLast={idx === keys.length - 1} 
                    depth={depth + 1} 
                  />
                ))}
          </div>
        )}

        {!isCollapsed && (
          <div className="text-text-secondary font-bold pl-4 select-none">
            {closeChar}{!isLast && ','}
          </div>
        )}
      </div>
    );
  }

  // Primitive value rendering
  let valueElement: React.ReactNode = null;
  if (typeof value === 'string') {
    valueElement = <span className="text-emerald-300 break-all">"{value}"</span>;
  } else if (typeof value === 'number') {
    valueElement = <span className="text-amber-400 font-bold">{value}</span>;
  } else if (typeof value === 'boolean') {
    valueElement = <span className="text-purple-400 font-bold">{String(value)}</span>;
  } else if (value === null || value === undefined) {
    valueElement = <span className="text-text-muted italic">null</span>;
  } else {
    valueElement = <span className="text-text-secondary">{String(value)}</span>;
  }

  return (
    <div className="font-mono text-xs leading-relaxed py-0.5 select-text hover:bg-bg-panel/30 px-1 rounded transition-colors flex items-start gap-1">
      {name && <span className="text-indigo-300 font-semibold shrink-0">{name}: </span>}
      <span className="flex-1">{valueElement}{!isLast && <span className="text-text-muted font-bold">,</span>}</span>
    </div>
  );
});

// Lazy-Mounted Expanded Row Accordion Drawer
const ExpandedRowDrawer: React.FC<{
  finding: Finding;
  meta: { noteText: string; mitreTechniques: string[] } | undefined;
  colSpan: number;
  onClose: () => void;
}> = React.memo(({ finding, meta, colSpan, onClose }) => {
  const [copied, setCopied] = useState(false);

  const fullJsonString = useMemo(() => {
    return JSON.stringify({
      ...finding,
      analystNotes: meta?.noteText || undefined,
      mitreTechniques: meta?.mitreTechniques || undefined,
    }, null, 2);
  }, [finding, meta]);

  const handleCopyJson = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(fullJsonString);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <tr className="bg-bg-panel/60 border-b border-border-subtle/80 animate-in fade-in duration-150">
      <td colSpan={colSpan} className="p-3.5 select-text">
        <div className="bg-bg-base border border-border-subtle rounded-lg p-3 space-y-3 shadow-inner">
          {/* Drawer Header Toolbar */}
          <div className="flex items-center justify-between border-b border-border-subtle/60 pb-2 font-mono text-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <FileCode className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="font-bold text-text-primary text-xs uppercase tracking-wider">
                Full Record Payload
              </span>
              <span className="px-2 py-0.5 rounded bg-bg-panel text-indigo-300 text-[10px] border border-border-subtle">
                {finding.field}
              </span>
              {finding.fileName && (
                <span className="px-2 py-0.5 rounded bg-bg-panel text-text-muted text-[10px] border border-border-subtle truncate max-w-[220px]">
                  {finding.fileName}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyJson}
                className="flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono rounded bg-bg-panel border border-border-subtle text-text-primary hover:border-emerald-500/50 hover:text-emerald-400 transition-colors cursor-pointer"
                title="Copy formatted JSON to clipboard"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-text-muted" />}
                <span>{copied ? 'Copied Full JSON' : 'Copy JSON'}</span>
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onClose();
                }}
                className="p-1 rounded bg-bg-panel border border-border-subtle text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                title="Collapse row details"
              >
                <ChevronUp className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Interactive Collapsible Syntax-Highlighted JSON Tree */}
          <div className="max-h-80 overflow-y-auto p-2.5 bg-bg-surface/80 rounded border border-border-subtle/50 font-mono text-xs">
            <JsonTreeNode value={finding} />
          </div>
        </div>
      </td>
    </tr>
  );
});

interface FindingRowProps {
  finding: Finding;
  index: number;
  isSelected: boolean;
  onSelectFinding?: (id: string, finding: Finding) => void;
  onFocusInspector?: (id: string, finding: Finding) => void;
  showSourceColumn: boolean;
  rowKey: string;
  meta: AnalystFindingMetadata | undefined;
  onOpenMitrePicker?: (findingId: string, finding: Finding) => void;
  onAttachTechnique?: (findingId: string, techId: string) => void;
  onDetachTechnique?: (findingId: string, techId: string) => void;
  onToggleStar?: (findingId: string) => void;
  colSpan: number;
}

const FindingRowInner: React.FC<FindingRowProps> = ({
  finding,
  index,
  isSelected,
  onSelectFinding,
  onFocusInspector,
  showSourceColumn,
  rowKey,
  meta,
  onOpenMitrePicker,
  onAttachTechnique,
  onDetachTechnique,
  onToggleStar,
  colSpan,
}) => {
  const [isExpanded, setIsExpanded] = useState(false);

  const attachedTechs = useMemo(() => meta?.mitreTechniques || [], [meta?.mitreTechniques]);
  const recommendations = useMemo(
    () => getRecommendationsForFinding(finding, rowKey, attachedTechs),
    [finding, rowKey, attachedTechs]
  );
  const confDot = getConfidenceDot(finding.confidence);

  const handleRowClick = () => {
    if (onFocusInspector) {
      onFocusInspector(rowKey, finding);
    } else {
      onSelectFinding?.(rowKey, finding);
    }
  };

  return (
    <>
      <tr 
        onClick={handleRowClick}
        className={`transition-colors cursor-pointer group select-text ${
          isSelected 
            ? 'bg-bg-selected border-l border-border-selected' 
            : 'hover:bg-bg-panel/40'
        }`}
      >
        {/* Serial Number & Vertically Centered Confidence Dot Column */}
        <td className="px-1 py-2 whitespace-nowrap text-text-muted font-mono text-[11px] align-top select-none">
          <div className="flex items-start justify-end gap-1.5 w-full" title={confDot.label}>
            <span className="text-text-muted/80 font-medium leading-none">{index + 1}</span>
            <span className={`inline-block w-1.5 h-1.5 mt-0.5 rounded-full ${confDot.colorClass} shrink-0`} />
          </div>
        </td>

        {/* Forensic Timestamp Column */}
        <td className="px-2.5 py-2 whitespace-nowrap align-top">
          <CellWithCopy valueToCopy={formatTimestampRaw(finding.timestamp)}>
            <TimestampCell timestamp={finding.timestamp} />
          </CellWithCopy>
        </td>

        {/* Source File Column */}
        {showSourceColumn && (
          <td className="px-2.5 py-2 whitespace-nowrap text-text-muted truncate max-w-0 align-top">
            <CellWithCopy valueToCopy={finding.fileName || ''} title={finding.fileName}>
              {finding.fileName || '-'}
            </CellWithCopy>
          </td>
        )}

        {/* Field Column */}
        <td className="px-2.5 py-2 font-medium text-text-primary whitespace-nowrap truncate max-w-0 align-top">
          <CellWithCopy valueToCopy={finding.field} title={finding.field}>
            {finding.field}
          </CellWithCopy>
        </td>

        {/* Truncated Value Column */}
        <td className="px-2.5 py-2 truncate text-text-secondary max-w-0 align-top">
          <CellWithCopy valueToCopy={formatValueRaw(finding.value)} title={formatValueRaw(finding.value)}>
            <span className="font-mono text-xs">{formatValueTruncated(finding.value)}</span>
          </CellWithCopy>
        </td>

        {/* MITRE ATT&CK Column */}
        <td className="px-2 py-2 truncate max-w-0 align-top" onClick={(e) => e.stopPropagation()}>
          <div className="flex flex-col items-start gap-1 min-w-0">
            {attachedTechs.length === 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectFinding?.(rowKey, finding);
                    onOpenMitrePicker?.(rowKey, finding);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1.5 min-h-7 text-[10px] font-mono text-text-muted hover:text-indigo-400 hover:bg-indigo-500/10 rounded border border-border-subtle/60 hover:border-indigo-500/30 transition-all opacity-80 group-hover:opacity-100 shrink-0 cursor-pointer"
                  title="Attach MITRE ATT&CK technique"
                >
                  <Plus className="w-3 h-3" />
                  <ShieldAlert className="w-3 h-3" />
                </button>
                {recommendations.map(rec => (
                  <RecommendationBadge
                    key={rec.techniqueId}
                    recommendation={rec}
                    size="sm"
                    onAccept={onAttachTechnique ? () => onAttachTechnique(rowKey, rec.techniqueId) : () => {}}
                  />
                ))}
              </div>
            )}

            {attachedTechs.map(techId => (
              <div key={techId} className="flex items-center gap-1.5 w-full min-w-0">
                <TechniqueBadge
                  techniqueId={techId}
                  size="sm"
                  onRemove={onDetachTechnique ? () => onDetachTechnique(rowKey, techId) : undefined}
                />
              </div>
            ))}

            {attachedTechs.length > 0 && recommendations.map(rec => (
              <div key={rec.techniqueId} className="flex items-center gap-1.5 w-full min-w-0">
                <RecommendationBadge
                  recommendation={rec}
                  size="sm"
                  onAccept={onAttachTechnique ? () => onAttachTechnique(rowKey, rec.techniqueId) : () => {}}
                />
              </div>
            ))}
          </div>
        </td>

        {/* Significance Column */}
        <td className="px-2.5 py-2 text-text-muted max-w-0 cursor-help group-hover:text-text-primary transition-colors align-top">
          <CellWithCopy valueToCopy={finding.significance || ''} title={finding.significance || undefined}>
            <div className="line-clamp-2 text-ellipsis overflow-hidden text-[11px] leading-relaxed">
              {finding.significance || '-'}
            </div>
          </CellWithCopy>
        </td>

        {/* Offset / Length Column */}
        <td className="px-2.5 py-2 whitespace-nowrap text-text-muted text-[11px] align-top">
          <CellWithCopy valueToCopy={`${finding.offset} / ${finding.length}`}>
            {finding.offset} / {finding.length}
          </CellWithCopy>
        </td>

        {/* Actions Column (Star / Favourite, Analyst Inspector Pencil, Expand/Collapse Drawer) */}
        <td className="px-2 py-2 whitespace-nowrap text-center align-top" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-start justify-center gap-1.5 w-full">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                onToggleStar?.(rowKey);
              }}
              className="p-1 rounded hover:bg-bg-panel transition-colors cursor-pointer"
              title={meta?.starred ? "Remove from favourites" : "Mark as favourite"}
            >
              <Star className={`w-3.5 h-3.5 ${
                meta?.starred 
                  ? 'text-emerald-400 fill-emerald-400' 
                  : 'text-text-muted hover:text-emerald-400'
              }`} />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                if (onFocusInspector) {
                  onFocusInspector(rowKey, finding);
                } else {
                  onSelectFinding?.(rowKey, finding);
                }
              }}
              className="p-1 rounded text-text-muted hover:text-indigo-400 hover:bg-bg-panel transition-colors cursor-pointer"
              title="Focus Analyst Inspector"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                e.preventDefault();
                setIsExpanded(prev => !prev);
              }}
              className={`p-1 rounded transition-colors cursor-pointer ${
                isExpanded 
                  ? 'text-emerald-400 bg-emerald-500/10' 
                  : 'text-text-muted hover:text-emerald-400 hover:bg-bg-panel'
              }`}
              title={isExpanded ? "Collapse full record payload" : "Expand full record payload"}
            >
              {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </td>
      </tr>

      {/* LAZY MOUNTING: Render drawer payload ONLY when row is expanded */}
      {isExpanded && (
        <ExpandedRowDrawer 
          finding={finding} 
          meta={meta} 
          colSpan={colSpan} 
          onClose={() => setIsExpanded(false)} 
        />
      )}
    </>
  );
};

const FindingRow = React.memo(FindingRowInner);

const DEFAULT_META: AnalystFindingMetadata = Object.freeze({ noteText: '', mitreTechniques: [] });

const TableViewInner: React.FC<TableViewProps> = ({ 
  findings,
  selectedFindingId,
  onSelectFinding,
  onFocusInspector,
  showSourceColumn = false,
  analystMetadata,
  getMetadata,
  onOpenMitrePicker,
  onAttachTechnique,
  onDetachTechnique,
  onToggleStar,
}) => {
  const getMetadataStable = getMetadata || (() => DEFAULT_META);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [containerHeight, setContainerHeight] = useState(600);

  // The table remains mounted while Raw is hidden. A window resize does not
  // fire when that view becomes visible, so observe the actual container and
  // ignore the transient 0px measurement from the hidden state.
  useEffect(() => {
    const updateHeight = () => {
      const height = scrollContainerRef.current?.clientHeight || 0;
      if (height > 0) setContainerHeight(height);
    };
    updateHeight();
    window.addEventListener('resize', updateHeight);

    const container = scrollContainerRef.current;
    const resizeObserver = typeof ResizeObserver !== 'undefined'
      ? new ResizeObserver(updateHeight)
      : null;
    if (container) resizeObserver?.observe(container);

    return () => {
      window.removeEventListener('resize', updateHeight);
      resizeObserver?.disconnect();
    };
  }, []);

  // Track scroll position for virtual windowing
  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  }, []);

  // Reset scroll to top ONLY when findings dataset identity or length changes (e.g. search filter or new file loaded), not on metadata updates
  const prevFirstKeyRef = useRef<string | null>(null);
  const prevLengthRef = useRef<number>(findings?.length || 0);

  useEffect(() => {
    const firstKey = findings && findings.length > 0 ? getFindingId(findings[0]) : null;
    const isDatasetChanged = findings.length !== prevLengthRef.current || firstKey !== prevFirstKeyRef.current;

    prevLengthRef.current = findings.length;
    prevFirstKeyRef.current = firstKey;

    if (isDatasetChanged) {
      setScrollTop(0);
      if (scrollContainerRef.current) {
        scrollContainerRef.current.scrollTop = 0;
      }
    }
  }, [findings]);

  // True Virtual Windowing: calculate exact slice range and spacer heights to unmount off-screen rows
  const { startIndex, endIndex, paddingTop, paddingBottom } = useMemo(() => {
    if (!findings || findings.length === 0) {
      return { startIndex: 0, endIndex: 0, paddingTop: 0, paddingBottom: 0 };
    }

    const start = Math.max(0, Math.floor(scrollTop / ESTIMATED_ROW_HEIGHT) - BUFFER_ROWS);
    const end = Math.min(findings.length, Math.ceil((scrollTop + containerHeight) / ESTIMATED_ROW_HEIGHT) + BUFFER_ROWS);

    const topPad = start * ESTIMATED_ROW_HEIGHT;
    const bottomPad = Math.max(0, (findings.length - end) * ESTIMATED_ROW_HEIGHT);

    return {
      startIndex: start,
      endIndex: end,
      paddingTop: topPad,
      paddingBottom: bottomPad,
    };
  }, [findings, scrollTop, containerHeight]);

  const visibleFindings = useMemo(() => {
    return findings.slice(startIndex, endIndex);
  }, [findings, startIndex, endIndex]);

  // State to track column widths
  const [colWidths, setColWidths] = useState<Record<string, number>>({
    serial: 42,
    timestamp: 130,
    sourceFile: 125,
    field: 120,
    value: 220,
    mitre: 125,
    significance: 170,
    offsetLen: 80,
    actions: 70
  });

  const startX = useRef<number>(0);
  const startWidthA = useRef<number>(0);
  const startWidthB = useRef<number>(0);
  const [activeResize, setActiveResize] = useState<{ colA: string; colB: string } | null>(null);

  const getVisibleCols = useCallback(() => {
    const cols = ['serial', 'timestamp'];
    if (showSourceColumn) {
      cols.push('sourceFile');
    }
    cols.push('field', 'value', 'mitre', 'significance', 'offsetLen', 'actions');
    return cols;
  }, [showSourceColumn]);

  const totalColsCount = showSourceColumn ? 9 : 8;

  const startResize = useCallback((colKey: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    const visibleCols = getVisibleCols();
    const colIdx = visibleCols.indexOf(colKey);
    if (colIdx === -1 || colIdx >= visibleCols.length - 1) return;
    
    const colBKey = visibleCols[colIdx + 1];
    
    startX.current = e.clientX;
    startWidthA.current = colWidths[colKey];
    startWidthB.current = colWidths[colBKey];
    
    setActiveResize({ colA: colKey, colB: colBKey });
  }, [getVisibleCols, colWidths]);

  useEffect(() => {
    if (!activeResize) return;

    let animId: number | null = null;

    const handleMouseMove = (e: MouseEvent) => {
      if (animId !== null) {
        cancelAnimationFrame(animId);
      }

      animId = requestAnimationFrame(() => {
        let deltaX = e.clientX - startX.current;
        const minWidth = 35;
        
        const maxDeltaForB = startWidthB.current - minWidth;
        const minDeltaForA = minWidth - startWidthA.current;
        
        deltaX = Math.max(minDeltaForA, Math.min(maxDeltaForB, deltaX));
        
        setColWidths(prev => ({
          ...prev,
          [activeResize.colA]: startWidthA.current + deltaX,
          [activeResize.colB]: startWidthB.current - deltaX
        }));
      });
    };

    const handleMouseUp = () => {
      if (animId !== null) cancelAnimationFrame(animId);
      setActiveResize(null);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    return () => {
      if (animId !== null) cancelAnimationFrame(animId);
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [activeResize]);

  const hasFindings = findings && findings.length > 0;

  return (
    <div className="w-full flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden rounded-lg border border-border-subtle bg-bg-surface">
      <div 
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="overflow-x-auto overflow-y-auto flex-1 min-h-0 min-w-0 relative"
      >
        <table className="w-full table-fixed border-collapse text-left text-xs font-sans">
          <thead className="sticky top-0 bg-bg-panel border-b border-border-subtle text-text-muted font-mono uppercase tracking-wider text-[10px] z-10 select-none">
            <tr>
              <th className="px-1 py-2.5 font-semibold relative truncate text-right pr-2" style={{ width: `${colWidths.serial}px` }} title="Serial Number & Confidence">
                #
                <div 
                  onMouseDown={(e) => startResize('serial', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              <th className="px-2.5 py-2.5 font-semibold relative truncate pr-3" style={{ width: `${colWidths.timestamp}px` }} title="Timestamp">
                Timestamp
                <div 
                  onMouseDown={(e) => startResize('timestamp', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              {showSourceColumn && (
                <th className="px-2.5 py-2.5 font-semibold relative truncate pr-3" style={{ width: `${colWidths.sourceFile}px` }} title="Source File">
                  Source File
                  <div 
                    onMouseDown={(e) => startResize('sourceFile', e)}
                    className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                  >
                    <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                  </div>
                </th>
              )}
              <th className="px-2.5 py-2.5 font-semibold relative truncate pr-3" style={{ width: `${colWidths.field}px` }} title="Field">
                Field
                <div 
                  onMouseDown={(e) => startResize('field', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              <th className="px-2.5 py-2.5 font-semibold relative truncate pr-3" style={{ width: `${colWidths.value}px` }} title="Value">
                Value
                <div 
                  onMouseDown={(e) => startResize('value', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              <th className="px-2 py-2.5 font-semibold relative truncate pr-2" style={{ width: `${colWidths.mitre}px` }} title="MITRE ATT&CK">
                MITRE
                <div 
                  onMouseDown={(e) => startResize('mitre', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              <th className="px-2.5 py-2.5 font-semibold relative truncate pr-3" style={{ width: `${colWidths.significance}px` }} title="Significance">
                Significance
                <div 
                  onMouseDown={(e) => startResize('significance', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              <th className="px-2.5 py-2.5 font-semibold relative truncate pr-3" style={{ width: `${colWidths.offsetLen}px` }} title="Offset/Len">
                Offset/Len
                <div 
                  onMouseDown={(e) => startResize('offsetLen', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              <th className="px-2 py-2.5 font-semibold text-center pr-2" style={{ width: `${colWidths.actions}px` }} title="Actions">
                ACTIONS
              </th>
            </tr>
          </thead>
          {hasFindings && (
            <tbody className="divide-y divide-border-subtle text-text-primary font-mono">
              {paddingTop > 0 && (
                <tr>
                  <td colSpan={totalColsCount} style={{ height: `${paddingTop}px` }} className="p-0 border-none" />
                </tr>
              )}
              {visibleFindings.map((finding, idx) => {
                const actualIndex = startIndex + idx;
                const rowKey = getFindingId(finding);
                const isSelected = selectedFindingId === rowKey;
                return (
                  <FindingRow 
                    key={rowKey}
                    finding={finding}
                    index={actualIndex}
                    isSelected={isSelected}
                    onSelectFinding={onSelectFinding}
                    onFocusInspector={onFocusInspector}
                    showSourceColumn={showSourceColumn}
                    rowKey={rowKey}
                    meta={analystMetadata ? analystMetadata[rowKey] : getMetadataStable(rowKey)}
                    onOpenMitrePicker={onOpenMitrePicker}
                    onAttachTechnique={onAttachTechnique}
                    onDetachTechnique={onDetachTechnique}
                    onToggleStar={onToggleStar}
                    colSpan={totalColsCount}
                  />
                );
              })}
              {paddingBottom > 0 && (
                <tr>
                  <td colSpan={totalColsCount} style={{ height: `${paddingBottom}px` }} className="p-0 border-none" />
                </tr>
              )}
            </tbody>
          )}
        </table>
        
        {!hasFindings && (
          <div className="absolute inset-0 top-10 flex flex-col items-center justify-center text-center p-6 text-text-muted bg-bg-surface font-mono text-[11px] select-none">
            No matching forensic findings found in this workspace.
          </div>
        )}
      </div>
    </div>
  );
};

export const TableView = React.memo(TableViewInner);
