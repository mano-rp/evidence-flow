export interface FindingKeyInput {
  fileHash?: string;
  artifactType?: string;
  field: string;
  offset: number;
}

/**
 * Generates a stable, unique compound ID for a forensic finding.
 * Keyed by file hash (or artifact type), field name, and byte offset.
 * Stable across array sorting, filtering, and view switches.
 */
export function getFindingId(finding: FindingKeyInput): string {
  const source = finding.fileHash || finding.artifactType || 'finding';
  return `${source}-${finding.field}-${finding.offset}`;
}
