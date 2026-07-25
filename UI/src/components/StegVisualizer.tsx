import React, { useRef, useEffect, useState } from 'react';
import {
  Shield, Eye, Grid3X3, MapPin, Camera, AlertTriangle,
  ChevronDown, Copy, Check, Terminal, ExternalLink
} from 'lucide-react';

interface StegData {
  width: number;
  height: number;
  lsbResult: {
    channels: Array<{
      channel: string;
      chiSquare: { chiSquare: number; pValue: number; degreesOfFreedom: number };
      entropy: { entropy: number; zeroBits: number; oneBits: number };
      sequentialBitRatio: { ratio: number; sequentialPairs: number; totalPairs: number };
    }>;
    embeddingLikelihood: string;
    blockAnalysis: {
      blocks: Array<{ x: number; y: number; score: number }>;
      blockSize: number;
      blocksX: number;
      blocksY: number;
    };
  };
  lsbPlanes: {
    all: Uint8ClampedArray;
    red: Uint8ClampedArray;
    green: Uint8ClampedArray;
    blue: Uint8ClampedArray;
  };
  imageBlob: Blob;
  decodedPayload?: {
    text: string | null;
    score: number;
    method: string;
    byteLength: number;
  } | null;
}

interface StegVisualizerProps {
  stegData: StegData;
  findings: any[];
}

const VERDICT_CONFIG: Record<string, { bg: string; border: string; text: string; dotBg: string; pulseBg: string }> = {
  NONE:     { bg: 'bg-emerald-500/10', border: 'border-emerald-500/20', text: 'text-emerald-400', dotBg: 'bg-emerald-500', pulseBg: 'bg-emerald-400' },
  LOW:      { bg: 'bg-slate-800/40',   border: 'border-slate-700/50',   text: 'text-slate-300',   dotBg: 'bg-slate-400',   pulseBg: 'bg-slate-400' },
  MODERATE: { bg: 'bg-rose-500/10',    border: 'border-rose-500/20',    text: 'text-rose-400',    dotBg: 'bg-rose-500',    pulseBg: 'bg-rose-400' },
  HIGH:     { bg: 'bg-rose-500/10',    border: 'border-rose-500/20',    text: 'text-rose-400',    dotBg: 'bg-rose-500',    pulseBg: 'bg-rose-400' },
};

const VERDICT_LABELS: Record<string, string> = {
  NONE:     'No steganographic anomalies detected — image appears clean.',
  LOW:      'Minor statistical variations — likely natural camera sensor noise.',
  MODERATE: 'Localized LSB anomalies detected — warrants further inspection.',
  HIGH:     'High probability of embedded steganographic payload detected.',
};

