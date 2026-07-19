import React, { useState } from 'react';
import { Copy, Check, RefreshCw, Table, Braces } from 'lucide-react';
import { TableView } from './TableView';

interface ResultViewProps {
  result: any;
  copied: boolean;
  onCopy: () => void;
  onReset: () => void;
}

export const ResultView: React.FC<ResultViewProps> = ({
  result,
  copied,
  onCopy,
  onReset,
}) => {
  const [viewMode, setViewMode] = useState<'json' | 'table'>('json');

  return (
    <div className="w-full flex flex-col space-y-6 select-text animate-fade-in">
      <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-[#222222] pb-6 space-y-4 md:space-y-0">
        <div className="space-y-1">
          <div className="flex items-center space-x-3">
            <span className="text-lg font-medium font-mono text-[#E5E5E5] break-all">
              {result.fileName}
            </span>
            {result.artifactType && (
              <span className="px-2 py-0.5 text-[10px] font-bold font-mono tracking-wider bg-[#222] text-[#8E8E93] rounded uppercase">
                {result.artifactType}
              </span>
            )}
            <span className={`px-2 py-0.5 text-[10px] font-bold font-mono tracking-wider rounded uppercase ${
              result.status === 'OK' ? 'bg-[#1b3d22]/30 text-[#4ade80]' : 
              result.status === 'PARTIAL' ? 'bg-[#4b3c1a]/30 text-[#fbbf24]' : 
              'bg-[#4c1d1d]/30 text-[#f87171]'
            }`}>
              {result.status}
            </span>
          </div>
          <div className="text-xs font-mono text-[#8E8E93] break-all">
            SHA-256: {result.fileHash}
          </div>
        </div>
        
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setViewMode(viewMode === 'json' ? 'table' : 'json')}
            className="inline-flex items-center space-x-2 px-3 py-1.5 text-xs font-medium rounded bg-[#1C1C1C] hover:bg-[#242424] border border-[#2A2A2A] transition-colors cursor-pointer text-[#E5E5E5]"
            title={viewMode === 'json' ? 'Switch to Table View' : 'Switch to JSON View'}
          >
            {viewMode === 'json' ? (
              <>
                <Table className="w-3.5 h-3.5 text-[#8E8E93]" />
                <span>Table View</span>
              </>
            ) : (
              <>
                <Braces className="w-3.5 h-3.5 text-[#8E8E93]" />
                <span>JSON View</span>
              </>
            )}
          </button>
          
          <button
            onClick={onCopy}
            className="inline-flex items-center space-x-2 px-3 py-1.5 text-xs font-medium rounded bg-[#1C1C1C] hover:bg-[#242424] border border-[#2A2A2A] transition-colors cursor-pointer text-[#E5E5E5]"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#4ade80]" />
                <span className="text-[#4ade80]">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-[#8E8E93]" />
                <span>Copy JSON</span>
              </>
            )}
          </button>
          
          <button
            onClick={onReset}
            className="inline-flex items-center space-x-2 px-3 py-1.5 text-xs font-medium rounded bg-[#1C1C1C] hover:bg-[#242424] border border-[#2A2A2A] transition-colors cursor-pointer text-[#E5E5E5]"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#8E8E93]" />
            <span>Parse New File</span>
          </button>
        </div>
      </div>

      <div className="w-full">
        {viewMode === 'json' ? (
          <pre className="font-mono text-[13px] leading-relaxed overflow-auto max-h-[70vh] p-6 bg-[#161616] text-[#A9B2C3] rounded-lg border border-[#222222] whitespace-pre-wrap select-all">
            {JSON.stringify(result, null, 2)}
          </pre>
        ) : (
          <TableView findings={result.findings || []} />
        )}
      </div>
    </div>
  );
};
