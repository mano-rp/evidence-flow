import React from 'react';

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
}

export const TableView: React.FC<TableViewProps> = ({ 
  findings,
  selectedFindingId,
  onSelectFinding
}) => {
  const formatValue = (val: any) => {
    if (val === null || val === undefined) return '-';
    if (typeof val === 'object') {
      return JSON.stringify(val);
    }
    // If it's a JSON string, try to format or parse it
    if (typeof val === 'string' && val.trim().startsWith('{')) {
      try {
        const obj = JSON.parse(val);
        return (
          <div className="text-left font-mono text-[11px] leading-relaxed max-w-md overflow-x-auto bg-bg-base/50 p-2 rounded border border-border-subtle text-text-secondary">
            {Object.entries(obj).map(([k, v]) => (
              <div key={k} className="truncate">
                <span className="text-text-muted">{k}:</span>{' '}
                <span className="text-emerald-500 font-medium">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</span>
              </div>
            ))}
          </div>
        );
      } catch {
        return val;
      }
    }
    return String(val);
  };

  const formatTimestamp = (ts: any) => {
    if (!ts) return '-';
    try {
      const date = new Date(ts);
      if (isNaN(date.getTime())) return String(ts);
      return date.toISOString().replace('T', ' ').substring(0, 19);
    } catch {
      return String(ts);
    }
  };

  const getFindingKey = (finding: Finding, idx: number) => {
    const hash = finding.fileHash || finding.artifactType || 'unknown';
    return `${hash}-${finding.field}-${finding.offset}-${idx}`;
  };

  if (!findings || findings.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center bg-bg-surface border border-border-subtle rounded-lg">
        <p className="text-sm text-text-muted">No findings extracted from this artifact.</p>
      </div>
    );
  }

  return (
    <div className="w-full flex-1 flex flex-col min-h-0 overflow-hidden rounded-lg border border-border-subtle bg-bg-surface">
      <div className="overflow-x-auto overflow-y-auto flex-1 min-h-0">
        <table className="w-full table-fixed border-collapse text-left text-xs font-sans">
          <thead className="sticky top-0 bg-bg-panel border-b border-border-subtle text-text-muted font-mono uppercase tracking-wider text-[10px] z-10">
            <tr>
              <th className="px-4 py-3 font-semibold w-[150px]">Timestamp</th>
              {findings[0]?.fileName && <th className="px-4 py-3 font-semibold w-[155px]">Source File</th>}
              <th className="px-4 py-3 font-semibold w-[140px]">Field</th>
              <th className="px-4 py-3 font-semibold">Value</th>
              <th className="px-4 py-3 font-semibold w-[200px]">Significance</th>
              <th className="px-4 py-3 font-semibold w-[90px]">Confidence</th>
              <th className="px-4 py-3 font-semibold w-[90px]">Offset/Len</th>
            </tr>
          </thead>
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
                      ? 'bg-neutral-800/40 border-l-2 border-amber-500 light-theme:bg-neutral-200/50' 
                      : 'hover:bg-bg-panel/40'
                  }`}
                >
                  <td className="px-4 py-3 whitespace-nowrap text-text-muted group-hover:text-text-primary transition-colors truncate max-w-[150px]" title={formatTimestamp(finding.timestamp)}>
                    {formatTimestamp(finding.timestamp)}
                  </td>
                  {finding.fileName && (
                    <td className="px-4 py-3 whitespace-nowrap text-text-muted max-w-[155px] truncate" title={finding.fileName}>
                      {finding.fileName}
                    </td>
                  )}
                  <td className="px-4 py-3 font-medium text-text-primary whitespace-nowrap truncate max-w-[140px]" title={finding.field}>
                    {finding.field}
                  </td>
                  <td className="px-4 py-3 truncate max-w-[400px] text-text-secondary" title={typeof finding.value === 'object' ? JSON.stringify(finding.value) : String(finding.value)}>
                    {formatValue(finding.value)}
                  </td>
                  <td 
                    className="px-4 py-3 text-text-muted max-w-xs cursor-help group-hover:text-text-primary transition-colors"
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
        </table>
      </div>
    </div>
  );
};

