import React, { useState, useRef, useEffect } from 'react';
import { parseArtifact } from '../../../src/dispatcher.js';
import type { ParseStats } from '../components/ParsingAnalytics';

export function useArtifactParser() {
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [artifacts, setArtifacts] = useState<any[]>([]);
  const [selectedHashes, setSelectedHashes] = useState<Set<string>>(new Set());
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

  const processFile = async (file: File) => {
    setIsParsing(true);
    setError(null);
    setParseStats(null);
    const startTime = performance.now();
    try {
      const parseResult = await parseArtifact(file);
      const endTime = performance.now();
      const durationMs = endTime - startTime;
      
      const stats = {
        durationMs,
        fileSize: file.size,
        fileName: file.name,
        detectionMethod: parseResult?.detectionMethod || 'N/A',
        artifactType: parseResult?.artifactType || 'N/A',
        status: parseResult?.status || 'UNKNOWN',
        findingsCount: parseResult?.findings?.length || 0,
        errorsCount: parseResult?.errors?.length || 0,
      };

      setParseStats(stats);
      
      // Conforms to dispatcher result, append custom stats
      const resultWithStats = {
        ...parseResult,
        stats,
        fileSize: file.size // Keep file size reference
      };

      setArtifacts(prev => {
        // Prevent duplicate loads of same file hash
        const filtered = prev.filter(a => a.fileHash !== resultWithStats.fileHash);
        return [...filtered, resultWithStats];
      });

      setSelectedHashes(prev => {
        const next = new Set(prev);
        next.add(resultWithStats.fileHash);
        return next;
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

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    dragCounter.current = 0;

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      // Process files sequentially
      for (let i = 0; i < e.dataTransfer.files.length; i++) {
        const file = e.dataTransfer.files[i];
        await processFile(file);
      }
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      for (let i = 0; i < e.target.files.length; i++) {
        const file = e.target.files[i];
        await processFile(file);
      }
    }
  };

  const triggerFileSelect = () => {
    if (!isParsing) {
      fileInputRef.current?.click();
    }
  };

  const handleCopy = async () => {
    const selected = artifacts.filter(a => selectedHashes.has(a.fileHash));
    if (selected.length === 0) return;
    try {
      const payload = selected.length === 1 ? selected[0] : selected;
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy to clipboard', err);
    }
  };

  const handleReset = () => {
    setArtifacts([]);
    setSelectedHashes(new Set());
    setError(null);
    setParseStats(null);
    setIsDragging(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const toggleArtifactSelect = (hash: string) => {
    setSelectedHashes(prev => {
      const next = new Set(prev);
      if (next.has(hash)) {
        next.delete(hash);
      } else {
        next.add(hash);
      }
      return next;
    });
  };

  const removeArtifact = (hash: string) => {
    setArtifacts(prev => prev.filter(a => a.fileHash !== hash));
    setSelectedHashes(prev => {
      const next = new Set(prev);
      next.delete(hash);
      return next;
    });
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

  return {
    isDragging,
    isParsing,
    artifacts,
    selectedHashes,
    error,
    copied,
    parseStats,
    fileInputRef,
    handleDragEnter,
    handleDragLeave,
    handleDragOver,
    handleDrop,
    handleFileChange,
    triggerFileSelect,
    handleCopy,
    handleReset,
    toggleArtifactSelect,
    removeArtifact,
  };
}

