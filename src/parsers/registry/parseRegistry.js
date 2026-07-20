import { filetimeToEpochMs } from '../../utils/filetimeToEpochMs.js';
import { getSignificance    } from '../../utils/significanceLookup.js';

export function parseRegistry(buffer, fileName, fileHash) {
  const view     = new DataView(buffer);
  const total    = buffer.byteLength;
  const findings = [];
  const errors   = [];

  return {
    status:       'PARTIAL',
    fileName,
    fileHash,
    artifactType: 'REGISTRY',
    findings,
    errors: [
      ...errors,
      {
        field:  null,
        reason: '[STUB] Registry parser not yet implemented.',
      },
    ],
  };
}
