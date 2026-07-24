import type {
  WorkspaceAnalysisResult,
  ParserResultInput,
} from './analysisService';
import type {
  ReportConfig,
  ReportType,
  ReportSectionId,
  CaseMetadata,
} from './reportService';
import type { Finding } from './mitreRecommendationEngine';
import type { AnalystFindingMetadata } from '../hooks/useAnalystMetadata';
import { getTechniqueById } from './mitreService';
import { getFindingId } from '../utils/findingUtils';

export type AttributionType =
  | 'PARSER_FACT'
  | 'ANALYST_INTERPRETATION'
  | 'ATTACK_REFERENCE'
  | 'RECOMMENDATION'
  | 'GENERATED_SUMMARY';

export interface ProvenanceRef {
  fileHash?: string;
  fileName: string;
  artifactType: string;
  field: string;
  offset?: number;
  length?: number;
  timestamp?: number | string | null;
}

export type ReportBlock =
  | { type: 'HEADING'; level: 1 | 2 | 3 | 4; text: string }
  | { type: 'PARAGRAPH'; text: string; attribution: AttributionType }
  | { type: 'CALLOUT'; title: string; text: string; variant: 'info' | 'warning' | 'success' | 'note' }
  | { type: 'METRICS_GRID'; metrics: Array<{ label: string; value: string | number; note?: string }> }
  | { type: 'EVIDENCE_TABLE'; headers: string[]; rows: Array<Array<string | number>>; caption?: string }
  | {
      type: 'FINDING_RECORD';
      findingId: string;
      fileName: string;
      artifactType: string;
      field: string;
      value: any;
      timestamp: string | null;
      offset?: number;
      confidence: string;
      significance?: string;
      analystNote?: string;
      mitreTechniques?: string[];
      provenance: ProvenanceRef;
    }
  | {
      type: 'TECHNIQUE_RECORD';
      techniqueId: string;
      name: string;
      tactics: string[];
      findingCount: number;
      associationType: 'MANUAL' | 'ACCEPTED_RECOMMENDATION' | 'PENDING_RECOMMENDATION';
      supportingFindings: Array<{ fileName: string; field: string; value: any }>;
    }
  | {
      type: 'CORRELATION_RECORD';
      id: string;
      relType: string;
      title: string;
      description: string;
      confidence: string;
      participatingFiles: string[];
      evidenceDetails: Array<{ fileName: string; field: string; value: any; timestamp: any }>;
    }
  | { type: 'DIVIDER' };

export interface ReportSectionDocument {
  id: ReportSectionId;
  title: string;
  summaryText: string;
  blocks: ReportBlock[];
}

export interface ReportSourceFileRef {
  fileName: string;
  fileHash: string;
  artifactType: string;
  status: string;
  fileSize: number;
  findingsCount: number;
}

export interface ReportProvenanceMetadata {
  toolName: string;
  mitreDatabaseVersion: string;
  configId: string;
  scope: 'ALL_WORKSPACE' | 'SELECTED_FILES_ONLY';
  sourceFiles: ReportSourceFileRef[];
  totalDatedFindings: number;
  totalUndatedFindings: number;
  totalByteSize: number;
}

export interface ReportDocument {
  id: string;
  reportType: ReportType;
  title: string;
  generatedAtIso: string;
  caseMetadata: CaseMetadata;
  sections: ReportSectionDocument[];
  provenanceMetadata: ReportProvenanceMetadata;
  summary: {
    totalSectionsIncluded: number;
    totalFindingsReferenced: number;
    totalFilesReferenced: number;
    totalTechniquesReferenced: number;
  };
}

/**
 * Pure, deterministic report generator engine.
 * Converts workspace evidence + derived analysis + ReportConfig into a structured ReportDocument.
 */
