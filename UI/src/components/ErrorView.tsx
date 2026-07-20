import React from 'react';
import { AlertCircle } from 'lucide-react';

interface ErrorViewProps {
  error: string;
  onReset: () => void;
}

export const ErrorView: React.FC<ErrorViewProps> = ({ error, onReset }) => {
  return (
    <div className="flex flex-col items-center justify-center text-center space-y-4 max-w-md mx-auto">
      <AlertCircle className="w-10 h-10 text-red-500" />
      <h2 className="text-lg font-medium text-[#E5E5E5]">Parsing Failed</h2>
      <p className="text-sm text-[#8E8E93]">{error}</p>
      <button 
        onClick={onReset}
        className="mt-2 px-4 py-2 text-xs font-medium rounded bg-[#222222] hover:bg-[#2A2A2A] border border-[#333333] transition-colors cursor-pointer text-[#E5E5E5]"
      >
        Try Again
      </button>
    </div>
  );
};
