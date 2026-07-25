import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface OrientationItem {
  label: string;
  primary: string | number;
  secondary?: string;
  detail?: string;
}

interface OrientationBarProps {
  items: OrientationItem[];
}

export const OrientationBar: React.FC<OrientationBarProps> = ({ items }) => {
  return (
    <div className="w-full p-2.5 sm:p-3 bg-bg-panel/40 border border-border-subtle rounded grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 sm:gap-2.5 text-xs font-mono select-none">
      {items.map((item) => (
        <div
          key={item.label}
          className="flex flex-col space-y-0.5 p-2 rounded bg-bg-surface/50 border border-border-subtle/50 min-w-0"
        >
          <span className="text-[10px] uppercase tracking-wider text-text-muted truncate">
            {item.label}
          </span>
          <div className="flex items-baseline space-x-1.5 min-w-0 truncate">
            <span className="font-bold text-text-primary text-xs truncate">{item.primary}</span>
            {item.secondary && (
              <span className="text-[10px] text-text-muted truncate">{item.secondary}</span>
            )}
          </div>
          {item.detail && (
            <span className="text-[10px] text-text-muted/80 truncate pt-0.5 border-t border-border-subtle/30">
              {item.detail}
            </span>
          )}
        </div>
      ))}
    </div>
  );
};

interface SectionHeaderProps {
  title: string;
  badge?: React.ReactNode;
  subtitle?: string;
  isCollapsible?: boolean;
  isExpanded?: boolean;
  onToggle?: () => void;
  action?: React.ReactNode;
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  badge,
  subtitle,
  isCollapsible = false,
  isExpanded = true,
  onToggle,
  action,
  className = '',
}) => {
  return (
    <div
      onClick={isCollapsible ? onToggle : undefined}
      className={`flex flex-wrap items-center justify-between border-b border-border-subtle pb-2.5 mb-4 select-none gap-2 ${
        isCollapsible ? 'cursor-pointer group' : ''
      } ${className}`}
    >
      <div className="flex items-center space-x-2.5 min-w-0 flex-1">
        {isCollapsible && (
          <span className="text-text-muted group-hover:text-text-primary transition-colors shrink-0">
            {isExpanded ? (
              <ChevronDown className="w-4 h-4 text-emerald-400" />
            ) : (
              <ChevronRight className="w-4 h-4" />
            )}
          </span>
        )}
        <h2 className="text-xs font-bold font-mono uppercase tracking-widest text-text-primary truncate">
          {title}
        </h2>
        {badge && (
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-bg-panel border border-border-subtle text-text-muted shrink-0">
            {badge}
          </span>
        )}
      </div>

      <div className="flex items-center space-x-3 shrink-0 ml-auto">
        {subtitle && (
          <span className="text-[11px] font-mono text-text-muted hidden xl:inline">
            {subtitle}
          </span>
        )}
        {action && <div onClick={(e) => e.stopPropagation()}>{action}</div>}
      </div>
    </div>
  );
};

interface TemporalDensityGraphProps {
  buckets: { label: string; count: number; timestamp: number }[];
  peakBucket: { label: string; count: number } | null;
  minTimestamp: number | null;
  maxTimestamp: number | null;
}

