import React, { useState, useEffect } from 'react';
import { Folder, FolderTree, X, ArrowRight, Image } from 'lucide-react';

interface DirectoryScanModalProps {
  isOpen: boolean;
  dirName: string;
  onClose: () => void;
  onScanTopLevel: (scanForImages: boolean) => void;
  onScanRecursive: (scanForImages: boolean) => void;
}

const DirectoryScanModalInner: React.FC<DirectoryScanModalProps> = ({
  isOpen,
  dirName,
  onClose,
  onScanTopLevel,
  onScanRecursive,
}) => {
  const [scanForImages, setScanForImages] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setScanForImages(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/75 flex items-center justify-center z-50 p-4 font-sans select-none">
      <div className="bg-bg-surface border border-border-subtle rounded-xl shadow-2xl max-w-md w-full overflow-hidden font-sans text-xs animate-in fade-in zoom-in-95 duration-100">
        {/* Header */}
        <div className="px-5 py-4 border-b border-border-subtle flex items-center justify-between bg-bg-panel/40">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <Folder className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-mono font-bold text-text-primary text-sm uppercase">Load Directory</h3>
              <p className="font-mono text-[11px] text-text-muted">Select directory scan scope</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1 rounded-md text-text-muted hover:text-text-primary hover:bg-bg-panel transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body & Directory Name Card */}
        <div className="p-5 space-y-4 font-mono">
          <div className="p-3 bg-bg-base rounded-lg border border-border-subtle flex items-center justify-between">
            <div className="flex items-center space-x-2 truncate">
              <span className="text-text-muted text-[10px] uppercase">Folder:</span>
              <span className="font-bold text-text-primary truncate">{dirName || 'Selected Directory'}</span>
            </div>
            <span className="px-2 py-0.5 text-[10px] rounded bg-bg-panel text-text-muted border border-border-subtle shrink-0">
              Local Storage
            </span>
          </div>

          <p className="text-text-secondary text-[11px] leading-relaxed font-sans">
            EvidenceFlow will scan the directory and automatically parse supported forensic artifacts (.lnk, .pf, .evtx, registry hives).
          </p>

          {/* Option Buttons & Toggles */}
          <div className="space-y-2.5">
            {/* Option 1: Top-level Only */}
            <button
              style={{ contain: 'content' }}
              onClick={() => onScanTopLevel(scanForImages)}
              className="w-full p-3.5 rounded-lg border border-border-subtle bg-bg-panel/50 hover:bg-bg-panel hover:border-emerald-500/40 transition-colors text-left group cursor-pointer flex items-center justify-between"
            >
              <div className="flex items-start space-x-3">
                <div className="p-2 rounded bg-bg-base text-emerald-400 border border-border-subtle group-hover:border-emerald-500/30 transition-colors">
                  <Folder className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-text-primary text-xs">Scan This Folder</span>
                    <span className="px-1.5 py-0.2 rounded text-[9px] uppercase font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      Top-Level Only
                    </span>
                  </div>
                  <p className="text-text-muted text-[11px] font-sans mt-0.5">
                    Process only supported forensic files directly inside the root directory.
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-text-muted group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-transform shrink-0 ml-2" />
            </button>

            {/* Option 2: Recursive Subdirectories */}
            <button
              style={{ contain: 'content' }}
              onClick={() => onScanRecursive(scanForImages)}
              className="w-full p-3.5 rounded-lg border border-border-subtle bg-bg-panel/50 hover:bg-bg-panel hover:border-indigo-500/40 transition-colors text-left group cursor-pointer flex items-center justify-between"
            >
              <div className="flex items-start space-x-3">
                <div className="p-2 rounded bg-bg-base text-indigo-400 border border-border-subtle group-hover:border-indigo-500/30 transition-colors">
                  <FolderTree className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-text-primary text-xs">Scan Recursively</span>
                    <span className="px-1.5 py-0.2 rounded text-[9px] uppercase font-bold bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
                      All Subfolders
                    </span>
                  </div>
                  <p className="text-text-muted text-[11px] font-sans mt-0.5">
                    Traverse all nested subdirectories and process all supported forensic artifacts.
                  </p>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-text-muted group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-transform shrink-0 ml-2" />
            </button>

            {/* Option 3: Image Scan Toggle Card */}
            <label 
              style={{ contain: 'content' }}
              className="w-full p-3.5 rounded-lg border border-border-subtle bg-bg-panel/50 hover:bg-bg-panel hover:border-emerald-500/40 transition-colors cursor-pointer group flex items-center justify-between select-none"
            >
              <div className="flex items-start space-x-3">
                <div className="p-2 rounded bg-bg-base text-emerald-400 border border-border-subtle group-hover:border-emerald-500/30 transition-colors">
                  <Image className="w-4 h-4" />
                </div>
                <div>
                  <span className="font-bold text-text-primary text-xs font-mono">Scan for images</span>
                  <p className="text-text-muted text-[11px] font-sans mt-0.5">
                    Include PNG, JPG, BMP &amp; GIF files for steganography inspection.
                  </p>
                </div>
              </div>
              <input
                type="checkbox"
                checked={scanForImages}
                onChange={(e) => setScanForImages(e.target.checked)}
                className="w-4 h-4 rounded border border-border-active bg-bg-base accent-emerald-500 text-emerald-500 cursor-pointer focus:outline-none focus:ring-1 focus:ring-emerald-500 shrink-0 ml-3"
              />
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-bg-panel/40 border-t border-border-subtle flex justify-end">
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg bg-bg-panel hover:bg-bg-surface text-text-secondary hover:text-text-primary border border-border-subtle font-mono text-xs transition-colors cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

export const DirectoryScanModal = React.memo(DirectoryScanModalInner);
