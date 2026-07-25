import { useState, useCallback, useRef } from 'react';

export interface AnalystFindingMetadata {
  noteText: string;
  mitreTechniques: string[]; // Array of attached ATT&CK technique IDs (e.g. ["T1204.002", "T1059.001"])
  starred?: boolean;
}

const DEFAULT_META: AnalystFindingMetadata = Object.freeze({ noteText: '', mitreTechniques: [] });

export function useAnalystMetadata() {
  const [metadata, setMetadata] = useState<Record<string, AnalystFindingMetadata>>({});
  const metadataRef = useRef(metadata);
  metadataRef.current = metadata;

  const getMetadata = useCallback((findingId: string): AnalystFindingMetadata => {
    if (!findingId) return DEFAULT_META;
    return metadataRef.current[findingId] || DEFAULT_META;
  }, []);

  const updateNote = useCallback((findingId: string, noteText: string) => {
    if (!findingId) return;
    setMetadata(prev => {
      const existing = prev[findingId] || DEFAULT_META;
      return {
        ...prev,
        [findingId]: { ...existing, noteText }
      };
    });
  }, []);

  const toggleStar = useCallback((findingId: string) => {
    if (!findingId) return;
    setMetadata(prev => {
      const existing = prev[findingId] || DEFAULT_META;
      return {
        ...prev,
        [findingId]: {
          ...existing,
          starred: !existing.starred
        }
      };
    });
  }, []);

  const attachTechnique = useCallback((findingId: string, techniqueId: string) => {
    if (!findingId || !techniqueId) return;
    setMetadata(prev => {
      const existing = prev[findingId] || DEFAULT_META;
      if (existing.mitreTechniques.includes(techniqueId)) {
        return prev; // Prevent duplicates
      }
      return {
        ...prev,
        [findingId]: {
          ...existing,
          mitreTechniques: [...existing.mitreTechniques, techniqueId]
        }
      };
    });
  }, []);

  const detachTechnique = useCallback((findingId: string, techniqueId: string) => {
    if (!findingId || !techniqueId) return;
    setMetadata(prev => {
      const existing = prev[findingId];
      if (!existing || !existing.mitreTechniques.includes(techniqueId)) {
        return prev;
      }
      return {
        ...prev,
        [findingId]: {
          ...existing,
          mitreTechniques: existing.mitreTechniques.filter(id => id !== techniqueId)
        }
      };
    });
  }, []);

  const resetAllMetadata = useCallback(() => {
    setMetadata({});
  }, []);

  const restoreMetadata = useCallback((savedMeta: Record<string, AnalystFindingMetadata>) => {
    setMetadata(savedMeta || {});
  }, []);

  return {
    metadata,
    getMetadata,
    updateNote,
    toggleStar,
    attachTechnique,
    detachTechnique,
    resetAllMetadata,
    restoreMetadata,
  };
}
