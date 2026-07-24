import type { AnalystFindingMetadata } from '../hooks/useAnalystMetadata';
import type { Finding, ActiveRecommendation } from './mitreRecommendationEngine';
import { getRecommendationsForFinding } from './mitreRecommendationEngine';
import { getTechniqueById } from './mitreService';
import { parseFindingTimestamp } from '../utils/timelineUtils';
import { deriveActivityDensity, type ActivityDensityDerivationResult } from '../utils/densityUtils';
import { getFindingId } from '../utils/findingUtils';

export interface FileAnalysisSummary {
  fileHash: string;
  fileName: string;
  artifactType: string;
  status: string;
  fileSize: number;
  durationMs: number;
  findingsCount: number;
  errorsCount: number;
  detectionMethod: string;
}

export interface InventoryAnalysis {
  totalFiles: number;
  parsedFilesCount: number;
  failedFilesCount: number;
  totalByteSize: number;
  totalParseDurationMs: number;
  artifactTypeCounts: Record<string, number>;
  fileSummaries: FileAnalysisSummary[];
}

export interface FindingsAnalysis {
  totalFindings: number;
  findingsByArtifactType: Record<string, number>;
  significanceDistribution: Record<string, number>;
  confidenceDistribution: Record<'HIGH' | 'LOW' | 'UNKNOWN', number>;
  topFields: Array<{ field: string; count: number }>;
  highSignificanceCount: number;
}

export interface TemporalAnalysis {
  totalFindings: number;
  datedFindingsCount: number;
  undatedFindingsCount: number;
  datedRatio: number; // 0.0 - 1.0
  minTimestampMs: number | null;
  maxTimestampMs: number | null;
  investigationTimespanMs: number | null;
  formattedMinDate: string | null;
  formattedMaxDate: string | null;
  density: ActivityDensityDerivationResult;
}

export interface UniqueTechniqueSummary {
  techniqueId: string;
  name: string;
  fullName: string;
  tacticNames: string[];
  findingCount: number;
  isAcceptedRecommendation: boolean;
  manuallyAttachedCount: number;
  recommendationAcceptedCount: number;
}

export interface MitreAnalysis {
  totalAttachedTechniques: number;
  uniqueTechniquesCount: number;
  uniqueTechniques: UniqueTechniqueSummary[];
  tacticDistribution: Record<string, number>;
  manuallyAttachedCount: number;
  recommendationAcceptedCount: number;
}

export interface AnalystAnalysis {
  annotatedFindingsCount: number;
  starredFindingsCount: number;
  unannotatedFindingsCount: number;
  annotationRatio: number; // 0.0 - 1.0
  annotatedFindings: Array<{
    findingId: string;
    noteText: string;
    starred: boolean;
    mitreTechniques: string[];
    field: string;
    artifactType: string;
    fileName?: string;
  }>;
}

export interface RecommendationAnalysis {
  unresolvedRecommendationsCount: number;
  uniqueUnresolvedTechniquesCount: number;
  pendingRecommendations: ActiveRecommendation[];
  recommendationsByRule: Record<string, number>;
}

export interface PrioritizedFindingItem {
  findingId: string;
  finding: Finding;
  priorityScore: number;
  priorityTier: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'INFORMATIONAL';
  reasons: string[];
  attachedTechniqueIds: string[];
  pendingRecommendations: ActiveRecommendation[];
  hasAnalystNote: boolean;
  isStarred: boolean;
}

export interface CrossArtifactMatch {
  id: string;
  type: 'EXECUTABLE_MATCH' | 'MACHINE_ID_CORRELATION' | 'VOLUME_SERIAL_CORRELATION' | 'TIME_CLUSTER';
  title: string;
  description: string;
  confidence: 'HIGH' | 'MEDIUM';
  participatingFiles: string[];
  evidenceDetails: Array<{
    findingId: string;
    finding: Finding;
    fileName: string;
    field: string;
    value: any;
    timestamp: number | string | null;
  }>;
}

export interface CrossArtifactAnalysis {
  relationships: CrossArtifactMatch[];
  correlatedArtifactsCount: number;
}

export interface WorkflowCompletenessAnalysis {
  annotationPercentage: number;
  attckCoveragePercentage: number;
  temporalCoveragePercentage: number;
  unresolvedRecommendationsCount: number;
  starredFindingsCount: number;
  pendingReviewCount: number;
}

