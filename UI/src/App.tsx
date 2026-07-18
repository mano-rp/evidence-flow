import React, { useState, useRef, useEffect } from 'react';
import { Upload, Copy, Check, Loader2, AlertCircle, RefreshCw } from 'lucide-react';
import { parseArtifact } from '../../src/dispatcher.js';

export default function App() {
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  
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
    try {
      const parseResult = await parseArtifact(file);
      setResult(parseResult);
    } catch (err: any) {
      setError(err?.message || 'An unexpected error occurred during parsing.');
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
        if (target.closest('button') || target.closest('pre') || target.closest('input')) {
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

      <div className="flex-1 flex flex-col items-center justify-center p-6 md:p-12 w-full max-w-5xl mx-auto">
        {isParsing ? (
          <div className="flex flex-col items-center justify-center space-y-4">
            <Loader2 className="w-8 h-8 text-[#8E8E93] animate-spin" />
            <p className="text-sm font-medium text-[#8E8E93]">Parsing forensic artifact...</p>
          </div>
        ) : error ? (
          <div className="flex flex-col items-center justify-center text-center space-y-4 max-w-md">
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

      {isDragging && (
        <div className="absolute inset-0 bg-[#181818]/95 z-50 flex flex-col items-center justify-center text-center p-6 transition-all duration-200 pointer-events-none animate-fade-in">
          <Upload className="w-12 h-12 text-[#8E8E93] mb-4 stroke-[1.5] animate-bounce" />
          <h2 className="text-xl font-medium tracking-tight text-[#E5E5E5]">
            Release to parse
          </h2>
          <p className="text-sm text-[#8E8E93] font-light mt-1">
            Analyzing LNK, Prefetch, and Registry hive files
          </p>
        </div>
      )}
    </div>
  );
}
