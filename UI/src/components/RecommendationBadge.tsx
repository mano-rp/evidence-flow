import React, { useState } from 'react';
import { Plus, Info } from 'lucide-react';
import type { ActiveRecommendation } from '../services/mitreRecommendationEngine';

interface RecommendationBadgeProps {
  recommendation: ActiveRecommendation;
  onAccept: (techniqueId: string) => void;
  size?: 'sm' | 'md';
}

const RecommendationBadgeInner: React.FC<RecommendationBadgeProps> = ({
  recommendation,
  onAccept,
  size = 'md'
}) => {
  const [showReason, setShowReason] = useState(false);

  if (size === 'sm') {
    return (
      <div className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-mono rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 shrink-0 select-none">
        <span className="font-bold text-emerald-400">{recommendation.techniqueId}</span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            e.preventDefault();
            onAccept(recommendation.techniqueId);
          }}
          className="hover:bg-emerald-500/20 p-0.5 rounded transition-colors text-emerald-400 font-bold ml-0.5 cursor-pointer"
          title={`Accept recommendation: ${recommendation.techniqueName} (${recommendation.reason})`}
        >
          <Plus className="w-2.5 h-2.5" />
        </button>
      </div>

    );
  }

  return (
    <div className="group relative flex flex-col gap-1 p-2 rounded-lg border border-amber-500/30 bg-amber-950/20 text-amber-200 text-xs font-mono transition-all hover:border-amber-500/50 min-w-0">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-1.5 flex-1 min-w-0">
          <span className="font-bold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] border border-amber-500/30 flex items-center gap-1 shrink-0 font-mono">
            <span>{recommendation.techniqueId}</span>
          </span>
          <span className="font-sans text-text-primary text-[12px] font-medium break-words whitespace-normal leading-snug flex-1 min-w-0" title={recommendation.fullName}>
            {recommendation.techniqueName}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0 pt-0.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              setShowReason(!showReason);
            }}
            className="text-text-muted hover:text-amber-300 p-1 transition-colors rounded cursor-pointer"
            title="Inspect recommendation rule reason"
          >
            <Info className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onAccept(recommendation.techniqueId);
            }}
            className="flex items-center gap-1 px-2 py-1 text-[11px] font-mono font-bold rounded bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer shadow-xs active:scale-95"
            title="Accept recommendation and attach to finding"
          >
            <Plus className="w-3 h-3" />
            <span>Accept</span>
          </button>
        </div>
      </div>

      {showReason && (
        <div className="mt-1 pt-1.5 border-t border-amber-500/20 text-[11px] font-sans text-text-secondary leading-relaxed bg-bg-base/60 p-2 rounded">
          <div className="font-mono text-[10px] text-amber-400 font-bold uppercase tracking-wider mb-0.5">
            Recommendation Evidence Basis:
          </div>
          <p className="text-text-primary font-medium">{recommendation.reason}</p>
          <div className="text-[10px] font-mono text-text-muted mt-1 truncate">
            {recommendation.evidenceBasis}
          </div>
        </div>
      )}
    </div>
  );
};

export const RecommendationBadge = React.memo(RecommendationBadgeInner);
