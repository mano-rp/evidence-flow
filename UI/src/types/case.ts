/**
 * EvidenceFlow Canonical Case Domain Model
 * ========================================
 * Schema Version: 1
 * 
 * Defines the canonical data structures for:
 * - Persistent browser-local cases (IndexedDB)
 * - Temporary in-memory investigations
 * - Future .evow import/export bundles
 */

export type CaseStatus = 'active' | 'archived' | 'completed' | 'draft';

export interface CaseMetadata {
  id: string;
  name: string;
  investigator?: string;
  description?: string;
  status: CaseStatus;
  createdAt: number;
  updatedAt: number;
  tags?: string[];
}

export interface CaseEvidenceItem {
  id: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  fileHash: string;
  addedAt: number;
  isSteg?: boolean;
}

export interface CaseFindingsData {
  artifacts: any[];
  stegArtifacts: any[];
  selectedHashes: string[];
  selectedStegHash?: string | null;
}

export interface AnalystFindingMetadata {
  noteText: string;
  mitreTechniques: string[];
  starred?: boolean;
}

export interface EFCase {
  schemaVersion: 1;
  metadata: CaseMetadata;
  evidence: CaseEvidenceItem[];
  findingsData: CaseFindingsData;
  analystNotes: Record<string, AnalystFindingMetadata>;
  mitreAssociations: {
    attachedTechniques: Record<string, string[]>;
    manualTechniques?: string[];
  };
  relationships?: any[];
  reportConfig?: any;
  isTemporary?: boolean;
}

export interface RecentCaseHeader {
  id: string;
  name: string;
  status: CaseStatus;
  investigator?: string;
  createdAt: number;
  updatedAt: number;
  evidenceCount: number;
  findingCount: number;
  starredCount: number;
  noteCount: number;
}

export interface CreateCaseParams {
  name: string;
  investigator?: string;
  description?: string;
  status?: CaseStatus;
  tags?: string[];
}
