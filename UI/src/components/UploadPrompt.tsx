import React from 'react';
import { Upload } from 'lucide-react';

export const UploadPrompt: React.FC = () => {
  return (
    <div className="flex flex-col items-center justify-center text-center space-y-4 animate-fade-in">
      <Upload className="w-10 h-10 text-[#555555] mb-2 stroke-[1.5]" />
      <h1 className="text-2xl font-medium tracking-tight text-[#E5E5E5]">
        Drop a forensic artifact
      </h1>
      <p className="text-sm text-[#8E8E93] font-light max-w-sm">
        Drag & drop anywhere or click to browse.
      </p>
    </div>
  );
};
