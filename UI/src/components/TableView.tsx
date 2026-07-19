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
}

interface TableViewProps {
  findings: Finding[];
}

export const TableView: React.FC<TableViewProps> = ({ findings }) => {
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
          <div className="text-left font-mono text-[11px] leading-relaxed max-w-md overflow-x-auto bg-[#1A1A1A] p-2 rounded border border-[#2A2A2A] text-[#A9B2C3]">
            {Object.entries(obj).map(([k, v]) => (
              <div key={k} className="truncate">
                <span className="text-[#8E8E93]">{k}:</span>{' '}
                <span className="text-[#4ade80]">{typeof v === 'object' ? JSON.stringify(v) : String(v)}</span>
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

  if (!findings || findings.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center p-12 text-center bg-[#161616] border border-[#222222] rounded-lg">
        <p className="text-sm text-[#8E8E93]">No findings extracted from this artifact.</p>
      </div>
    );
  }

  return (
    <div className="w-full overflow-hidden rounded-lg border border-[#222222] bg-[#161616]">
      <div className="overflow-x-auto overflow-y-auto max-h-[60vh]">
        <table className="w-full table-auto border-collapse text-left text-xs font-sans">
          <thead className="sticky top-0 bg-[#1C1C1C] border-b border-[#222222] text-[#8E8E93] font-mono uppercase tracking-wider text-[10px] z-10">
            <tr>
              <th className="px-4 py-3 font-semibold">Timestamp</th>
              <th className="px-4 py-3 font-semibold">Field</th>
              <th className="px-4 py-3 font-semibold">Value</th>
              <th className="px-4 py-3 font-semibold">Significance</th>
              <th className="px-4 py-3 font-semibold">Confidence</th>
              <th className="px-4 py-3 font-semibold">Offset/Len</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#222222] text-[#E5E5E5] font-mono">
            {findings.map((finding, idx) => (
              <tr 
                key={idx} 
                className="hover:bg-[#1E1E1E] transition-colors"
              >
                <td className="px-4 py-3 whitespace-nowrap text-[#8E8E93]">
                  {formatTimestamp(finding.timestamp)}
                </td>
                <td className="px-4 py-3 font-medium text-[#E5E5E5] whitespace-nowrap">
                  {finding.field}
                </td>
                <td className="px-4 py-3 max-w-lg break-words text-[#A9B2C3]">
                  {formatValue(finding.value)}
                </td>
                <td 
                  className="px-4 py-3 text-[#8E8E93] max-w-xs cursor-help hover:text-[#E5E5E5] transition-colors"
                  title={finding.significance || undefined}
                >
                  <div className="line-clamp-2 text-ellipsis overflow-hidden">
                    {finding.significance || '-'}
                  </div>
                </td>
                <td className="px-4 py-3 whitespace-nowrap">
                  <span className={`px-1.5 py-0.5 text-[9px] font-bold rounded ${
                    finding.confidence === 'HIGH' ? 'bg-[#1b3d22]/30 text-[#4ade80]' : 'bg-[#4b3c1a]/30 text-[#fbbf24]'
                  }`}>
                    {finding.confidence}
                  </span>
                </td>
                <td className="px-4 py-3 whitespace-nowrap text-[#555555]">
                  {finding.offset} / {finding.length}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
