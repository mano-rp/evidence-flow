import { useState, useCallback } from 'react';

export interface AnalystFindingMetadata {
  noteText: string;
  mitreTechniques: string[]; // Array of attached ATT&CK technique IDs (e.g. ["T1204.002", "T1059.001"])
  starred?: boolean;
}

export function useAnalystMetadata() {
  const [metadata, setMetadata] = useState<Record<string, AnalystFindingMetadata>>({});

  const getMetadata = useCallback((findingId: string): AnalystFindingMetadata => {
    return metadata[findingId] || { noteText: '', mitreTechniques: [] };
  }, [metadata]);

  const updateNote = useCallback((findingId: string, noteText: string) => {
    setMetadata(prev => {
      const existing = prev[findingId] || { noteText: '', mitreTechniques: [] };
      return {
        ...prev,
        [findingId]: { ...existing, noteText }
      };
    });
  }, []);

  const toggleStar = useCallback((findingId: string) => {
    if (!findingId) return;
    setMetadata(prev => {
      const existing = prev[findingId] || { noteText: '', mitreTechniques: [] };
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
      const existing = prev[findingId] || { noteText: '', mitreTechniques: [] };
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
