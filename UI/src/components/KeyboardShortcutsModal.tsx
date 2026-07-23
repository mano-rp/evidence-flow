import React, { useEffect, useMemo } from 'react';
import { X, Keyboard, Command } from 'lucide-react';
import { 
  getShortcutsByCategory, 
  formatShortcutDisplay,
  getPrimaryModLabel,
  type ShortcutDef 
} from '../hooks/useKeyboardShortcuts';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ShortcutRow: React.FC<{ def: ShortcutDef }> = React.memo(({ def }) => {
  if (def.id === 'focus-filter-alt') return null;

  if (def.id === 'focus-filter') {
    const modLabel = getPrimaryModLabel();
    return (
      <div className="flex items-center justify-between py-2 px-1 group">
        <span className="text-xs text-text-primary font-sans">{def.label}</span>
        <div className="flex items-center gap-1 font-mono">
          <kbd className="inline-flex items-center justify-center min-w-[24px] h-6 px-1.5 text-[11px] font-mono font-medium rounded bg-bg-base border border-border-subtle text-text-primary shadow-xs select-none">
            {modLabel}
          </kbd>
          <span className="text-text-muted text-[10px] mx-0.5">+</span>
          <kbd className="inline-flex items-center justify-center min-w-[24px] h-6 px-1.5 text-[11px] font-mono font-medium rounded bg-bg-base border border-border-subtle text-text-primary shadow-xs select-none">
            K
          </kbd>
          <span className="text-text-muted text-[11px] font-sans mx-1.5">or</span>
          <kbd className="inline-flex items-center justify-center min-w-[24px] h-6 px-1.5 text-[11px] font-mono font-medium rounded bg-bg-base border border-border-subtle text-text-primary shadow-xs select-none">
            /
          </kbd>
        </div>
      </div>
    );
  }

  const display = formatShortcutDisplay(def);
  const keys = display.split(' + ');

  return (
    <div className="flex items-center justify-between py-2 px-1 group">
      <span className="text-xs text-text-primary font-sans">{def.label}</span>
      <div className="flex items-center gap-1">
        {keys.map((k, i) => (
          <React.Fragment key={i}>
            {i > 0 && <span className="text-text-muted text-[10px] mx-0.5">+</span>}
            <kbd className="inline-flex items-center justify-center min-w-[24px] h-6 px-1.5 text-[11px] font-mono font-medium rounded bg-bg-base border border-border-subtle text-text-primary shadow-xs select-none">
              {k}
            </kbd>
          </React.Fragment>
        ))}
      </div>
    </div>
  );
});

const KeyboardShortcutsModalInner: React.FC<KeyboardShortcutsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const grouped = useMemo(() => getShortcutsByCategory(), []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const categories = Object.entries(grouped);

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs select-none"
      onClick={onClose}
    >
      <div 
        className="w-full max-w-2xl bg-bg-surface border border-border-subtle rounded-xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden font-sans animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header — matches MitrePickerModal layout */}
        <div className="px-5 py-4 border-b border-border-subtle bg-bg-panel flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Keyboard className="w-5 h-5 text-emerald-500" />
            <div>
              <h2 className="text-sm font-semibold text-text-primary">
                Keyboard Shortcuts
              </h2>
              <p className="text-xs text-text-muted">
                Accelerate your forensic analysis workflow
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-text-muted hover:text-text-primary rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Shortcuts Grid */}
        <div className="flex-1 min-h-0 overflow-y-auto p-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {categories.map(([category, shortcuts]) => (
              <div key={category} className="space-y-1">
                {/* Category Header */}
                <div className="flex items-center gap-2 pb-1.5 mb-1 border-b border-border-subtle">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-text-muted">
                    {category}
                  </span>
                </div>

                {/* Shortcut Rows */}
                <div className="divide-y divide-border-subtle/50">
                  {shortcuts.map(def => (
                    <ShortcutRow key={def.id} def={def} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Modal Footer — matches MitrePickerModal layout */}
        <div className="px-5 py-3 border-t border-border-subtle bg-bg-panel flex items-center justify-between text-xs text-text-muted font-mono">
          <span className="flex items-center gap-1.5">
            <Command className="w-3.5 h-3.5" />
            <span>Press <kbd className="px-1 py-0.5 rounded bg-bg-base border border-border-subtle text-text-primary text-[10px] font-mono mx-0.5">Esc</kbd> to close</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-bg-panel border border-border-subtle text-text-primary hover:bg-bg-surface transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

export const KeyboardShortcutsModal = React.memo(KeyboardShortcutsModalInner);
