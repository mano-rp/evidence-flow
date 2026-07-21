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
  const startX = useRef<number>(0);
  const startWidth = useRef<number>(0);

  const startResize = (colKey: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    activeResizeCol.current = colKey;
    startX.current = e.clientX;
    startWidth.current = colWidths[colKey];
    
    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!activeResizeCol.current) return;
    const deltaX = e.clientX - startX.current;
    const newWidth = Math.max(50, startWidth.current + deltaX);
    setColWidths(prev => ({
      ...prev,
      [activeResizeCol.current!]: newWidth
    }));
  };

  const handleMouseUp = () => {
    activeResizeCol.current = null;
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
              <th className="px-4 py-3 font-semibold relative" style={{ width: colWidths.timestamp }}>
                Timestamp
                <div 
                  onMouseDown={(e) => startResize('timestamp', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              {showSourceColumn && (
                <th className="px-4 py-3 font-semibold relative" style={{ width: colWidths.sourceFile }}>
                  Source File
                  <div 
                    onMouseDown={(e) => startResize('sourceFile', e)}
                    className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                  >
                    <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                  </div>
                </th>
              )}
              <th className="px-4 py-3 font-semibold relative" style={{ width: colWidths.field }}>
                Field
                <div 
                  onMouseDown={(e) => startResize('field', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              <th className="px-4 py-3 font-semibold relative" style={{ width: colWidths.value }}>
                Value
                <div 
                  onMouseDown={(e) => startResize('value', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              <th className="px-4 py-3 font-semibold relative" style={{ width: colWidths.significance }}>
                Significance
                <div 
                  onMouseDown={(e) => startResize('significance', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              <th className="px-4 py-3 font-semibold relative" style={{ width: colWidths.confidence }}>
                Confidence
                <div 
                  onMouseDown={(e) => startResize('confidence', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
              </th>
              <th className="px-4 py-3 font-semibold relative" style={{ width: colWidths.offsetLen }}>
                Offset/Len
                <div 
                  onMouseDown={(e) => startResize('offsetLen', e)}
                  className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-emerald-500/20 active:bg-emerald-500/40 transition-colors z-20 group"
                >
                  <div className="w-[1px] h-full bg-border-subtle group-hover:bg-emerald-500 mx-auto"></div>
                </div>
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
