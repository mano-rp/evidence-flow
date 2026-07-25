import type {
  EFCase,
  CaseMetadata,
  CreateCaseParams,
  RecentCaseHeader,
} from '../types/case';

export const CURRENT_SCHEMA_VERSION = 1;

/**
 * Generate a unique ID string for a case.
 */
export function generateCaseId(): string {
  const timestamp = Date.now();
  const randomSuffix = Math.random().toString(36).substring(2, 9);
  return `case_${timestamp}_${randomSuffix}`;
}

/**
 * Create a new persistent EFCase instance initialized with default values.
 */
export function createNewCaseObject(params: CreateCaseParams): EFCase {
  const now = Date.now();
  const caseId = generateCaseId();

  const metadata: CaseMetadata = {
    id: caseId,
    name: params.name.trim() || `Investigation ${new Date(now).toLocaleDateString()}`,
    investigator: params.investigator?.trim() || '',
    description: params.description?.trim() || '',
    status: params.status || 'active',
    createdAt: now,
    updatedAt: now,
    tags: params.tags || [],
  };

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    metadata,
    evidence: [],
    findingsData: {
      artifacts: [],
      stegArtifacts: [],
      selectedHashes: [],
      selectedStegHash: null,
    },
    analystNotes: {},
    mitreAssociations: {
      attachedTechniques: {},
    },
    relationships: [],
    isTemporary: false,
  };
}

/**
 * Create an in-memory Temporary Investigation case instance.
 */
export function createTemporaryCaseObject(): EFCase {
  const now = Date.now();
  const caseId = `temp_${now}_${Math.random().toString(36).substring(2, 6)}`;

  const metadata: CaseMetadata = {
    id: caseId,
    name: `Temporary Investigation (${new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`,
    investigator: '',
    description: 'In-memory investigation session',
    status: 'draft',
    createdAt: now,
    updatedAt: now,
    tags: ['Temporary'],
  };

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    metadata,
    evidence: [],
    findingsData: {
      artifacts: [],
      stegArtifacts: [],
      selectedHashes: [],
      selectedStegHash: null,
    },
    analystNotes: {},
    mitreAssociations: {
      attachedTechniques: {},
    },
    relationships: [],
    isTemporary: true,
  };
}

/**
 * Safely serialize EFCase to JSON string.
 */
export function serializeCase(efCase: EFCase): string {
  // Strip temporary flag prior to serialization/saving if appropriate
  const cleanCase: EFCase = {
    ...efCase,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    metadata: {
      ...efCase.metadata,
      updatedAt: Date.now(),
    },
  };
  return JSON.stringify(cleanCase);
}

/**
 * Deserialize JSON string to EFCase, performing schema migrations if necessary.
 */
export function deserializeCase(jsonString: string): EFCase {
  try {
    const rawData = JSON.parse(jsonString);
    return migrateCase(rawData);
  } catch (err) {
    console.error('Failed to deserialize EFCase JSON', err);
    throw new Error('Invalid case JSON structure');
  }
}

/**
 * Schema versioning & migration readiness handler.
 */
export function migrateCase(rawData: any): EFCase {
  if (!rawData || typeof rawData !== 'object') {
    throw new Error('Invalid case data payload');
  }

  const version = rawData.schemaVersion || 1;

  // Handle version 1 normalization
  if (version === 1) {
    const metadata: CaseMetadata = {
      id: rawData.metadata?.id || generateCaseId(),
      name: rawData.metadata?.name || 'Untitled Case',
      investigator: rawData.metadata?.investigator || '',
      description: rawData.metadata?.description || '',
      status: rawData.metadata?.status || 'active',
      createdAt: rawData.metadata?.createdAt || Date.now(),
      updatedAt: rawData.metadata?.updatedAt || Date.now(),
      tags: Array.isArray(rawData.metadata?.tags) ? rawData.metadata.tags : [],
    };

    const evidence = Array.isArray(rawData.evidence) ? rawData.evidence : [];

    const findingsData = {
      artifacts: Array.isArray(rawData.findingsData?.artifacts) ? rawData.findingsData.artifacts : [],
      stegArtifacts: Array.isArray(rawData.findingsData?.stegArtifacts) ? rawData.findingsData.stegArtifacts : [],
      selectedHashes: Array.isArray(rawData.findingsData?.selectedHashes) ? rawData.findingsData.selectedHashes : [],
      selectedStegHash: rawData.findingsData?.selectedStegHash || null,
    };

    const analystNotes = rawData.analystNotes && typeof rawData.analystNotes === 'object' ? rawData.analystNotes : {};

    const mitreAssociations = {
      attachedTechniques: rawData.mitreAssociations?.attachedTechniques || {},
      manualTechniques: rawData.mitreAssociations?.manualTechniques || [],
    };

    return {
      schemaVersion: 1,
      metadata,
      evidence,
      findingsData,
      analystNotes,
      mitreAssociations,
      relationships: Array.isArray(rawData.relationships) ? rawData.relationships : [],
      reportConfig: rawData.reportConfig || null,
      isTemporary: Boolean(rawData.isTemporary),
    };
  }

  // Future versions can be handled here (version > 1)
  throw new Error(`Unsupported case schema version: ${version}`);
}

/**
 * Derive a concise RecentCaseHeader summary from a full EFCase instance.
 */
export function deriveRecentCaseHeader(efCase: EFCase): RecentCaseHeader {
  let findingCount = 0;
  if (efCase.findingsData?.artifacts) {
    for (const art of efCase.findingsData.artifacts) {
      if (art.findings) {
        findingCount += art.findings.length;
      } else if (art.parsed?.findings) {
        findingCount += art.parsed.findings.length;
      }
    }
  }

  let noteCount = 0;
  let starredCount = 0;
  if (efCase.analystNotes) {
    for (const meta of Object.values(efCase.analystNotes)) {
      if (meta.noteText && meta.noteText.trim().length > 0) {
        noteCount++;
      }
      if (meta.starred) {
        starredCount++;
      }
    }
  }

  return {
    id: efCase.metadata.id,
    name: efCase.metadata.name,
    status: efCase.metadata.status,
    investigator: efCase.metadata.investigator,
    createdAt: efCase.metadata.createdAt,
    updatedAt: efCase.metadata.updatedAt,
    evidenceCount: (efCase.evidence?.length || 0) + (efCase.findingsData?.stegArtifacts?.length || 0),
    findingCount,
    starredCount,
    noteCount,
  };
}
