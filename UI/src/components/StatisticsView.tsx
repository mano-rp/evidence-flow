import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Activity,
  CheckCircle2,
  AlertTriangle,
  Star,
  ArrowRight,
  FileSearch,
  Sparkles,
  ChevronDown,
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
import {
  OrientationBar,
  SectionHeader,
  TemporalDensityGraph,
  ArtifactDistributionGraph,
  CompletenessGaugeCard,
} from './StatisticsPrimitives';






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
  const [isDetailsExpanded, setIsDetailsExpanded] = useState<boolean>(false);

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
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-bg-base font-mono select-none overflow-y-auto">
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
      {/* ── LEVEL 1: ORIENTATION HERO SECTION (FULL VIEWPORT HEIGHT) ──────── */}
      <div className="min-h-[calc(100vh-8.5rem)] flex flex-col justify-between space-y-4 pb-4 border-b border-border-subtle/40">
        {/* Top Header & Telemetry Grid */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border-subtle">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <Activity className="w-5 h-5 text-emerald-500 shrink-0" />
              <h1 className="text-base sm:text-lg font-bold tracking-wider sm:tracking-widest uppercase text-text-primary shrink-0">
                FORENSIC ANALYSIS <span className="text-emerald-400">&amp; STATISTICS</span>
              </h1>
              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-bg-panel border border-border-subtle text-text-muted shrink-0">
                Deterministic Derivation
              </span>
            </div>

            {/* Executive Action Buttons */}
            <div className="flex items-center space-x-2 shrink-0 ml-auto sm:ml-0">
              {onOpenReportConfig && (
                <button
                  onClick={onOpenReportConfig}
                  className="px-3.5 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-xs transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Generate Forensic Report
                </button>
              )}
              <button
                onClick={() => onSwitchView?.('raw')}
                className="px-3 py-1.5 rounded bg-bg-panel hover:bg-bg-surface border border-border-subtle text-text-primary text-xs flex items-center space-x-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <span>Raw View</span>
                <ArrowRight className="w-3.5 h-3.5 text-text-muted" />
              </button>
            </div>
          </div>

          {/* Enriched Telemetry Orientation Summary Bar */}
          <OrientationBar
            items={[
              {
                label: 'Evidence',
                primary: `${inventory.totalFiles} files`,
                secondary: `${formatBytes(inventory.totalByteSize)}`,
                detail: `${inventory.parsedFilesCount} parsed${inventory.failedFilesCount > 0 ? ` • ${inventory.failedFilesCount} failed` : ''}`,
                iconType: 'file',
              },
              {
                label: 'Findings',
                primary: `${findings.totalFindings} findings`,
                secondary: `${findings.confidenceDistribution.HIGH} high conf`,
                detail: `${findings.highSignificanceCount} high sig • ${findings.confidenceDistribution.LOW} low conf`,
                iconType: 'finding',
              },
              {
                label: 'Timespan',
                primary: `${formatDuration(temporal.investigationTimespanMs)}`,
                secondary: `${Math.round(temporal.datedRatio * 100)}% dated`,
                detail: `${temporal.datedFindingsCount} dated • ${temporal.undatedFindingsCount} undated`,
                iconType: 'time',
              },
              {
                label: 'ATT&CK',
                primary: `${mitre.uniqueTechniquesCount} techniques`,
                secondary: `${mitre.totalAttachedTechniques} tags`,
                detail: `${Object.keys(mitre.tacticDistribution).length} tactics • ${mitre.recommendationAcceptedCount} accepted`,
                iconType: 'mitre',
              },
              {
                label: 'Analyst Notes',
                primary: `${analyst.annotatedFindingsCount} notes`,
                secondary: `${analyst.starredFindingsCount} starred`,
                detail: `${recommendations.unresolvedRecommendationsCount} recs • ${Math.round(analyst.annotationRatio * 100)}% ratio`,
                iconType: 'analyst',
              },
            ]}
          />
        </div>

        {/* Visualizations Stack: Top Full Width Timeline Histogram + Bottom 50/50 Split */}
        <div className="flex-1 flex flex-col justify-evenly space-y-4 my-auto py-2">
          {/* 1. Full-Width Timeline Density Histogram */}
          <div className="w-full">
            <TemporalDensityGraph
              buckets={temporal.density.buckets.map((b) => ({
                label: b.label,
                count: b.totalCount,
                timestamp: b.startTimeMs,
              }))}
              peakBucket={
                temporal.density.maxBucketCount > 0 && temporal.density.buckets.length > 0
                  ? (() => {
                      const peak = temporal.density.buckets.reduce(
                        (max, b) => (b.totalCount > max.totalCount ? b : max),
                        temporal.density.buckets[0]
                      );
                      return peak && peak.totalCount > 0
                        ? { label: peak.label, count: peak.totalCount }
                        : null;
                    })()
                  : null
              }
              minTimestamp={temporal.minTimestampMs}
              maxTimestamp={temporal.maxTimestampMs}
            />
          </div>

          {/* 2. Bottom 50/50 Split: Artifact Breakdown & Analyst Scope */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ArtifactDistributionGraph
              artifactTypeDistribution={inventory.artifactTypeCounts}
              totalFindings={findings.totalFindings}
              confidenceDistribution={findings.confidenceDistribution}
            />
            <CompletenessGaugeCard
              annotationCoveragePercentage={completeness.annotationPercentage}
              temporalCoveragePercentage={completeness.temporalCoveragePercentage}
              highSignificanceCount={findings.highSignificanceCount}
              starredCount={analyst.starredFindingsCount}
              unresolvedRecommendationsCount={recommendations.unresolvedRecommendationsCount}
            />
          </div>
        </div>

        {/* Section Footer Scroll Cue */}
        <div className="flex items-center justify-between text-[11px] font-mono text-text-muted pt-1 border-t border-border-subtle/30 select-none">
          <div className="flex items-center space-x-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span className="uppercase tracking-widest text-[10px] text-text-muted">Forensic Telemetry Active</span>
          </div>
          <div className="flex items-center space-x-1.5 text-emerald-400 hover:text-emerald-300 transition-colors animate-bounce cursor-pointer">
            <span className="text-[10px] uppercase tracking-wider">Scroll for priority queue &amp; evidence details</span>
            <ChevronDown className="w-3.5 h-3.5" />
          </div>
        </div>
      </div>





      {/* ── LEVEL 2: PRIORITY (WHAT DESERVES ATTENTION NOW) ───────────────────── */}
      {/* 1. Prioritized High-Signal Queue */}
      <div className="bg-bg-surface border border-border-subtle rounded-lg p-4 sm:p-5 flex flex-col space-y-4">
        <SectionHeader
          title="Prioritized High-Signal Findings Queue"
          badge={`${highSignalQueue.length} Prioritized`}
          isCollapsible={true}
          isExpanded={isQueueExpanded}
          onToggle={() => setIsQueueExpanded((prev) => !prev)}
        />

        {isQueueExpanded && (
          <>
            {highSignalQueue.length === 0 ? (
              <div className="p-6 text-center text-text-muted text-xs bg-bg-panel/40 rounded border border-border-subtle">
                No high-signal priority findings detected in current evidence.
              </div>
            ) : (
              <div className="space-y-1.5">
                {highSignalQueue.slice(0, 10).map((item: PrioritizedFindingItem) => {
                  const isSelected = item.findingId === selectedFindingId;
                  const badgeColor = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';

                  return (
                    <div
                      key={item.findingId}
                      onClick={() => {
                        onSelectFinding?.(item.findingId, item.finding);
                        onFocusInspector?.(item.findingId, item.finding);
                      }}
                      className={`px-3 py-2 rounded border transition-all cursor-pointer space-y-1 ${
                        isSelected
                          ? 'bg-bg-selected border-border-selected'
                          : 'bg-bg-panel/30 hover:bg-bg-panel/70 border-border-subtle'
                      }`}
                    >
                      {/* Line 1: Priority Badge, Artifact Type, Field Name, Star, Value Snippet, and File Name */}
                      <div className="flex items-center justify-between gap-2 text-xs font-mono min-w-0">
                        <div className="flex items-center space-x-2 min-w-0 overflow-hidden">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase border shrink-0 ${badgeColor}`}>
                            {item.priorityTier} ({item.priorityScore})
                          </span>
                          <span className="text-text-muted text-[11px] shrink-0">{item.finding.artifactType}</span>
                          <span className="font-bold text-text-primary text-[11px] shrink-0">{item.finding.field}</span>
                          {item.isStarred && <Star className="w-3.5 h-3.5 text-emerald-400 fill-emerald-400/20 shrink-0" />}
                          <span className="text-text-muted text-[11px] shrink-0">•</span>
                          <span className="text-text-primary font-mono text-xs truncate">
                            {String(item.finding.value)}
                          </span>
                        </div>
                        <span className="text-[11px] text-text-muted shrink-0 ml-auto font-mono">
                          {item.finding.fileName}
                        </span>
                      </div>

                      {/* Line 2: Reasons and Inline Badges */}
                      {(item.reasons.length > 0 || item.attachedTechniqueIds.length > 0 || item.pendingRecommendations.length > 0) && (
                        <div className="flex items-center justify-between gap-3 text-[11px] font-mono text-text-muted pt-1 border-t border-border-subtle/30">
                          <div className="truncate">
                            <span>Reasons: {item.reasons.join(' | ')}</span>
                          </div>

                          {/* Attached badges & recommendations */}
                          <div className="flex items-center space-x-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                            {item.attachedTechniqueIds.map((tId) => (
                              <TechniqueBadge
                                key={tId}
                                techniqueId={tId}
                                size="sm"
                                onRemove={() => onDetachTechnique?.(item.findingId, tId)}
                              />
                            ))}
                            {item.pendingRecommendations.map((rec) => (
                              <RecommendationBadge
                                key={rec.techniqueId}
                                recommendation={rec}
                                size="sm"
                                onAccept={(techId) => onAttachTechnique?.(item.findingId, techId)}
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* 2. Deterministic Correlations */}
      {crossArtifact.relationships.length > 0 && (
        <div className="bg-bg-surface border border-border-subtle rounded-lg p-4 sm:p-5 flex flex-col space-y-4">
          <SectionHeader
            title="Deterministic Cross-Artifact Context & Correlations"
            badge={`${crossArtifact.relationships.length} Correlations`}
            isCollapsible={true}
            isExpanded={isCorrelationsExpanded}
            onToggle={() => setIsCorrelationsExpanded((prev) => !prev)}
          />

          {isCorrelationsExpanded && (
            <div className="space-y-3">
              {crossArtifact.relationships.map((rel: CrossArtifactMatch) => (
                <div key={rel.id} className="p-3.5 rounded bg-bg-panel/40 border border-border-subtle space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      <span className="px-2 py-0.5 text-[10px] font-bold rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                        {rel.type}
                      </span>
                      <h3 className="text-xs font-bold text-text-primary">{rel.title}</h3>
                    </div>
                    <span className="text-[10px] text-emerald-400 font-semibold">
                      Confidence: {rel.confidence}
                    </span>
                  </div>

                  <p className="text-xs text-text-muted leading-relaxed font-sans">{rel.description}</p>

                  <div className="pt-1 flex flex-wrap gap-2 text-[11px]">
                    {rel.evidenceDetails.map((ev, idx) => (
                      <div
                        key={idx}
                        onClick={() => {
                          if (ev.findingId && ev.finding) {
                            onSelectFinding?.(ev.findingId, ev.finding);
                            onFocusInspector?.(ev.findingId, ev.finding);
                          }
                        }}
                        className="bg-bg-surface hover:bg-bg-panel/80 px-2.5 py-1 rounded border border-border-subtle hover:border-emerald-500/40 flex items-center space-x-1.5 cursor-pointer transition-colors"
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

      {/* ── LEVEL 3: DETAIL & INVENTORY (PROGRESSIVE DISCLOSURE) ─────────────── */}
      <div className="bg-bg-surface border border-border-subtle rounded-lg p-4 sm:p-5 flex flex-col space-y-4">
        <SectionHeader
          title="Investigation Details & Evidence Inventory"
          badge="Detailed Telemetry"
          subtitle="Expand for raw inventory, ATT&CK matrix & temporal details"
          isCollapsible={true}
          isExpanded={isDetailsExpanded}
          onToggle={() => setIsDetailsExpanded((prev) => !prev)}
        />

        {isDetailsExpanded && (
          <div className="space-y-6 pt-2">
            {/* Section A: Evidence Inventory & Parser Health */}
            <div className="space-y-3">
              <div className="flex justify-between text-xs text-text-muted">
                <span>Artifact Distribution</span>
                <span>{inventory.totalFiles} File(s) Loaded</span>
              </div>
              <div className="h-2 w-full bg-bg-panel rounded-full overflow-hidden flex border border-border-subtle">
                {Object.entries(inventory.artifactTypeCounts).map(([artType, count]) => {
                  const pct = (count / inventory.totalFiles) * 100;
                  let colorClass = 'bg-emerald-500';
                  if (artType === 'PREFETCH') colorClass = 'bg-emerald-600/80';
                  else if (artType === 'REGISTRY') colorClass = 'bg-emerald-700/60';
                  else if (artType === 'EVTX') colorClass = 'bg-emerald-800/50';
                  else if (artType !== 'LNK') colorClass = 'bg-border-active';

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

              {/* File Inventory Table */}
              <div className="overflow-x-auto min-h-0 border border-border-subtle rounded mt-3">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-bg-panel/70 border-b border-border-subtle text-text-muted">
                      <th className="py-2 px-3 font-semibold">File Name</th>
                      <th className="py-2 px-3 font-semibold">Type</th>
                      <th className="py-2 px-3 font-semibold">Status</th>
                      <th className="py-2 px-3 font-semibold text-right">Size</th>
                      <th className="py-2 px-3 font-semibold text-right">Findings</th>
                      <th className="py-2 px-3 font-semibold">Detection</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle/40">
                    {inventory.fileSummaries.map((file, i) => (
                      <tr key={i} className="hover:bg-bg-panel/40 transition-colors">
                        <td className="py-2 px-3 text-text-primary font-medium truncate max-w-[220px]" title={file.fileName}>
                          {file.fileName}
                        </td>
                        <td className="py-2 px-3">
                          <span className="px-1.5 py-0.5 rounded text-[10px] bg-bg-panel text-text-primary border border-border-subtle">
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
                        <td className="py-2 px-3 text-right font-bold text-text-primary">{file.findingsCount}</td>
                        <td className="py-2 px-3 text-text-muted text-[10px] truncate max-w-[130px]">{file.detectionMethod}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Section B: ATT&CK Technique Matrix */}
            <div className="space-y-3 pt-3 border-t border-border-subtle/60">
              <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">
                ATT&CK Technique & Tactic Matrix ({mitre.uniqueTechniquesCount} Techniques)
              </h3>
              {mitre.uniqueTechniques.length === 0 ? (
                <div className="p-4 text-center text-text-muted text-xs bg-bg-panel/40 rounded border border-border-subtle">
                  No ATT&CK technique tags attached to current findings.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {mitre.uniqueTechniques.map((tech) => (
                    <div
                      key={tech.techniqueId}
                      className="p-2.5 rounded bg-bg-panel/40 border border-border-subtle flex flex-col justify-between space-y-1.5"
                    >
                      <div className="flex items-start justify-between">
                        <div>
                          <span className="text-xs font-bold text-emerald-400 mr-2">{tech.techniqueId}</span>
                          <span className="text-xs font-semibold text-text-primary">{tech.name}</span>
                        </div>
                        <span className="px-1.5 py-0.5 text-[10px] rounded bg-bg-panel text-text-muted border border-border-subtle">
                          {tech.findingCount} finding(s)
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-text-muted pt-1 border-t border-border-subtle/40">
                        <span>Tactics: {tech.tacticNames.join(', ') || 'N/A'}</span>
                        {tech.isAcceptedRecommendation ? (
                          <span className="text-emerald-400 font-semibold flex items-center space-x-1">
                            <Sparkles className="w-3 h-3 text-emerald-400" />
                            <span>Accepted</span>
                          </span>
                        ) : (
                          <span className="text-text-muted">Manual</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Section C: Detailed Temporal Coverage */}
            <div className="space-y-3 pt-3 border-t border-border-subtle/60">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">
                  Temporal Coverage Details
                </h3>
                <div className="flex items-center space-x-2">
                  <button
                    onClick={() => onSwitchView?.('timeline')}
                    className="text-xs text-emerald-400 hover:underline flex items-center space-x-1 cursor-pointer"
                  >
                    <span>Timeline View →</span>
                  </button>
                  <button
                    onClick={() => onSwitchView?.('density')}
                    className="text-xs text-emerald-400 hover:underline flex items-center space-x-1 cursor-pointer"
                  >
                    <span>Activity Density →</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                <div className="bg-bg-panel/50 p-2.5 rounded border border-border-subtle space-y-0.5">
                  <div className="text-[10px] uppercase text-text-muted">Earliest Recorded:</div>
                  <div className="text-xs font-bold text-text-primary">{temporal.formattedMinDate || 'None'}</div>
                </div>

                <div className="bg-bg-panel/50 p-2.5 rounded border border-border-subtle space-y-0.5">
                  <div className="text-[10px] uppercase text-text-muted">Latest Recorded:</div>
                  <div className="text-xs font-bold text-text-primary">{temporal.formattedMaxDate || 'None'}</div>
                </div>

                {temporal.density.buckets.length > 0 && (
                  <div className="bg-bg-panel/50 p-2.5 rounded border border-border-subtle space-y-0.5">
                    <div className="text-[10px] uppercase text-text-muted">Peak Activity Window:</div>
                    <div className="text-xs font-bold text-text-primary">
                      {temporal.density.buckets.find((b) => b.totalCount === temporal.density.maxBucketCount)?.label || 'N/A'} ({temporal.density.maxBucketCount} findings)
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Section D: Analyst Workflow Completeness */}
            <div className="space-y-3 pt-3 border-t border-border-subtle/60">
              <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary">
                Analyst Workflow Completeness Metrics
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="bg-bg-panel/40 p-2.5 rounded border border-border-subtle space-y-1">
                  <div className="flex justify-between text-text-muted">
                    <span>Annotation Coverage</span>
                    <span className="font-bold text-text-primary">{completeness.annotationPercentage}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-bg-base rounded-full overflow-hidden border border-border-subtle">
                    <div className="h-full bg-emerald-500" style={{ width: `${completeness.annotationPercentage}%` }} />
                  </div>
                </div>

                <div className="bg-bg-panel/40 p-2.5 rounded border border-border-subtle space-y-1">
                  <div className="flex justify-between text-text-muted">
                    <span>ATT&CK Coverage</span>
                    <span className="font-bold text-text-primary">{completeness.attckCoveragePercentage}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-bg-base rounded-full overflow-hidden border border-border-subtle">
                    <div className="h-full bg-emerald-500" style={{ width: `${completeness.attckCoveragePercentage}%` }} />
                  </div>
                </div>

                <div className="bg-bg-panel/40 p-2.5 rounded border border-border-subtle space-y-1">
                  <div className="flex justify-between text-text-muted">
                    <span>Temporal Precision</span>
                    <span className="font-bold text-text-primary">{completeness.temporalCoveragePercentage}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-bg-base rounded-full overflow-hidden border border-border-subtle">
                    <div className="h-full bg-emerald-500" style={{ width: `${completeness.temporalCoveragePercentage}%` }} />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const StatisticsView = React.memo(StatisticsViewInner);

