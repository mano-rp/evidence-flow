/**
 * parseRegistry.js
 * ----------------
 * Windows Registry hive (.dat / .hiv) parser for the EvidenceFlow workbench.
 *
 * OWNER: [Registry parser owner — teammate's name here]
 *
 * ⚠️  STUB — This is a placeholder for the Registry parser owner.
 *     The function signature, import paths, and return shape are fixed.
 *     Fill in the implementation between the TODO markers.
 *     Do NOT change the function name or the return shape.
 *
 * CONTRACT REFERENCE: Section 7 — "Registry hive owner responsibilities":
 *   - Parse `regf` header (4KB) → last-write FILETIME, root key cell offset
 *   - Recursive walk from root `nk` cell through `HBIN` blocks
 *   - Handle `vk` (value) cells — watch inline vs. external data storage split
 *   - Handle `lf`/`lh`/`ri` subkey index cells (layout varies by subkey count)
 *   - Bounds-check and cycle-guard the recursion — malformed synthetic file must
 *     NOT infinite-loop or crash
 *
 * @param {ArrayBuffer} buffer   - Raw file bytes (pre-read by dispatcher)
 * @param {string}      fileName - Original filename
 * @param {string}      fileHash - SHA-256 hex (computed by dispatcher — do NOT recompute)
 * @returns {ParseResult}         - Unified contract shape (Section 4)
 */

import { filetimeToEpochMs } from '../../utils/filetimeToEpochMs.js';
import { getSignificance    } from '../../utils/significanceLookup.js';

export function parseRegistry(buffer, fileName, fileHash) {
  const view     = new DataView(buffer);
  const total    = buffer.byteLength;
  const findings = [];
  const errors   = [];

  // ------------------------------------------------------------------
  // STEP 1 — Re-validate "regf" signature (defensive)
  // ------------------------------------------------------------------
  // TODO: Check ASCII "regf" at offset 0

  // ------------------------------------------------------------------
  // STEP 2 — Parse the regf header (first 4096 bytes)
  // ------------------------------------------------------------------
  // TODO: last-write FILETIME at offset 12 (8 bytes)
  // TODO: root key cell offset at offset 36 (4 bytes) — relative to first HBIN

  // ------------------------------------------------------------------
  // STEP 3 — Walk HBIN blocks and parse nk/vk/lf/lh/ri cells
  // ------------------------------------------------------------------
  // TODO: Recursive tree walk; use a visited-offset Set for cycle detection

  // ------------------------------------------------------------------
  // STEP 4 — Extract key names, value names, value data, last-write times
  // ------------------------------------------------------------------
  // TODO: Each nk/vk cell → findings[] entry

  // ------------------------------------------------------------------
  // Return stub result
  // ------------------------------------------------------------------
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
        reason: '[STUB] Registry parser not yet implemented. ' +
                'Registry parser owner: see parseRegistry.js TODO blocks.',
      },
    ],
  };
}
