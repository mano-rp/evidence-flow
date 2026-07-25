import React, { useRef, useEffect, useState } from 'react';
import {
  Shield, Eye, Grid3X3, MapPin, Camera, AlertTriangle,
  Copy, Check, Terminal, ExternalLink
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
  NONE:     { bg: 'bg-bg-panel/40', border: 'border-emerald-500/30', text: 'text-emerald-400', dotBg: 'bg-emerald-500', pulseBg: 'bg-emerald-400' },
  LOW:      { bg: 'bg-bg-panel/40', border: 'border-border-active',   text: 'text-text-secondary', dotBg: 'bg-text-muted', pulseBg: 'bg-text-muted' },
  MODERATE: { bg: 'bg-bg-panel/40', border: 'border-amber-500/30',   text: 'text-amber-400',   dotBg: 'bg-amber-500',   pulseBg: 'bg-amber-400' },
  HIGH:     { bg: 'bg-bg-panel/40', border: 'border-rose-500/40',    text: 'text-rose-400',    dotBg: 'bg-rose-500',    pulseBg: 'bg-rose-400' },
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
    <div className="w-full font-sans text-text-primary animate-fade-in space-y-4">
      
      {/* ═════════════════════════════════════════════════════════════════════
          TOP SECTION: BALANCED 50/50 SPLIT (2 EQUAL COLUMNS)
          Box 1 (Left): Image Canvas Preview (50%)
          Box 2 (Right): Forensic Inspector Sidebar (50%)
          Equal height alignment ensured with items-stretch.
          ═════════════════════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        
        {/* ── BOX 1 (LEFT, 50%): Image Canvas Preview ── */}
        <div className="bg-bg-surface border border-border-subtle rounded-lg overflow-hidden flex flex-col h-full shadow-xs">
          {/* Control Bar Header */}
          <div className="flex items-center justify-between px-3.5 py-2 border-b border-border-subtle bg-bg-panel/40 shrink-0">
            <div className="flex items-center space-x-1 font-mono text-xs">
              <button
                onClick={() => setActiveTab('original')}
                className={`px-2.5 py-1 rounded transition-all font-medium cursor-pointer ${
                  activeTab === 'original'
                    ? 'bg-bg-panel text-text-primary border border-border-subtle font-semibold shadow-2xs'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                Original Canvas
              </button>
              <button
                onClick={() => setActiveTab('lsb')}
                className={`px-2.5 py-1 rounded transition-all font-medium cursor-pointer flex items-center space-x-1.5 ${
                  activeTab === 'lsb'
                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-semibold'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span>LSB Bit Plane</span>
              </button>
            </div>

            {/* Channel Selector Pill */}
            {activeTab === 'lsb' && (
              <div className="flex items-center bg-bg-base p-0.5 rounded border border-border-subtle space-x-0.5">
                {(['all', 'red', 'green', 'blue'] as const).map(ch => (
                  <button
                    key={ch}
                    onClick={() => setActiveChannel(ch)}
                    className={`px-2 py-0.5 font-mono text-[10px] uppercase rounded transition-all cursor-pointer ${
                      activeChannel === ch
                        ? ch === 'red'   ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                        : ch === 'green' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : ch === 'blue'  ? 'bg-sky-500/20 text-sky-300 border border-sky-500/30'
                        : 'bg-bg-panel text-text-primary border border-border-subtle'
                        : 'text-text-muted hover:text-text-primary'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Canvas Display Viewport */}
          <div className="relative p-4 flex items-center justify-center bg-bg-base flex-1 min-h-[360px]">
            {activeTab === 'original' ? (
              imageUrl ? (
                <img
                  src={imageUrl}
                  alt="Original Artifact"
                  className="max-w-full max-h-[440px] object-contain rounded shadow-xs"
                />
              ) : (
                <span className="text-xs text-text-muted font-mono">Image stream unreadable</span>
              )
            ) : (
              <canvas
                ref={lsbCanvasRef}
                className="max-w-full max-h-[440px] object-contain rounded shadow-xs"
                style={{ imageRendering: 'pixelated' }}
              />
            )}
          </div>
        </div>

        {/* ── BOX 2 (RIGHT, 50%): Forensic Inspector Sidebar ── */}
        <div className="bg-bg-surface border border-border-subtle rounded-lg p-4 flex flex-col justify-between space-y-4 h-full shadow-xs">
          <div className="space-y-3.5">
            {/* Header & Status Indicator */}
            <div className="flex items-center justify-between pb-2.5 border-b border-border-subtle">
              <div className="flex items-center space-x-2">
                <Shield className="w-4 h-4 text-emerald-400" />
                <span className="font-mono text-xs tracking-wider uppercase font-semibold text-text-primary">
                  FORENSIC INSPECTOR
                </span>
              </div>
              <span className="font-mono text-[10px] text-text-muted">
                {width}×{height} ({((width * height) / 1e6).toFixed(1)} MP)
              </span>
            </div>

            {/* Section 1: Clean Detection Alert Badge */}
            <div className={`p-3 rounded-lg border ${verdictCfg.border} ${verdictCfg.bg} space-y-1.5 relative overflow-hidden`}>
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
                <span className="font-mono text-[9px] uppercase px-1.5 py-0.5 rounded bg-bg-panel text-text-muted border border-border-subtle">
                  Steg Analysis
                </span>
              </div>
              <p className="text-[11px] text-text-secondary font-mono leading-relaxed">
                {VERDICT_LABELS[verdict]}
              </p>
            </div>

            {/* Section 2: Clean IDE Terminal Console */}
            {hasPayload && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono">
                  <div className="flex items-center space-x-1.5 text-text-primary font-semibold">
                    <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="tracking-wide text-[11px] uppercase">RECOVERED LSB PAYLOAD</span>
                  </div>
                  {decodedPayload?.text && (
                    <button
                      onClick={handleCopyPayload}
                      className="flex items-center space-x-1 text-[10px] text-text-muted hover:text-text-primary bg-bg-panel hover:bg-bg-panel/80 px-2 py-0.5 rounded border border-border-subtle transition-all cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-400" />
                          <span className="text-emerald-400 font-semibold">COPIED</span>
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

                {/* Terminal Snippet Box */}
                <div className="bg-bg-base border border-border-subtle rounded-lg p-3 space-y-2">
                  <div className="flex items-center justify-between text-[10px] font-mono text-text-muted pb-1.5 border-b border-border-subtle">
                    <span className="text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/20 font-medium">
                      {decodedPayload!.method}
                    </span>
                    <span>{(decodedPayload!.score * 100).toFixed(0)}% confidence</span>
                  </div>

                  {decodedPayload!.text ? (
                    <pre className="font-mono text-xs text-emerald-400 leading-relaxed break-all whitespace-pre-wrap select-all font-normal">
                      {decodedPayload!.text}
                    </pre>
                  ) : (
                    <p className="font-mono text-xs text-text-muted italic">
                      [Binary payload — {decodedPayload!.byteLength} bytes recovered]
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Section 3: Appended Overlay Warning (If EOF data found) */}
            {appendedFinding && (
              <div className="p-3 bg-bg-panel/40 border border-rose-500/30 rounded-lg space-y-1">
                <div className="flex items-center space-x-2 text-rose-400 text-xs font-mono font-bold">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>EOF OVERLAY / APPENDED DATA</span>
                </div>
                <p className="font-mono text-xs text-text-secondary break-all">
                  {appendedFinding.value}
                </p>
              </div>
            )}

            {/* Section 4: Forensic Metadata List */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-semibold tracking-wider text-text-muted uppercase">
                  FORENSIC METADATA
                </span>
                {hasGPS && (
                  <a
                    href={`https://www.google.com/maps?q=${gpsLat.value},${gpsLon.value}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center space-x-1 text-[10px] font-mono uppercase bg-blue-500/10 text-blue-400 border border-blue-500/30 hover:bg-blue-500/20 px-2 py-0.5 rounded transition-all"
                  >
                    <MapPin className="w-3 h-3" />
                    <span>View on Map</span>
                    <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                  </a>
                )}
              </div>

              <div className="divide-y divide-border-subtle/50 border-t border-b border-border-subtle">
                {metadataFindings.length > 0 ? (
                  metadataFindings.map((f, i) => (
                    <div key={i} className="flex items-baseline justify-between py-1.5 font-mono text-xs">
                      <span className="text-text-muted text-[11px] uppercase shrink-0 mr-3">
                        {f.field.replace('EXIF.', '')}
                      </span>
                      <span className="text-text-primary text-right truncate font-medium" title={String(f.value)}>
                        {String(f.value)}
                      </span>
                    </div>
                  ))
                ) : (
                  <div className="py-6 text-center space-y-1">
                    <Camera className="w-5 h-5 text-text-muted/40 mx-auto" />
                    <p className="text-xs text-text-muted font-mono">No EXIF metadata embedded</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer note */}
          <div className="pt-2 text-center border-t border-border-subtle">
            <span className="font-mono text-[10px] text-text-muted">EVIDENCEFLOW DFIR PARSER ENGINE v2.4</span>
          </div>
        </div>

      </div>

      {/* ═════════════════════════════════════════════════════════════════════
          BOTTOM SECTION: FULL-WIDTH PERMANENTLY EXPANDED CARD
          Statistical Metrics & Spatial Heatmap Analytics (100% width)
          Uses standard EvidenceFlow theme tokens (bg-bg-surface / border-border-subtle)
          ═════════════════════════════════════════════════════════════════════ */}
      <div className="bg-bg-surface border border-border-subtle rounded-lg overflow-hidden shadow-xs w-full">
        {/* Permanent Section Header */}
        <div className="px-4 py-2.5 flex items-center justify-between font-mono text-xs border-b border-border-subtle bg-bg-panel/40">
          <div className="flex items-center space-x-2">
            <Grid3X3 className="w-4 h-4 text-emerald-400" />
            <span className="font-semibold tracking-wide text-text-primary uppercase">
              STATISTICAL METRICS &amp; HEATMAP ANALYTICS
            </span>
          </div>
          <span className="text-[10px] text-text-muted uppercase">
            Chi-Square Pair Distribution &amp; Shannon Entropy
          </span>
        </div>

        <div className="p-4 space-y-4 bg-bg-surface">
          {/* Block Anomaly Heatmap Section */}
          <div className="bg-bg-base border border-border-subtle rounded-lg p-3 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] text-text-secondary font-medium tracking-wide">
                CHI-SQUARE SPATIAL ANOMALY HEATMAP
              </span>
              <button
                onClick={() => setShowHeatmap(!showHeatmap)}
                className="px-2.5 py-1 font-mono text-[10px] uppercase rounded bg-bg-panel hover:bg-bg-panel/80 text-text-primary border border-border-subtle transition-all cursor-pointer"
              >
                {showHeatmap ? 'Hide Map' : 'Generate Heatmap'}
              </button>
            </div>
            {showHeatmap && (
              <div className="flex items-center justify-center p-3 bg-bg-base rounded border border-border-subtle">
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
                <tr className="border-b border-border-subtle bg-bg-panel/30 text-text-muted text-left">
                  <th className="py-2 px-3 font-semibold uppercase">CHANNEL</th>
                  <th className="py-2 px-3 text-right font-semibold uppercase">CHI-SQUARE (χ²)</th>
                  <th className="py-2 px-3 text-right font-semibold uppercase">p-VALUE</th>
                  <th className="py-2 px-3 text-right font-semibold uppercase">ENTROPY</th>
                  <th className="py-2 px-3 text-right font-semibold uppercase">SEQ. RATIO</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/40">
                {lsbResult.channels.map((ch, i) => {
                  const color = ch.channel === 'Red' ? 'text-rose-400'
                    : ch.channel === 'Green' ? 'text-emerald-400'
                    : 'text-sky-400';
                  return (
                    <tr key={i} className="hover:bg-bg-panel/20 transition-colors">
                      <td className={`py-2 px-3 font-semibold ${color}`}>{ch.channel}</td>
                      <td className="py-2 px-3 text-right text-text-primary">{ch.chiSquare.chiSquare.toFixed(2)}</td>
                      <td className="py-2 px-3 text-right text-text-primary">
                        {ch.chiSquare.pValue < 0.001 ? '<0.001' : ch.chiSquare.pValue.toFixed(4)}
                      </td>
                      <td className="py-2 px-3 text-right text-text-primary">{ch.entropy.entropy.toFixed(6)}</td>
                      <td className="py-2 px-3 text-right text-text-primary">
                        {(ch.sequentialBitRatio.ratio * 100).toFixed(2)}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

    </div>
  );
};
