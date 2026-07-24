export interface FindingKeyInput {
  fileHash?: string;
  artifactType?: string;
  field: string;
  offset: number;
}

const findingIdCache = new WeakMap<object, string>();

/**
 * Generates a stable, unique compound ID for a forensic finding.
 * Keyed by file hash (or artifact type), field name, and byte offset.
 * Stable across array sorting, filtering, and view switches.
 */
export function getFindingId(finding: FindingKeyInput): string {
  if (!finding) return 'finding-unknown-0';
  if (typeof finding === 'object' && finding !== null) {
    const cached = findingIdCache.get(finding);
    if (cached) return cached;
  }

  const source = finding.fileHash || finding.artifactType || 'finding';
  const id = `${source}-${finding.field}-${finding.offset}`;

  if (typeof finding === 'object' && finding !== null) {
    findingIdCache.set(finding, id);
  }

  return id;
}