export function generateReportDocument(
  analysis: WorkspaceAnalysisResult,
  config: ReportConfig,
  artifacts: ParserResultInput[] = [],
  analystMetadata: Record<string, AnalystFindingMetadata> = {}
): ReportDocument {
  const sections: ReportSectionDocument[] = [];
  let totalFindingsReferenced = 0;
  let totalFilesReferenced = analysis.inventory.totalFiles;
  let totalTechniquesReferenced = analysis.mitre.uniqueTechniquesCount;

  // Filter findings based on config options (confidence, high signal, scope)
  const allFindingsWithContext: Array<{ finding: Finding; fileName: string; fileHash: string; findingId: string }> = [];
  artifacts.forEach((art) => {
    if (!Array.isArray(art.findings)) return;
    art.findings.forEach((f) => {
      const enrichedFinding = {
        ...f,
        fileHash: f.fileHash || art.fileHash,
        fileName: f.fileName || art.fileName,
      };
      const fId = getFindingId(enrichedFinding);
      const isHighConf = f.confidence === 'HIGH';
      if (config.options.minConfidence === 'HIGH_ONLY' && !isHighConf) return;

      allFindingsWithContext.push({
        finding: enrichedFinding,
        fileName: art.fileName || 'Unknown File',
        fileHash: art.fileHash || 'no-hash',
        findingId: fId,
      });
    });
  });

  totalFindingsReferenced = allFindingsWithContext.length;

  // Generate each enabled section deterministically
  if (config.sections.EXECUTIVE_SUMMARY) {
    sections.push(generateExecutiveSummarySection(analysis, config));
  }

  if (config.sections.EVIDENCE_INVENTORY) {
    sections.push(generateEvidenceInventorySection(analysis));
  }

  if (config.sections.KEY_STATISTICS) {
    sections.push(generateKeyStatisticsSection(analysis));
  }

  if (config.sections.TEMPORAL_COVERAGE) {
    sections.push(generateTemporalCoverageSection(analysis, config));
  }

  if (config.sections.ACTIVITY_CONCENTRATION) {
    sections.push(generateActivityConcentrationSection(analysis));
  }

  if (config.sections.ATTACK_OVERVIEW && config.options.includeMitreTechniques) {
    sections.push(generateAttackOverviewSection(analysis, analystMetadata));
  }

  if (config.sections.DETAILED_FINDINGS) {
    sections.push(generateDetailedFindingsSection(allFindingsWithContext, analystMetadata, config));
  }

  if (config.sections.CROSS_ARTIFACT_CORRELATIONS && config.options.includeCorrelations) {
    sections.push(generateCrossArtifactSection(analysis));
  }

  if (config.sections.ANALYST_NOTES_SUMMARY && config.options.includeAnalystNotes) {
    sections.push(generateAnalystNotesSection(allFindingsWithContext, analystMetadata));
  }

  if (config.sections.UNRESOLVED_RECOMMENDATIONS && config.options.includeRecommendations) {
    sections.push(generateUnresolvedRecommendationsSection(analysis));
  }

  if (config.sections.WORKFLOW_COMPLETENESS) {
    sections.push(generateWorkflowCompletenessSection(analysis));
  }

  const sourceFiles: ReportSourceFileRef[] = artifacts.map((art) => ({
    fileName: art.fileName || 'Unknown File',
    fileHash: art.fileHash || 'no-hash',
    artifactType: art.artifactType || 'UNKNOWN',
    status: art.status || 'PARSED',
    fileSize: art.stats?.fileSize || (art as any).fileSize || 0,
    findingsCount: Array.isArray(art.findings) ? art.findings.length : 0,
  }));

  const provenanceMetadata: ReportProvenanceMetadata = {
    toolName: 'EvidenceFlow Digital Forensic Workbench',
    mitreDatabaseVersion: 'v14.1',
    configId: config.id || `cfg-${config.reportType.toLowerCase()}`,
    scope: config.scope || 'ALL_WORKSPACE',
    sourceFiles,
    totalDatedFindings: analysis.temporal.datedFindingsCount,
    totalUndatedFindings: analysis.temporal.undatedFindingsCount,
    totalByteSize: analysis.inventory.totalByteSize,
  };

  return {
    id: `report-doc-${Date.now()}`,
    reportType: config.reportType,
    title: config.title,
    generatedAtIso: new Date().toISOString(),
    caseMetadata: { ...config.caseMetadata },
    sections,
    provenanceMetadata,
    summary: {
      totalSectionsIncluded: sections.length,
      totalFindingsReferenced,
      totalFilesReferenced,
      totalTechniquesReferenced,
    },
  };
}

