import type { Finding } from '../services/mitreRecommendationEngine';
import { parseFindingTimestamp } from './timelineUtils';
import { getFindingId } from './findingUtils';

export type BucketResolution = '1m' | '15m' | '1h' | '6h' | '1d' | '1w' | '1mo';

export interface DensityBucket {
  bucketId: string;
  startTimeMs: number;
  endTimeMs: number;
  isoStart: string;
  isoEnd: string;
  label: string;
  totalCount: number;
  artifactCounts: Record<string, number>;
  findings: Finding[];
  mitreTechniques: string[];
  densityRatio: number; // 0.0 to 1.0 normalized relative to max bucket count
}

export interface ActivityDensityDerivationResult {
  buckets: DensityBucket[];
  resolution: BucketResolution;
  bucketSizeMs: number;
  timeRange: {
    minMs: number | null;
    maxMs: number | null;
    durationMs: number | null;
  };
  totalDatedFindings: number;
  totalUndatedFindings: number;
  undatedFindings: Finding[];
  maxBucketCount: number;
  artifactCounts: Record<string, number>;
  overallArtifactCounts: Record<string, number>;
  activeArtifactTypes: string[];
}

export interface DensityOptions {
  resolutionOverride?: BucketResolution;
  artifactFilter?: string; // 'ALL' or specific artifactType e.g. 'LNK'
}

const RESOLUTION_MS_MAP: Record<BucketResolution, number> = {
  '1m': 60 * 1000,
  '15m': 15 * 60 * 1000,
  '1h': 60 * 60 * 1000,
  '6h': 6 * 60 * 60 * 1000,
  '1d': 24 * 60 * 60 * 1000,
  '1w': 7 * 24 * 60 * 60 * 1000,
  '1mo': 30 * 24 * 60 * 60 * 1000,
};

/**
 * Intelligently determines adaptive bucket resolution based on temporal duration range.
 */
export function determineAdaptiveResolution(durationMs: number): BucketResolution {
  if (durationMs <= 0) return '1h';
  if (durationMs <= 60 * 60 * 1000) return '1m';             // <= 1 hour
  if (durationMs <= 24 * 60 * 60 * 1000) return '15m';         // <= 24 hours
  if (durationMs <= 7 * 24 * 60 * 60 * 1000) return '1h';      // <= 7 days
  if (durationMs <= 30 * 24 * 60 * 60 * 1000) return '6h';     // <= 30 days
  if (durationMs <= 365 * 24 * 60 * 60 * 1000) return '1d';    // <= 365 days
  return '1w';                                                // > 365 days
}

/**
 * Formats human-readable label for a bucket window based on resolution.
 */
export function formatBucketLabel(startMs: number, endMs: number, resolution: BucketResolution): string {
  const dStart = new Date(startMs);
  const isoStart = dStart.toISOString();
  const datePart = isoStart.slice(0, 10); // YYYY-MM-DD
  const timePart = isoStart.slice(11, 16); // HH:mm

  if (resolution === '1m' || resolution === '15m' || resolution === '1h' || resolution === '6h') {
    const dEnd = new Date(endMs);
    const timeEnd = dEnd.toISOString().slice(11, 16);
    return `${datePart} ${timePart} – ${timeEnd} UTC`;
  }

  return `${datePart} UTC`;
}

/**
 * Derives activity density buckets from raw finding evidence without mutating original objects.
 */
