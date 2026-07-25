import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface StatMetricItemProps {
  label: string;
  value: string | number;
  subLabel?: React.ReactNode;
  accentColor?: string;
  className?: string;
}

interface OrientationItem {
  label: string;
  primary: string | number;
  secondary?: string;
}

interface OrientationBarProps {
  items: OrientationItem[];
}

export const OrientationBar: React.FC<OrientationBarProps> = ({ items }) => {
  return (
    <div className="w-full py-2 px-3.5 bg-bg-panel/40 border border-border-subtle rounded flex flex-wrap items-center justify-between gap-y-2 gap-x-4 text-xs font-mono">
      {items.map((item, idx) => (
        <React.Fragment key={item.label}>
          {idx > 0 && <span className="text-border-subtle hidden md:inline">•</span>}
          <div className="flex items-center space-x-2 min-w-0">
            <span className="text-text-muted text-[11px] uppercase tracking-wider">{item.label}:</span>
            <span className="font-bold text-text-primary">{item.primary}</span>
            {item.secondary && (
              <span className="text-[11px] text-text-muted">({item.secondary})</span>
            )}
          </div>
        </React.Fragment>
      ))}
    </div>
  );
};

export const StatMetricItem: React.FC<StatMetricItemProps> = ({
  label,
  value,
  subLabel,
  accentColor = 'text-text-primary',
  className = '',
}) => {
  return (
    <div className={`flex flex-col space-y-1.5 py-1 px-3 min-w-0 ${className}`}>
      <span className="text-[11px] font-mono uppercase tracking-wider text-text-muted truncate">
        {label}
      </span>
      <div className={`text-2xl font-bold font-mono tracking-tight ${accentColor} truncate`}>
        {value}
      </div>
      {subLabel && (
        <div className="text-[11px] font-mono text-text-muted flex items-center space-x-2 pt-0.5">
          {subLabel}
        </div>
      )}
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
      className={`flex items-center justify-between border-b border-border-subtle pb-2.5 mb-4 select-none ${
        isCollapsible ? 'cursor-pointer group' : ''
      } ${className}`}
    >
      <div className="flex items-center space-x-2.5 min-w-0">
        {isCollapsible && (
          <span className="text-text-muted group-hover:text-text-primary transition-colors">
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

      <div className="flex items-center space-x-3 shrink-0">
        {subtitle && (
          <span className="text-[11px] font-mono text-text-muted hidden sm:inline">
            {subtitle}
          </span>
        )}
        {action && <div onClick={(e) => e.stopPropagation()}>{action}</div>}
      </div>
    </div>
  );
};

export const LineDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`w-full h-px bg-border-subtle/70 my-4 ${className}`} />
);

export const VerticalDivider: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`w-px bg-border-subtle self-stretch hidden md:block ${className}`} />
);
