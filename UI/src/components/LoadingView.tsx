import React from 'react';
import { Loader2 } from 'lucide-react';

export const LoadingView: React.FC = () => {
  return (
    <div className="flex flex-col items-center justify-center space-y-4">
      <Loader2 className="w-8 h-8 text-[#8E8E93] animate-spin" />
      <p className="text-sm font-medium text-[#8E8E93]">Parsing forensic artifact...</p>
    </div>
  );
};
