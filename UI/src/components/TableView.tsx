import React, { useState, useRef, useEffect } from 'react';

interface Finding {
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
}

export const TableView: React.FC<TableViewProps> = ({ 
  findings,
  selectedFindingId,
  onSelectFinding,
  showSourceColumn = false
}) => {
  const formatTimestamp = (ts: number | string | null) => {
    if (!ts) return '-';
    if (typeof ts === 'number') {
      return new Date(ts).toISOString();
    }
    return ts;
  };

  const formatValue = (val: any) => {
    if (val === null || val === undefined) return '-';
    if (typeof val === 'object') return JSON.stringify(val);
    return String(val);
  };

  const getFindingKey = (finding: Finding, idx: number) => {
    return `${finding.fileHash || finding.artifactType}-${finding.field}-${finding.offset}-${idx}`;
  };

  // State to track column widths
  const [colWidths, setColWidths] = useState<Record<string, number>>({
    timestamp: 150,
    sourceFile: 155,
    field: 140,
    value: 300,
    significance: 200,
    confidence: 90,
    offsetLen: 90
  });

  const activeResizeCol = useRef<string | null>(null);
  const nextCol = useRef<string | null>(null);
  const startX = useRef<number>(0);
  const startWidthA = useRef<number>(0);
  const startWidthB = useRef<number>(0);

  const getVisibleCols = () => {
    const cols = ['timestamp'];
    if (showSourceColumn) {
      cols.push('sourceFile');
    }
    cols.push('field', 'value', 'significance', 'confidence', 'offsetLen');
    return cols;
  };

  const startResize = (colKey: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    const visibleCols = getVisibleCols();
    const colIdx = visibleCols.indexOf(colKey);
    if (colIdx === -1 || colIdx >= visibleCols.length - 1) return; // Can't resize the last column
    
    const colBKey = visibleCols[colIdx + 1];
    
    activeResizeCol.current = colKey;
    nextCol.current = colBKey;
    startX.current = e.clientX;
    startWidthA.current = colWidths[colKey];
    startWidthB.current = colWidths[colBKey];
    
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!activeResizeCol.current || !nextCol.current) return;
    
    let deltaX = e.clientX - startX.current;
    const minWidth = 50;
    
    // Constrain deltaX based on minimum width of 50px for both columns
    const maxDeltaForB = startWidthB.current - minWidth;
    const minDeltaForA = minWidth - startWidthA.current;
    
    deltaX = Math.max(minDeltaForA, Math.min(maxDeltaForB, deltaX));
    
    const colA = activeResizeCol.current;
    const colB = nextCol.current;
    
    setColWidths(prev => ({
      ...prev,
      [colA]: startWidthA.current + deltaX,
      [colB]: startWidthB.current - deltaX
    }));
  };

  const handleMouseUp = () => {
    activeResizeCol.current = null;
    nextCol.current = null;
    document.removeEventListener('mousemove', handleMouseMove);
    document.removeEventListener('mouseup', handleMouseUp);
  };

  useEffect(() => {
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const hasFindings = findings && findings.length > 0;

  return (
    <div className="w-full flex-1 flex flex-col min-h-0 overflow-hidden rounded-lg border border-border-subtle bg-bg-surface">
      <div className="overflow-x-auto overflow-y-auto flex-1 min-h-0 relative">
        <table className="w-full table-fixed border-collapse text-left text-xs font-sans">
          <thead className="sticky top-0 bg-bg-panel border-b border-border-subtle text-text-muted font-mono uppercase tracking-wider text-[10px] z-10 select-none">
            <tr>
              <th className="px-4 py-3 font-semibold relative truncate pr-5 max-w-0" style={{ width: colWidths.timestamp }} title="Timestamp">
                Timestamp
                <div 
                  onMouseDown={(e) => startResize('timestamp', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              {showSourceColumn && (
                <th className="px-4 py-3 font-semibold relative truncate pr-5 max-w-0" style={{ width: colWidths.sourceFile }} title="Source File">
                  Source File
                  <div 
                    onMouseDown={(e) => startResize('sourceFile', e)}
                    className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                  >
                    <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                  </div>
                </th>
              )}
              <th className="px-4 py-3 font-semibold relative truncate pr-5 max-w-0" style={{ width: colWidths.field }} title="Field">
                Field
                <div 
                  onMouseDown={(e) => startResize('field', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              <th className="px-4 py-3 font-semibold relative truncate pr-5 max-w-0" style={{ width: colWidths.value }} title="Value">
                Value
                <div 
                  onMouseDown={(e) => startResize('value', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              <th className="px-4 py-3 font-semibold relative truncate pr-5 max-w-0" style={{ width: colWidths.significance }} title="Significance">
                Significance
                <div 
                  onMouseDown={(e) => startResize('significance', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              <th className="px-4 py-3 font-semibold relative truncate pr-5 max-w-0" style={{ width: colWidths.confidence }} title="Confidence">
                Confidence
                <div 
                  onMouseDown={(e) => startResize('confidence', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              <th className="px-4 py-3 font-semibold relative truncate pr-5 max-w-0" style={{ width: colWidths.offsetLen }} title="Offset/Len">
                Offset/Len
              </th>
            </tr>
          </thead>
          {hasFindings && (
            <tbody className="divide-y divide-border-subtle text-text-primary font-mono">
              {findings.map((finding, idx) => {
                const rowKey = getFindingKey(finding, idx);
                const isSelected = selectedFindingId === rowKey;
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
                    <td className="px-4 py-3 whitespace-nowrap text-text-muted group-hover:text-text-primary transition-colors truncate max-w-0" title={formatTimestamp(finding.timestamp)}>
                      {formatTimestamp(finding.timestamp)}
                    </td>
                    {showSourceColumn && (
                      <td className="px-4 py-3 whitespace-nowrap text-text-muted truncate max-w-0" title={finding.fileName}>
                        {finding.fileName || '-'}
                      </td>
                    )}
                    <td className="px-4 py-3 font-medium text-text-primary whitespace-nowrap truncate max-w-0" title={finding.field}>
                      {finding.field}
                    </td>
                    <td className="px-4 py-3 truncate text-text-secondary max-w-0" title={typeof finding.value === 'object' ? JSON.stringify(finding.value) : String(finding.value)}>
                      {formatValue(finding.value)}
                    </td>
                    <td 
                      className="px-4 py-3 text-text-muted max-w-0 cursor-help group-hover:text-text-primary transition-colors"
                      title={finding.significance || undefined}
                    >
                      <div className="line-clamp-2 text-ellipsis overflow-hidden text-[11px] leading-relaxed">
                        {finding.significance || '-'}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span className={`px-1.5 py-0.5 text-[9px] font-bold rounded ${
                        finding.confidence === 'HIGH' 
                          ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' 
                          : 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                      }`}>
                        {finding.confidence}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-text-muted">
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
