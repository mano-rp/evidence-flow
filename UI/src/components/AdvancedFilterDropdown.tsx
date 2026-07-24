import React, { useState, useRef, useEffect } from 'react';
import { Filter, ChevronDown, RotateCcw, Combine, Layers } from 'lucide-react';

export interface AdvancedFilterState {
  recommendedMitre: boolean;
  attachedMitre: boolean;
  hasTimestamp: boolean;
  hasNotes: boolean;
  starredOnly: boolean;
}

export type FilterMode = 'union' | 'intersection';

interface AdvancedFilterDropdownProps {
  filters: AdvancedFilterState;
  onFilterChange: (filters: AdvancedFilterState) => void;
  filterMode?: FilterMode;
  onFilterModeChange?: (mode: FilterMode) => void;
}

const FILTER_ITEMS: { key: keyof AdvancedFilterState; label: string; description: string }[] = [
  { key: 'recommendedMitre', label: 'Recommended MITRE', description: 'Filters findings with recommended MITRE techniques' },
  { key: 'attachedMitre', label: 'Attached MITRE', description: 'Filters findings with attached MITRE techniques' },
  { key: 'hasTimestamp', label: 'Has Timestamp', description: 'Filters findings where timestamp is present' },
  { key: 'hasNotes', label: 'Has Analyst Notes', description: 'Filters findings with attached analyst notes' },
  { key: 'starredOnly', label: 'Starred', description: 'Filters findings marked as starred/favourite' },
];

export const AdvancedFilterDropdown: React.FC<AdvancedFilterDropdownProps> = ({
  filters,
  onFilterChange,
  filterMode = 'union',
  onFilterModeChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const activeCount = Object.values(filters).filter(Boolean).length;
  const isFiltered = activeCount > 0;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const toggleItem = (key: keyof AdvancedFilterState) => {
    onFilterChange({
      ...filters,
      [key]: !filters[key],
    });
  };

  const handleClearFilters = () => {
    onFilterChange({
      recommendedMitre: false,
      attachedMitre: false,
      hasTimestamp: false,
      hasNotes: false,
      starredOnly: false,
    });
  };

  return (
    <div className="relative inline-block text-left select-none font-mono" ref={dropdownRef}>
      {/* Dropdown Toggle Button */}
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className={`px-2.5 py-1 text-xs rounded flex items-center space-x-1.5 border transition-all cursor-pointer ${
          isFiltered
            ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400 font-bold'
            : 'bg-bg-panel border-border-subtle text-text-muted hover:text-text-primary hover:border-border-active'
        }`}
        title="Advanced Filters"
      >
        <Filter className={`w-3 h-3 ${isFiltered ? 'text-emerald-400' : 'text-text-muted'}`} />
        <span>Filter Options</span>
        {isFiltered && (
          <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-bold">
            {activeCount}
          </span>
        )}
        <ChevronDown className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Popover Menu */}
      {isOpen && (
        <div className="absolute left-0 top-full mt-1.5 w-80 bg-bg-panel border border-border-subtle rounded-lg shadow-2xl z-50 p-2.5 space-y-1.5 animate-fade-in">
          {/* Top Bar: Split Clear Filters | Union/Intersection Mode Toggle */}
          <div className="flex items-center justify-between pb-2 mb-1 border-b border-border-subtle/80">
            {/* Left: Clear Filters Button */}
            <button
              type="button"
              onClick={handleClearFilters}
              disabled={!isFiltered}
              title="Clear all active filters"
              className={`flex items-center space-x-1 px-2 py-1 rounded transition-colors text-xs font-bold shrink-0 ${
                isFiltered
                  ? 'text-red-400 hover:text-red-300 hover:bg-red-500/10 cursor-pointer'
                  : 'text-text-muted/40 cursor-not-allowed'
              }`}
            >
              <RotateCcw className={`w-3 h-3 ${isFiltered ? 'text-red-400' : 'text-text-muted/30'}`} />
              <span>Clear Filters</span>
            </button>

            {/* Separator */}
            <div className="h-4 w-px bg-border-subtle/80 shrink-0 mx-1" />

            {/* Right: Union / Intersection Mode Toggle (Static Width) */}
            <button
              type="button"
              onClick={() => onFilterModeChange?.(filterMode === 'union' ? 'intersection' : 'union')}
              title={
                filterMode === 'union'
                  ? 'Union Mode (OR): Displays findings matching ANY selected filter'
                  : 'Intersection Mode (AND): Displays findings matching ALL selected filters'
              }
              className={`w-[155px] shrink-0 flex items-center justify-center space-x-1 px-1.5 py-1 rounded border text-[10px] font-bold transition-all cursor-pointer ${
                filterMode === 'union'
                  ? 'bg-indigo-500/10 border-indigo-500/30 text-indigo-400 hover:bg-indigo-500/20'
                  : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/20'
              }`}
            >
              {filterMode === 'union' ? (
                <Combine className="w-3 h-3 text-indigo-400 shrink-0" />
              ) : (
                <Layers className="w-3 h-3 text-emerald-400 shrink-0" />
              )}
              <span className="truncate">{filterMode === 'union' ? 'UNION (OR)' : 'INTERSECTION (AND)'}</span>
            </button>
          </div>

          {/* Mode Description Hint */}
          <div className="text-[10px] text-text-muted/70 px-1 pb-1 font-mono flex items-center justify-between border-b border-border-subtle/50 mb-1">
            <span>{filterMode === 'union' ? 'Matches ANY active filter' : 'Matches ALL active filters'}</span>
            <span className="text-[9px] font-bold text-text-muted/60">
              {filterMode === 'union' ? 'OR' : 'AND'}
            </span>
          </div>

          {/* Individual Filter Items */}
          <div className="space-y-0.5">
            {FILTER_ITEMS.map(item => {
              const isChecked = filters[item.key];
              return (
                <div
                  key={item.key}
                  onClick={() => toggleItem(item.key)}
                  className="flex items-start space-x-2.5 px-2.5 py-1.5 rounded hover:bg-bg-surface cursor-pointer group transition-colors"
                  title={item.description}
                >
                  <input 
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleItem(item.key)}
                    onClick={e => e.stopPropagation()}
                    className="w-3.5 h-3.5 mt-0.5 rounded border border-border-active bg-bg-panel accent-emerald-500 text-emerald-500 cursor-pointer shrink-0"
                  />
                  <div className="flex flex-col min-w-0 leading-tight">
                    <span className={`text-xs font-medium ${isChecked ? 'text-text-primary font-bold' : 'text-text-secondary group-hover:text-text-primary'}`}>
                      {item.label}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
