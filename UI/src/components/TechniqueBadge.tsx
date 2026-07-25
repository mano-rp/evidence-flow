import React from 'react';
import { X, ExternalLink } from 'lucide-react';
import { getTechniqueById } from '../services/mitreService';

interface TechniqueBadgeProps {
  techniqueId: string;
  onRemove?: () => void;
  showDetails?: boolean;
  size?: 'sm' | 'md';
}

const TechniqueBadgeInner: React.FC<TechniqueBadgeProps> = ({
  techniqueId,
  onRemove,
  size = 'md'
}) => {
  const tech = getTechniqueById(techniqueId);
  const name = tech ? tech.name : techniqueId;

  if (size === 'sm') {
    return (
      <span 
        className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono font-medium rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 shrink-0 select-none"
        title={tech ? `${tech.id} — ${tech.fullName} (${tech.tacticNames.join(', ')})` : techniqueId}
      >
        <span className="font-semibold text-emerald-400">{techniqueId}</span>

        {onRemove && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onRemove();
            }}
            className="hover:text-red-400 p-0.5 rounded transition-colors"
            title="Remove technique"
          >
            <X className="w-2.5 h-2.5" />
          </button>
        )}
      </span>
    );
  }

  return (
    <div 
      className="group relative flex w-full items-start justify-between gap-2 px-2.5 py-1.5 rounded border border-indigo-500/30 bg-indigo-950/20 text-indigo-200 text-xs font-mono transition-all hover:border-indigo-500/50 min-w-0"
    >
      <div className="flex items-start gap-2 flex-1 min-w-0">
        <span className="font-bold px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[11px] border border-indigo-500/30 shrink-0 font-mono">
          {techniqueId}
        </span>
        <span className="font-sans text-text-primary text-[12px] break-words whitespace-normal leading-snug flex-1 min-w-0" title={name}>
          {name}
        </span>
      </div>

      <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
        {tech?.url && (
          <a
            href={tech.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="text-text-muted hover:text-indigo-400 p-1 transition-colors"
            title="Open official MITRE ATT&CK page"
          >
            <ExternalLink className="w-3 h-3" />
          </a>
        )}

        {onRemove && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onRemove();
            }}
            className="text-text-muted hover:text-red-400 p-1 transition-colors rounded cursor-pointer"
            title="Detach technique from finding"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

export const TechniqueBadge = React.memo(TechniqueBadgeInner);
