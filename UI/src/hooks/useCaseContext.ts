import { useState, useCallback, useEffect, useRef } from 'react';
import type {
  EFCase,
  CaseMetadata,
  CreateCaseParams,
  RecentCaseHeader,
  CaseEvidenceItem,
  AnalystFindingMetadata,
} from '../types/case';
import {
  createNewCaseObject,
  createTemporaryCaseObject,
} from '../utils/caseSerialization';
import {
  saveCaseToDB,
  getCaseFromDB,
  getRecentCaseHeadersFromDB,
  deleteCaseFromDB,
} from '../services/caseRepository';

export function useCaseContext() {
  const [currentCase, setCurrentCase] = useState<EFCase | null>(null);
  const [recentCases, setRecentCases] = useState<RecentCaseHeader[]>([]);
  const [isLoadingCases, setIsLoadingCases] = useState<boolean>(true);
  const [caseError, setCaseError] = useState<string | null>(null);

  const currentCaseRef = useRef(currentCase);
  currentCaseRef.current = currentCase;

  // Load recent cases on mount
  const refreshRecentCases = useCallback(async () => {
    setIsLoadingCases(true);
    try {
      const headers = await getRecentCaseHeadersFromDB();
      setRecentCases(headers);
    } catch (err) {
      console.error('Failed to load recent cases', err);
    } finally {
      setIsLoadingCases(false);
    }
  }, []);

  useEffect(() => {
    refreshRecentCases();
  }, [refreshRecentCases]);

  /**
   * Start a new persistent case.
   */
  const startNewCase = useCallback(async (params: CreateCaseParams): Promise<EFCase> => {
    setCaseError(null);
    const newCase = createNewCaseObject(params);
    try {
      await saveCaseToDB(newCase);
      setCurrentCase(newCase);
      await refreshRecentCases();
      return newCase;
    } catch (err: any) {
      const msg = err?.message || 'Failed to create new case';
      setCaseError(msg);
      throw new Error(msg);
    }
  }, [refreshRecentCases]);

  /**
   * Start an in-memory temporary investigation.
   */
  const startTemporaryInvestigation = useCallback((): EFCase => {
    setCaseError(null);
    const tempCase = createTemporaryCaseObject();
    setCurrentCase(tempCase);
    return tempCase;
  }, []);

  /**
   * Load an existing persistent case by ID.
   */
  const loadCase = useCallback(async (id: string): Promise<EFCase | null> => {
    setCaseError(null);
    setIsLoadingCases(true);
    try {
      const loaded = await getCaseFromDB(id);
      if (!loaded) {
        setCaseError('Case not found');
        return null;
      }
      setCurrentCase(loaded);
      return loaded;
    } catch (err: any) {
      const msg = err?.message || 'Failed to load case';
      setCaseError(msg);
      return null;
    } finally {
      setIsLoadingCases(false);
    }
  }, []);

  /**
   * Close current case and return to Home Screen.
   */
  const closeCase = useCallback(() => {
    currentCaseRef.current = null;
    setCurrentCase(null);
    setCaseError(null);
    refreshRecentCases();
  }, [refreshRecentCases]);

  /**
   * Save a temporary investigation as a persistent case.
   */
  const saveTemporaryAsCase = useCallback(async (params?: Partial<CreateCaseParams>): Promise<EFCase> => {
    if (!currentCaseRef.current) {
      throw new Error('No active investigation to save');
    }

    const now = Date.now();
    const existing = currentCaseRef.current;

    const metadata: CaseMetadata = {
      ...existing.metadata,
      id: existing.isTemporary ? `case_${now}_${Math.random().toString(36).substring(2, 9)}` : existing.metadata.id,
      name: params?.name?.trim() || (existing.metadata.name.startsWith('Temporary Investigation') ? `Case ${new Date(now).toLocaleDateString()}` : existing.metadata.name),
      investigator: params?.investigator?.trim() || existing.metadata.investigator || '',
      description: params?.description?.trim() || existing.metadata.description || '',
      status: params?.status || 'active',
      updatedAt: now,
      tags: params?.tags || existing.metadata.tags?.filter(t => t !== 'Temporary') || [],
    };

    const persistentCase: EFCase = {
      ...existing,
      metadata,
      isTemporary: false,
    };

    try {
      await saveCaseToDB(persistentCase);
      setCurrentCase(persistentCase);
      await refreshRecentCases();
      return persistentCase;
    } catch (err: any) {
      const msg = err?.message || 'Failed to save temporary investigation as case';
      setCaseError(msg);
      throw new Error(msg);
    }
  }, [refreshRecentCases]);

  /**
   * Delete a persistent case by ID.
   */
  const deleteCase = useCallback(async (id: string): Promise<void> => {
    try {
      await deleteCaseFromDB(id);
      if (currentCaseRef.current?.metadata.id === id) {
        setCurrentCase(null);
      }
      await refreshRecentCases();
    } catch (err: any) {
      setCaseError(err?.message || 'Failed to delete case');
    }
  }, [refreshRecentCases]);

  /**
   * Update case metadata (name, description, status, investigator).
   */
  const updateMetadata = useCallback(async (updates: Partial<CaseMetadata>) => {
    if (!currentCaseRef.current) return;
    const updatedCase: EFCase = {
      ...currentCaseRef.current,
      metadata: {
        ...currentCaseRef.current.metadata,
        ...updates,
        updatedAt: Date.now(),
      },
    };

    setCurrentCase(updatedCase);
    if (!updatedCase.isTemporary) {
      await saveCaseToDB(updatedCase);
      await refreshRecentCases();
    }
  }, [refreshRecentCases]);

  /**
   * Synchronize workbench state into the active case domain model and auto-save if persistent.
   */
  const syncWorkbenchState = useCallback(async (
    artifacts: any[],
    stegArtifacts: any[],
    selectedHashes: Set<string> | string[],
    selectedStegHash: string | null,
    analystNotes: Record<string, AnalystFindingMetadata>
  ) => {
    if (!currentCaseRef.current) return;

    const hashArray = Array.isArray(selectedHashes) ? selectedHashes : Array.from(selectedHashes);

    // Rebuild evidence metadata list
    const evidence: CaseEvidenceItem[] = [];
    for (const art of artifacts) {
      if (art && art.fileHash) {
        evidence.push({
          id: art.fileHash,
          fileName: art.fileName || 'Unknown File',
          fileSize: art.fileSize || 0,
          fileType: art.artifactType || art.fileType || 'UNKNOWN',
          fileHash: art.fileHash,
          addedAt: art.addedAt || Date.now(),
          isSteg: false,
        });
      }
    }
    for (const steg of stegArtifacts) {
      if (steg && steg.fileHash) {
        evidence.push({
          id: steg.fileHash,
          fileName: steg.fileName || 'Steg Image',
          fileSize: steg.fileSize || 0,
          fileType: 'IMAGE_STEG',
          fileHash: steg.fileHash,
          addedAt: steg.addedAt || Date.now(),
          isSteg: true,
        });
      }
    }

    // Extract attached techniques mapping from analyst notes
    const attachedTechniques: Record<string, string[]> = {};
    if (analystNotes) {
      for (const [findingId, meta] of Object.entries(analystNotes)) {
        if (meta.mitreTechniques && meta.mitreTechniques.length > 0) {
          attachedTechniques[findingId] = meta.mitreTechniques;
        }
      }
    }

    const updatedCase: EFCase = {
      ...currentCaseRef.current,
      metadata: {
        ...currentCaseRef.current.metadata,
        updatedAt: Date.now(),
      },
      evidence,
      findingsData: {
        artifacts,
        stegArtifacts,
        selectedHashes: hashArray,
        selectedStegHash,
      },
      analystNotes: analystNotes || {},
      mitreAssociations: {
        attachedTechniques,
      },
    };

    setCurrentCase(updatedCase);

    if (!updatedCase.isTemporary) {
      try {
        await saveCaseToDB(updatedCase);
      } catch (err) {
        console.error('Failed to auto-save persistent case', err);
      }
    }
  }, []);

  return {
    currentCase,
    recentCases,
    isLoadingCases,
    caseError,
    startNewCase,
    startTemporaryInvestigation,
    loadCase,
    closeCase,
    saveTemporaryAsCase,
    deleteCase,
    updateMetadata,
    syncWorkbenchState,
    refreshRecentCases,
  };
}