export function deriveActivityDensity(
  findings: Finding[],
  analystMetadata: Record<string, { noteText: string; mitreTechniques: string[] }> = {},
  options: DensityOptions = {}
): ActivityDensityDerivationResult {
  // 1. Compute overall artifact counts across all findings before filtering
  const overallArtifactCounts: Record<string, number> = {};
  if (findings) {
    findings.forEach(f => {
      const artType = (f.artifactType || 'UNKNOWN').toUpperCase();
      overallArtifactCounts[artType] = (overallArtifactCounts[artType] || 0) + 1;
    });
  }

  if (!findings || findings.length === 0) {
    return {
      buckets: [],
      resolution: '1h',
      bucketSizeMs: RESOLUTION_MS_MAP['1h'],
      timeRange: { minMs: null, maxMs: null, durationMs: null },
      totalDatedFindings: 0,
      totalUndatedFindings: 0,
      undatedFindings: [],
      maxBucketCount: 0,
      artifactCounts: {},
      overallArtifactCounts: {},
      activeArtifactTypes: [],
    };
  }

  // 2. Filter findings by artifactFilter option if specified
  const filteredFindings = options.artifactFilter && options.artifactFilter !== 'ALL'
    ? findings.filter(f => (f.artifactType || 'UNKNOWN').toUpperCase() === options.artifactFilter)
    : findings;

  // 2. Classify dated vs undated findings and find min/max time bounds
  const datedFindingsWithTs: Array<{ finding: Finding; tsMs: number }> = [];
  const undatedFindings: Finding[] = [];
  const artifactCounts: Record<string, number> = {};

  filteredFindings.forEach((finding) => {
    const artType = (finding.artifactType || 'UNKNOWN').toUpperCase();
    artifactCounts[artType] = (artifactCounts[artType] || 0) + 1;

    const tsMs = parseFindingTimestamp(finding.timestamp);
    if (tsMs !== null) {
      datedFindingsWithTs.push({ finding, tsMs });
    } else {
      undatedFindings.push(finding);
    }
  });

  if (datedFindingsWithTs.length === 0) {
    return {
      buckets: [],
      resolution: '1h',
      bucketSizeMs: RESOLUTION_MS_MAP['1h'],
      timeRange: { minMs: null, maxMs: null, durationMs: null },
      totalDatedFindings: 0,
      totalUndatedFindings: undatedFindings.length,
      undatedFindings,
      maxBucketCount: 0,
      artifactCounts,
      overallArtifactCounts,
      activeArtifactTypes: Object.keys(overallArtifactCounts),
    };
  }

  // Sort dated findings chronologically
  datedFindingsWithTs.sort((a, b) => a.tsMs - b.tsMs);

  const minMs = datedFindingsWithTs[0].tsMs;
  const maxMs = datedFindingsWithTs[datedFindingsWithTs.length - 1].tsMs;
  const durationMs = maxMs - minMs;

  // 3. Determine resolution and bucket size
  let resolution = options.resolutionOverride || determineAdaptiveResolution(durationMs);
  let bucketSizeMs = RESOLUTION_MS_MAP[resolution] || RESOLUTION_MS_MAP['1h'];

  // Safety guard: if total buckets exceeds 1000, dynamically upgrade resolution to prevent memory exhaustion / UI freeze
  const RESOLUTION_ORDER: BucketResolution[] = ['1m', '15m', '1h', '6h', '1d', '1w', '1mo'];
  let resIdx = RESOLUTION_ORDER.indexOf(resolution);

  let startMsAligned = Math.floor(minMs / bucketSizeMs) * bucketSizeMs;
  let totalBuckets = Math.max(1, Math.ceil((maxMs - startMsAligned + 1) / bucketSizeMs));

  while (totalBuckets > 1000 && resIdx < RESOLUTION_ORDER.length - 1) {
    resIdx++;
    resolution = RESOLUTION_ORDER[resIdx];
    bucketSizeMs = RESOLUTION_MS_MAP[resolution] || RESOLUTION_MS_MAP['1d'];
    startMsAligned = Math.floor(minMs / bucketSizeMs) * bucketSizeMs;
    totalBuckets = Math.max(1, Math.ceil((maxMs - startMsAligned + 1) / bucketSizeMs));
  }

  // Initialize buckets array
  const buckets: DensityBucket[] = Array.from({ length: totalBuckets }, (_, i) => {
    const bStart = startMsAligned + i * bucketSizeMs;
    const bEnd = bStart + bucketSizeMs;
    const isoStart = new Date(bStart).toISOString();
    const isoEnd = new Date(bEnd).toISOString();

    return {
      bucketId: `bucket-${i}`,
      startTimeMs: bStart,
      endTimeMs: bEnd,
      isoStart,
      isoEnd,
      label: formatBucketLabel(bStart, bEnd, resolution),
      totalCount: 0,
      artifactCounts: {},
      findings: [],
      mitreTechniques: [],
      densityRatio: 0,
    };
  });

  // Populate buckets with findings
  datedFindingsWithTs.forEach(({ finding, tsMs }) => {
    const rawBucketIdx = Math.floor((tsMs - startMsAligned) / bucketSizeMs);
    const bucketIdx = Math.min(Math.max(0, rawBucketIdx), totalBuckets - 1);
    const bucket = buckets[bucketIdx];

    bucket.findings.push(finding);
    bucket.totalCount++;

    const artType = (finding.artifactType || 'UNKNOWN').toUpperCase();
    bucket.artifactCounts[artType] = (bucket.artifactCounts[artType] || 0) + 1;

    // Collect attached MITRE techniques for this finding if available
    const findingId = getFindingId(finding);
    const meta = analystMetadata[findingId];
    if (meta && meta.mitreTechniques && meta.mitreTechniques.length > 0) {
      meta.mitreTechniques.forEach((techId) => {
        if (!bucket.mitreTechniques.includes(techId)) {
          bucket.mitreTechniques.push(techId);
        }
      });
    }
  });

  // Calculate max bucket count and relative density ratios
  const maxBucketCount = Math.max(...buckets.map(b => b.totalCount), 0);
  buckets.forEach((bucket) => {
    bucket.densityRatio = maxBucketCount > 0 ? bucket.totalCount / maxBucketCount : 0;
  });

  return {
    buckets,
    resolution,
    bucketSizeMs,
    timeRange: { minMs, maxMs, durationMs },
    totalDatedFindings: datedFindingsWithTs.length,
    totalUndatedFindings: undatedFindings.length,
    undatedFindings,
    maxBucketCount,
    artifactCounts,
    overallArtifactCounts,
    activeArtifactTypes: Object.keys(overallArtifactCounts),
  };
}
