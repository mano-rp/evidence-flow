import { useEffect, useCallback, useRef } from 'react';

// ─── Platform Detection ──────────────────────────────────────────────────────
const isMac = typeof navigator !== 'undefined' && /Mac|iPod|iPhone|iPad/.test(navigator.platform);

/**
 * Returns 'Cmd' on macOS, 'Ctrl' on other platforms.
 */
export function getPrimaryModLabel(): string {
  return isMac ? '⌘' : 'Ctrl';
}

// ─── Shortcut Definition (Single Source of Truth) ────────────────────────────

export interface ShortcutDef {
  /** Unique key for this shortcut (used for dedup and CSS targeting) */
  id: string;
  /** Human-readable label shown in the help modal */
  label: string;
  /** Category grouping for the help modal */
  category: 'Navigation' | 'Evidence' | 'Analysis' | 'Export' | 'Interface';
  /** The keyboard key (e.g. '1', 'f', 'Escape'). Matched via event.key. */
  key: string;
  /** Whether the primary modifier (Ctrl on Win/Linux, Cmd on Mac) is required */
  mod?: boolean;
  /** Whether Shift is required */
  shift?: boolean;
  /** Whether Alt/Option is required */
  alt?: boolean;
  /** Human-readable shortcut string for display (auto-generated if omitted) */
  displayKey?: string;
}

/**
 * Central registry of all keyboard shortcuts.
 * The help UI and the actual keyboard handlers both read from this array.
 */
export const SHORTCUTS: ShortcutDef[] = [
  // ── Navigation ──
  { id: 'view-raw',        label: 'Switch to Raw view',             category: 'Navigation', key: '1' },
  { id: 'view-timeline',   label: 'Switch to Timeline view',        category: 'Navigation', key: '2' },
  { id: 'view-density',    label: 'Switch to Activity Density view', category: 'Navigation', key: '3' },
  { id: 'view-stats',      label: 'Switch to Statistics view',      category: 'Navigation', key: '4' },
  { id: 'view-steg',       label: 'Switch to Steganography view',   category: 'Navigation', key: '5' },

  // ── Evidence ──
  { id: 'load-files',      label: 'Load evidence files',           category: 'Evidence', key: 'o', mod: true },
  { id: 'load-directory',  label: 'Load evidence directory',       category: 'Evidence', key: 'o', mod: true, shift: true },
  { id: 'clear-all',       label: 'Clear all evidence & reset',    category: 'Evidence', key: 'Backspace', mod: true, shift: true },
  { id: 'toggle-queue',    label: 'Toggle evidence queue panel',   category: 'Evidence', key: 'q' },

  // ── Analysis ──
  { id: 'focus-filter',    label: 'Focus search / filter input (active view or modal)', category: 'Analysis', key: 'k', mod: true },
  { id: 'focus-filter-alt', label: 'Focus search / filter input (alt)', category: 'Analysis', key: '/' },
  { id: 'toggle-notes',    label: 'Toggle analyst inspector panel', category: 'Analysis', key: 'i' },
  { id: 'close-panel',     label: 'Close panel / deselect finding', category: 'Analysis', key: 'Escape' },

  // ── Export ──
  { id: 'export-json',     label: 'Export selected as JSON',       category: 'Export', key: 'e', mod: true },
  { id: 'export-csv',      label: 'Export selected as CSV',        category: 'Export', key: 'e', mod: true, shift: true },
  { id: 'copy-json',       label: 'Copy selected JSON to clipboard', category: 'Export', key: 'c', mod: true, shift: true },

  // ── Interface ──
  { id: 'toggle-case-panel', label: 'Toggle case context panel',    category: 'Interface', key: 'c' },
  { id: 'toggle-theme',    label: 'Toggle light / dark theme',     category: 'Interface', key: 't' },
  { id: 'show-shortcuts',  label: 'Show keyboard shortcuts',       category: 'Interface', key: '/', mod: true },
];

/**
 * Generate a human-readable display string for a shortcut.
 */