// ── 1. EXECUTIVE SUMMARY SECTION ─────────────────────────────────────────────
function generateExecutiveSummarySection(
  analysis: WorkspaceAnalysisResult,
  config: ReportConfig
): ReportSectionDocument {
  const blocks: ReportBlock[] = [];
  const meta = config.caseMetadata;

  blocks.push({
    type: 'PARAGRAPH',
    text: `Forensic briefing for Case "${meta.caseTitle || 'DFIR Investigation'}" (ID: ${meta.caseNumber || 'N/A'}). Investigator: ${meta.investigatorName || 'Lead Analyst'} (${meta.organizationName || 'Incident Response Team'}).`,
    attribution: 'GENERATED_SUMMARY',
  });

  if (meta.investigationNotes && meta.investigationNotes.trim().length > 0) {
    blocks.push({
      type: 'CALLOUT',
      title: 'Scope & Investigation Parameters',
      text: meta.investigationNotes,
      variant: 'note',
    });
  }

  blocks.push({
    type: 'METRICS_GRID',
    metrics: [
      { label: 'Ingested Evidence Files', value: analysis.inventory.totalFiles, note: `${analysis.inventory.parsedFilesCount} parsed` },
      { label: 'Forensic Findings', value: analysis.findings.totalFindings, note: `${analysis.findings.confidenceDistribution.HIGH} high-confidence` },
      { label: 'Temporal Precision', value: `${Math.round(analysis.temporal.datedRatio * 100)}%`, note: `${analysis.temporal.datedFindingsCount} dated / ${analysis.temporal.undatedFindingsCount} undated` },
      { label: 'Mapped ATT&CK Techniques', value: analysis.mitre.uniqueTechniquesCount, note: `${analysis.mitre.recommendationAcceptedCount} accepted` },
    ],
  });

  if (analysis.highSignalQueue.length > 0) {
    const topItem = analysis.highSignalQueue[0];
    blocks.push({
      type: 'CALLOUT',
      title: 'High-Signal Priority Finding',
      text: `Critical finding "${topItem.finding.field}" in ${topItem.finding.fileName} (Value: "${String(topItem.finding.value)}") flagged for: ${topItem.reasons.join(', ')}.`,
      variant: 'warning',
    });
  } else if (analysis.inventory.totalFiles === 0) {
    blocks.push({
      type: 'CALLOUT',
      title: 'Empty Workspace Scope',
      text: 'No evidence files have been ingested into the workspace.',
      variant: 'info',
    });
  }

  // Key Conclusions & Recommended Next Steps Block
  const nextSteps: string[] = [];
  if (analysis.recommendations.unresolvedRecommendationsCount > 0) {
    nextSteps.push(`${analysis.recommendations.unresolvedRecommendationsCount} pending ATT&CK recommendations require analyst validation.`);
  }
  if (analysis.temporal.undatedFindingsCount > 0) {
    nextSteps.push(`${analysis.temporal.undatedFindingsCount} undated evidence items require cross-correlation to establish exact execution timestamps.`);
  }
  if (analysis.crossArtifact.relationships.length > 0) {
    nextSteps.push(`${analysis.crossArtifact.relationships.length} deterministic cross-artifact correlations verified across ingested files.`);
  }
  if (nextSteps.length === 0) {
    nextSteps.push('Review detailed findings and export full forensic package.');
  }

  blocks.push({
    type: 'CALLOUT',
    title: 'Analyst Assessment & Recommended Next Steps',
    text: nextSteps.join(' '),
    variant: 'success',
  });

  return {
    id: 'EXECUTIVE_SUMMARY',
    title: 'Executive Forensic Summary',
    summaryText: 'Overview of case parameters, ingested evidence composition, and critical priority findings.',
    blocks,
  };
}

// ── 2. EVIDENCE INVENTORY SECTION ───────────────────────────────────────────
function generateEvidenceInventorySection(analysis: WorkspaceAnalysisResult): ReportSectionDocument {
  const blocks: ReportBlock[] = [];

  blocks.push({
    type: 'PARAGRAPH',
    text: `The workspace contains ${analysis.inventory.totalFiles} ingested file(s) comprising a total aggregate byte volume of ${analysis.inventory.totalByteSize} bytes. Total parse duration across all artifacts was ${analysis.inventory.totalParseDurationMs} ms.`,
    attribution: 'PARSER_FACT',
  });

  if (analysis.inventory.fileSummaries.length > 0) {
    const headers = ['File Name', 'Artifact Type', 'Status', 'File Size (Bytes)', 'Parse Time', 'Findings', 'Detection Method'];
    const rows = analysis.inventory.fileSummaries.map((f) => [
      f.fileName,
      f.artifactType,
      f.status,
      f.fileSize,
      `${f.durationMs} ms`,
      f.findingsCount,
      f.detectionMethod,
    ]);

    blocks.push({
      type: 'EVIDENCE_TABLE',
      headers,
      rows,
      caption: 'Parsed Evidence File Provenance & Health Summary Table',
    });
  } else {
    blocks.push({
      type: 'CALLOUT',
      title: 'No Files Ingested',
      text: 'No evidence files exist in the current workspace inventory.',
      variant: 'info',
    });
  }

  return {
    id: 'EVIDENCE_INVENTORY',
    title: 'Evidence Inventory & Parser Health',
    summaryText: 'Provenance list of all ingested evidence files, parse status ratings, and file metadata.',
    blocks,
  };
}