export const StegVisualizer: React.FC<StegVisualizerProps> = ({ stegData, findings }) => {
  const [activeTab, setActiveTab] = useState<'original' | 'lsb'>('original');
  const [activeChannel, setActiveChannel] = useState<'all' | 'red' | 'green' | 'blue'>('all');
  const [showHeatmap, setShowHeatmap] = useState(false);
  const [copied, setCopied] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  const lsbCanvasRef = useRef<HTMLCanvasElement>(null);
  const heatmapCanvasRef = useRef<HTMLCanvasElement>(null);

  const { width, height, lsbResult, lsbPlanes, decodedPayload } = stegData;
  const verdict = lsbResult.embeddingLikelihood;
  const verdictCfg = VERDICT_CONFIG[verdict] || VERDICT_CONFIG.NONE;

  // Extract findings
  const appendedFinding = findings.find(f => f.field === 'AppendedData');
  const metadataFindings = findings.filter(f => !f.field.startsWith('LSB.'));
  const gpsLat = findings.find(f => f.field === 'EXIF.GPSLatitude');
  const gpsLon = findings.find(f => f.field === 'EXIF.GPSLongitude');
  const hasGPS = gpsLat && gpsLon;

  const hasPayload = decodedPayload && decodedPayload.score >= 0.55;

  useEffect(() => {
    if (stegData.imageBlob) {
      const url = URL.createObjectURL(stegData.imageBlob);
      setImageUrl(url);
      return () => URL.revokeObjectURL(url);
    }
  }, [stegData.imageBlob]);

  useEffect(() => {
    const canvas = lsbCanvasRef.current;
    const currentPlane = lsbPlanes[activeChannel as keyof typeof lsbPlanes];
    if (!canvas || !currentPlane || activeTab !== 'lsb') return;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(
      new ImageData(new Uint8ClampedArray(currentPlane), width, height),
      0, 0
    );
  }, [activeTab, activeChannel, width, height, lsbPlanes]);

  useEffect(() => {
    const canvas = heatmapCanvasRef.current;
    if (!canvas || !showHeatmap) return;
    const { blocks, blockSize, blocksX, blocksY } = lsbResult.blockAnalysis;
    canvas.width = blocksX * blockSize;
    canvas.height = blocksY * blockSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    for (const block of blocks) {
      const s = block.score;
      const r = Math.round(s > 0.5 ? 255 : s * 2 * 255);
      const g = Math.round(s > 0.5 ? (1 - s) * 2 * 255 : 255);
      ctx.fillStyle = `rgba(${r}, ${g}, 0, 0.6)`;
      ctx.fillRect(block.x * blockSize, block.y * blockSize, blockSize, blockSize);
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.strokeRect(block.x * blockSize, block.y * blockSize, blockSize, blockSize);
    }
  }, [showHeatmap, lsbResult.blockAnalysis]);

  const handleCopyPayload = () => {
    if (decodedPayload?.text) {
      navigator.clipboard.writeText(decodedPayload.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="w-full font-sans text-gray-200 animate-fade-in">
      {/* ═════════════════════════════════════════════════════════════════════
          ASYMMETRIC 2-PANE IDE / FORENSIC INSPECTOR LAYOUT
          Equal Height Stretch: items-stretch guarantees left & right columns
          always match bottom alignment perfectly.
          ═════════════════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        
        {/* ── LEFT COLUMN: Dominant Visual Canvas & Analytics (~65% / 7 cols) ── */}
        <div className="lg:col-span-7 flex flex-col space-y-4">
          
          {/* Main Visual Canvas Card */}
          <div className="bg-[#0d1117] border border-white/5 rounded-xl overflow-hidden shadow-2xl flex flex-col flex-1">
            {/* Control Bar Header */}
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-white/5 bg-[#080a0e]/70">
              <div className="flex items-center space-x-1.5 font-mono text-[11px]">
                <button
                  onClick={() => setActiveTab('original')}
                  className={`px-3 py-1 rounded-md transition-all font-medium cursor-pointer ${
                    activeTab === 'original'
                      ? 'bg-white/10 text-white shadow-sm'
                      : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  Original Canvas
                </button>
                <button
                  onClick={() => setActiveTab('lsb')}
                  className={`px-3 py-1 rounded-md transition-all font-medium cursor-pointer flex items-center space-x-1.5 ${
                    activeTab === 'lsb'
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      : 'text-gray-400 hover:text-gray-200'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>LSB Bit Plane</span>
                </button>
              </div>

              {/* Channel Selector Pill */}
              {activeTab === 'lsb' && (
                <div className="flex items-center bg-[#080a0e] p-0.5 rounded-lg border border-white/5 space-x-0.5">
                  {(['all', 'red', 'green', 'blue'] as const).map(ch => (
                    <button
                      key={ch}
                      onClick={() => setActiveChannel(ch)}
                      className={`px-2 py-0.5 font-mono text-[10px] uppercase rounded-md transition-all cursor-pointer ${
                        activeChannel === ch
                          ? ch === 'red'   ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                          : ch === 'green' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                          : ch === 'blue'  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                          : 'bg-white/10 text-white'
                          : 'text-gray-500 hover:text-gray-300'
                      }`}
                    >
                      {ch}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Canvas Display Viewport */}
            <div className="relative p-4 flex items-center justify-center bg-[#080a0e] flex-1 min-h-[360px]">
              {activeTab === 'original' ? (
                imageUrl ? (
                  <img
                    src={imageUrl}
                    alt="Original Artifact"
                    className="max-w-full max-h-[440px] object-contain rounded-md shadow-lg"
                  />
                ) : (
                  <span className="text-xs text-gray-500 font-mono">Image stream unreadable</span>
                )
              ) : (
                <canvas
                  ref={lsbCanvasRef}
                  className="max-w-full max-h-[440px] object-contain rounded-md shadow-lg"
                  style={{ imageRendering: 'pixelated' }}
                />
              )}
            </div>
          </div>

          {/* Collapsible Advanced Analytics Panel */}
          <details className="bg-[#0d1117] border border-white/5 rounded-xl overflow-hidden group shadow-xl shrink-0">
            <summary className="px-4 py-3 flex items-center justify-between cursor-pointer select-none font-mono text-xs text-gray-400 hover:text-gray-200 bg-[#080a0e]/40 transition-colors">
              <div className="flex items-center space-x-2">
                <Grid3X3 className="w-4 h-4 text-emerald-400" />
                <span className="font-semibold tracking-wide">STATISTICAL METRICS &amp; HEATMAP ANALYTICS</span>
              </div>
              <ChevronDown className="w-4 h-4 text-gray-500 group-open:rotate-180 transition-transform" />
            </summary>

            <div className="p-4 space-y-4 border-t border-white/5 bg-[#080a0e]/20">
              {/* Block Anomaly Heatmap Section */}
              <div className="bg-[#080a0e] border border-white/5 rounded-lg p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] text-gray-400 font-medium tracking-wide">
                    CHI-SQUARE SPATIAL ANOMALY HEATMAP
                  </span>
                  <button
                    onClick={() => setShowHeatmap(!showHeatmap)}
                    className="px-2.5 py-1 font-mono text-[10px] uppercase rounded bg-white/5 hover:bg-white/10 text-gray-300 border border-white/10 transition-all cursor-pointer"
                  >
                    {showHeatmap ? 'Hide Map' : 'Generate Heatmap'}
                  </button>
                </div>
                {showHeatmap && (
                  <div className="flex items-center justify-center p-3 bg-black/40 rounded-md border border-white/5">
                    <canvas
                      ref={heatmapCanvasRef}
                      className="max-w-full max-h-[260px] object-contain rounded"
                      style={{ imageRendering: 'pixelated' }}
                    />
                  </div>
                )}
              </div>

              {/* Per-Channel Metrics Table */}
              <div className="overflow-x-auto">
                <table className="w-full font-mono text-[11px]">
                  <thead>
                    <tr className="border-b border-white/10 text-gray-400 text-left">
                      <th className="pb-2 font-semibold">CHANNEL</th>
                      <th className="pb-2 text-right font-semibold">CHI-SQUARE (χ²)</th>
                      <th className="pb-2 text-right font-semibold">p-VALUE</th>
                      <th className="pb-2 text-right font-semibold">ENTROPY</th>
                      <th className="pb-2 text-right font-semibold">SEQ. RATIO</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {lsbResult.channels.map((ch, i) => {
                      const color = ch.channel === 'Red' ? 'text-rose-400'
                        : ch.channel === 'Green' ? 'text-emerald-400'
                        : 'text-sky-400';
                      return (
                        <tr key={i} className="hover:bg-white/[0.02] transition-colors">
                          <td className={`py-2 font-semibold ${color}`}>{ch.channel}</td>
                          <td className="py-2 text-right text-gray-300">{ch.chiSquare.chiSquare.toFixed(2)}</td>
                          <td className="py-2 text-right text-gray-300">
                            {ch.chiSquare.pValue < 0.001 ? '<0.001' : ch.chiSquare.pValue.toFixed(4)}
                          </td>
                          <td className="py-2 text-right text-gray-300">{ch.entropy.entropy.toFixed(6)}</td>
                          <td className="py-2 text-right text-gray-300">
                            {(ch.sequentialBitRatio.ratio * 100).toFixed(2)}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </details>
        </div>

        {/* ── RIGHT COLUMN: Unified Forensic Inspector Sidebar Panel (~35% / 5 cols) ── */}
        <div className="lg:col-span-5 bg-[#0d1117] border border-white/5 rounded-xl p-5 shadow-2xl flex flex-col justify-between space-y-4">
          
          <div className="space-y-4">
            {/* Header & Status Indicator */}
            <div className="flex items-center justify-between pb-3 border-b border-white/5">
              <div className="flex items-center space-x-2">
                <Shield className="w-4 h-4 text-emerald-400" />
                <span className="font-mono text-xs tracking-wider uppercase font-semibold text-gray-300">
                  FORENSIC INSPECTOR
                </span>
              </div>
              <span className="font-mono text-[10px] text-gray-500">
                {width}×{height} ({((width * height) / 1e6).toFixed(1)} MP)
              </span>
            </div>

            {/* Section 1: Refined Detection Alert & Confidence Badge */}
            <div className={`p-3 rounded-lg border ${verdictCfg.border} ${verdictCfg.bg} space-y-1 relative overflow-hidden`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  {/* Minimalist Animated Pulse Dot Indicator */}
                  <span className="relative flex h-2 w-2">
                    <span className={`animate-ping absolute inline-flex h-full w-full rounded-full ${verdictCfg.pulseBg} opacity-75`} />
                    <span className={`relative inline-flex rounded-full h-2 w-2 ${verdictCfg.dotBg}`} />
                  </span>
                  <span className={`font-mono text-xs font-bold uppercase tracking-widest ${verdictCfg.text}`}>
                    {verdict} LIKELIHOOD
                  </span>
                </div>
                <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 rounded bg-black/40 text-gray-400 border border-white/5">
                  Steg Analysis
                </span>
              </div>
              <p className="text-[11px] text-gray-400 font-mono leading-relaxed">
                {VERDICT_LABELS[verdict]}
              </p>
            </div>

            {/* Section 2: Clean Payload & Terminal Container */}
            {hasPayload && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono">
                  <div className="flex items-center space-x-1.5 text-emerald-400 font-semibold">
                    <Terminal className="w-3.5 h-3.5" />
                    <span className="tracking-wide text-[11px]">RECOVERED LSB PAYLOAD</span>
                  </div>
                  {decodedPayload?.text && (
                    <button
                      onClick={handleCopyPayload}
                      className="flex items-center space-x-1 text-[10px] text-gray-400 hover:text-white bg-white/5 hover:bg-white/10 px-2 py-0.5 rounded border border-white/10 transition-all cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span className="text-emerald-400">COPIED</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>COPY</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {/* Clean Snippet Terminal Container */}
                <div className="bg-[#080a0e] border border-emerald-500/20 rounded-lg p-3 space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-mono text-gray-500 pb-1.5 border-b border-white/5">
                    <span className="text-emerald-400/80 font-medium">
                      {decodedPayload!.method}
                    </span>
                    <span>{(decodedPayload!.score * 100).toFixed(0)}% confidence</span>
                  </div>

                  {decodedPayload!.text ? (
                    <pre className="font-mono text-xs text-emerald-400 leading-relaxed break-all whitespace-pre-wrap select-all font-normal">
                      {decodedPayload!.text}
                    </pre>
                  ) : (
                    <p className="font-mono text-xs text-gray-400 italic">
                      [Binary payload — {decodedPayload!.byteLength} bytes recovered]
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Section 3: Appended Overlay Warning (If EOF data found) */}
            {appendedFinding && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-lg space-y-1">
                <div className="flex items-center space-x-2 text-rose-400 text-xs font-mono font-bold">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>EOF OVERLAY / APPENDED DATA</span>
                </div>
                <p className="font-mono text-xs text-gray-300 break-all">
                  {appendedFinding.value}
                </p>
              </div>
            )}

            {/* Section 4: Forensic Metadata List (Divided by subtle horizontal borders) */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold tracking-wider text-gray-400 uppercase">
                  FORENSIC METADATA
                </span>
                {hasGPS && (
                  <a
                    href={`https://www.google.com/maps?q=${gpsLat.value},${gpsLon.value}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center space-x-1 text-[10px] font-mono uppercase bg-sky-500/10 text-sky-400 border border-sky-500/20 hover:bg-sky-500/20 px-2 py-0.5 rounded transition-all"
                  >
                    <MapPin className="w-3 h-3" />
                    <span>View on Map</span>
                    <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                  </a>
                )}
              </div>

              <div className="divide-y divide-white/5 border-t border-b border-white/5">
                {metadataFindings.length > 0 ? (
                  metadataFindings.map((f, i) => (
                    <div key={i} className="flex items-baseline justify-between py-2 font-mono text-xs">
                      <span className="text-gray-400 text-[11px] uppercase shrink-0 mr-3">
                        {f.field.replace('EXIF.', '')}
                      </span>
                      <span className="text-gray-200 text-right truncate font-semibold" title={String(f.value)}>
                        {String(f.value)}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="py-6 text-center space-y-1">
                    <Camera className="w-5 h-5 text-gray-600 mx-auto" />
                    <p className="text-xs text-gray-500 font-mono">No EXIF metadata embedded</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer note */}
          <div className="pt-2 text-center border-t border-white/5">
            <span className="font-mono text-[10px] text-gray-600">EVIDENCEFLOW DFIR PARSER ENGINE v2.4</span>
          </div>

        </div>

      </div>
    </div>
  );
};
