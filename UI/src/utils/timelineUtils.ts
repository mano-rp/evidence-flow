import type { Finding } from '../services/mitreRecommendationEngine';
import { getFindingId } from './findingUtils';

export interface TimelineEvent {
  eventId: string;
  timestampMs: number;
  isoString: string;
  formattedDate: string;
  formattedTime: string;
  artifactType: string;
  field: string;
  value: any;
  offset: number;
  length: number;
  significance: string;
  confidence: string;
  fileHash?: string;
  fileName?: string;
  rawFinding: Finding;
}

export interface TimelineDerivationResult {
  datedEvents: TimelineEvent[];
  undatedFindings: Finding[];
  timeRange: {
    minMs: number | null;
    maxMs: number | null;
    durationMs: number | null;
  };
  artifactCounts: Record<string, number>;
  totalFindings: number;
}

const timestampCache = new Map<string | number, number | null>();

/**
 * Safely parses any finding timestamp into epoch milliseconds or returns null if invalid/unset.
 */
export function parseFindingTimestamp(ts: number | string | null | undefined): number | null {
  if (ts === null || ts === undefined || ts === '' || ts === 'null/unset') {
    return null;
  }

  if (typeof ts === 'number') {
    return isNaN(ts) || ts <= 0 ? null : ts;
  }

  if (typeof ts === 'string') {
    if (timestampCache.has(ts)) {
      return timestampCache.get(ts)!;
    }

    let result: number | null = null;
    if (!isNaN(Number(ts)) && Number(ts) > 0) {
      result = Number(ts);
    } else {
      const parsed = Date.parse(ts);
      result = isNaN(parsed) || parsed <= 0 ? null : parsed;
    }

    if (timestampCache.size > 5000) {
      timestampCache.clear();
    }
    timestampCache.set(ts, result);
    return result;
  }

  return null;
}

/**
 * Derives a structured, sorted timeline representation from raw findings without mutating original objects.
 */
export function deriveTimelineData(findings: Finding[]): TimelineDerivationResult {
  if (!findings || findings.length === 0) {
    return {
      datedEvents: [],
      undatedFindings: [],
      timeRange: { minMs: null, maxMs: null, durationMs: null },
      artifactCounts: {},
      totalFindings: 0,
    };
  }

  const datedEvents: TimelineEvent[] = [];
  const undatedFindings: Finding[] = [];
  const artifactCounts: Record<string, number> = {};

  findings.forEach((finding) => {
    const artType = (finding.artifactType || 'UNKNOWN').toUpperCase();
    artifactCounts[artType] = (artifactCounts[artType] || 0) + 1;

    const tsMs = parseFindingTimestamp(finding.timestamp);
    if (tsMs !== null) {
      const d = new Date(tsMs);
      const iso = d.toISOString();
      const eventId = getFindingId(finding);

      datedEvents.push({
        eventId,
        timestampMs: tsMs,
        isoString: iso,
        formattedDate: iso.slice(0, 10), // YYYY-MM-DD
        formattedTime: iso.slice(11, 23), // HH:mm:ss.sss
        artifactType: artType,
        field: finding.field,
        value: finding.value,
        offset: finding.offset,
        length: finding.length,
        significance: finding.significance || '',
        confidence: finding.confidence || 'HIGH',
        fileHash: finding.fileHash,
        fileName: finding.fileName,
        rawFinding: finding,
      });
    } else {
      undatedFindings.push(finding);
    }
  });

  // Deterministic chronological sorting (earliest to latest)
  datedEvents.sort((a, b) => {
    if (a.timestampMs !== b.timestampMs) {
      return a.timestampMs - b.timestampMs;
    }
    if (a.artifactType !== b.artifactType) {
      return a.artifactType.localeCompare(b.artifactType);
    }
    if (a.field !== b.field) {
      return a.field.localeCompare(b.field);
    }
    return a.offset - b.offset;
  });

  const minMs = datedEvents.length > 0 ? datedEvents[0].timestampMs : null;
  const maxMs = datedEvents.length > 0 ? datedEvents[datedEvents.length - 1].timestampMs : null;
  const durationMs = minMs !== null && maxMs !== null ? maxMs - minMs : null;

  return {
    datedEvents,
    undatedFindings,
    timeRange: { minMs, maxMs, durationMs },
    artifactCounts,
    totalFindings: findings.length,
  };
}
