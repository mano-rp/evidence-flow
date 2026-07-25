import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  FileText,
  ShieldAlert,
  Clock,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Tag,
  Star,
  ArrowRight,
  Cpu,
  Database,
  Link2,
  FileSearch,
  ChevronDown,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import type { Finding } from '../services/mitreRecommendationEngine';
import type { AnalystFindingMetadata } from '../hooks/useAnalystMetadata';
import {
  deriveWorkspaceAnalysis,
  type ParserResultInput,
  type WorkspaceAnalysisResult,
  type PrioritizedFindingItem,
  type CrossArtifactMatch,
} from '../services/analysisService';
import { TechniqueBadge } from './TechniqueBadge';
import { RecommendationBadge } from './RecommendationBadge';
import { StatMetricItem, SectionHeader, LineDivider, VerticalDivider } from './StatisticsPrimitives';


export interface StatisticsViewProps {
  artifacts: ParserResultInput[];
  analystMetadata?: Record<string, AnalystFindingMetadata>;
  selectedFindingId?: string | null;
  onSelectFinding?: (id: string, finding: Finding) => void;
  onFocusInspector?: (id: string, finding: Finding) => void;
  onOpenMitrePicker?: (findingId: string, finding: Finding) => void;
  onAttachTechnique?: (findingId: string, techId: string) => void;
  onDetachTechnique?: (findingId: string, techId: string) => void;
  onToggleStar?: (findingId: string) => void;
  onSwitchView?: (view: 'raw' | 'timeline' | 'density' | 'stats' | 'steganography') => void;
  onOpenReportConfig?: () => void;
  isActive?: boolean;
}

/**
 * Format bytes into human-readable string (KB, MB, GB).
 */
function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
}

/**
 * Format milliseconds into human-readable duration string.
 */
function formatDuration(ms: number | null): string {
  if (ms === null || ms <= 0) return 'N/A';
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) return `${days}d ${hours % 24}h ${minutes % 60}m`;
  if (hours > 0) return `${hours}h ${minutes % 60}m`;
  if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
  return `${seconds}s (${ms}ms)`;
}

