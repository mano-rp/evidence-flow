import React, { useEffect } from 'react';
import { X, Info, ShieldAlert, FileText, CheckCircle, AlertTriangle } from 'lucide-react';

interface ForensicInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  artifact: any;
}

const ForensicInfoModalInner: React.FC<ForensicInfoModalProps> = ({
  isOpen,
  onClose,
  artifact,
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen || !artifact) return null;

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const formatLatency = (ms?: number) => {
    if (ms === undefined || ms === null) return 'N/A';
    if (ms < 1) {
      return `${Math.round(ms * 1000).toLocaleString()} μs`;
    }
    return `${ms.toFixed(2)} ms`;
  };

  const getStatusStyle = (status: string) => {
    switch (status) {
      case 'OK':
        return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
      case 'PARTIAL':
        return 'bg-amber-500/10 text-amber-400 border-amber-500/30';
      default:
        return 'bg-red-500/10 text-red-400 border-red-500/30';
    }
  };

  // Extract file extension
  const extension = artifact.fileName.split('.').pop()?.toUpperCase() || 'UNKNOWN';

  // Read Magic Bytes (or first few bytes if we don't have it explicitly stored)
  // Let's display if we have a detected format or detectionMethod.
  const signatureString = artifact.detectionMethod === 'MAGIC_BYTES' 
    ? (artifact.artifactType === 'LNK' ? '4C 00 00 00 (LNK Signature)' :
       artifact.artifactType === 'PREFETCH' ? 'MAM\\x04 or SCCA (Prefetch Signature)' :
       artifact.artifactType === 'REGISTRY' ? 'regf (Registry Signature)' :
       artifact.artifactType === 'EVTX' ? 'ElfFile (EVTX Signature)' : 'Detected by Signature')
    : 'Detected by Extension Fallback';

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <div 
        className="w-full max-w-xl bg-bg-surface border border-border-subtle rounded-xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden font-sans animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-border-subtle bg-bg-panel flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Info className="w-5 h-5 text-indigo-400" />
            <div>
              <h2 className="text-sm font-semibold text-text-primary">
                Forensic File Information
              </h2>
              <p className="text-xs text-text-muted">
                Diagnostic metadata and parser ingestion statistics
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-text-muted hover:text-text-primary rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-4 font-mono text-xs text-text-secondary select-text">
          {/* File identity grid */}
          <div className="grid grid-cols-2 gap-3 bg-bg-panel/40 border border-border-subtle p-3 rounded-lg">
            <div className="space-y-1">
              <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider">File Name</span>
              <p className="text-text-primary font-bold truncate" title={artifact.fileName}>
                {artifact.fileName}
              </p>
            </div>
            <div className="space-y-1">
              <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider">File Extension</span>
              <p className="text-text-primary font-bold">.{extension}</p>
            </div>
            <div className="space-y-1">
              <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider">File Size</span>
              <p className="text-text-primary font-bold">{formatSize(artifact.fileSize || 0)}</p>
            </div>
            <div className="space-y-1">
              <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider">SHA-256 Hash</span>
              <p className="text-text-primary font-bold truncate select-all" title={artifact.fileHash}>
                {artifact.fileHash}
              </p>
            </div>
          </div>

          {/* Forensic Detection Metadata */}
          <div className="space-y-3">
            <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block border-b border-border-subtle pb-1">
              Parser Detection Details
            </span>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <span className="text-[10px] text-text-muted">Detected Type</span>
                <p className="text-text-primary font-semibold">{artifact.artifactType || 'Unknown'}</p>
              </div>
              <div className="space-y-1">
                <span className="text-[10px] text-text-muted">Detection Method</span>
                <p className="text-text-primary font-semibold">{artifact.stats?.detectionMethod || 'N/A'}</p>
              </div>
              <div className="space-y-1 col-span-2">
                <span className="text-[10px] text-text-muted">Identified Signature</span>
                <p className="text-indigo-400 font-semibold">{signatureString}</p>
              </div>
            </div>
          </div>

          {/* Performance & Findings statistics */}
          <div className="space-y-3">
            <span className="text-[10px] text-text-muted uppercase font-bold tracking-wider block border-b border-border-subtle pb-1">
              Ingestion Metrics
            </span>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="bg-bg-panel/20 border border-border-subtle p-2.5 rounded">
                <span className="text-[9px] text-text-muted uppercase block">Latency</span>
                <strong className="text-text-primary text-sm font-sans">
                  {formatLatency(artifact.stats?.durationMs)}
                </strong>
              </div>
              <div className="bg-bg-panel/20 border border-border-subtle p-2.5 rounded">
                <span className="text-[9px] text-text-muted uppercase block">Findings</span>
                <strong className="text-emerald-500 text-sm font-sans">
                  {artifact.findings?.length || 0}
                </strong>
              </div>
              <div className="bg-bg-panel/20 border border-border-subtle p-2.5 rounded">
                <span className="text-[9px] text-text-muted uppercase block">Errors</span>
                <strong className={`text-sm font-sans ${artifact.errors?.length > 0 ? 'text-red-500' : 'text-text-muted'}`}>
                  {artifact.errors?.length || 0}
                </strong>
              </div>
            </div>
          </div>

          {/* Errors/Warnings Section */}
          {artifact.errors && artifact.errors.length > 0 && (
            <div className="space-y-2">
              <span className="text-[10px] text-red-400 uppercase font-bold tracking-wider block border-b border-red-500/20 pb-1">
                Parser Errors & Warnings
              </span>
              <div className="max-h-32 overflow-y-auto space-y-1.5 pr-1 bg-red-950/10 border border-red-950/20 rounded p-2 text-red-300 font-mono text-[11px] leading-4">
                {artifact.errors.map((err: any, idx: number) => (
                  <div key={idx} className="flex gap-2 items-start">
                    <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />
                    <p>
                      {err.field ? <strong className="text-red-400">{err.field}: </strong> : null}
                      {err.reason}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-border-subtle bg-bg-panel flex items-center justify-between text-xs text-text-muted font-mono">
          <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${getStatusStyle(artifact.status)}`}>
            STATUS: {artifact.status}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-bg-panel border border-border-subtle text-text-primary hover:bg-bg-surface transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

export const ForensicInfoModal = React.memo(ForensicInfoModalInner);