// ── 3. KEY STATISTICS SECTION ────────────────────────────────────────────────
function generateKeyStatisticsSection(analysis: WorkspaceAnalysisResult): ReportSectionDocument {
  const blocks: ReportBlock[] = [];

  blocks.push({
    type: 'METRICS_GRID',
    metrics: [
      { label: 'Total Findings', value: analysis.findings.totalFindings },
      { label: 'High Significance', value: analysis.findings.highSignificanceCount },
      { label: 'High Confidence Findings', value: analysis.findings.confidenceDistribution.HIGH },
      { label: 'Low Confidence Findings', value: analysis.findings.confidenceDistribution.LOW },
    ],
  });

  if (analysis.findings.topFields.length > 0) {
    const headers = ['Forensic Field Name', 'Occurrence Count'];
    const rows = analysis.findings.topFields.slice(0, 8).map((tf) => [tf.field, tf.count]);

    blocks.push({
      type: 'EVIDENCE_TABLE',
      headers,
      rows,
      caption: 'Top Forensic Evidence Fields Across Workspace',
    });
  }

  return {
    id: 'KEY_STATISTICS',
    title: 'Key Workspace Statistics',
    summaryText: 'Quantitative breakdown of finding significance, confidence distributions, and top fields.',
    blocks,
  };
}

// ── 4. TEMPORAL COVERAGE SECTION ─────────────────────────────────────────────
function generateTemporalCoverageSection(
  analysis: WorkspaceAnalysisResult,
  config: ReportConfig
): ReportSectionDocument {
  const blocks: ReportBlock[] = [];
  const t = analysis.temporal;

  if (t.minTimestampMs !== null && t.maxTimestampMs !== null) {
    blocks.push({
      type: 'PARAGRAPH',
      text: `Dated forensic evidence spans from ${t.formattedMinDate} to ${t.formattedMaxDate}, covering an investigation timespan of ${t.investigationTimespanMs} ms.`,
      attribution: 'PARSER_FACT',
    });

    blocks.push({
      type: 'METRICS_GRID',
      metrics: [
        { label: 'Earliest Event', value: t.formattedMinDate || 'N/A' },
        { label: 'Latest Event', value: t.formattedMaxDate || 'N/A' },
        { label: 'Dated Event Count', value: t.datedFindingsCount },
        { label: 'Undated Finding Count', value: t.undatedFindingsCount },
      ],
    });
  } else {
    blocks.push({
      type: 'CALLOUT',
      title: 'Undated Workspace Evidence',
      text: `All ${t.totalFindings} findings in the workspace lack timestamp context. No temporal bounds could be established.`,
      variant: 'info',
    });
  }

  if (config.options.includeUndatedEvidence && t.undatedFindingsCount > 0) {
    blocks.push({
      type: 'PARAGRAPH',
      text: `Note: ${t.undatedFindingsCount} findings do not specify epoch timestamps and are explicitly isolated from timeline calculations.`,
      attribution: 'PARSER_FACT',
    });
  }

  return {
    id: 'TEMPORAL_COVERAGE',
    title: 'Temporal Investigation Scope',
    summaryText: 'Chronological bounds, timespan coverage, dated vs undated evidence distribution.',
    blocks,
  };
}

