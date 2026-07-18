import React, { useState, useRef, useEffect } from 'react';
import { Upload, Copy, Check, Loader2, AlertCircle, RefreshCw, Activity, Cpu } from 'lucide-react';
import { parseArtifact } from '../../src/dispatcher.js';

function formatBytes(bytes: number) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function formatDurationSeconds(ms: number) {
  const seconds = ms / 1000;
  return seconds.toFixed(6) + ' s';
}

function formatDurationMicroseconds(ms: number) {
  const microseconds = Math.round(ms * 1000);
  return microseconds.toLocaleString() + ' μs';
}

export default function App() {
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [parseStats, setParseStats] = useState<any>(null);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dragCounter = useRef(0);

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current++;
    if (e.dataTransfer.items && e.dataTransfer.items.length > 0) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounter.current--;
    if (dragCounter.current === 0) {
      setIsDragging(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounter.current = 0;

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      await processFile(file);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const file = e.target.files[0];
      await processFile(file);
    }
  };

  const triggerFileSelect = () => {
    if (!isParsing && !result) {
      fileInputRef.current?.click();
    }
  };

  const processFile = async (file: File) => {
    setIsParsing(true);
    setError(null);
    setResult(null);
    setParseStats(null);
    const startTime = performance.now();
    try {
      const parseResult = await parseArtifact(file);
      const endTime = performance.now();
      const durationMs = endTime - startTime;
      setResult(parseResult);
      setParseStats({
        durationMs,
        fileSize: file.size,
        fileName: file.name,
        detectionMethod: parseResult?.detectionMethod || 'N/A',
        artifactType: parseResult?.artifactType || 'N/A',
        status: parseResult?.status || 'UNKNOWN',
        findingsCount: parseResult?.findings?.length || 0,
        errorsCount: parseResult?.errors?.length || 0,
      });
    } catch (err: any) {
      const endTime = performance.now();
      setError(err?.message || 'An unexpected error occurred during parsing.');
      setParseStats({
        durationMs: endTime - startTime,
        fileSize: file.size,
        fileName: file.name,
        detectionMethod: 'N/A',
        artifactType: 'N/A',
        status: 'FAILED',
        findingsCount: 0,
        errorsCount: 1,
      });
    } finally {
      setIsParsing(false);
    }
  };

  const handleCopy = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(result, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy to clipboard', err);
    }
  };

  const handleReset = () => {
    setResult(null);
    setError(null);
    setParseStats(null);
    setIsDragging(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleReset();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div 
      className={`min-h-screen w-full flex flex-col font-sans transition-colors duration-200 select-none bg-[#111111] text-[#E5E5E5] ${
        !result ? 'cursor-pointer' : ''
      }`}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      onClick={(e) => {
        const target = e.target as HTMLElement;
        if (
          target.closest('button') || 
          target.closest('pre') || 
          target.closest('input') || 
          target.closest('.sidebar-card')
        ) {
          return;
        }
        triggerFileSelect();
      }}
    >
      <input 
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        className="hidden"
        accept="*"
      />

      <div className="flex-1 flex flex-col lg:flex-row w-full max-w-6xl mx-auto p-6 md:p-12 gap-8 justify-center items-center">
        {/* Main Content Column */}
        <div className="flex-1 min-w-0 w-full flex flex-col justify-center">
          {isParsing ? (
            <div className="flex flex-col items-center justify-center space-y-4">
              <Loader2 className="w-8 h-8 text-[#8E8E93] animate-spin" />
              <p className="text-sm font-medium text-[#8E8E93]">Parsing forensic artifact...</p>
            </div>
          ) : error ? (
            <div className="flex flex-col items-center justify-center text-center space-y-4 max-w-md mx-auto">
              <AlertCircle className="w-10 h-10 text-red-500" />
              <h2 className="text-lg font-medium text-[#E5E5E5]">Parsing Failed</h2>
              <p className="text-sm text-[#8E8E93]">{error}</p>
              <button 
                onClick={handleReset}
                className="mt-2 px-4 py-2 text-xs font-medium rounded bg-[#222222] hover:bg-[#2A2A2A] border border-[#333333] transition-colors cursor-pointer text-[#E5E5E5]"
              >
                Try Again
              </button>
            </div>
          ) : result ? (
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
                    onClick={handleCopy}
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
                    onClick={handleReset}
                    className="inline-flex items-center space-x-2 px-3 py-1.5 text-xs font-medium rounded bg-[#1C1C1C] hover:bg-[#242424] border border-[#2A2A2A] transition-colors cursor-pointer text-[#E5E5E5]"
                  >
                    <RefreshCw className="w-3.5 h-3.5 text-[#8E8E93]" />
                    <span>Parse New File</span>
                  </button>
                </div>
              </div>

              <div className="w-full">
                <pre className="font-mono text-[13px] leading-relaxed overflow-auto max-h-[70vh] p-6 bg-[#161616] text-[#A9B2C3] rounded-lg border border-[#222222] whitespace-pre-wrap select-all">
                  {JSON.stringify(result, null, 2)}
                </pre>
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center text-center space-y-4">
              <Upload className="w-10 h-10 text-[#555555] mb-2 stroke-[1.5]" />
              <h1 className="text-2xl font-medium tracking-tight text-[#E5E5E5]">
                Drop a forensic artifact
              </h1>
              <p className="text-sm text-[#8E8E93] font-light max-w-sm">
                Drag & drop anywhere or click to browse.
              </p>
            </div>
          )}
        </div>

        {/* Sidebar Box (Parsing Details) */}
        {(isParsing || parseStats) && (
          <div className="w-full lg:w-80 shrink-0 bg-[#161616] border border-[#222222] rounded-xl p-5 flex flex-col space-y-5 animate-fade-in sidebar-card">
            <div className="flex items-center space-x-2 border-b border-[#222222] pb-3">
              <Activity className="w-4 h-4 text-[#8E8E93]" />
              <h2 className="text-xs font-bold font-mono tracking-wider text-[#8E8E93] uppercase">
                Parsing Session
              </h2>
            </div>

            {isParsing ? (
              <div className="flex flex-col items-center justify-center text-center py-12 px-4 space-y-3 animate-pulse">
                <Loader2 className="w-8 h-8 text-[#8E8E93] animate-spin" />
                <div className="space-y-1">
                  <p className="text-xs font-medium text-[#E5E5E5]">Analyzing File...</p>
                  <p className="text-[11px] text-[#8E8E93] font-light">
                    Executing binary parsing pass and calculating hash...
                  </p>
                </div>
              </div>
            ) : !parseStats ? (
              <div className="flex flex-col items-center justify-center text-center py-12 px-4 space-y-3">
                <Cpu className="w-8 h-8 text-[#2A2A2A] stroke-[1.5]" />
                <div className="space-y-1">
                  <p className="text-xs font-medium text-[#E5E5E5]">Awaiting Artifact</p>
                  <p className="text-[11px] text-[#8E8E93] font-light leading-relaxed">
                    Drop a file or browse to begin forensic metadata extraction and performance analysis.
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col space-y-4 text-xs font-mono">
                <div className="flex flex-col space-y-1">
                  <span className="text-[10px] text-[#8E8E93] uppercase tracking-wider text-left">File analyzed</span>
                  <span className="text-[#E5E5E5] font-semibold break-all text-left block" title={parseStats.fileName}>
                    {parseStats.fileName}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="flex flex-col space-y-1">
                    <span className="text-[10px] text-[#8E8E93] uppercase tracking-wider text-left">File Size</span>
                    <span className="text-[#E5E5E5] font-semibold text-left">
                      {formatBytes(parseStats.fileSize)}
                    </span>
                  </div>
                  <div className="flex flex-col space-y-1">
                    <span className="text-[10px] text-[#8E8E93] uppercase tracking-wider text-left">Format</span>
                    <span className="text-[#E5E5E5] font-semibold text-left">
                      {parseStats.artifactType || 'Unknown'}
                    </span>
                  </div>
                </div>

                <div className="border-t border-[#222222] pt-4 flex flex-col space-y-1 text-left">
                  <span className="text-[10px] text-[#8E8E93] uppercase tracking-wider">Processing Latency</span>
                  <div className="flex flex-col">
                    <span className="text-[#E5E5E5] font-bold text-sm">
                      {formatDurationSeconds(parseStats.durationMs)}
                    </span>
                    <span className="text-[11px] text-[#8E8E93] font-light">
                      ({formatDurationMicroseconds(parseStats.durationMs)})
                    </span>
                  </div>
                </div>

                <div className="border-t border-[#222222] pt-4 flex flex-col space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] text-[#8E8E93] uppercase tracking-wider">Status</span>
                    <span className={`px-2 py-0.5 text-[10px] font-bold rounded uppercase ${
                      parseStats.status === 'OK' ? 'bg-[#1b3d22]/30 text-[#4ade80]' : 
                      parseStats.status === 'PARTIAL' ? 'bg-[#4b3c1a]/30 text-[#fbbf24]' : 
                      'bg-[#4c1d1d]/30 text-[#f87171]'
                    }`}>
                      {parseStats.status}
                    </span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-[10px] text-[#8E8E93] uppercase tracking-wider">Detection</span>
                    <span className="text-[#E5E5E5] font-medium bg-[#222] px-1.5 py-0.5 rounded text-[10px]">
                      {parseStats.detectionMethod}
                    </span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-[10px] text-[#8E8E93] uppercase tracking-wider">Findings</span>
                    <span className="text-[#E5E5E5] font-medium">
                      {parseStats.findingsCount} items
                    </span>
                  </div>

                  <div className="flex justify-between items-center">
                    <span className="text-[10px] text-[#8E8E93] uppercase tracking-wider">Errors/Lints</span>
                    <span className={`font-medium ${parseStats.errorsCount > 0 ? 'text-[#f87171]' : 'text-[#8E8E93]'}`}>
                      {parseStats.errorsCount}
                    </span>
                  </div>
                </div>

                <div className="border-t border-[#222222] pt-4 flex flex-col space-y-1.5 text-[10px] text-[#555555] leading-relaxed text-left">
                  <div>Parser: EvidenceFlow Core v0.1.0</div>
                  <div>Runtime: Web Browser JavaScript</div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {isDragging && (
        <div className="absolute inset-0 bg-[#181818]/95 z-50 flex flex-col items-center justify-center text-center p-6 transition-all duration-200 pointer-events-none animate-fade-in">
          <Upload className="w-12 h-12 text-[#8E8E93] mb-4 stroke-[1.5] animate-bounce" />
          <h2 className="text-xl font-medium tracking-tight text-[#E5E5E5]">
            Release to parse
          </h2>
          <p className="text-sm text-[#8E8E93] font-light mt-1">
            Analyzing LNK, Prefetch, Registry hive, and EVTX files
          </p>
        </div>
      )}
    </div>
  );
}