export interface WorkspaceAnalysisResult {
  generatedAtIso: string;
  inventory: InventoryAnalysis;
  findings: FindingsAnalysis;
  temporal: TemporalAnalysis;
  mitre: MitreAnalysis;
  analyst: AnalystAnalysis;
  recommendations: RecommendationAnalysis;
  highSignalQueue: PrioritizedFindingItem[];
  crossArtifact: CrossArtifactAnalysis;
  completeness: WorkflowCompletenessAnalysis;
}

export interface ParserResultInput {
  status?: string;
  fileName?: string;
  fileHash?: string;
  artifactType?: string | null;
  detectionMethod?: string;
  findings?: Finding[];
  errors?: Array<{ field: string | null; reason: string }>;
  stats?: {
    durationMs?: number;
    fileSize?: number;
    fileName?: string;
    detectionMethod?: string;
    artifactType?: string;
    status?: string;
    findingsCount?: number;
    errorsCount?: number;
  };
}

/**
 * Pure, deterministic derivation layer for EvidenceFlow workspace evidence and analyst metadata.
 * Does NOT mutate input data structures.
 */
export function deriveWorkspaceAnalysis(
  artifacts: ParserResultInput[] = [],
  analystMetadata: Record<string, AnalystFindingMetadata> = {}
): WorkspaceAnalysisResult {
  const safeArtifacts = Array.isArray(artifacts) ? artifacts : [];
  const safeMetadata = analystMetadata && typeof analystMetadata === 'object' ? analystMetadata : {};

  // ── 1. Inventory Analysis ──────────────────────────────────────────────────
  let totalByteSize = 0;
  let totalParseDurationMs = 0;
  let parsedFilesCount = 0;
  let failedFilesCount = 0;
  const artifactTypeCounts: Record<string, number> = {};
  const fileSummaries: FileAnalysisSummary[] = [];

  safeArtifacts.forEach((art, index) => {
    const fileName = art.fileName || `file-${index + 1}`;
    const fileHash = art.fileHash || `hash-${index + 1}`;
    const status = (art.status || 'UNKNOWN').toUpperCase();
    const artType = (art.artifactType || art.stats?.artifactType || 'UNKNOWN').toUpperCase();
    const detectionMethod = art.detectionMethod || art.stats?.detectionMethod || 'UNKNOWN';

    const findingsCount = Array.isArray(art.findings) ? art.findings.length : (art.stats?.findingsCount || 0);
    const errorsCount = Array.isArray(art.errors) ? art.errors.length : (art.stats?.errorsCount || 0);
    const fileSize = Number(art.stats?.fileSize || 0);
    const durationMs = Number(art.stats?.durationMs || 0);

    totalByteSize += fileSize;
    totalParseDurationMs += durationMs;

    if (status === 'OK' || status === 'PARTIAL') {
      parsedFilesCount++;
    } else {
      failedFilesCount++;
    }

    artifactTypeCounts[artType] = (artifactTypeCounts[artType] || 0) + 1;

    fileSummaries.push({
      fileHash,
      fileName,
      artifactType: artType,
      status,
      fileSize,
      durationMs,
      findingsCount,
      errorsCount,
      detectionMethod,
    });
  });

  const inventory: InventoryAnalysis = {
    totalFiles: safeArtifacts.length,
    parsedFilesCount,
    failedFilesCount,
    totalByteSize,
    totalParseDurationMs,
    artifactTypeCounts,
    fileSummaries,
  };

  // Collect all findings across files without mutating
  const allFindings: Finding[] = [];
  safeArtifacts.forEach((art) => {
    if (Array.isArray(art.findings)) {
      art.findings.forEach((f) => {
        allFindings.push({
          ...f,
          fileHash: f.fileHash || art.fileHash,
          fileName: f.fileName || art.fileName,
        });
      });
    }
  });

  // ── 2. Findings Analysis ───────────────────────────────────────────────────
  const findingsByArtifactType: Record<string, number> = {};
  const significanceDistribution: Record<string, number> = {};
  const confidenceDistribution: Record<'HIGH' | 'LOW' | 'UNKNOWN', number> = {
    HIGH: 0,
    LOW: 0,
    UNKNOWN: 0,
  };
  const fieldCounts: Record<string, number> = {};
  let highSignificanceCount = 0;

  allFindings.forEach((f) => {
    const artType = (f.artifactType || 'UNKNOWN').toUpperCase();
    findingsByArtifactType[artType] = (findingsByArtifactType[artType] || 0) + 1;

    const conf = (f.confidence || '').toUpperCase();
    if (conf === 'HIGH') confidenceDistribution.HIGH++;
    else if (conf === 'LOW') confidenceDistribution.LOW++;
    else confidenceDistribution.UNKNOWN++;

    const field = f.field || 'UnknownField';
    fieldCounts[field] = (fieldCounts[field] || 0) + 1;

    const sigText = (f.significance || '').trim();
    if (sigText) {
      significanceDistribution[sigText] = (significanceDistribution[sigText] || 0) + 1;
      const lowerSig = sigText.toLowerCase();
      if (
        conf === 'HIGH' ||
        lowerSig.includes('critical') ||
        lowerSig.includes('malicious') ||
        lowerSig.includes('exfiltration') ||
        lowerSig.includes('execution') ||
        lowerSig.includes('timeline') ||
        lowerSig.includes('serial')
      ) {
        highSignificanceCount++;
      }
    }
  });

  const topFields = Object.entries(fieldCounts)
    .map(([field, count]) => ({ field, count }))
    .sort((a, b) => b.count - a.count);

  const findingsSummary: FindingsAnalysis = {
    totalFindings: allFindings.length,
    findingsByArtifactType,
    significanceDistribution,
    confidenceDistribution,
    topFields,
    highSignificanceCount,
  };

  // ── 3. Temporal Analysis ───────────────────────────────────────────────────
  let datedFindingsCount = 0;
  let undatedFindingsCount = 0;
  let minTimestampMs: number | null = null;
  let maxTimestampMs: number | null = null;

  allFindings.forEach((f) => {
    const tsMs = parseFindingTimestamp(f.timestamp);
    if (tsMs !== null) {
      datedFindingsCount++;
      if (minTimestampMs === null || tsMs < minTimestampMs) minTimestampMs = tsMs;
      if (maxTimestampMs === null || tsMs > maxTimestampMs) maxTimestampMs = tsMs;
    } else {
      undatedFindingsCount++;
    }
  });

  const datedRatio = allFindings.length > 0 ? datedFindingsCount / allFindings.length : 0;
  const investigationTimespanMs = minTimestampMs !== null && maxTimestampMs !== null ? maxTimestampMs - minTimestampMs : null;

  const formattedMinDate = minTimestampMs !== null ? new Date(minTimestampMs).toISOString() : null;
  const formattedMaxDate = maxTimestampMs !== null ? new Date(maxTimestampMs).toISOString() : null;

  const density = deriveActivityDensity(allFindings, safeMetadata);

  const temporal: TemporalAnalysis = {
    totalFindings: allFindings.length,
    datedFindingsCount,
    undatedFindingsCount,
    datedRatio,
    minTimestampMs,
    maxTimestampMs,
    investigationTimespanMs,
    formattedMinDate,
    formattedMaxDate,
    density,
  };

  // ── 4. ATT&CK & Recommendations Analysis ──────────────────────────────────
  const uniqueTechniqueMap = new Map<string, UniqueTechniqueSummary>();
  const tacticDistribution: Record<string, number> = {};
  let totalAttachedTechniques = 0;
  let manuallyAttachedCount = 0;
  let recommendationAcceptedCount = 0;

  const pendingRecommendations: ActiveRecommendation[] = [];
  const recommendationsByRule: Record<string, number> = {};

  allFindings.forEach((finding) => {
    const findingId = getFindingId(finding);
    const meta = safeMetadata[findingId] || { noteText: '', mitreTechniques: [] };
    const attachedIds = meta.mitreTechniques || [];

    // Evaluate pending recommendations for this finding
    const recs = getRecommendationsForFinding(finding, findingId, attachedIds);
    recs.forEach((rec) => {
      pendingRecommendations.push(rec);
      recommendationsByRule[rec.ruleId] = (recommendationsByRule[rec.ruleId] || 0) + 1;
    });

    // Evaluate all rules WITHOUT attached exclusion to check if attached techniques were recommendation-matched
    const baseRecs = getRecommendationsForFinding(finding, findingId, []);
    const recMatchedIds = new Set(baseRecs.map((r) => r.techniqueId));

    attachedIds.forEach((techId) => {
      totalAttachedTechniques++;
      const isAccepted = recMatchedIds.has(techId);
      if (isAccepted) {
        recommendationAcceptedCount++;
      } else {
        manuallyAttachedCount++;
      }

      const techObj = getTechniqueById(techId);
      const name = techObj ? techObj.name : techId;
      const fullName = techObj ? techObj.fullName : techId;
      const tacticNames = techObj ? techObj.tacticNames : [];

      tacticNames.forEach((tac) => {
        tacticDistribution[tac] = (tacticDistribution[tac] || 0) + 1;
      });

      const existing = uniqueTechniqueMap.get(techId);
      if (existing) {
        existing.findingCount++;
        if (isAccepted) existing.recommendationAcceptedCount++;
        else existing.manuallyAttachedCount++;
      } else {
        uniqueTechniqueMap.set(techId, {
          techniqueId: techId,
          name,
          fullName,
          tacticNames,
          findingCount: 1,
          isAcceptedRecommendation: isAccepted,
          manuallyAttachedCount: isAccepted ? 0 : 1,
          recommendationAcceptedCount: isAccepted ? 1 : 0,
        });
      }
    });
  });

  const uniqueUnresolvedTechniquesSet = new Set(pendingRecommendations.map((r) => r.techniqueId));

  const mitre: MitreAnalysis = {
    totalAttachedTechniques,
    uniqueTechniquesCount: uniqueTechniqueMap.size,
    uniqueTechniques: Array.from(uniqueTechniqueMap.values()),
    tacticDistribution,
    manuallyAttachedCount,
    recommendationAcceptedCount,
  };

  const recommendations: RecommendationAnalysis = {
    unresolvedRecommendationsCount: pendingRecommendations.length,
    uniqueUnresolvedTechniquesCount: uniqueUnresolvedTechniquesSet.size,
    pendingRecommendations,
    recommendationsByRule,
  };

  // ── 5. Analyst Metadata Analysis ──────────────────────────────────────────
  let annotatedFindingsCount = 0;
  let starredFindingsCount = 0;
  const annotatedFindingsList: AnalystAnalysis['annotatedFindings'] = [];

  allFindings.forEach((finding) => {
    const findingId = getFindingId(finding);
    const meta = safeMetadata[findingId];
    if (meta) {
      const hasNote = Boolean(meta.noteText && meta.noteText.trim().length > 0);
      const isStarred = Boolean(meta.starred);
      if (hasNote) annotatedFindingsCount++;
      if (isStarred) starredFindingsCount++;

      if (hasNote || isStarred) {
        annotatedFindingsList.push({
          findingId,
          noteText: meta.noteText || '',
          starred: isStarred,
          mitreTechniques: meta.mitreTechniques || [],
          field: finding.field,
          artifactType: (finding.artifactType || 'UNKNOWN').toUpperCase(),
          fileName: finding.fileName,
        });
      }
    }
  });

  const unannotatedFindingsCount = Math.max(0, allFindings.length - annotatedFindingsCount);
  const annotationRatio = allFindings.length > 0 ? annotatedFindingsCount / allFindings.length : 0;

  const analyst: AnalystAnalysis = {
    annotatedFindingsCount,
    starredFindingsCount,
    unannotatedFindingsCount,
    annotationRatio,
    annotatedFindings: annotatedFindingsList,
  };

  // ── 6. High-Signal Findings Queue ──────────────────────────────────────────
  const highSignalQueue: PrioritizedFindingItem[] = [];

  allFindings.forEach((finding) => {
    const findingId = getFindingId(finding);
    const meta = safeMetadata[findingId] || { noteText: '', mitreTechniques: [] };
    const attachedIds = meta.mitreTechniques || [];
    const pendingRecs = pendingRecommendations.filter((r) => r.findingId === findingId);
    const hasNote = Boolean(meta.noteText && meta.noteText.trim().length > 0);
    const isStarred = Boolean(meta.starred);

    let priorityScore = 0;
    const reasons: string[] = [];

    if (isStarred) {
      priorityScore += 30;
      reasons.push('Starred by analyst');
    }

    if (attachedIds.length > 0) {
      priorityScore += 25 * attachedIds.length;
      reasons.push(`Attached ATT&CK technique(s): ${attachedIds.join(', ')}`);
    }

    if (pendingRecs.length > 0) {
      priorityScore += 20 * pendingRecs.length;
      reasons.push(`Pending ATT&CK recommendation(s): ${pendingRecs.map((r) => r.techniqueId).join(', ')}`);
    }

    const conf = (finding.confidence || '').toUpperCase();
    if (conf === 'HIGH') {
      priorityScore += 10;
    }

    const valStr = String(finding.value || '').toLowerCase();
    const sigStr = String(finding.significance || '').toLowerCase();
    const fieldUpper = (finding.field || '').toUpperCase();

    if (
      valStr.includes('powershell') ||
      valStr.includes('cmd.exe') ||
      valStr.includes('rundll32') ||
      valStr.includes('mshta') ||
      valStr.includes('certutil') ||
      valStr.includes('wmic') ||
      fieldUpper === 'COMMANDLINEARGUMENTS' ||
      fieldUpper === 'RUNCOUNT' && valStr === '1'
    ) {
      priorityScore += 20;
      reasons.push(`High-signal forensic indicator in ${finding.field}`);
    }

    if (sigStr.includes('exfiltration') || sigStr.includes('lateral') || sigStr.includes('concealment')) {
      priorityScore += 15;
      reasons.push('High-relevance static significance tag');
    }

    if (priorityScore > 0) {
      let priorityTier: PrioritizedFindingItem['priorityTier'] = 'INFORMATIONAL';
      if (priorityScore >= 50) priorityTier = 'CRITICAL';
      else if (priorityScore >= 30) priorityTier = 'HIGH';
      else if (priorityScore >= 15) priorityTier = 'MEDIUM';

      highSignalQueue.push({
        findingId,
        finding,
        priorityScore,
        priorityTier,
        reasons,
        attachedTechniqueIds: attachedIds,
        pendingRecommendations: pendingRecs,
        hasAnalystNote: hasNote,
        isStarred,
      });
    }
  });

  highSignalQueue.sort((a, b) => b.priorityScore - a.priorityScore);

  // ── 7. Cross-Artifact Deterministic Analysis ───────────────────────────────
  const relationships: CrossArtifactMatch[] = [];
  const participatingFilesSet = new Set<string>();

  // A. LNK target / argument matching Prefetch executable or referenced file
  const lnkFiles = safeArtifacts.filter((a) => (a.artifactType || a.stats?.artifactType || '').toUpperCase() === 'LNK');
  const prefetchFiles = safeArtifacts.filter((a) => (a.artifactType || a.stats?.artifactType || '').toUpperCase() === 'PREFETCH');

  lnkFiles.forEach((lnk) => {
    if (!Array.isArray(lnk.findings)) return;
    lnk.findings.forEach((fLnk) => {
      const valLnk = String(fLnk.value || '').toUpperCase();
      prefetchFiles.forEach((pf) => {
        if (!Array.isArray(pf.findings)) return;
        pf.findings.forEach((fPf) => {
          if (fPf.field === 'ExecutableName') {
            const execName = String(fPf.value || '').toUpperCase();
            if (execName && execName.length > 3 && valLnk.includes(execName)) {
              participatingFilesSet.add(lnk.fileName || 'LNK');
              participatingFilesSet.add(pf.fileName || 'PREFETCH');

              relationships.push({
                id: `rel-exec-${lnk.fileHash}-${pf.fileHash}`,
                type: 'EXECUTABLE_MATCH',
                title: `LNK Target Executable Matched in Prefetch (${execName})`,
                description: `Shortcut "${lnk.fileName}" field ${fLnk.field} references executable "${execName}" which was executed according to Prefetch artifact "${pf.fileName}".`,
                confidence: 'HIGH',
                participatingFiles: [lnk.fileName || 'LNK', pf.fileName || 'PREFETCH'],
                evidenceDetails: [
                  { findingId: getFindingId(fLnk), finding: fLnk, fileName: lnk.fileName || 'LNK', field: fLnk.field, value: fLnk.value, timestamp: fLnk.timestamp },
                  { findingId: getFindingId(fPf), finding: fPf, fileName: pf.fileName || 'PREFETCH', field: fPf.field, value: fPf.value, timestamp: fPf.timestamp },
                ],
              });
            }
          }
        });
      });
    });
  });

  // B. Same MachineID across LNK files
  const machineIdMap = new Map<string, Array<{ fileName: string; finding: Finding }>>();
  lnkFiles.forEach((lnk) => {
    if (!Array.isArray(lnk.findings)) return;
    lnk.findings.forEach((f) => {
      if (f.field === 'MachineID' && f.value) {
        const val = String(f.value).trim().toUpperCase();
        if (val) {
          const existing = machineIdMap.get(val) || [];
          existing.push({ fileName: lnk.fileName || 'LNK', finding: f });
          machineIdMap.set(val, existing);
        }
      }
    });
  });

  machineIdMap.forEach((entries, machineId) => {
    if (entries.length > 1) {
      const fileNames = Array.from(new Set(entries.map((e) => e.fileName)));
      fileNames.forEach((fn) => participatingFilesSet.add(fn));

      relationships.push({
        id: `rel-machine-${machineId}`,
        type: 'MACHINE_ID_CORRELATION',
        title: `Host Correlation: Machine ID "${machineId}"`,
        description: `NetBIOS hostname "${machineId}" originates across ${fileNames.length} separate LNK artifacts: ${fileNames.join(', ')}.`,
        confidence: 'HIGH',
        participatingFiles: fileNames,
        evidenceDetails: entries.map((e) => ({
          findingId: getFindingId(e.finding),
          finding: e.finding,
          fileName: e.fileName,
          field: e.finding.field,
          value: e.finding.value,
          timestamp: e.finding.timestamp,
        })),
      });
    }
  });

  // C. Same VolumeSerialNumber across LNK files
  const volSerialMap = new Map<string, Array<{ fileName: string; finding: Finding }>>();
  lnkFiles.forEach((lnk) => {
    if (!Array.isArray(lnk.findings)) return;
    lnk.findings.forEach((f) => {
      if (f.field === 'VolumeSerialNumber' && f.value) {
        const val = String(f.value).trim().toUpperCase();
        if (val && val !== '0X00000000') {
          const existing = volSerialMap.get(val) || [];
          existing.push({ fileName: lnk.fileName || 'LNK', finding: f });
          volSerialMap.set(val, existing);
        }
      }
    });
  });

  volSerialMap.forEach((entries, volSerial) => {
    if (entries.length > 1) {
      const fileNames = Array.from(new Set(entries.map((e) => e.fileName)));
      fileNames.forEach((fn) => participatingFilesSet.add(fn));

      relationships.push({
        id: `rel-volserial-${volSerial}`,
        type: 'VOLUME_SERIAL_CORRELATION',
        title: `Volume Serial Correlation: "${volSerial}"`,
        description: `Target Volume Serial "${volSerial}" connects ${fileNames.length} shortcut artifacts: ${fileNames.join(', ')}.`,
        confidence: 'HIGH',
        participatingFiles: fileNames,
        evidenceDetails: entries.map((e) => ({
          findingId: getFindingId(e.finding),
          finding: e.finding,
          fileName: e.fileName,
          field: e.finding.field,
          value: e.finding.value,
          timestamp: e.finding.timestamp,
        })),
      });
    }
  });

  const crossArtifact: CrossArtifactAnalysis = {
    relationships,
    correlatedArtifactsCount: participatingFilesSet.size,
  };

  // ── 8. Workflow Completeness Analysis ─────────────────────────────────────
  const totalF = allFindings.length;
  const completeness: WorkflowCompletenessAnalysis = {
    annotationPercentage: totalF > 0 ? Math.round((annotatedFindingsCount / totalF) * 100) : 0,
    attckCoveragePercentage: totalF > 0 ? Math.round((mitre.totalAttachedTechniques / totalF) * 100) : 0,
    temporalCoveragePercentage: totalF > 0 ? Math.round((datedFindingsCount / totalF) * 100) : 0,
    unresolvedRecommendationsCount: pendingRecommendations.length,
    starredFindingsCount: starredFindingsCount,
    pendingReviewCount: Math.max(0, totalF - annotatedFindingsCount),
  };

  return {
    generatedAtIso: new Date().toISOString(),
    inventory,
    findings: findingsSummary,
    temporal,
    mitre,
    analyst,
    recommendations,
    highSignalQueue,
    crossArtifact,
    completeness,
  };
}