// ── 5. ACTIVITY CONCENTRATION SECTION ────────────────────────────────────────
function generateActivityConcentrationSection(analysis: WorkspaceAnalysisResult): ReportSectionDocument {
  const blocks: ReportBlock[] = [];
  const d = analysis.temporal.density;

  if (Array.isArray(d.buckets) && d.buckets.length > 0 && d.totalDatedFindings > 0) {
    const peakBucket = d.buckets.find((b) => b.totalCount === d.maxBucketCount);
    const peakIso = peakBucket ? peakBucket.isoStart : 'N/A';

    blocks.push({
      type: 'PARAGRAPH',
      text: `Activity density derivation established ${d.buckets.length} temporal buckets using adaptive resolution (${d.resolution}, step ${d.bucketSizeMs} ms). Peak activity occurred at ${peakIso} with ${d.maxBucketCount} event findings.`,
      attribution: 'GENERATED_SUMMARY',
    });

    const headers = ['Bucket Start (ISO)', 'Resolution', 'Event Finding Count'];
    const rows = d.buckets.slice(0, 10).map((b) => [
      b.isoStart,
      d.resolution,
      b.totalCount,
    ]);

    blocks.push({
      type: 'EVIDENCE_TABLE',
      headers,
      rows,
      caption: 'Peak Activity Concentration Windows Table',
    });
  } else {
    blocks.push({
      type: 'CALLOUT',
      title: 'Insufficient Activity Density Data',
      text: 'No timestamped findings exist in the current workspace to establish activity density curves.',
      variant: 'info',
    });
  }

  return {
    id: 'ACTIVITY_CONCENTRATION',
    title: 'Activity Concentration & Peak Windows',
    summaryText: 'Temporal activity density clusters and peak event concentration windows.',
    blocks,
  };
}

// ── 6. ATT&CK OVERVIEW SECTION ───────────────────────────────────────────────
function generateAttackOverviewSection(
  analysis: WorkspaceAnalysisResult,
  _analystMetadata: Record<string, AnalystFindingMetadata>
): ReportSectionDocument {
  const blocks: ReportBlock[] = [];
  const m = analysis.mitre;

  blocks.push({
    type: 'PARAGRAPH',
    text: `A total of ${m.uniqueTechniquesCount} unique MITRE ATT&CK technique(s) were mapped across workspace evidence. ${m.recommendationAcceptedCount} technique(s) were accepted from deterministic recommendations, while ${m.manuallyAttachedCount} were manually associated.`,
    attribution: 'ATTACK_REFERENCE',
  });

  if (Array.isArray(m.uniqueTechniques) && m.uniqueTechniques.length > 0) {
    m.uniqueTechniques.forEach((techSummary) => {
      const techRef = getTechniqueById(techSummary.techniqueId);
      const name = techRef ? techRef.name : techSummary.fullName;
      const tactics = techRef ? techRef.tactics : techSummary.tacticNames;

      blocks.push({
        type: 'TECHNIQUE_RECORD',
        techniqueId: techSummary.techniqueId,
        name,
        tactics,
        findingCount: techSummary.findingCount,
        associationType: techSummary.isAcceptedRecommendation ? 'ACCEPTED_RECOMMENDATION' : 'MANUAL',
        supportingFindings: [],
      });
    });
  } else {
    blocks.push({
      type: 'CALLOUT',
      title: 'No ATT&CK Techniques Mapped',
      text: 'No MITRE ATT&CK techniques have been attached to evidence findings in this workspace.',
      variant: 'info',
    });
  }

  return {
    id: 'ATTACK_OVERVIEW',
    title: 'MITRE ATT&CK Threat Mapping',
    summaryText: 'Observed techniques, tactic coverage, and association provenance.',
    blocks,
  };
}

