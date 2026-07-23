import React from 'react';
import { Upload } from 'lucide-react';

interface DropOverlayProps {
  isDragging: boolean;
}

const DropOverlayInner: React.FC<DropOverlayProps> = ({ isDragging }) => {
  if (!isDragging) return null;

  return (
    <div className="absolute inset-0 bg-[#181818]/95 z-50 flex flex-col items-center justify-center text-center p-6 transition-all duration-200 pointer-events-none animate-fade-in">
      <Upload className="w-12 h-12 text-[#8E8E93] mb-4 stroke-[1.5] animate-bounce" />
      <h2 className="text-xl font-medium tracking-tight text-[#E5E5E5]">
        Release to parse
      </h2>
      <p className="text-sm text-[#8E8E93] font-light mt-1">
        Analyzing LNK, Prefetch, Registry hive, and EVTX files
      </p>
    </div>
  );
};

export const DropOverlay = React.memo(DropOverlayInner);