export function formatShortcutDisplay(def: ShortcutDef): string {
  if (def.displayKey) return def.displayKey;
  const parts: string[] = [];
  if (def.mod) parts.push(getPrimaryModLabel());
  if (def.shift) parts.push('Shift');
  if (def.alt) parts.push(isMac ? 'Opt' : 'Alt');

  // Friendly key labels
  let keyLabel = def.key;
  if (keyLabel === 'Backspace') keyLabel = '⌫';
  else if (keyLabel === 'Escape') keyLabel = 'Esc';
  else if (keyLabel === '/') keyLabel = '/';
  else if (keyLabel.length === 1) keyLabel = keyLabel.toUpperCase();
  parts.push(keyLabel);

  return parts.join(' + ');
}

/**
 * Group shortcuts by category for the help modal.
 */
export function getShortcutsByCategory(): Record<string, ShortcutDef[]> {
  const grouped: Record<string, ShortcutDef[]> = {};
  for (const s of SHORTCUTS) {
    if (!grouped[s.category]) grouped[s.category] = [];
    grouped[s.category].push(s);
  }
  return grouped;
}

// ─── Shortcut Handler Map ────────────────────────────────────────────────────

export type ShortcutHandlerMap = Partial<Record<string, () => void>>;

/**
 * Returns true if the event target is a text input, textarea, select, or
 * contentEditable element where we should NOT intercept keyboard shortcuts.
 */
function isTextInputFocused(e: KeyboardEvent): boolean {
  const tag = (e.target as HTMLElement)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if ((e.target as HTMLElement)?.isContentEditable) return true;
  return false;
}

/**
 * Check whether a keyboard event matches a shortcut definition.
 */
function matchesShortcut(e: KeyboardEvent, def: ShortcutDef): boolean {
  // Modifier check: Ctrl on Win/Linux, Cmd (metaKey) on Mac
  const modRequired = !!def.mod;
  const modPressed = isMac ? e.metaKey : e.ctrlKey;
  if (modRequired !== modPressed) return false;

  // On Mac, when Cmd is pressed we should NOT require ctrlKey
  // On Win/Linux, when Ctrl is pressed we should NOT require metaKey
  if (isMac && e.ctrlKey && modRequired) return false;
  if (!isMac && e.metaKey && modRequired) return false;

  const shiftRequired = !!def.shift;
  if (shiftRequired !== e.shiftKey) return false;

  const altRequired = !!def.alt;
  if (altRequired !== e.altKey) return false;

  // Key match (case-insensitive for letters)
  return e.key.toLowerCase() === def.key.toLowerCase();
}

/**
 * React hook that registers global keyboard shortcut handlers.
 * 
 * @param handlers - A map from shortcut `id` to handler function.
 *   Only shortcuts with registered handlers will be intercepted.
 *   Handlers are called with `preventDefault()` already invoked.
 * @param enabled - Set to false to temporarily disable all shortcuts.
 */
export function useKeyboardShortcuts(
  handlers: ShortcutHandlerMap,
  enabled: boolean = true
): void {
  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (!enabled) return;

    // Find a matching shortcut definition
    for (const def of SHORTCUTS) {
      if (!matchesShortcut(e, def)) continue;

      const handler = handlersRef.current[def.id];
      if (!handler) continue;

      // If user is focused on a text input / search box and presses Escape, defocus (blur) it first
      if (def.key === 'Escape' && isTextInputFocused(e)) {
        e.preventDefault();
        e.stopPropagation();
        (e.target as HTMLElement)?.blur();
        (document.activeElement as HTMLElement)?.blur();
        return;
      }

      // For shortcuts that don't use a modifier, skip if user is typing in a text field
      if (!def.mod && def.key !== 'Escape' && isTextInputFocused(e)) continue;

      // For Ctrl+F (focus-filter), we want to override browser find
      // For other mod shortcuts while in text input, allow if the shortcut has mod
      if (def.mod && isTextInputFocused(e)) {
        // Allow mod shortcuts even in text inputs (Ctrl+E export, Ctrl+F focus, etc.)
        // These are explicit app-level actions
      }

      e.preventDefault();
      e.stopPropagation();
      handler();
      return;
    }
  }, [enabled]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [handleKeyDown]);
}