// ── 7. DETAILED FINDINGS SECTION ─────────────────────────────────────────────
function generateDetailedFindingsSection(
  findingsList: Array<{ finding: Finding; fileName: string; fileHash: string; findingId: string }>,
  analystMetadata: Record<string, AnalystFindingMetadata>,
  config: ReportConfig
): ReportSectionDocument {
  const blocks: ReportBlock[] = [];

  let itemsToInclude = findingsList;
  if (config.options.prioritizeHighSignalOnly) {
    itemsToInclude = itemsToInclude.filter(
      (item) => item.finding.confidence === 'HIGH' || (analystMetadata[item.findingId]?.starred)
    );
  }

  const maxItems = config.reportType === 'INVESTIGATION_SUMMARY' ? 5 : 20;
  const isTruncated = itemsToInclude.length > maxItems;
  const displayItems = itemsToInclude.slice(0, maxItems);

  blocks.push({
    type: 'PARAGRAPH',
    text: `High-signal evidence findings (${displayItems.length} shown${isTruncated ? ` of ${itemsToInclude.length} total` : ''}) detailing byte offsets, field values, confidence ratings, and analyst annotations.`,
    attribution: 'PARSER_FACT',
  });

  if (displayItems.length > 0) {
    displayItems.forEach((item) => {
      const f = item.finding;
      const meta = analystMetadata[item.findingId];
      const timestampStr = f.timestamp ? (typeof f.timestamp === 'number' ? new Date(f.timestamp).toISOString() : String(f.timestamp)) : null;
      const noteStr = meta?.noteText || (meta as any)?.notes || undefined;

      blocks.push({
        type: 'FINDING_RECORD',
        findingId: item.findingId,
        fileName: item.fileName,
        artifactType: f.artifactType,
        field: f.field,
        value: f.value,
        timestamp: timestampStr,
        offset: f.offset,
        confidence: f.confidence,
        significance: f.significance,
        analystNote: noteStr,
        mitreTechniques: meta?.mitreTechniques || [],
        provenance: {
          fileHash: item.fileHash,
          fileName: item.fileName,
          artifactType: f.artifactType,
          field: f.field,
          offset: f.offset,
          length: f.length,
          timestamp: f.timestamp,
        },
      });
    });

    if (isTruncated) {
      blocks.push({
        type: 'CALLOUT',
        title: 'Exhaustive Findings Truncated for Conciseness',
        text: `Displaying top ${maxItems} high-signal findings out of ${itemsToInclude.length} total. Export JSON or view Workbench to inspect all raw findings.`,
        variant: 'info',
      });
    }
  } else {
    blocks.push({
      type: 'CALLOUT',
      title: 'No Matching Detailed Findings',
      text: 'No findings matched the current report filter criteria.',
      variant: 'info',
    });
  }

  return {
    id: 'DETAILED_FINDINGS',
    title: 'Detailed Forensic Evidence Findings',
    summaryText: 'Itemized list of forensic findings with exact field, value, offset, and provenance metadata.',
    blocks,
  };
}

// ── 8. CROSS-ARTIFACT CORRELATIONS SECTION ──────────────────────────────────
function generateCrossArtifactSection(analysis: WorkspaceAnalysisResult): ReportSectionDocument {
  const blocks: ReportBlock[] = [];
  const c = analysis.crossArtifact;

  blocks.push({
    type: 'PARAGRAPH',
    text: `Identified ${c.relationships.length} deterministic cross-artifact correlation(s) connecting ${c.correlatedArtifactsCount} distinct evidence file(s).`,
    attribution: 'GENERATED_SUMMARY',
  });

  if (c.relationships.length > 0) {
    c.relationships.forEach((rel) => {
      blocks.push({
        type: 'CORRELATION_RECORD',
        id: rel.id,
        relType: rel.type,
        title: rel.title,
        description: rel.description,
        confidence: rel.confidence,
        participatingFiles: rel.participatingFiles,
        evidenceDetails: rel.evidenceDetails,
      });
    });
  } else {
    blocks.push({
      type: 'CALLOUT',
      title: 'No Cross-Artifact Correlations',
      text: 'No deterministic correlations (executable matches, machine IDs, volume serials) were detected across ingested artifacts.',
      variant: 'info',
    });
  }

  return {
    id: 'CROSS_ARTIFACT_CORRELATIONS',
    title: 'Deterministic Cross-Artifact Context',
    summaryText: 'Cross-file relationships derived from matching targets, machine hostnames, and volume serials.',
    blocks,
  };
}

// ── 9. ANALYST NOTES SUMMARY SECTION ────────────────────────────────────────
function generateAnalystNotesSection(
  findingsList: Array<{ finding: Finding; fileName: string; fileHash: string; findingId: string }>,
  analystMetadata: Record<string, AnalystFindingMetadata>
): ReportSectionDocument {
  const blocks: ReportBlock[] = [];

  const annotatedItems = findingsList.filter((item) => {
    const meta = analystMetadata[item.findingId];
    const text = meta?.noteText || (meta as any)?.notes;
    return meta && (Boolean(text && text.trim().length > 0) || meta.starred);
  });

  blocks.push({
    type: 'PARAGRAPH',
    text: `Summary of ${annotatedItems.length} finding(s) with analyst notes, observations, or key-starred tags.`,
    attribution: 'ANALYST_INTERPRETATION',
  });

  if (annotatedItems.length > 0) {
    const headers = ['Artifact / File', 'Field', 'Starred', 'Analyst Observation Note'];
    const rows = annotatedItems.map((item) => {
      const meta = analystMetadata[item.findingId];
      const text = meta?.noteText || (meta as any)?.notes || 'No notes provided';
      return [
        `${item.fileName} (${item.finding.artifactType})`,
        item.finding.field,
        meta?.starred ? '★ STARRED' : 'No',
        text,
      ];
    });

    blocks.push({
      type: 'EVIDENCE_TABLE',
      headers,
      rows,
      caption: 'Analyst Annotations & Key Observations Log',
    });
  } else {
    blocks.push({
      type: 'CALLOUT',
      title: 'No Analyst Annotations',
      text: 'No analyst notes or starred tags have been added to findings in this workspace.',
      variant: 'info',
    });
  }

  return {
    id: 'ANALYST_NOTES_SUMMARY',
    title: 'Analyst Observations & Annotations',
    summaryText: 'Analyst-authored notes, hypothesis observations, and starred finding queue.',
    blocks,
  };
}