const StatisticsViewInner: React.FC<StatisticsViewProps> = ({
  artifacts = [],
  analystMetadata = {},
  selectedFindingId,
  onSelectFinding,
  onFocusInspector,
  onOpenMitrePicker: _onOpenMitrePicker,
  onAttachTechnique,
  onDetachTechnique,
  onToggleStar: _onToggleStar,
  onSwitchView,
  onOpenReportConfig,
}) => {
  const [isQueueExpanded, setIsQueueExpanded] = useState<boolean>(true);
  const [isCorrelationsExpanded, setIsCorrelationsExpanded] = useState<boolean>(true);

  // Pure, deterministic analysis derivation
  const analysis: WorkspaceAnalysisResult = useMemo(() => {
    return deriveWorkspaceAnalysis(artifacts, analystMetadata);
  }, [artifacts, analystMetadata]);

  const {
    inventory,
    findings,
    temporal,
    mitre,
    analyst,
    recommendations,
    highSignalQueue,
    crossArtifact,
    completeness,
  } = analysis;

  // Empty workspace view
  if (inventory.totalFiles === 0) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-bg-base font-sans select-none overflow-y-auto">
        <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center mb-4 shadow-lg">
          <BarChart3 className="w-8 h-8 text-emerald-400" />
        </div>
        <h2 className="text-xl font-bold font-mono text-text-primary mb-2">
          Forensic Statistics Workspace Empty
        </h2>
        <p className="text-sm text-text-muted max-w-md mb-6 leading-relaxed">
          No forensic evidence files have been loaded in the current workspace. Drag and drop host artifacts (.lnk, .pf, .dat, .evtx) or click below to begin analysis.
        </p>
        <div className="flex items-center space-x-3">
          <button
            onClick={() => onSwitchView?.('raw')}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-xs font-semibold flex items-center space-x-2 transition-colors cursor-pointer shadow-md"
          >
            <FileSearch className="w-4 h-4" />
            <span>Go to Evidence Intake</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 bg-bg-base font-mono select-none overflow-y-auto p-4 sm:p-6 space-y-6 text-text-primary">
      {/* ── TOP HEADER & PRIMARY ACTION BAR ────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-2 border-b border-border-subtle">
        <div className="space-y-1">
          <div className="flex items-center space-x-2.5">
            <Activity className="w-5 h-5 text-emerald-500 shrink-0" />
            <h1 className="text-lg font-bold tracking-widest uppercase text-text-primary">
              FORENSIC ANALYSIS <span className="text-emerald-400">&amp; STATISTICS</span>
            </h1>
            <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-bg-panel border border-border-subtle text-text-muted">
              Deterministic Derivation
            </span>
          </div>
          <p className="text-[11px] text-text-muted tracking-wider uppercase">
            Workspace Scope: <span className="text-text-primary font-bold">{inventory.totalFiles} files</span> •{' '}
            <span className="text-text-primary font-bold">{findings.totalFindings} findings</span> •{' '}
            <span className="text-text-primary font-bold">{formatBytes(inventory.totalByteSize)}</span>
          </p>
        </div>

        {/* Executive Action Buttons */}
        <div className="flex items-center space-x-3 self-end md:self-auto">
          {onOpenReportConfig && (
            <button
              onClick={onOpenReportConfig}
              className="px-3.5 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs transition-colors cursor-pointer"
            >
              Generate Forensic Report
            </button>
          )}
          <button
            onClick={() => onSwitchView?.('raw')}
            className="px-3 py-1.5 rounded bg-bg-panel hover:bg-bg-surface border border-border-subtle text-text-primary text-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
          >
            <span>Raw View</span>
            <ArrowRight className="w-3.5 h-3.5 text-text-muted" />
          </button>
        </div>
      </div>

      {/* ── SECTION 1: EXECUTIVE ANALYSIS TELEMETRY BANNER ───────────────────── */}
      <div className="bg-bg-surface border border-border-subtle rounded-lg p-4 sm:p-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4 md:gap-0 md:divide-x md:divide-border-subtle">
          
          {/* Pillar 1: Evidence Files */}
          <StatMetricItem
            label="Evidence Files"
            value={inventory.totalFiles}
            subLabel={
              <div className="flex flex-col space-y-0.5">
                <span>Parsed: {inventory.parsedFilesCount} {inventory.failedFilesCount > 0 && <strong className="text-amber-400 ml-1">Failed: {inventory.failedFilesCount}</strong>}</span>
                <span>Size: {formatBytes(inventory.totalByteSize)} • {inventory.totalParseDurationMs}ms</span>
              </div>
            }
          />

          {/* Pillar 2: Total Findings */}
          <StatMetricItem
            label="Total Findings"
            value={findings.totalFindings}
            subLabel={
              <div className="flex flex-col space-y-0.5">
                <span>High Conf: <strong className="text-emerald-400">{findings.confidenceDistribution.HIGH}</strong> • Low: {findings.confidenceDistribution.LOW}</span>
                <span>High Significance: <strong className="text-text-primary">{findings.highSignificanceCount}</strong></span>
              </div>
            }
          />

          {/* Pillar 3: Temporal Range */}
          <StatMetricItem
            label="Temporal Range"
            value={formatDuration(temporal.investigationTimespanMs)}
            subLabel={
              <div className="flex flex-col space-y-0.5">
                <span>Dated: {temporal.datedFindingsCount} • Undated: {temporal.undatedFindingsCount}</span>
                <span>Dated Ratio: <strong className="text-text-primary">{Math.round(temporal.datedRatio * 100)}%</strong></span>
              </div>
            }
          />

          {/* Pillar 4: ATT&CK Coverage */}
          <StatMetricItem
            label="ATT&CK Coverage"
            value={mitre.uniqueTechniquesCount}
            subLabel={
              <div className="flex flex-col space-y-0.5">
                <span>Tags: {mitre.totalAttachedTechniques} • Tactics: {Object.keys(mitre.tacticDistribution).length}</span>
                <span>Manual: {mitre.manuallyAttachedCount} • Accepted: {mitre.recommendationAcceptedCount}</span>
              </div>
            }
          />

          {/* Pillar 5: Analyst Notes */}
          <StatMetricItem
            label="Analyst Notes"
            value={analyst.annotatedFindingsCount}
            subLabel={
              <div className="flex flex-col space-y-0.5">
                <span>Starred: {analyst.starredFindingsCount} • Pending Recs: {recommendations.unresolvedRecommendationsCount}</span>
                <span>Coverage Ratio: <strong className="text-text-primary">{Math.round(analyst.annotationRatio * 100)}%</strong></span>
              </div>
            }
          />

        </div>
      </div>


      {/* ── SECTION 2 & 3: EVIDENCE COMPOSITION & TEMPORAL CONCENTRATION ─────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left 2 Cols: Evidence Inventory & Parser Health */}
        <div className="lg:col-span-2 bg-bg-surface border border-border-subtle rounded-xl p-4 flex flex-col space-y-4 shadow-xs">
          <div className="flex items-center justify-between border-b border-border-subtle pb-3">
            <div className="flex items-center space-x-2">
              <Cpu className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-bold font-mono uppercase tracking-wider text-text-primary">
                Evidence Inventory & Parser Health
              </h2>
            </div>
            <span className="text-xs font-mono text-text-muted">
              {inventory.totalFiles} Artifacts Loaded
            </span>
          </div>

          {/* Artifact Type Distribution Bar */}
          <div className="space-y-2">
            <div className="flex justify-between text-xs font-mono text-text-muted">
              <span>Artifact Distribution</span>
              <span>{inventory.totalFiles} File(s)</span>
            </div>
            <div className="h-2.5 w-full bg-bg-panel rounded-full overflow-hidden flex border border-border-subtle">
              {Object.entries(inventory.artifactTypeCounts).map(([artType, count]) => {
                const pct = (count / inventory.totalFiles) * 100;
                let colorClass = 'bg-cyan-500';
                if (artType === 'LNK') colorClass = 'bg-emerald-500';
                else if (artType === 'PREFETCH') colorClass = 'bg-indigo-500';
                else if (artType === 'REGISTRY') colorClass = 'bg-amber-500';
                else if (artType === 'EVTX') colorClass = 'bg-purple-500';

                return (
                  <div
                    key={artType}
                    style={{ width: `${pct}%` }}
                    className={`h-full ${colorClass} transition-all duration-300`}
                    title={`${artType}: ${count} files (${Math.round(pct)}%)`}
                  />
                );
              })}
            </div>
            <div className="flex flex-wrap gap-3 text-xs font-mono text-text-muted pt-1">
              {Object.entries(inventory.artifactTypeCounts).map(([artType, count]) => (
                <div key={artType} className="flex items-center space-x-1.5">
                  <span
                    className={`w-2.5 h-2.5 rounded-full ${
                      artType === 'LNK'
                        ? 'bg-emerald-500'
                        : artType === 'PREFETCH'
                        ? 'bg-indigo-500'
                        : artType === 'REGISTRY'
                        ? 'bg-amber-500'
                        : artType === 'EVTX'
                        ? 'bg-purple-500'
                        : 'bg-cyan-500'
                    }`}
                  />
                  <span>
                    {artType}: <strong className="text-text-primary">{count}</strong>
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* File Inventory Table */}
          <div className="overflow-x-auto min-h-0 border border-border-subtle rounded-lg">
            <table className="w-full text-left text-xs font-mono border-collapse">
              <thead>
                <tr className="bg-bg-panel border-b border-border-subtle text-text-muted">
                  <th className="py-2 px-3 font-semibold">File Name</th>
                  <th className="py-2 px-3 font-semibold">Type</th>
                  <th className="py-2 px-3 font-semibold">Status</th>
                  <th className="py-2 px-3 font-semibold text-right">Size</th>
                  <th className="py-2 px-3 font-semibold text-right">Findings</th>
                  <th className="py-2 px-3 font-semibold">Detection</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle/50">
                {inventory.fileSummaries.map((file, i) => (
                  <tr key={i} className="hover:bg-bg-panel/50 transition-colors">
                    <td className="py-2 px-3 text-text-primary font-semibold truncate max-w-[200px]" title={file.fileName}>
                      {file.fileName}
                    </td>
                    <td className="py-2 px-3">
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-bg-panel text-text-primary border border-border-subtle">
                        {file.artifactType}
                      </span>
                    </td>
                    <td className="py-2 px-3">
                      {file.status === 'OK' ? (
                        <span className="inline-flex items-center space-x-1 text-emerald-400 text-[11px]">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>OK</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center space-x-1 text-amber-400 text-[11px]">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>{file.status}</span>
                        </span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right text-text-muted">{formatBytes(file.fileSize)}</td>
                    <td className="py-2 px-3 text-right font-bold text-cyan-400">{file.findingsCount}</td>
                    <td className="py-2 px-3 text-text-muted text-[10px] truncate max-w-[120px]">{file.detectionMethod}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Right 1 Col: Temporal Overview & Activity Concentration */}
        <div className="bg-bg-surface border border-border-subtle rounded-xl p-4 flex flex-col space-y-4 shadow-xs">
          <div className="flex items-center justify-between border-b border-border-subtle pb-3">
            <div className="flex items-center space-x-2">
              <Clock className="w-4 h-4 text-purple-400" />
              <h2 className="text-sm font-bold font-mono uppercase tracking-wider text-text-primary">
                Temporal Coverage
              </h2>
            </div>
            <button
              onClick={() => onSwitchView?.('timeline')}
              className="text-xs font-mono text-purple-400 hover:underline flex items-center space-x-1 cursor-pointer"
            >
              <span>Timeline View</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>

          <div className="space-y-3">
            <div className="bg-bg-panel p-3 rounded-lg border border-border-subtle space-y-1.5">
              <div className="text-xs font-mono text-text-muted">Earliest Event Recorded:</div>
              <div className="text-xs font-mono font-bold text-text-primary">
                {temporal.formattedMinDate || 'No dated events'}
              </div>
            </div>

            <div className="bg-bg-panel p-3 rounded-lg border border-border-subtle space-y-1.5">
              <div className="text-xs font-mono text-text-muted">Latest Event Recorded:</div>
              <div className="text-xs font-mono font-bold text-text-primary">
                {temporal.formattedMaxDate || 'No dated events'}
              </div>
            </div>

            {/* Density Peak Indicator */}
            {temporal.density.buckets.length > 0 && (
              <div className="bg-bg-panel p-3 rounded-lg border border-border-subtle space-y-2">
                <div className="flex justify-between items-center text-xs font-mono">
                  <span className="text-text-muted">Peak Activity Window:</span>
                  <span className="text-cyan-400 font-bold">{temporal.density.resolution} resolution</span>
                </div>
                <div className="text-xs font-mono text-text-primary font-semibold">
                  {temporal.density.buckets.find((b) => b.totalCount === temporal.density.maxBucketCount)?.label || 'N/A'}
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-text-muted pt-1">
                  <span>Max Bucket Count:</span>
                  <span className="px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 font-bold">
                    {temporal.density.maxBucketCount} findings
                  </span>
                </div>
              </div>
            )}

            {/* Jump buttons */}
            <div className="pt-2 flex gap-2">
              <button
                onClick={() => onSwitchView?.('density')}
                className="flex-1 py-1.5 px-2 rounded bg-bg-panel hover:bg-bg-surface border border-border-subtle text-text-primary text-xs font-mono flex items-center justify-center space-x-1 transition-colors cursor-pointer"
              >
                <Activity className="w-3.5 h-3.5 text-emerald-400" />
                <span>Activity Density</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── SECTION 4: ATT&CK COVERAGE & TACTICS MATRIX ────────────────────────── */}
      <div className="bg-bg-surface border border-border-subtle rounded-xl p-4 flex flex-col space-y-4 shadow-xs">
        <div className="flex items-center justify-between border-b border-border-subtle pb-3">
          <div className="flex items-center space-x-2">
            <Tag className="w-4 h-4 text-indigo-400" />
            <h2 className="text-sm font-bold font-mono uppercase tracking-wider text-text-primary">
              MITRE ATT&CK Technique & Tactic Coverage
            </h2>
          </div>
          <div className="flex items-center space-x-3 text-xs font-mono text-text-muted">
            <span>
              Unique Techniques: <strong className="text-indigo-400 font-bold">{mitre.uniqueTechniquesCount}</strong>
            </span>
            <span>
              Tactics Represented: <strong className="text-text-primary font-bold">{Object.keys(mitre.tacticDistribution).length}</strong>
            </span>
          </div>
        </div>

        {mitre.uniqueTechniques.length === 0 ? (
          <div className="p-6 text-center text-text-muted font-mono text-xs bg-bg-panel rounded-lg border border-border-subtle">
            No ATT&CK techniques have been attached to findings in this workspace yet. Use the Inspector panel or recommendations below to attach technique tags.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {mitre.uniqueTechniques.map((tech) => (
              <div
                key={tech.techniqueId}
                className="p-3 rounded-lg bg-bg-panel border border-border-subtle flex flex-col justify-between space-y-2 hover:border-indigo-500/50 transition-colors"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="font-mono text-xs font-bold text-indigo-400 mr-2">{tech.techniqueId}</span>
                    <span className="text-xs font-semibold text-text-primary">{tech.name}</span>
                  </div>
                  <span className="px-2 py-0.5 text-[10px] font-mono rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/30">
                    {tech.findingCount} finding(s)
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-text-muted pt-1 border-t border-border-subtle/50">
                  <span>Tactics: {tech.tacticNames.join(', ') || 'N/A'}</span>
                  {tech.isAcceptedRecommendation ? (
                    <span className="text-emerald-400 font-semibold flex items-center space-x-1">
                      <Sparkles className="w-3 h-3" />
                      <span>Recommendation Accepted</span>
                    </span>
                  ) : (
                    <span className="text-text-muted">Manually Attached</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ── SECTION 5: ANALYST WORKFLOW COMPLETENESS INDICATORS ──────────────────── */}
      <div className="bg-bg-surface border border-border-subtle rounded-xl p-4 flex flex-col space-y-3 shadow-xs">
        <div className="flex items-center justify-between border-b border-border-subtle pb-2.5">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-bold font-mono uppercase tracking-wider text-text-primary">
              Analyst Investigation Completeness & Coverage Indicators
            </h2>
          </div>
          <span className="text-xs font-mono text-text-muted">
            Workflow Coverage Metrics
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono text-xs">
          {/* Annotation completeness */}
          <div className="bg-bg-panel p-3 rounded-lg border border-border-subtle space-y-1.5">
            <div className="flex justify-between items-center text-text-muted">
              <span>Analyst Annotation Coverage</span>
              <span className="font-bold text-text-primary">{completeness.annotationPercentage}%</span>
            </div>
            <div className="h-1.5 w-full bg-bg-base rounded-full overflow-hidden border border-border-subtle">
              <div className="h-full bg-amber-500 transition-all duration-300" style={{ width: `${completeness.annotationPercentage}%` }} />
            </div>
            <div className="text-[10px] text-text-muted flex justify-between pt-1">
              <span>Annotated: {analyst.annotatedFindingsCount}</span>
              <span>Pending Notes: {completeness.pendingReviewCount}</span>
            </div>
          </div>

          {/* ATT&CK tagging completeness */}
          <div className="bg-bg-panel p-3 rounded-lg border border-border-subtle space-y-1.5">
            <div className="flex justify-between items-center text-text-muted">
              <span>ATT&CK Association Coverage</span>
              <span className="font-bold text-indigo-400">{completeness.attckCoveragePercentage}%</span>
            </div>
            <div className="h-1.5 w-full bg-bg-base rounded-full overflow-hidden border border-border-subtle">
              <div className="h-full bg-indigo-500 transition-all duration-300" style={{ width: `${completeness.attckCoveragePercentage}%` }} />
            </div>
            <div className="text-[10px] text-text-muted flex justify-between pt-1">
              <span>Techniques: {mitre.uniqueTechniquesCount}</span>
              <span>Pending Recs: {completeness.unresolvedRecommendationsCount}</span>
            </div>
          </div>

          {/* Temporal evidence coverage */}
          <div className="bg-bg-panel p-3 rounded-lg border border-border-subtle space-y-1.5">
            <div className="flex justify-between items-center text-text-muted">
              <span>Temporal Precision Coverage</span>
              <span className="font-bold text-purple-400">{completeness.temporalCoveragePercentage}%</span>
            </div>
            <div className="h-1.5 w-full bg-bg-base rounded-full overflow-hidden border border-border-subtle">
              <div className="h-full bg-purple-500 transition-all duration-300" style={{ width: `${completeness.temporalCoveragePercentage}%` }} />
            </div>
            <div className="text-[10px] text-text-muted flex justify-between pt-1">
              <span>Dated: {temporal.datedFindingsCount}</span>
              <span>Undated: {temporal.undatedFindingsCount}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── SECTION 6: PRIORITIZED HIGH-SIGNAL FINDINGS QUEUE ───────────────────── */}
      <div className="bg-bg-surface border border-border-subtle rounded-xl p-4 flex flex-col space-y-4 shadow-xs">
        <div
          onClick={() => setIsQueueExpanded((prev) => !prev)}
          className="flex items-center justify-between border-b border-border-subtle pb-3 cursor-pointer hover:opacity-90 transition-opacity"
        >
          <div className="flex items-center space-x-2">
            {isQueueExpanded ? (
              <ChevronDown className="w-4 h-4 text-emerald-400" />
            ) : (
              <ChevronRight className="w-4 h-4 text-text-muted" />
            )}
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-bold font-mono uppercase tracking-wider text-text-primary">
              Prioritized High-Signal Findings Attention Queue
            </h2>
          </div>
          <span className="text-xs font-mono text-text-muted bg-bg-panel px-2 py-0.5 rounded border border-border-subtle">
            {highSignalQueue.length} Prioritized Findings
          </span>
        </div>

        {isQueueExpanded && (
          <>
            {highSignalQueue.length === 0 ? (
              <div className="p-6 text-center text-text-muted font-mono text-xs bg-bg-panel rounded-lg border border-border-subtle">
                No high-signal priority findings detected in current evidence.
              </div>
            ) : (
              <div className="space-y-2.5">
                {highSignalQueue.slice(0, 10).map((item: PrioritizedFindingItem) => {
                  const isSelected = item.findingId === selectedFindingId;
                  let badgeColor = 'bg-blue-500/10 text-blue-400 border-blue-500/30';
                  if (item.priorityTier === 'CRITICAL') badgeColor = 'bg-rose-500/10 text-rose-400 border-rose-500/30';
                  else if (item.priorityTier === 'HIGH') badgeColor = 'bg-amber-500/10 text-amber-400 border-amber-500/30';
                  else if (item.priorityTier === 'MEDIUM') badgeColor = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';

                  return (
                    <div
                      key={item.findingId}
                      onClick={() => {
                        onSelectFinding?.(item.findingId, item.finding);
                        onFocusInspector?.(item.findingId, item.finding);
                      }}
                      className={`p-3 rounded-lg border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-bg-selected border-border-selected shadow-sm'
                          : 'bg-bg-panel hover:bg-bg-surface border-border-subtle'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center space-x-2">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase border ${badgeColor}`}>
                            {item.priorityTier} ({item.priorityScore})
                          </span>
                          <span className="text-xs font-mono text-text-muted">{item.finding.artifactType}</span>
                          <span className="text-xs font-mono font-bold text-text-primary">{item.finding.field}</span>
                          {item.isStarred && <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />}
                        </div>
                        <span className="text-[11px] font-mono text-text-muted shrink-0">
                          {item.finding.fileName}
                        </span>
                      </div>

                      <div className="mt-1 text-xs font-mono text-text-primary bg-bg-base/60 p-2 rounded border border-border-subtle/60 truncate">
                        {String(item.finding.value)}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-text-muted">
                        <div className="flex items-center space-x-2">
                          <span>Reasons: {item.reasons.join(' | ')}</span>
                        </div>

                        {/* Attached badges & recommendations */}
                        <div className="flex items-center space-x-1.5" onClick={(e) => e.stopPropagation()}>
                          {item.attachedTechniqueIds.map((tId) => (
                            <TechniqueBadge
                              key={tId}
                              techniqueId={tId}
                              onRemove={() => onDetachTechnique?.(item.findingId, tId)}
                            />
                          ))}
                          {item.pendingRecommendations.map((rec) => (
                            <RecommendationBadge
                              key={rec.techniqueId}
                              recommendation={rec}
                              onAccept={(techId) => onAttachTechnique?.(item.findingId, techId)}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* ── SECTION 7: CROSS-ARTIFACT CONTEXT & DETERMINISTIC CORRELATIONS ───────── */}
      {crossArtifact.relationships.length > 0 && (
        <div className="bg-bg-surface border border-border-subtle rounded-xl p-4 flex flex-col space-y-4 shadow-xs">
          <div
            onClick={() => setIsCorrelationsExpanded((prev) => !prev)}
            className="flex items-center justify-between border-b border-border-subtle pb-3 cursor-pointer hover:opacity-90 transition-opacity"
          >
            <div className="flex items-center space-x-2">
              {isCorrelationsExpanded ? (
                <ChevronDown className="w-4 h-4 text-emerald-400" />
              ) : (
                <ChevronRight className="w-4 h-4 text-text-muted" />
              )}
              <Link2 className="w-4 h-4 text-emerald-400" />
              <h2 className="text-sm font-bold font-mono uppercase tracking-wider text-text-primary">
                Deterministic Cross-Artifact Context & Correlations
              </h2>
            </div>
            <span className="text-xs font-mono text-text-muted bg-bg-panel px-2 py-0.5 rounded border border-border-subtle">
              {crossArtifact.relationships.length} Correlations
            </span>
          </div>

          {isCorrelationsExpanded && (
            <div className="space-y-3">
              {crossArtifact.relationships.map((rel: CrossArtifactMatch) => (
                <div key={rel.id} className="p-3.5 rounded-lg bg-bg-panel border border-border-subtle space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <span className="px-2 py-0.5 text-[10px] font-mono font-bold rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                        {rel.type}
                      </span>
                      <h3 className="text-xs font-bold font-mono text-text-primary">{rel.title}</h3>
                    </div>
                    <span className="text-[10px] font-mono text-emerald-400 font-semibold">
                      Confidence: {rel.confidence}
                    </span>
                  </div>

                  <p className="text-xs text-text-muted leading-relaxed font-sans">{rel.description}</p>

                  <div className="pt-1 flex flex-wrap gap-2 text-[11px] font-mono">
                    {rel.evidenceDetails.map((ev, idx) => (
                      <div
                        key={idx}
                        onClick={() => {
                          if (ev.findingId && ev.finding) {
                            onSelectFinding?.(ev.findingId, ev.finding);
                            onFocusInspector?.(ev.findingId, ev.finding);
                          }
                        }}
                        className="bg-bg-surface hover:bg-bg-panel px-2.5 py-1 rounded border border-border-subtle hover:border-emerald-500/50 flex items-center space-x-1.5 cursor-pointer transition-colors"
                        title="Click to inspect this supporting finding in the Analyst Inspector"
                      >
                        <span className="text-text-muted">{ev.fileName}:</span>
                        <span className="text-text-primary font-semibold">{ev.field}</span>
                        <span className="text-emerald-400">"{String(ev.value)}"</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const StatisticsView = React.memo(StatisticsViewInner);
