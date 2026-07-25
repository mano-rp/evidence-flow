import React, { useRef, useEffect, useState } from 'react';
import { Shield, Eye, Grid3X3, MapPin, Camera, Info, AlertTriangle, ChevronDown } from 'lucide-react';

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

const VERDICT_STYLES: Record<string, { bg: string; border: string; text: string; glow: string }> = {
  NONE:     { bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', text: 'text-emerald-400', glow: 'shadow-emerald-500/20' },
  LOW:      { bg: 'bg-yellow-500/10',  border: 'border-yellow-500/30',  text: 'text-yellow-400',  glow: 'shadow-yellow-500/20' },
  MODERATE: { bg: 'bg-orange-500/10',  border: 'border-orange-500/30',  text: 'text-orange-400',  glow: 'shadow-orange-500/20' },
  HIGH:     { bg: 'bg-red-500/10',     border: 'border-red-500/30',     text: 'text-red-400',     glow: 'shadow-red-500/20' },
};

const VERDICT_LABELS: Record<string, string> = {
  NONE:     'No steganographic anomalies detected — image appears clean',
  LOW:      'Minor statistical variations — likely natural camera sensor noise',
  MODERATE: 'Localized LSB anomalies detected — warrants further inspection',
  HIGH:     'High likelihood of embedded steganographic payload or appended data',
};

export const StegVisualizer: React.FC<StegVisualizerProps> = ({ stegData, findings }) => {
  const [activeTab, setActiveTab] = useState<'original' | 'lsb'>('original');
  const [activeChannel, setActiveChannel] = useState<'all' | 'red' | 'green' | 'blue'>('all');
  const [showHeatmap, setShowHeatmap] = useState(false);
  const lsbCanvasRef = useRef<HTMLCanvasElement>(null);
  const heatmapCanvasRef = useRef<HTMLCanvasElement>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  const { width, height, lsbResult, lsbPlanes, decodedPayload } = stegData;
  const verdict = lsbResult.embeddingLikelihood;
  const verdictStyle = VERDICT_STYLES[verdict] || VERDICT_STYLES.NONE;

  // Extract special findings
  const appendedFinding = findings.find(f => f.field === 'AppendedData');
  // Filter metadata findings (exclude raw LSB statistical fields)
  const metadataFindings = findings.filter(f => !f.field.startsWith('LSB.'));
  const gpsLat = findings.find(f => f.field === 'EXIF.GPSLatitude');
  const gpsLon = findings.find(f => f.field === 'EXIF.GPSLongitude');
  const hasGPS = gpsLat && gpsLon;

  // Object URL for image preview
  useEffect(() => {
    if (stegData.imageBlob) {
      const url = URL.createObjectURL(stegData.imageBlob);
      setImageUrl(url);
      return () => URL.revokeObjectURL(url);
    }
  }, [stegData.imageBlob]);

  // Render LSB plane
  useEffect(() => {
    const canvas = lsbCanvasRef.current;
    if (!canvas || !lsbPlanes[activeChannel] || activeTab !== 'lsb') return;

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const imageData = new ImageData(
      new Uint8ClampedArray(lsbPlanes[activeChannel]),
      width,
      height
    );
    ctx.putImageData(imageData, 0, 0);
  }, [activeTab, activeChannel, width, height, lsbPlanes]);

  // Render heatmap
  useEffect(() => {
    const canvas = heatmapCanvasRef.current;
    if (!canvas || !showHeatmap) return;

    const { blocks, blockSize, blocksX, blocksY } = lsbResult.blockAnalysis;
    canvas.width = blocksX * blockSize;
    canvas.height = blocksY * blockSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    for (const block of blocks) {
      const score = block.score;
      const r = Math.round(score > 0.5 ? 255 : score * 2 * 255);
      const g = Math.round(score > 0.5 ? (1 - score) * 2 * 255 : 255);
      ctx.fillStyle = `rgba(${r}, ${g}, 0, 0.6)`;
      ctx.fillRect(block.x * blockSize, block.y * blockSize, blockSize, blockSize);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.strokeRect(block.x * blockSize, block.y * blockSize, blockSize, blockSize);
    }
  }, [showHeatmap, lsbResult.blockAnalysis]);

  return (
    <div className="space-y-4 animate-fade-in font-sans">

      {/* ── 1. Clean Verdict Banner ── */}
      <div className={`rounded-lg border ${verdictStyle.border} ${verdictStyle.bg} p-3.5 shadow-md`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Shield className={`w-6 h-6 ${verdictStyle.text}`} />
            <div>
              <div className="flex items-center space-x-2">
                <span className={`font-mono text-sm font-bold uppercase tracking-wider ${verdictStyle.text}`}>
                  {verdict} LIKELIHOOD
                </span>
                <span className="text-[10px] font-mono uppercase text-text-muted bg-bg-panel px-2 py-0.5 rounded border border-border-subtle">
                  Steganography Check
                </span>
              </div>
              <p className="text-xs text-text-muted mt-0.5">{VERDICT_LABELS[verdict]}</p>
            </div>
          </div>
          <div className="text-right font-mono text-[10px] text-text-muted shrink-0">
            <div>{width}×{height} px</div>
            <div>{(width * height).toLocaleString()} pixels</div>
          </div>
        </div>
      </div>

      {appendedFinding && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 flex items-start space-x-3">
          <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center space-x-2">
              <span className="font-mono text-xs font-bold text-red-400 uppercase tracking-wider">
                Appended Data Detected (EOF Steganography / Overlay)
              </span>
            </div>
            <p className="text-xs text-text-primary mt-0.5 font-mono truncate">
              {appendedFinding.value}
            </p>
          </div>
        </div>
      )}

      {/* ── Recovered LSB Payload Banner ── */}
      {decodedPayload && decodedPayload.score >= 0.55 && (
        <div className="rounded-lg border border-purple-500/50 bg-purple-500/10 p-3.5 flex items-start space-x-3 shadow-lg shadow-purple-500/10">
          <div className="w-8 h-8 rounded-full bg-purple-500/20 border border-purple-500/40 flex items-center justify-center shrink-0">
            <span className="text-purple-300 text-sm">🔓</span>
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center space-x-2 mb-1">
              <span className="font-mono text-xs font-bold text-purple-300 uppercase tracking-wider">
                LSB Payload Recovered
              </span>
              <span className="font-mono text-[9px] text-purple-400 bg-purple-500/20 px-1.5 py-0.5 rounded border border-purple-500/30">
                {decodedPayload.method}
              </span>
              <span className="font-mono text-[9px] text-purple-400">
                confidence: {(decodedPayload.score * 100).toFixed(0)}%
              </span>
            </div>
            {decodedPayload.text ? (
              <div className="bg-bg-panel rounded border border-purple-500/30 px-3 py-2 mt-1">
                <p className="font-mono text-xs text-purple-200 break-all whitespace-pre-wrap">
                  {decodedPayload.text.substring(0, 300)}
                  {decodedPayload.text.length > 300 && (
                    <span className="text-purple-400"> …({decodedPayload.byteLength} bytes total)</span>
                  )}
                </p>
              </div>
            ) : (
              <p className="text-xs text-text-muted font-mono">
                Binary payload — {decodedPayload.byteLength} bytes extracted
              </p>
            )}
          </div>
        </div>
      )}

      {/* ── 2. Main 2-Column View ── */}
      <div className="grid grid-cols-2 gap-4">

        {/* Left Card: Image Inspector (Original vs LSB Plane) */}
        <div className="bg-bg-surface rounded-lg border border-border-subtle overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-3 py-2 border-b border-border-subtle">
            <div className="flex items-center space-x-2 font-mono text-[10px] uppercase font-bold">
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

            {/* Channel selector (active when LSB tab is selected) */}
            {activeTab === 'lsb' && (
              <div className="flex space-x-0.5">
                {(['all', 'red', 'green', 'blue'] as const).map(ch => (
                  <button
                    key={ch}
                    onClick={() => setActiveChannel(ch)}
                    className={`px-1.5 py-0.5 font-mono text-[9px] uppercase rounded transition-all cursor-pointer ${
                      activeChannel === ch
                        ? ch === 'red' ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                        : ch === 'green' ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                        : ch === 'blue' ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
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

          <div className="p-3 flex-1 flex items-center justify-center bg-neutral-950/60 min-h-[220px]">
            {activeTab === 'original' ? (
              imageUrl ? (
                <img
                  src={imageUrl}
                  alt="Original"
                  className="max-w-full max-h-[260px] object-contain rounded"
                />
              ) : (
                <span className="text-xs text-text-muted">Preview unavailable</span>
              )
            ) : (
              <canvas
                ref={lsbCanvasRef}
                className="max-w-full max-h-[260px] object-contain rounded"
                style={{ imageRendering: 'pixelated' }}
              />
            )}
          </div>
        </div>

        {/* Right Card: Metadata Summary & Geolocation */}
        <div className="bg-bg-surface rounded-lg border border-border-subtle overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-3 py-2 border-b border-border-subtle">
            <div className="flex items-center space-x-1.5">
              <Info className="w-3.5 h-3.5 text-text-muted" />
              <span className="font-mono text-[10px] uppercase tracking-wider text-text-muted font-bold">
                Forensic Metadata & Location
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

          <div className="p-3 flex-1 space-y-2 overflow-y-auto max-h-[260px]">
            {metadataFindings.length > 0 ? (
              metadataFindings.map((f, i) => (
                <div key={i} className="flex items-baseline justify-between py-1 border-b border-border-subtle/40 last:border-0 font-mono text-[11px]">
                  <span className="text-text-muted uppercase text-[10px] shrink-0 mr-3">
                    {f.field.replace('EXIF.', '')}
                  </span>
                  <span className="text-text-primary text-right truncate" title={String(f.value)}>
                    {String(f.value)}
                  </span>
                </div>
              ))
            ) : (
              <div className="text-center py-8 space-y-2">
                <Camera className="w-7 h-7 text-text-muted/30 mx-auto" />
                <p className="text-[11px] text-text-muted font-mono">No metadata found</p>
                <p className="text-[9px] text-text-muted/60 font-mono">Metadata removed or plain image</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── 3. Collapsible Advanced Technical Metrics (Drawer) ── */}
      <details className="bg-bg-surface rounded-lg border border-border-subtle overflow-hidden group">
        <summary className="px-3 py-2 flex items-center justify-between cursor-pointer select-none font-mono text-[10px] uppercase text-text-muted hover:text-text-primary transition-colors bg-bg-panel/40">
          <div className="flex items-center space-x-2">
            <Grid3X3 className="w-3.5 h-3.5" />
            <span className="font-bold">Advanced Statistical Metrics & Heatmap (Chi-Square / Entropy)</span>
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
                  <th className="px-3 py-1.5 text-left text-text-muted uppercase font-bold">Channel</th>
                  <th className="px-3 py-1.5 text-right text-text-muted uppercase font-bold">Chi-Square (χ²)</th>
                  <th className="px-3 py-1.5 text-right text-text-muted uppercase font-bold">p-Value</th>
                  <th className="px-3 py-1.5 text-right text-text-muted uppercase font-bold">Entropy</th>
                  <th className="px-3 py-1.5 text-right text-text-muted uppercase font-bold">Seq. Ratio</th>
                </tr>
              </thead>
              <tbody>
                {lsbResult.channels.map((ch, i) => {
                  const channelColor = ch.channel === 'Red' ? 'text-red-400'
                    : ch.channel === 'Green' ? 'text-green-400'
                    : 'text-blue-400';

                  return (
                    <tr key={i} className="border-b border-border-subtle/30">
                      <td className={`px-3 py-1.5 font-bold ${channelColor}`}>{ch.channel}</td>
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
