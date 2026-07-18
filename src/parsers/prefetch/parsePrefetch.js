/**
 * parsePrefetch.js
 * ----------------
 * Prefetch (.pf) artifact parser for the EvidenceFlow workbench.
 *
 * OWNER: [Prefetch parser owner — teammate's name here]
 *
 * ⚠️  STUB — This is a placeholder for the Prefetch parser owner.
 *     The function signature, import paths, and return shape are fixed.
 *     Fill in the implementation between the TODO markers.
 *     Do NOT change the function name or the return shape.
 *
 * CONTRACT REFERENCE: Section 7 — "Prefetch owner responsibilities":
 *   - Detect compressed (MAM\x04) vs raw (SCCA) and decompress if needed (XPRESS Huffman)
 *   - Branch on version byte (17/23/26/30/31 — different struct layouts)
 *   - Parse FileInformation → executable name, run count, last-run FILETIME(s)
 *   - Follow offset into filename-strings section for referenced file paths
 *
 * @param {ArrayBuffer} buffer    - Raw file bytes (pre-read by dispatcher)
 * @param {string}      fileName  - Original filename
 * @param {string}      fileHash  - SHA-256 hex (computed by dispatcher — do NOT recompute)
 * @param {string}      type      - 'PREFETCH_COMPRESSED' | 'PREFETCH_RAW'
 * @returns {ParseResult}          - Unified contract shape (Section 4)
 */

import { filetimeToEpochMs } from '../../utils/filetimeToEpochMs.js';
import { getSignificance    } from '../../utils/significanceLookup.js';

export function parsePrefetch(buffer, fileName, fileHash, type) {
  const view     = new DataView(buffer);
  const total    = buffer.byteLength;
  const findings = [];
  const errors   = [];

  // ------------------------------------------------------------------
  // STEP 1 — Re-validate signature (defensive)
  // ------------------------------------------------------------------
  // TODO: Check MAM\x04 or SCCA magic at offset 0

  // ------------------------------------------------------------------
  // STEP 2 — Decompress if PREFETCH_COMPRESSED (MAM\x04 → XPRESS Huffman)
  // ------------------------------------------------------------------
  // TODO: Implement XPRESS Huffman decompression for compressed prefetch

  // ------------------------------------------------------------------
  // STEP 3 — Read version byte and branch on struct layout
  // ------------------------------------------------------------------
  // TODO: Read version at offset 0 of decompressed buffer
  // Versions: 17 (WinXP), 23 (Vista/7), 26 (Win8), 30 (Win10), 31 (Win11)

  // ------------------------------------------------------------------
  // STEP 4 — Parse FileInformation
  // ------------------------------------------------------------------
  // TODO: executable name, run count, last-run FILETIME(s)

  // ------------------------------------------------------------------
  // STEP 5 — Parse filename strings section (referenced DLLs / files)
  // ------------------------------------------------------------------
  // TODO: follow offset from header into the strings array

  // ------------------------------------------------------------------
  // Return stub result
  // ------------------------------------------------------------------
  return {
    status:       'PARTIAL',
    fileName,
    fileHash,
    artifactType: 'PREFETCH',
    findings,
    errors: [
      ...errors,
      {
        field:  null,
        reason: '[STUB] Prefetch parser not yet implemented. ' +
                'Prefetch parser owner: see parsePrefetch.js TODO blocks.',
      },
    ],
  };
}
