import React from 'react';
import { Activity, Loader2, Cpu } from 'lucide-react';

export interface ParseStats {
  durationMs: number;
  fileSize: number;
  fileName: string;
  detectionMethod: string;
  artifactType: string;
  status: string;
  findingsCount: number;
  errorsCount: number;
}

interface ParsingAnalyticsProps {
  isParsing: boolean;
  parseStats: ParseStats | null;
}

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

export const ParsingAnalytics: React.FC<ParsingAnalyticsProps> = ({ isParsing, parseStats }) => {
  if (!isParsing && !parseStats) return null;

  return (
    <div className="w-full bg-[#161616] border border-[#222222] rounded-xl p-5 flex flex-col space-y-4 animate-fade-in">
      <div className="flex items-center space-x-2 border-b border-[#222222] pb-2.5">
        <Activity className="w-4 h-4 text-[#8E8E93]" />
        <h2 className="text-xs font-bold font-mono tracking-wider text-[#8E8E93] uppercase">
          Parsing Session
        </h2>
      </div>

      {isParsing ? (
        <div className="flex flex-col items-center justify-center text-center py-6 px-4 space-y-3 animate-pulse">
          <Loader2 className="w-8 h-8 text-[#8E8E93] animate-spin" />
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#E5E5E5]">Analyzing File...</p>
            <p className="text-[11px] text-[#8E8E93] font-light">
              Executing binary parsing pass and calculating hash...
            </p>
          </div>
        </div>
      ) : !parseStats ? (
        <div className="flex flex-col items-center justify-center text-center py-6 px-4 space-y-3">
          <Cpu className="w-8 h-8 text-[#2A2A2A] stroke-[1.5]" />
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#E5E5E5]">Awaiting Artifact</p>
            <p className="text-[11px] text-[#8E8E93] font-light leading-relaxed">
              Drop a file or browse to begin forensic metadata extraction and performance analysis.
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-6 text-xs font-mono">
          {/* Column 1: File Analyzed & Format */}
          <div className="flex flex-col space-y-2">
            <div className="flex flex-col space-y-1 text-left">
              <span className="text-[10px] text-[#8E8E93] uppercase tracking-wider">File analyzed</span>
              <span className="text-[#E5E5E5] font-semibold break-all line-clamp-1" title={parseStats.fileName}>
                {parseStats.fileName}
              </span>
            </div>
            <div className="flex flex-col space-y-1 text-left">
              <span className="text-[10px] text-[#8E8E93] uppercase tracking-wider">Format</span>
              <span className="text-[#E5E5E5] font-semibold">
                {parseStats.artifactType || 'Unknown'}
              </span>
            </div>
          </div>

          {/* Column 2: Size & Latency */}
          <div className="flex flex-col space-y-2 border-t sm:border-t-0 sm:border-l border-[#222222] sm:pl-6">
            <div className="flex flex-col space-y-1 text-left">
              <span className="text-[10px] text-[#8E8E93] uppercase tracking-wider">File Size</span>
              <span className="text-[#E5E5E5] font-semibold">
                {formatBytes(parseStats.fileSize)}
              </span>
            </div>
            <div className="flex flex-col space-y-1 text-left">
              <span className="text-[10px] text-[#8E8E93] uppercase tracking-wider">Processing Latency</span>
              <div className="flex flex-col">
                <span className="text-[#E5E5E5] font-bold">
                  {formatDurationSeconds(parseStats.durationMs)}
                </span>
                <span className="text-[11px] text-[#8E8E93] font-light">
                  ({formatDurationMicroseconds(parseStats.durationMs)})
                </span>
              </div>
            </div>
          </div>

          {/* Column 3: Status & Detection */}
          <div className="flex flex-col space-y-3 border-t md:border-t-0 md:border-l border-[#222222] md:pl-6 justify-center">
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
          </div>

          {/* Column 4: Findings & Errors */}
          <div className="flex flex-col space-y-3 border-t md:border-t-0 md:border-l border-[#222222] md:pl-6 justify-center">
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
        </div>
      )}
    </div>
  );
};
