import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ShieldAlert, Plus } from 'lucide-react';
import { TechniqueBadge } from './TechniqueBadge';
import { RecommendationBadge } from './RecommendationBadge';
import { getFindingId } from '../utils/findingUtils';
import { getRecommendationsForFinding } from '../services/mitreRecommendationEngine';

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
  showSourceColumn?: boolean;
  analystMetadata?: Record<string, { noteText: string; mitreTechniques: string[] }>;
  onOpenMitrePicker?: (findingId: string, finding: Finding) => void;
  onAttachTechnique?: (findingId: string, techId: string) => void;
  onDetachTechnique?: (findingId: string, techId: string) => void;
}

const TableViewInner: React.FC<TableViewProps> = ({ 
  findings,
  selectedFindingId,
  onSelectFinding,
  showSourceColumn = false,
  analystMetadata = {},
  onOpenMitrePicker,
  onAttachTechnique,
  onDetachTechnique,
}) => {
  const formatTimestamp = useCallback((ts: number | string | null) => {
    if (!ts) return '-';
    if (typeof ts === 'number') {
      return new Date(ts).toISOString();
    }
    return ts;
  }, []);

  const formatValue = useCallback((val: any) => {
    if (val === null || val === undefined) return '-';
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
  }, []);

  // State to track column widths
  const [colWidths, setColWidths] = useState<Record<string, number>>({
    timestamp: 140,
    sourceFile: 140,
    field: 130,
    value: 260,
    mitre: 160,
    significance: 180,
    confidence: 85,
    offsetLen: 85
  });

  const startX = useRef<number>(0);
  const startWidthA = useRef<number>(0);
  const startWidthB = useRef<number>(0);
  const [activeResize, setActiveResize] = useState<{ colA: string; colB: string } | null>(null);

  const getVisibleCols = useCallback(() => {
    const cols = ['timestamp'];
    if (showSourceColumn) {
      cols.push('sourceFile');
    }
    cols.push('field', 'value', 'mitre', 'significance', 'confidence', 'offsetLen');
    return cols;
  }, [showSourceColumn]);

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

    const handleMouseMove = (e: MouseEvent) => {
      let deltaX = e.clientX - startX.current;
      const minWidth = 45;
      
      const maxDeltaForB = startWidthB.current - minWidth;
      const minDeltaForA = minWidth - startWidthA.current;
      
      deltaX = Math.max(minDeltaForA, Math.min(maxDeltaForB, deltaX));
      
      setColWidths(prev => ({
        ...prev,
        [activeResize.colA]: startWidthA.current + deltaX,
        [activeResize.colB]: startWidthB.current - deltaX
      }));
    };

    const handleMouseUp = () => {
      setActiveResize(null);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [activeResize]);

  const hasFindings = findings && findings.length > 0;

  return (
    <div className="w-full flex-1 flex flex-col min-h-0 overflow-hidden rounded-lg border border-border-subtle bg-bg-surface">
      <div className="overflow-x-auto overflow-y-auto flex-1 min-h-0 relative">
        <table className="w-full table-fixed border-collapse text-left text-xs font-sans">
          <thead className="sticky top-0 bg-bg-panel border-b border-border-subtle text-text-muted font-mono uppercase tracking-wider text-[10px] z-10 select-none">
            <tr>
              <th className="px-3 py-2.5 font-semibold relative truncate pr-4" style={{ width: `${colWidths.timestamp}px` }} title="Timestamp">
                Timestamp
                <div 
                  onMouseDown={(e) => startResize('timestamp', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              {showSourceColumn && (
                <th className="px-3 py-2.5 font-semibold relative truncate pr-4" style={{ width: `${colWidths.sourceFile}px` }} title="Source File">
                  Source File
                  <div 
                    onMouseDown={(e) => startResize('sourceFile', e)}
                    className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                  >
                    <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                  </div>
                </th>
              )}
              <th className="px-3 py-2.5 font-semibold relative truncate pr-4" style={{ width: `${colWidths.field}px` }} title="Field">
                Field
                <div 
                  onMouseDown={(e) => startResize('field', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              <th className="px-3 py-2.5 font-semibold relative truncate pr-4" style={{ width: `${colWidths.value}px` }} title="Value">
                Value
                <div 
                  onMouseDown={(e) => startResize('value', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              <th className="px-3 py-2.5 font-semibold relative truncate pr-4" style={{ width: `${colWidths.mitre}px` }} title="MITRE ATT&CK">
                MITRE ATT&CK
                <div 
                  onMouseDown={(e) => startResize('mitre', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              <th className="px-3 py-2.5 font-semibold relative truncate pr-4" style={{ width: `${colWidths.significance}px` }} title="Significance">
                Significance
                <div 
                  onMouseDown={(e) => startResize('significance', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              <th className="px-3 py-2.5 font-semibold relative truncate pr-4" style={{ width: `${colWidths.confidence}px` }} title="Confidence">
                Confidence
                <div 
                  onMouseDown={(e) => startResize('confidence', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              <th className="px-3 py-2.5 font-semibold relative truncate pr-4" style={{ width: `${colWidths.offsetLen}px` }} title="Offset/Len">
                Offset/Len
              </th>
            </tr>
          </thead>
          {hasFindings && (
            <tbody className="divide-y divide-border-subtle text-text-primary font-mono">
              {findings.map((finding, idx) => {
                const rowKey = getFindingId(finding);
                const isSelected = selectedFindingId === rowKey;
                const meta = analystMetadata[rowKey] || { noteText: '', mitreTechniques: [] };
                const attachedTechs = meta.mitreTechniques || [];
                const recommendations = getRecommendationsForFinding(finding, rowKey, attachedTechs);

                return (
                  <tr 
                    key={idx} 
                    onClick={() => onSelectFinding?.(rowKey, finding)}
                    className={`transition-colors cursor-pointer group select-text ${
                      isSelected 
                        ? 'bg-bg-selected border-l border-border-selected' 
                        : 'hover:bg-bg-panel/40'
                    }`}
                  >
                    <td className="px-3 py-2 whitespace-nowrap text-text-muted group-hover:text-text-primary transition-colors truncate max-w-0" title={formatTimestamp(finding.timestamp)}>
                      {formatTimestamp(finding.timestamp)}
                    </td>
                    {showSourceColumn && (
                      <td className="px-3 py-2 whitespace-nowrap text-text-muted truncate max-w-0" title={finding.fileName}>
                        {finding.fileName || '-'}
                      </td>
                    )}
                    <td className="px-3 py-2 font-medium text-text-primary whitespace-nowrap truncate max-w-0" title={finding.field}>
                      {finding.field}
                    </td>
                    <td className="px-3 py-2 truncate text-text-secondary max-w-0" title={typeof finding.value === 'object' ? JSON.stringify(finding.value) : String(finding.value)}>
                      {formatValue(finding.value)}
                    </td>

                    {/* MITRE ATT&CK Column */}
                    <td className="px-3 py-2 truncate max-w-0">
                      <div className="flex items-center gap-1 flex-wrap">
                        {attachedTechs.map(techId => (
                          <TechniqueBadge
                            key={techId}
                            techniqueId={techId}
                            size="sm"
                            onRemove={onDetachTechnique ? () => onDetachTechnique(rowKey, techId) : undefined}
                          />
                        ))}
                        {recommendations.map(rec => (
                          <RecommendationBadge
                            key={rec.techniqueId}
                            recommendation={rec}
                            size="sm"
                            onAccept={onAttachTechnique ? () => onAttachTechnique(rowKey, rec.techniqueId) : () => {}}
                          />
                        ))}
                        {attachedTechs.length === 0 && recommendations.length === 0 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectFinding?.(rowKey, finding);
                              onOpenMitrePicker?.(rowKey, finding);
                            }}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono text-text-muted hover:text-indigo-400 hover:bg-indigo-500/10 rounded border border-transparent hover:border-indigo-500/20 transition-all opacity-60 group-hover:opacity-100"
                            title="Attach MITRE ATT&CK technique"
                          >
                            <Plus className="w-2.5 h-2.5" />
                            <ShieldAlert className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </div>
                    </td>

                    <td 
                      className="px-3 py-2 text-text-muted max-w-0 cursor-help group-hover:text-text-primary transition-colors"
                      title={finding.significance || undefined}
                    >
                      <div className="line-clamp-2 text-ellipsis overflow-hidden text-[11px] leading-relaxed">
                        {finding.significance || '-'}
                      </div>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <span className={`px-1.5 py-0.5 text-[9px] font-bold rounded ${
                        finding.confidence === 'HIGH' 
                          ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' 
                          : 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                      }`}>
                        {finding.confidence}
                      </span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-text-muted text-[11px]">
                      {finding.offset} / {finding.length}
                    </td>
                  </tr>
                );
              })}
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
