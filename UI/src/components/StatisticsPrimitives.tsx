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
