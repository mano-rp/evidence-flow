import React, { useState, useRef, useEffect } from 'react';
import { Filter, ChevronDown } from 'lucide-react';

export interface AdvancedFilterState {
  recommendedMitre: boolean;
  attachedMitre: boolean;
  hasTimestamp: boolean;
  hasNotes: boolean;
  starredOnly: boolean;
}


interface AdvancedFilterDropdownProps {
  filters: AdvancedFilterState;
  onFilterChange: (filters: AdvancedFilterState) => void;
}

const FILTER_ITEMS: { key: keyof AdvancedFilterState; label: string; description: string }[] = [
  { key: 'recommendedMitre', label: 'Recommended MITRE', description: 'Filters findings with recommended MITRE techniques' },
  { key: 'attachedMitre', label: 'Attached MITRE', description: 'Filters findings with attached MITRE techniques' },
  { key: 'hasTimestamp', label: 'Has Timestamp', description: 'Filters findings where timestamp is present' },
  { key: 'hasNotes', label: 'Has Analyst Notes', description: 'Filters findings with attached analyst notes' },
  { key: 'starredOnly', label: 'Starred Only', description: 'Filters findings marked as starred/favourite' },
];

export const AdvancedFilterDropdown: React.FC<AdvancedFilterDropdownProps> = ({
  filters,
  onFilterChange,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const activeCount = Object.values(filters).filter(Boolean).length;
  const allSelected = FILTER_ITEMS.every(item => filters[item.key]);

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

  const handleMasterToggle = () => {
    if (allSelected) {
      onFilterChange({
        recommendedMitre: false,
        attachedMitre: false,
        hasTimestamp: false,
        hasNotes: false,
        starredOnly: false,
      });
    } else {
      onFilterChange({
        recommendedMitre: true,
        attachedMitre: true,
        hasTimestamp: true,
        hasNotes: true,
        starredOnly: true,
      });
    }
  };

  return (
    <div className="relative inline-block text-left select-none font-mono" ref={dropdownRef}>
      {/* Dropdown Toggle Button */}
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className={`px-2.5 py-1 text-xs rounded flex items-center space-x-1.5 border transition-all cursor-pointer ${
          activeCount > 0
            ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400 font-bold'
            : 'bg-bg-panel border-border-subtle text-text-muted hover:text-text-primary hover:border-border-active'
        }`}
        title="Advanced Filters"
      >
        <Filter className={`w-3 h-3 ${activeCount > 0 ? 'text-emerald-400' : 'text-text-muted'}`} />
        <span>Filter Options</span>
        {activeCount > 0 && (
          <span className="px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-400 text-[10px] font-bold">
            {activeCount}
          </span>
        )}
        <ChevronDown className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {/* Popover Menu */}
      {isOpen && (
        <div className="absolute left-0 top-full mt-1.5 w-64 bg-bg-panel border border-border-subtle rounded-lg shadow-2xl z-50 p-2 space-y-1 animate-fade-in">
          {/* Master Inline Toggle */}
          <div 
            onClick={handleMasterToggle}
            className="flex items-center space-x-2 px-2.5 py-1.5 rounded hover:bg-bg-surface cursor-pointer border-b border-border-subtle/80 pb-2 mb-1 text-text-primary font-bold text-xs"
          >
            <input 
              type="checkbox"
              checked={allSelected}
              onChange={handleMasterToggle}
              onClick={e => e.stopPropagation()}
              className="w-3.5 h-3.5 rounded border border-border-active bg-bg-panel accent-emerald-500 text-emerald-500 cursor-pointer"
            />
            <span>Select All / Clear All</span>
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
