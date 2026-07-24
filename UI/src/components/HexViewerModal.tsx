import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { X, Binary, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Search } from 'lucide-react';

interface HexViewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  artifact: any;
}

const HexViewerModalInner: React.FC<HexViewerModalProps> = ({
  isOpen,
  onClose,
  artifact,
}) => {
  const file = artifact?.rawFile as File | undefined;

  const [offset, setOffset] = useState<number>(0);
  const [pageSize, setPageSize] = useState<number>(512); // bytes per page
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [buffer, setBuffer] = useState<ArrayBuffer | null>(null);
  
  // Search state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [gotoInput, setGotoInput] = useState<string>('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isTextInputFocused = (e: KeyboardEvent): boolean => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if ((e.target as HTMLElement)?.isContentEditable) return true;
    return false;
  };

  // Handle escape key and search shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === 'Escape') {
        if (isTextInputFocused(e)) {
          (e.target as HTMLElement)?.blur();
          (document.activeElement as HTMLElement)?.blur();
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      const isModK = (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey));
      const isSlash = (e.key === '/' && !isTextInputFocused(e));
      if (isModK || isSlash) {
        e.preventDefault();
        e.stopPropagation();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  // Load the current file chunk
  const loadChunk = useCallback(() => {
    if (!file) {
      setError('Raw file data not available.');
      return;
    }

    setLoading(true);
    setError(null);

    const slice = file.slice(offset, Math.min(offset + pageSize, file.size));
    const reader = new FileReader();

    reader.onload = (e) => {
      if (e.target?.result instanceof ArrayBuffer) {
        setBuffer(e.target.result);
      } else {
        setError('Failed to read file slice as ArrayBuffer.');
      }
      setLoading(false);
    };

    reader.onerror = () => {
      setError('FileReader encountered an error reading the file.');
      setLoading(false);
    };

    reader.readAsArrayBuffer(slice);
  }, [file, offset, pageSize]);

  // Load chunk when offset or page size changes
  useEffect(() => {
    if (isOpen && file) {
      loadChunk();
    }
  }, [isOpen, file, offset, pageSize, loadChunk]);

  // Reset offset when file changes
  useEffect(() => {
    setOffset(0);
    setSearchQuery('');
    setGotoInput('');
  }, [artifact]);

  const totalSize = file?.size || 0;
  const hasPrev = offset > 0;
  const hasNext = offset + pageSize < totalSize;

  const handlePrevPage = () => {
    setOffset(prev => Math.max(0, prev - pageSize));
  };

  const handleNextPage = () => {
    setOffset(prev => Math.min(totalSize - (totalSize % pageSize === 0 ? pageSize : totalSize % pageSize), prev + pageSize));
  };

  const handleFirstPage = () => {
    setOffset(0);
  };

  const handleLastPage = () => {
    const lastPageOffset = Math.floor((totalSize - 1) / pageSize) * pageSize;
    setOffset(Math.max(0, lastPageOffset));
  };

  // Handle Goto offset
  const handleGoto = (e: React.FormEvent) => {
    e.preventDefault();
    if (!gotoInput.trim()) return;

    let targetOffset = 0;
    const cleanInput = gotoInput.trim();

    if (cleanInput.toLowerCase().startsWith('0x')) {
      targetOffset = parseInt(cleanInput, 16);
    } else {
      targetOffset = parseInt(cleanInput, 10);
    }

    if (isNaN(targetOffset) || targetOffset < 0) {
      alert('Invalid offset. Please enter a valid decimal or hex number (e.g. 256 or 0x100).');
      return;
    }

    // Align to 16 bytes boundary
    const alignedOffset = Math.min(totalSize - 1, Math.floor(targetOffset / 16) * 16);
    setOffset(Math.max(0, alignedOffset));
    setGotoInput('');
  };

  // Render hex representation
  const hexLines = useMemo(() => {
    if (!buffer) return [];
    const view = new DataView(buffer);
    const len = buffer.byteLength;
    const lines = [];

    for (let lineStart = 0; lineStart < len; lineStart += 16) {
      const lineBytes: number[] = [];
      const asciiChars: string[] = [];

      for (let i = 0; i < 16; i++) {
        const byteOffset = lineStart + i;
        if (byteOffset < len) {
          const byte = view.getUint8(byteOffset);
          lineBytes.push(byte);
          
          // Printable ASCII characters
          if (byte >= 32 && byte <= 126) {
            asciiChars.push(String.fromCharCode(byte));
          } else {
            asciiChars.push('.');
          }
        }
      }

      lines.push({
        relativeOffset: lineStart,
        absoluteOffset: offset + lineStart,
        bytes: lineBytes,
        ascii: asciiChars
      });
    }

    return lines;
  }, [buffer, offset]);

  // Read full buffer for search ONLY when modal is open
  const [fullBuffer, setFullBuffer] = useState<ArrayBuffer | null>(null);
  useEffect(() => {
    if (isOpen && file && searchQuery.trim()) {
      let canceled = false;
      file.arrayBuffer().then(buf => {
        if (!canceled) setFullBuffer(buf);
      }).catch(err => {
        console.error("Failed to read full file buffer for search:", err);
      });
      return () => { canceled = true; };
    } else {
      setFullBuffer(null);
    }
  }, [isOpen, file, searchQuery]);

  // Find all absolute byte offsets matching the query in the entire file
  const globalMatches = useMemo(() => {
    if (!searchQuery || !fullBuffer) return [];
    const q = searchQuery.toLowerCase().trim();
    if (!q) return [];

    const bytes = new Uint8Array(fullBuffer);
    const maxMatches = 2000; // Cap matches to preserve UI responsiveness
    const offsetsSet = new Set<number>();

    // 1. Hex search if query is hex
    const hexClean = searchQuery.replace(/\s+/g, '').toLowerCase();
    if (/^[0-9a-f]+$/.test(hexClean) && hexClean.length % 2 === 0) {
      const targetBytes = new Uint8Array(hexClean.length / 2);
      for (let i = 0; i < hexClean.length; i += 2) {
        targetBytes[i / 2] = parseInt(hexClean.substr(i, 2), 16);
      }

      const matchLen = targetBytes.length;
      for (let i = 0; i <= bytes.length - matchLen; i++) {
        let match = true;
        for (let j = 0; j < matchLen; j++) {
          if (bytes[i + j] !== targetBytes[j]) {
            match = false;
            break;
          }
        }
        if (match) {
          offsetsSet.add(i);
          if (offsetsSet.size >= maxMatches) break;
        }
      }
    }

    // 2. Case-insensitive ASCII text search
    if (offsetsSet.size < maxMatches) {
      const qLowerBytes = new Uint8Array(q.length);
      for (let i = 0; i < q.length; i++) {
        qLowerBytes[i] = q.charCodeAt(i);
      }
      const matchLen = qLowerBytes.length;

      for (let i = 0; i <= bytes.length - matchLen; i++) {
        let match = true;
        for (let j = 0; j < matchLen; j++) {
          let b = bytes[i + j];
          if (b >= 65 && b <= 90) b += 32; // Lowercase A-Z ASCII
          if (b !== qLowerBytes[j]) {
            match = false;
            break;
          }
        }
        if (match) {
          offsetsSet.add(i);
          if (offsetsSet.size >= maxMatches) break;
        }
      }
    }

    return Array.from(offsetsSet).sort((a, b) => a - b);
  }, [searchQuery, fullBuffer]);

  const [activeMatchIdx, setActiveMatchIdx] = useState<number>(0);

  // Track current offset via ref to avoid unnecessary hook triggers
  const offsetRef = useRef(offset);
  useEffect(() => {
    offsetRef.current = offset;
  }, [offset]);

  // Reset activeMatchIdx when matches change
  useEffect(() => {
    if (globalMatches.length > 0) {
      const firstAtOrAfter = globalMatches.findIndex(m => m >= offsetRef.current);
      setActiveMatchIdx(firstAtOrAfter >= 0 ? firstAtOrAfter : 0);
    } else {
      setActiveMatchIdx(0);
    }
  }, [globalMatches]);

  const handleNextMatch = () => {
    if (globalMatches.length === 0) return;
    const nextIdx = (activeMatchIdx + 1) % globalMatches.length;
    setActiveMatchIdx(nextIdx);
    
    // Jump page if needed
    const matchOffset = globalMatches[nextIdx];
    if (matchOffset < offset || matchOffset >= offset + pageSize) {
      const pageAlign = Math.max(0, Math.floor(matchOffset / 16) * 16 - 32);
      const maxOffset = Math.max(0, totalSize - pageSize);
      setOffset(Math.max(0, Math.min(maxOffset, pageAlign)));
    }
  };

  const handlePrevMatch = () => {
    if (globalMatches.length === 0) return;
    const prevIdx = (activeMatchIdx - 1 + globalMatches.length) % globalMatches.length;
    setActiveMatchIdx(prevIdx);

    // Jump page if needed
    const matchOffset = globalMatches[prevIdx];
    if (matchOffset < offset || matchOffset >= offset + pageSize) {
      const pageAlign = Math.max(0, Math.floor(matchOffset / 16) * 16 - 32);
      const maxOffset = Math.max(0, totalSize - pageSize);
      setOffset(Math.max(0, Math.min(maxOffset, pageAlign)));
    }
  };

  // Scroll active match into view on current page
  useEffect(() => {
    if (globalMatches.length > 0 && globalMatches[activeMatchIdx] !== undefined) {
      const activeMatchOffset = globalMatches[activeMatchIdx];
      if (activeMatchOffset >= offset && activeMatchOffset < offset + pageSize) {
        const activeLineIdx = Math.floor((activeMatchOffset - offset) / 16);
        const el = document.getElementById(`hex-line-${activeLineIdx}`);
        if (el) {
          el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }
      }
    }
  }, [activeMatchIdx, offset, globalMatches, pageSize]);

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <div 
        className="w-full max-w-4xl bg-bg-surface border border-border-subtle rounded-xl shadow-2xl flex flex-col h-[85vh] overflow-hidden font-sans animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-border-subtle bg-bg-panel flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Binary className="w-5 h-5 text-indigo-400" />
            <div>
              <h2 className="text-sm font-semibold text-text-primary">
                Forensic Hex Viewer
              </h2>
              <p className="text-xs text-text-muted">
                Inspect raw binary contents of <span className="font-mono text-indigo-300">{artifact?.fileName}</span>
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

        {/* Toolbar */}
        <div className="px-5 py-3 border-b border-border-subtle bg-bg-panel/40 flex flex-wrap items-center justify-between gap-3 shrink-0 font-mono text-xs text-text-muted">
          {/* Navigation & Go-to */}
          <div className="flex items-center gap-3 flex-wrap">
            <form onSubmit={handleGoto} className="flex items-center gap-1.5">
              <span className="text-[10px] uppercase font-bold">Go to:</span>
              <input 
                type="text" 
                value={gotoInput}
                onChange={(e) => setGotoInput(e.target.value)}
                placeholder="256 or 0x100"
                className="w-28 px-2 py-1 bg-bg-panel border border-border-subtle rounded text-xs text-text-primary focus:outline-none focus:border-indigo-500"
              />
            </form>

            {/* Page size */}
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] uppercase font-bold">Page:</span>
              <select 
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setOffset(0);
                }}
                className="bg-bg-panel border border-border-subtle text-text-primary rounded px-1.5 py-0.5 focus:outline-none focus:border-indigo-500 cursor-pointer"
              >
                <option value={256}>256 B</option>
                <option value={512}>512 B</option>
                <option value={1024}>1024 B</option>
                <option value={2048}>2048 B</option>
              </select>
            </div>
          </div>

          {/* Local search in page */}
          <div className="flex items-center gap-2">
            <div className="relative flex items-center w-56">
              <Search className="absolute left-2 w-3.5 h-3.5 text-text-muted pointer-events-none" />
              <input 
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Find text / hex bytes..."
                className="w-full pl-7 pr-7 py-1 bg-bg-panel border border-border-subtle rounded text-xs text-text-primary placeholder:text-text-muted focus:outline-none focus:border-indigo-500"
              />
              {searchQuery && (
                <button 
                  type="button" 
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 text-text-muted hover:text-text-primary"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {searchQuery && globalMatches.length > 0 && (
              <div className="flex items-center gap-1 bg-bg-panel border border-border-subtle rounded px-1.5 py-0.5 text-[10px] text-text-muted select-none">
                <span>
                  {activeMatchIdx + 1}/{globalMatches.length}
                </span>
                <button
                  type="button"
                  onClick={handlePrevMatch}
                  className="p-0.5 hover:text-text-primary rounded cursor-pointer flex items-center justify-center"
                  title="Previous match"
                >
                  <ChevronLeft className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={handleNextMatch}
                  className="p-0.5 hover:text-text-primary rounded cursor-pointer flex items-center justify-center"
                  title="Next match"
                >
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>
            )}
            {searchQuery && globalMatches.length === 0 && (
              <span className="text-[10px] text-red-400 font-bold px-1 select-none">No matches</span>
            )}
          </div>
        </div>

        {/* Hex Display Area */}
        <div className="flex-1 min-h-0 bg-bg-base overflow-y-auto p-5 font-mono text-[13px] leading-6 select-text relative">
          {loading ? (
            <div className="absolute inset-0 flex items-center justify-center bg-bg-base/70 text-indigo-400 font-sans text-xs">
              Loading chunk from file...
            </div>
          ) : error ? (
            <div className="absolute inset-0 flex items-center justify-center text-red-400 font-sans text-xs p-6 text-center">
              {error}
            </div>
          ) : hexLines.length === 0 ? (
            <div className="absolute inset-0 flex items-center justify-center text-text-muted font-sans text-xs">
              No binary data loaded.
            </div>
          ) : (
            <div className="w-full min-w-[640px] divide-y divide-border-subtle/20">
              {hexLines.map((line, idx) => {
                const activeMatchOffset = globalMatches[activeMatchIdx];
                const isActiveMatch = activeMatchOffset !== undefined &&
                  activeMatchOffset >= line.absoluteOffset &&
                  activeMatchOffset < line.absoluteOffset + 16;
                const isMatch = globalMatches.some(m =>
                  m >= line.absoluteOffset &&
                  m < line.absoluteOffset + 16
                );
                
                return (
                  <div 
                    id={`hex-line-${idx}`}
                    key={line.relativeOffset}
                    className={`flex py-0.5 px-2 hover:bg-bg-panel/20 rounded transition-colors ${
                      isActiveMatch 
                        ? 'bg-indigo-500/25 ring-2 ring-indigo-500' 
                        : isMatch 
                          ? 'bg-indigo-950/20 ring-1 ring-indigo-500/20' 
                          : ''
                    }`}
                  >
                    {/* Offset Address Column */}
                    <div className="w-24 text-indigo-400 font-bold shrink-0 select-none">
                      {line.absoluteOffset.toString(16).toUpperCase().padStart(8, '0')}
                    </div>

                    {/* Hex Bytes (8 bytes - spacer - 8 bytes) */}
                    <div className="flex-1 flex gap-4 shrink-0 text-text-primary border-l border-r border-border-subtle/30 px-4 mx-4">
                      <div className="flex gap-2">
                        {line.bytes.slice(0, 8).map((byte, idx) => (
                          <span key={idx} className="w-5 text-center">
                            {byte.toString(16).toUpperCase().padStart(2, '0')}
                          </span>
                        ))}
                        {line.bytes.length < 8 && Array.from({ length: 8 - line.bytes.length }).map((_, i) => (
                          <span key={i} className="w-5 text-center text-border-subtle/30">..</span>
                        ))}
                      </div>

                      <div className="text-border-subtle/50 font-bold select-none shrink-0">|</div>

                      <div className="flex gap-2">
                        {line.bytes.slice(8, 16).map((byte, idx) => (
                          <span key={idx} className="w-5 text-center">
                            {byte.toString(16).toUpperCase().padStart(2, '0')}
                          </span>
                        ))}
                        {line.bytes.length < 16 && Array.from({ length: 16 - Math.max(8, line.bytes.length) }).map((_, i) => (
                          <span key={i} className="w-5 text-center text-border-subtle/30">..</span>
                        ))}
                      </div>
                    </div>

                    {/* ASCII Representation */}
                    <div className="w-36 text-emerald-400 font-medium shrink-0 tracking-wide select-none">
                      {line.ascii.join('')}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer with paging */}
        <div className="px-5 py-3 border-t border-border-subtle bg-bg-panel flex items-center justify-between text-xs text-text-muted font-mono shrink-0 select-none">
          {/* Paging controls */}
          <div className="flex items-center gap-1">
            <button 
              disabled={!hasPrev || loading}
              onClick={handleFirstPage}
              className="p-1 rounded bg-bg-base hover:bg-bg-surface border border-border-subtle text-text-primary disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="First Page"
            >
              <ChevronsLeft className="w-3.5 h-3.5" />
            </button>
            <button 
              disabled={!hasPrev || loading}
              onClick={handlePrevPage}
              className="p-1 rounded bg-bg-base hover:bg-bg-surface border border-border-subtle text-text-primary disabled:opacity-40 disabled:cursor-not-allowed transition-colors mr-1"
              title="Previous Page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <span className="text-[11px] px-2">
              Viewing Offset <strong className="text-text-primary">{offset.toLocaleString()}</strong> – <strong className="text-text-primary">{Math.min(offset + pageSize, totalSize).toLocaleString()}</strong> of <strong className="text-text-primary">{totalSize.toLocaleString()} B</strong>
            </span>

            <button 
              disabled={!hasNext || loading}
              onClick={handleNextPage}
              className="p-1 rounded bg-bg-base hover:bg-bg-surface border border-border-subtle text-text-primary disabled:opacity-40 disabled:cursor-not-allowed transition-colors ml-1"
              title="Next Page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button 
              disabled={!hasNext || loading}
              onClick={handleLastPage}
              className="p-1 rounded bg-bg-base hover:bg-bg-surface border border-border-subtle text-text-primary disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              title="Last Page"
            >
              <ChevronsRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-bg-panel border border-border-subtle text-text-primary hover:bg-bg-surface transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export const HexViewerModal = React.memo(HexViewerModalInner);