// ── 10. UNRESOLVED RECOMMENDATIONS SECTION ──────────────────────────────────
function generateUnresolvedRecommendationsSection(analysis: WorkspaceAnalysisResult): ReportSectionDocument {
  const blocks: ReportBlock[] = [];
  const recs = analysis.recommendations;

  blocks.push({
    type: 'PARAGRAPH',
    text: `Deterministic rule evaluation identified ${recs.unresolvedRecommendationsCount} pending ATT&CK candidate recommendation(s) across workspace evidence awaiting analyst review.`,
    attribution: 'RECOMMENDATION',
  });

  if (recs.pendingRecommendations.length > 0) {
    recs.pendingRecommendations.forEach((item) => {
      const techRef = getTechniqueById(item.techniqueId);
      const name = techRef ? techRef.name : item.techniqueId;
      const tactics = techRef ? techRef.tactics : [];
      const suppFinding = (item as any).finding;

      blocks.push({
        type: 'TECHNIQUE_RECORD',
        techniqueId: item.techniqueId,
        name,
        tactics,
        findingCount: 1,
        associationType: 'PENDING_RECOMMENDATION',
        supportingFindings: [
          { fileName: suppFinding?.fileName || 'Evidence File', field: suppFinding?.field || item.findingId, value: item.reason },
        ],
      });
    });
  } else {
    blocks.push({
      type: 'CALLOUT',
      title: 'No Pending ATT&CK Recommendations',
      text: 'All candidate technique recommendations have been reviewed or resolved.',
      variant: 'info',
    });
  }

  return {
    id: 'UNRESOLVED_RECOMMENDATIONS',
    title: 'Pending ATT&CK Technique Recommendations',
    summaryText: 'Candidate technique recommendations derived from deterministic rule evaluation.',
    blocks,
  };
}

// ── 11. WORKFLOW COMPLETENESS SECTION ───────────────────────────────────────
function generateWorkflowCompletenessSection(analysis: WorkspaceAnalysisResult): ReportSectionDocument {
  const blocks: ReportBlock[] = [];
  const c = analysis.completeness;

  blocks.push({
    type: 'PARAGRAPH',
    text: 'Workflow completeness indicators capture key analyst progress metrics across notes, ATT&CK mapping, and timestamp coverage.',
    attribution: 'GENERATED_SUMMARY',
  });

  blocks.push({
    type: 'METRICS_GRID',
    metrics: [
      { label: 'Analyst Annotation Coverage', value: `${c.annotationPercentage}%`, note: `${analysis.analyst.annotatedFindingsCount} annotated / ${c.pendingReviewCount} pending` },
      { label: 'ATT&CK Association Coverage', value: `${c.attckCoveragePercentage}%`, note: `${analysis.mitre.uniqueTechniquesCount} mapped / ${c.unresolvedRecommendationsCount} recs` },
      { label: 'Temporal Precision Coverage', value: `${c.temporalCoveragePercentage}%`, note: `${analysis.temporal.datedFindingsCount} dated / ${analysis.temporal.undatedFindingsCount} undated` },
      { label: 'Starred Key Findings', value: c.starredFindingsCount },
    ],
  });

  return {
    id: 'WORKFLOW_COMPLETENESS',
    title: 'Analyst Investigation Coverage Indicators',
    summaryText: 'Analyst workflow progress metrics for annotations, ATT&CK mapping, and temporal coverage.',
    blocks,
  };
}
