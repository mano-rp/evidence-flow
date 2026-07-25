import React, { useRef, useEffect, useState } from 'react';
import { Shield, Eye, Grid3X3, MapPin, Camera, Info, AlertTriangle, ChevronDown, Lock } from 'lucide-react';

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

// Left-border accent colours per verdict
const VERDICT_ACCENT: Record<string, string> = {
  NONE:     'border-l-emerald-500/60',
  LOW:      'border-l-yellow-500/60',
  MODERATE: 'border-l-orange-500/60',
  HIGH:     'border-l-red-500/70',
};

const VERDICT_TEXT: Record<string, string> = {
  NONE:     'text-emerald-400',
  LOW:      'text-yellow-400',
  MODERATE: 'text-orange-400',
  HIGH:     'text-red-400',
};

const VERDICT_LABELS: Record<string, string> = {
  NONE:     'No steganographic anomalies detected — image appears clean',
  LOW:      'Minor statistical variations — likely natural camera sensor noise',
  MODERATE: 'Localized LSB anomalies detected — warrants further inspection',
  HIGH:     'High likelihood of embedded steganographic payload or appended data',
};

export const StegVisualizer: React.FC<StegVisualizerProps> = ({ stegData, findings }) => {
  const [activeTab, setActiveTab]       = useState<'original' | 'lsb'>('original');
  const [activeChannel, setActiveChannel] = useState<'all' | 'red' | 'green' | 'blue'>('all');
  const [showHeatmap, setShowHeatmap]   = useState(false);
  const lsbCanvasRef    = useRef<HTMLCanvasElement>(null);
  const heatmapCanvasRef = useRef<HTMLCanvasElement>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  const { width, height, lsbResult, lsbPlanes, decodedPayload } = stegData;
  const verdict      = lsbResult.embeddingLikelihood;
  const accentBorder = VERDICT_ACCENT[verdict] || VERDICT_ACCENT.NONE;
  const accentText   = VERDICT_TEXT[verdict]   || VERDICT_TEXT.NONE;

  // Extract special findings
  const appendedFinding  = findings.find(f => f.field === 'AppendedData');
  const metadataFindings = findings.filter(f => !f.field.startsWith('LSB.'));
  const gpsLat = findings.find(f => f.field === 'EXIF.GPSLatitude');
  const gpsLon = findings.find(f => f.field === 'EXIF.GPSLongitude');
  const hasGPS = gpsLat && gpsLon;

  const hasPayload  = decodedPayload && decodedPayload.score >= 0.55;
  const hasAppended = !!appendedFinding;

  useEffect(() => {
    if (stegData.imageBlob) {
      const url = URL.createObjectURL(stegData.imageBlob);
      setImageUrl(url);
      return () => URL.revokeObjectURL(url);
    }
  }, [stegData.imageBlob]);

  useEffect(() => {
    const canvas = lsbCanvasRef.current;
    if (!canvas || !lsbPlanes[activeChannel] || activeTab !== 'lsb') return;
    canvas.width  = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.putImageData(
      new ImageData(new Uint8ClampedArray(lsbPlanes[activeChannel]), width, height),
      0, 0
    );
  }, [activeTab, activeChannel, width, height, lsbPlanes]);

  useEffect(() => {
    const canvas = heatmapCanvasRef.current;
    if (!canvas || !showHeatmap) return;
    const { blocks, blockSize, blocksX, blocksY } = lsbResult.blockAnalysis;
    canvas.width  = blocksX * blockSize;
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

  return (
    <div className="space-y-3 animate-fade-in font-sans">

      {/* ══════════════════════════════════════════════════════
          TOP ROW: Image viewer (left)  +  Forensic Metadata (right)
          ══════════════════════════════════════════════════════ */}
      <div className="grid grid-cols-2 gap-3">

        {/* ── Image Inspector card ── */}
        <div className="bg-bg-surface rounded-lg border border-border-subtle overflow-hidden flex flex-col">

          {/* Tab bar */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-border-subtle bg-bg-panel/30">
            <div className="flex items-center space-x-1 font-mono text-[10px] uppercase font-bold">
              <button
                onClick={() => setActiveTab('original')}
                className={`px-2 py-1 rounded transition-all cursor-pointer ${
                  activeTab === 'original'
                    ? 'bg-bg-panel text-text-primary border border-border-active'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                Original Image
              </button>
              <button
                onClick={() => setActiveTab('lsb')}
                className={`px-2 py-1 rounded transition-all cursor-pointer flex items-center space-x-1 ${
                  activeTab === 'lsb'
                    ? 'bg-bg-panel text-emerald-400 border border-emerald-500/30'
                    : 'text-text-muted hover:text-text-primary'
                }`}
              >
                <Eye className="w-3 h-3" />
                <span>LSB Bit Plane</span>
              </button>
            </div>

            {activeTab === 'lsb' && (
              <div className="flex space-x-0.5">
                {(['all', 'red', 'green', 'blue'] as const).map(ch => (
                  <button
                    key={ch}
                    onClick={() => setActiveChannel(ch)}
                    className={`px-1.5 py-0.5 font-mono text-[9px] uppercase rounded transition-all cursor-pointer ${
                      activeChannel === ch
                        ? ch === 'red'   ? 'bg-red-500/20   text-red-400   border border-red-500/30'
                        : ch === 'green' ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                        : ch === 'blue'  ? 'bg-blue-500/20  text-blue-400  border border-blue-500/30'
                        : 'bg-bg-panel text-text-primary border border-border-active'
                        : 'text-text-muted hover:text-text-primary border border-transparent'
                    }`}
                  >
                    {ch}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Image area */}
          <div className="flex-1 flex items-center justify-center bg-neutral-950/60 min-h-[240px] p-3">
            {activeTab === 'original' ? (
              imageUrl ? (
                <img
                  src={imageUrl}
                  alt="Original"
                  className="max-w-full max-h-[280px] object-contain rounded"
                />
              ) : (
                <span className="text-xs text-text-muted">Preview unavailable</span>
              )
            ) : (
              <canvas
                ref={lsbCanvasRef}
                className="max-w-full max-h-[280px] object-contain rounded"
                style={{ imageRendering: 'pixelated' }}
              />
            )}
          </div>
        </div>

        {/* ── Forensic Metadata card ── */}
        <div className="bg-bg-surface rounded-lg border border-border-subtle overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-3 py-2 border-b border-border-subtle bg-bg-panel/30">
            <div className="flex items-center space-x-1.5">
              <Info className="w-3.5 h-3.5 text-text-muted" />
              <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted font-bold">
                Forensic Metadata &amp; Location
              </span>
            </div>
            {hasGPS && (
              <a
                href={`https://www.google.com/maps?q=${gpsLat.value},${gpsLon.value}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center space-x-1 px-2 py-0.5 font-mono text-[9px] uppercase rounded bg-blue-500/10 text-blue-400 border border-blue-500/30 hover:bg-blue-500/20 transition-all"
              >
                <MapPin className="w-2.5 h-2.5" />
                <span>View on Map</span>
              </a>
            )}
          </div>

          <div className="p-3 flex-1 space-y-0 overflow-y-auto max-h-[290px]">
            {metadataFindings.length > 0 ? (
              metadataFindings.map((f, i) => (
                <div
                  key={i}
                  className="flex items-baseline justify-between py-1.5 border-b border-border-subtle/40 last:border-0 font-mono text-[11px]"
                >
                  <span className="text-text-muted uppercase text-[10px] shrink-0 mr-3">
                    {f.field.replace('EXIF.', '')}
                  </span>
                  <span className="text-text-primary text-right truncate" title={String(f.value)}>
                    {String(f.value)}
                  </span>
                </div>
              ))
            ) : (
              <div className="text-center py-10 space-y-2">
                <Camera className="w-7 h-7 text-text-muted/30 mx-auto" />
                <p className="text-[11px] text-text-muted font-mono">No metadata found</p>
                <p className="text-[9px] text-text-muted/60 font-mono">Metadata removed or plain image</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════
          DETECTION PANEL — sits directly below the images
          Single unified dark card with:
            • Verdict strip (top, left-border accent)
            • Payload extraction section (if found)
            • Appended data row (if found)
          ══════════════════════════════════════════════════════ */}
      <div className="bg-bg-surface rounded-lg border border-border-subtle overflow-hidden">

        {/* ── Verdict strip ── */}
        <div className={`flex items-center justify-between px-4 py-3 border-l-[3px] ${accentBorder} bg-bg-panel/30`}>
          <div className="flex items-center space-x-3">
            <Shield className={`w-4 h-4 ${accentText} shrink-0`} />
            <div>
              <div className="flex items-center space-x-2">
                <span className={`font-mono text-xs font-bold uppercase tracking-widest ${accentText}`}>
                  {verdict} Likelihood
                </span>
                <span className="font-mono text-[9px] uppercase text-text-muted bg-bg-panel px-1.5 py-0.5 rounded border border-border-subtle">
                  Steganography Check
                </span>
              </div>
              <p className="text-[11px] text-text-muted mt-0.5">{VERDICT_LABELS[verdict]}</p>
            </div>
          </div>
          <div className="text-right font-mono text-[10px] text-text-muted/60 shrink-0">
            <div>{width}×{height}</div>
            <div>{(width * height).toLocaleString()} px</div>
          </div>
        </div>

        {/* ── Payload recovery section ── */}
        {hasPayload && (
          <div className="border-t border-border-subtle/60 px-4 py-3 border-l-[3px] border-l-purple-500/50">
            <div className="flex items-start space-x-3">
              <div className="shrink-0 mt-0.5">
                <Lock className="w-4 h-4 text-purple-400" />
              </div>
              <div className="flex-1 min-w-0">
                {/* Header row */}
                <div className="flex items-center flex-wrap gap-2 mb-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-purple-300">
                    LSB Payload Recovered
                  </span>
                  <span className="font-mono text-[9px] text-purple-400/80 bg-purple-500/10 px-1.5 py-0.5 rounded border border-purple-500/25">
                    {decodedPayload!.method}
                  </span>
                  <span className="font-mono text-[9px] text-text-muted">
                    {(decodedPayload!.score * 100).toFixed(0)}% confidence
                    &nbsp;·&nbsp;
                    {decodedPayload!.byteLength} bytes
                  </span>
                </div>

                {/* Payload content block */}
                {decodedPayload!.text ? (
                  <div className="bg-bg-panel rounded border border-border-subtle px-3 py-2.5">
                    <p className="font-mono text-[11px] text-text-primary leading-relaxed break-all whitespace-pre-wrap">
                      {decodedPayload!.text.substring(0, 400)}
                      {decodedPayload!.text.length > 400 && (
                        <span className="text-text-muted">
                          {' '}…{decodedPayload!.byteLength - 400} more bytes
                        </span>
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="bg-bg-panel rounded border border-border-subtle px-3 py-2">
                    <p className="font-mono text-[11px] text-text-muted">
                      Binary payload — {decodedPayload!.byteLength} bytes (non-text content)
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── Appended data row ── */}
        {hasAppended && (
          <div className="border-t border-border-subtle/60 px-4 py-2.5 border-l-[3px] border-l-red-500/50 flex items-start space-x-3">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <span className="font-mono text-[9px] font-bold text-red-400 uppercase tracking-widest">
                EOF Appended Data Detected
              </span>
              <p className="font-mono text-[11px] text-text-muted mt-0.5 truncate">
                {appendedFinding.value}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════
          ADVANCED STATS — collapsible accordion (unchanged)
          ══════════════════════════════════════════════════════ */}
      <details className="bg-bg-surface rounded-lg border border-border-subtle overflow-hidden group">
        <summary className="px-3 py-2 flex items-center justify-between cursor-pointer select-none font-mono text-[10px] uppercase text-text-muted hover:text-text-primary transition-colors bg-bg-panel/40">
          <div className="flex items-center space-x-2">
            <Grid3X3 className="w-3.5 h-3.5" />
            <span className="font-bold">Advanced Statistical Metrics &amp; Heatmap (Chi-Square / Entropy)</span>
          </div>
          <ChevronDown className="w-3.5 h-3.5 group-open:rotate-180 transition-transform" />
        </summary>

        <div className="p-4 space-y-4 border-t border-border-subtle">

          {/* Block Heatmap */}
          <div className="bg-bg-panel rounded border border-border-subtle p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[10px] uppercase text-text-muted font-bold">
                Block-Level Chi-Square Anomaly Heatmap
              </span>
              <button
                onClick={() => setShowHeatmap(!showHeatmap)}
                className="px-2 py-0.5 font-mono text-[9px] uppercase rounded bg-bg-surface text-text-muted hover:text-text-primary border border-border-subtle transition-all cursor-pointer"
              >
                {showHeatmap ? 'Hide' : 'Generate Heatmap'}
              </button>
            </div>
            {showHeatmap && (
              <div className="flex items-center justify-center p-2 bg-neutral-950/60 rounded">
                <canvas
                  ref={heatmapCanvasRef}
                  className="max-w-full max-h-[240px] object-contain rounded"
                  style={{ imageRendering: 'pixelated' }}
                />
              </div>
            )}
          </div>

          {/* Per-Channel Stats Table */}
          <div className="overflow-x-auto">
            <table className="w-full font-mono text-[10px]">
              <thead>
                <tr className="border-b border-border-subtle bg-bg-base/50">
                  <th className="px-3 py-1.5 text-left  text-text-muted uppercase font-bold">Channel</th>
                  <th className="px-3 py-1.5 text-right text-text-muted uppercase font-bold">Chi-Square (χ²)</th>
                  <th className="px-3 py-1.5 text-right text-text-muted uppercase font-bold">p-Value</th>
                  <th className="px-3 py-1.5 text-right text-text-muted uppercase font-bold">Entropy</th>
                  <th className="px-3 py-1.5 text-right text-text-muted uppercase font-bold">Seq. Ratio</th>
                </tr>
              </thead>
              <tbody>
                {lsbResult.channels.map((ch, i) => {
                  const colour = ch.channel === 'Red' ? 'text-red-400'
                    : ch.channel === 'Green' ? 'text-green-400'
                    : 'text-blue-400';
                  return (
                    <tr key={i} className="border-b border-border-subtle/30">
                      <td className={`px-3 py-1.5 font-bold ${colour}`}>{ch.channel}</td>
                      <td className="px-3 py-1.5 text-right text-text-primary">
                        {ch.chiSquare.chiSquare.toFixed(2)}
                      </td>
                      <td className="px-3 py-1.5 text-right text-text-primary">
                        {ch.chiSquare.pValue < 0.001 ? '<0.001' : ch.chiSquare.pValue.toFixed(4)}
                      </td>
                      <td className="px-3 py-1.5 text-right text-text-primary">
                        {ch.entropy.entropy.toFixed(6)}
                      </td>
                      <td className="px-3 py-1.5 text-right text-text-primary">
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
  );
};
