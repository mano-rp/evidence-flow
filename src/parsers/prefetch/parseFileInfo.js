/**
 * parseFileInfo.js
 * ----------------
 * Parser for the SCCA FileInformation block, branching by format version.
 */

import { filetimeToEpochMs } from '../../utils/filetimeToEpochMs.js';
import { getSignificance } from '../../utils/significanceLookup.js';
import { inBounds } from './prefetchUtils.js';

/**
 * Parses version-dependent FileInformation structures (RunCount, LastRunTime(s), and FilenameStrings offset/size).
 * Appends findings and errors directly to the provided arrays.
 *
 * @param {number}    version   - SCCA format version
 * @param {number}    fi        - Absolute byte offset of the FileInformation block
 * @param {DataView}  sccaView  - Working DataView of the uncompressed SCCA payload
 * @param {number}    sccaTotal - Total byte length of the SCCA payload
 * @param {Array}     findings  - Target array to append findings to
 * @param {Array}     errors    - Target array to append errors to
 * @returns {{ filenameStringsOffset: number, filenameStringsSize: number }}
 */
export function parseFileInfo(version, fi, sccaView, sccaTotal, findings, errors) {
  let filenameStringsOffset = 0;
  let filenameStringsSize = 0;

  // --- FilenameStrings pointer (fileInfo+16 and +20) ---
  if (inBounds(fi + 16, 8, sccaTotal)) {
    filenameStringsOffset = sccaView.getUint32(fi + 16, true);
    filenameStringsSize = sccaView.getUint32(fi + 20, true);
  } else {
    errors.push({ field: 'FilenameStringsOffset', reason: `fileInfo+16 (abs ${fi + 16}) out of bounds.` });
  }

  // --- RunCount and LastRunTime(s) offsets — version-dependent ---
  let runCountRelOffset;
  let lastRunTimeRelOffset;
  let numRunTimes;

  if (version === 17) {
    lastRunTimeRelOffset = 36;
    runCountRelOffset = 52;
    numRunTimes = 1;
  } else if (version === 23) {
    lastRunTimeRelOffset = 44;
    runCountRelOffset = 68;
    numRunTimes = 1;
  } else if (version === 26) {
    lastRunTimeRelOffset = 44;
    runCountRelOffset = 68;
    numRunTimes = 8;
  } else {
    // v30, v31 — and unknown versions (best-effort)
    lastRunTimeRelOffset = 44;
    runCountRelOffset = 116;
    numRunTimes = 8;
  }

  // --- RunCount ---
  if (inBounds(fi + runCountRelOffset, 4, sccaTotal)) {
    const runCount = sccaView.getUint32(fi + runCountRelOffset, true);
    findings.push({
      timestamp: null,
      artifactType: 'PREFETCH',
      field: 'RunCount',
      value: String(runCount),
      offset: fi + runCountRelOffset,
      length: 4,
      significance: getSignificance('PREFETCH', 'RunCount'),
      confidence: 'HIGH',
    });
  } else {
    errors.push({ field: 'RunCount', reason: `RunCount at fileInfo+${runCountRelOffset} (abs ${fi + runCountRelOffset}) out of bounds.` });
  }

  // --- LastRunTime(s) ---
  // Win10/11/8 can store up to 8 run times; v17/23 store only 1.
  for (let i = 0; i < numRunTimes; i++) {
    const rtOffset = fi + lastRunTimeRelOffset + (i * 8);
    if (!inBounds(rtOffset, 8, sccaTotal)) break; // remaining slots out of bounds

    const low = sccaView.getUint32(rtOffset, true);
    const high = sccaView.getUint32(rtOffset + 4, true);
    const ts = filetimeToEpochMs(low, high);

    // Skip zero slots (unfilled entries in the 8-slot array)
    if (ts === null && i > 0) continue;

    findings.push({
      timestamp: ts,
      artifactType: 'PREFETCH',
      field: numRunTimes === 1 ? 'LastRunTime' : `LastRunTime_${i}`,
      value: ts ? new Date(ts).toISOString() : 'null/unset',
      offset: rtOffset,
      length: 8,
      significance: getSignificance('PREFETCH', 'LastRunTime'),
      confidence: ts ? 'HIGH' : 'LOW',
    });
  }

  return { filenameStringsOffset, filenameStringsSize };
}
