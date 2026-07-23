import React from 'react';
import { Copy, Check, Table, Braces } from 'lucide-react';
import { TableView } from './TableView';

interface ResultViewProps {
  result?: any;
  artifacts?: any[];
  copied?: boolean;
  onCopy?: () => void;
  onReset?: () => void;
}

const ResultViewInner: React.FC<ResultViewProps> = ({
  result,
  artifacts,
  copied = false,
  onCopy,
}) => {
  const [viewMode, setViewMode] = React.useState<'json' | 'table'>('json');

  const displayData = React.useMemo(() => {
    return artifacts && artifacts.length > 0 
      ? (artifacts.length === 1 ? artifacts[0] : artifacts)
      : result;
  }, [artifacts, result]);

  const findings = React.useMemo(() => {
    return artifacts 
      ? artifacts.flatMap(a => a.findings || [])
      : (result?.findings || []);
  }, [artifacts, result]);

  if (!displayData) {
    return (
      <div className="p-6 text-center text-text-muted font-mono text-xs">
        No artifact data selected.
      </div>
    );
  }

  return (
    <div className="w-full flex-1 flex flex-col space-y-4 select-text animate-fade-in overflow-hidden">
      <div className="flex items-center justify-between border-b border-border-subtle pb-3 shrink-0">
        <div className="space-y-1">
          <div className="flex items-center space-x-3">
            <span className="text-sm font-medium font-mono text-text-primary">
              {artifacts ? `${artifacts.length} Selected Artifact(s)` : displayData.fileName}
            </span>
          </div>
        </div>
        
        <div className="flex items-center space-x-2">
          <button
            onClick={() => setViewMode(viewMode === 'json' ? 'table' : 'json')}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-mono rounded bg-bg-panel hover:bg-bg-surface border border-border-subtle transition-colors cursor-pointer text-text-primary"
            title={viewMode === 'json' ? 'Switch to Table View' : 'Switch to JSON View'}
          >
            {viewMode === 'json' ? (
              <>
                <Table className="w-3.5 h-3.5 text-text-muted" />
                <span>Table</span>
              </>
            ) : (
              <>
                <Braces className="w-3.5 h-3.5 text-text-muted" />
                <span>JSON</span>
              </>
            )}
          </button>
          
          {onCopy && (
            <button
              onClick={onCopy}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 text-xs font-mono rounded bg-bg-panel hover:bg-bg-surface border border-border-subtle transition-colors cursor-pointer text-text-primary"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-text-muted" />
              )}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          )}
        </div>
      </div>

      <div className="w-full flex-1 min-h-0 overflow-hidden">
        {viewMode === 'json' ? (
          <pre className="font-mono text-xs leading-relaxed overflow-auto h-full p-4 bg-bg-surface text-text-secondary rounded-lg border border-border-subtle whitespace-pre-wrap select-all">
            {JSON.stringify(displayData, null, 2)}
          </pre>
        ) : (
          <TableView findings={findings} />
        )}
      </div>
    </div>
  );
};

export const ResultView = React.memo(ResultViewInner);
