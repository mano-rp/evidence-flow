import React, { useState, useRef, useEffect } from 'react';
import { parseArtifact } from '../../src/dispatcher.js';
import { DropOverlay } from './components/DropOverlay';
import { LoadingView } from './components/LoadingView';
import { ErrorView } from './components/ErrorView';
import { UploadPrompt } from './components/UploadPrompt';
import { ResultView } from './components/ResultView';
import { Sidebar } from './components/Sidebar';
import type { ParseStats } from './components/Sidebar';

export default function App() {
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [parseStats, setParseStats] = useState<ParseStats | null>(null);
  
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
            <LoadingView />
          ) : error ? (
            <ErrorView error={error} onReset={handleReset} />
          ) : result ? (
            <ResultView 
              result={result} 
              copied={copied} 
              onCopy={handleCopy} 
              onReset={handleReset} 
            />
          ) : (
            <UploadPrompt />
          )}
        </div>

        {/* Sidebar Box (Parsing Details) */}
        <Sidebar isParsing={isParsing} parseStats={parseStats} />
      </div>

      <DropOverlay isDragging={isDragging} />
    </div>
  );
}