export const TemporalDensityGraph: React.FC<TemporalDensityGraphProps> = ({
  buckets,
  peakBucket,
  minTimestamp,
  maxTimestamp,
}) => {
  const maxCount = Math.max(...buckets.map((b) => b.count), 1);
  const minDateStr = minTimestamp ? new Date(minTimestamp).toISOString().split('T')[0] : 'N/A';
  const maxDateStr = maxTimestamp ? new Date(maxTimestamp).toISOString().split('T')[0] : 'N/A';

  return (
    <div className="bg-bg-surface border border-border-subtle rounded-lg p-4 flex flex-col justify-between space-y-3 min-w-0 font-mono shadow-xs">
      <div className="flex items-center justify-between min-w-0">
        <div className="flex items-center space-x-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary truncate">
            Temporal Activity Density
          </h3>
        </div>
        {peakBucket && (
          <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 shrink-0 truncate font-semibold">
            Peak: {peakBucket.label} ({peakBucket.count} events)
          </span>
        )}
      </div>

      {/* Histogram Bar Chart */}
      <div className="h-28 sm:h-32 w-full flex items-end justify-between gap-1 pt-3 pb-1.5 px-2 bg-bg-panel/40 rounded border border-border-subtle/50">
        {buckets.length === 0 ? (
          <div className="w-full h-full flex items-center justify-center text-[11px] text-text-muted">
            No dated events available for timeline density graph.
          </div>
        ) : (
          buckets.map((bucket, idx) => {
            const heightPercent = Math.max((bucket.count / maxCount) * 100, 6);
            const isPeak = peakBucket && bucket.label === peakBucket.label;

            return (
              <div
                key={idx}
                className="group relative flex-1 flex flex-col justify-end items-center h-full"
              >
                {/* Tooltip on hover */}
                <div className="absolute bottom-full mb-1.5 hidden group-hover:flex flex-col items-center z-20 pointer-events-none">
                  <div className="bg-bg-panel border border-border-subtle text-[10px] text-text-primary px-2 py-1 rounded shadow-lg whitespace-nowrap font-mono">
                    <span className="text-emerald-400 font-bold">{bucket.count} events</span>
                    <span className="text-text-muted ml-1.5">{bucket.label}</span>
                  </div>
                </div>

                <div
                  style={{ height: `${heightPercent}%` }}
                  className={`w-full max-w-[14px] rounded-t transition-all ${
                    isPeak
                      ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.5)]'
                      : bucket.count > 0
                      ? 'bg-emerald-500/60 hover:bg-emerald-400/90'
                      : 'bg-border-subtle/30'
                  }`}
                />
              </div>
            );
          })
        )}
      </div>

      {/* Axis Footer */}
      <div className="flex items-center justify-between text-[10px] text-text-muted pt-0.5">
        <span>Start: {minDateStr}</span>
        <span className="hidden sm:inline text-text-muted/60">Forensic Timespan Histogram</span>
        <span>End: {maxDateStr}</span>
      </div>
    </div>
  );
};

interface ArtifactDistributionGraphProps {
  artifactTypeDistribution: { [key: string]: number };
  totalFindings: number;
  confidenceDistribution: { HIGH: number; LOW: number };
}

export const ArtifactDistributionGraph: React.FC<ArtifactDistributionGraphProps> = ({
  artifactTypeDistribution,
  totalFindings,
  confidenceDistribution,
}) => {
  const entries = Object.entries(artifactTypeDistribution).sort((a, b) => b[1] - a[1]);
  const totalArtifactFindings = entries.reduce((acc, [, count]) => acc + count, 0) || 1;

  const barColors = [
    'bg-emerald-400',
    'bg-emerald-500/80',
    'bg-emerald-600/70',
    'bg-emerald-500/40',
    'bg-emerald-500/20',
  ];

  return (
    <div className="bg-bg-surface border border-border-subtle rounded-lg p-4 flex flex-col justify-between space-y-3 min-w-0 font-mono shadow-xs">
      <div className="flex items-center justify-between min-w-0">
        <div className="flex items-center space-x-2 min-w-0">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary truncate">
            Artifact Telemetry Breakdown
          </h3>
        </div>
        <span className="text-[10px] px-2 py-0.5 rounded bg-bg-panel border border-border-subtle text-text-muted shrink-0 font-mono">
          {entries.length} Evidence Types
        </span>
      </div>

      {/* Stacked Percentage Progress Bar */}
      <div className="space-y-2.5">
        <div className="h-3.5 w-full bg-bg-panel/60 rounded-full overflow-hidden flex border border-border-subtle/50 p-0.5">
          {entries.map(([type, count], idx) => {
            const pct = (count / totalArtifactFindings) * 100;
            return (
              <div
                key={type}
                style={{ width: `${pct}%` }}
                className={`h-full ${barColors[idx % barColors.length]} first:rounded-l-full last:rounded-r-full transition-all`}
                title={`${type}: ${count} findings (${Math.round(pct)}%)`}
              />
            );
          })}
        </div>

        {/* Legend Pills Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-1">
          {entries.map(([type, count], idx) => {
            const pct = Math.round((count / totalArtifactFindings) * 100);
            return (
              <div
                key={type}
                className="flex items-center justify-between px-2 py-1 rounded bg-bg-panel/40 border border-border-subtle/40 text-[10px]"
              >
                <div className="flex items-center space-x-1.5 min-w-0 truncate">
                  <span className={`w-1.5 h-1.5 rounded-full ${barColors[idx % barColors.length]} shrink-0`} />
                  <span className="font-bold text-text-primary truncate">{type}</span>
                </div>
                <span className="text-text-muted shrink-0 ml-1 font-mono">{count} ({pct}%)</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Footer Info */}
      <div className="flex items-center justify-between text-[10px] text-text-muted pt-0.5">
        <span>Confidence: <strong className="text-emerald-400">{confidenceDistribution.HIGH} High Conf</strong></span>
        <span>Total: <strong className="text-text-primary">{totalFindings} Findings</strong></span>
      </div>
    </div>
  );
};
