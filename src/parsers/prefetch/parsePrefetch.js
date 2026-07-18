/**
 * parsePrefetch.js
 * ----------------
 * Prefetch (.pf) artifact parser for the EvidenceFlow workbench.
 *
 * OWNER: Mano
 *
 * CONTRACT REFERENCE: Section 7 — "Prefetch owner responsibilities":
 *   - Detect compressed (MAM\x04) vs raw (SCCA) and decompress if needed (XPRESS Huffman)
 *   - Branch on version byte (17/23/26/30/31 — different struct layouts)
 *   - Parse FileInformation → executable name, run count, last-run FILETIME(s)
 *   - Follow offset into filename-strings section for referenced file paths
 *
 * REFERENCES:
 *   [libscca]  https://github.com/libyal/libscca/blob/main/documentation/Windows%20Prefetch%20File%20Format.asciidoc
 *   [MSDN-MCA] https://github.com/msuhanov/dfir/blob/master/Windows%20prefetch%20file%20format.md
 *   [XPRESS]   https://docs.microsoft.com/en-us/openspecs/windows_protocols/ms-xca
 *
 * @param {ArrayBuffer} buffer    - Raw file bytes (pre-read by dispatcher)
 * @param {string}      fileName  - Original filename
 * @param {string}      fileHash  - SHA-256 hex (computed by dispatcher — do NOT recompute)
 * @param {string}      type      - 'PREFETCH_COMPRESSED' | 'PREFETCH_RAW'
 * @returns {ParseResult}          - Unified contract shape (Section 4)
 */

import { filetimeToEpochMs } from '../../utils/filetimeToEpochMs.js';
import { getSignificance    } from '../../utils/significanceLookup.js';

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** MAM\x04 magic — first 4 bytes of a Win10+ compressed prefetch */
const MAGIC_COMPRESSED = 0x4D414D04; // "MAM\x04" big-endian

/** SCCA magic — first 4 bytes of an uncompressed prefetch */
const MAGIC_RAW = 0x53434341; // "SCCA" big-endian

/** Minimum valid file size — MAM header (8) or SCCA header (84) */
const MIN_FILE_SIZE = 8;

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Safe bounds check before any DataView read.
 * @param {number} offset
 * @param {number} fieldSize
 * @param {number} totalSize
 * @returns {boolean}
 */
function inBounds(offset, fieldSize, totalSize) {
  return offset >= 0 && (offset + fieldSize) <= totalSize;
}

/**
 * Read a null-terminated UTF-16LE string from a DataView.
 * Used for the ExecutableName field in the SCCA header (60-byte field, null-padded).
 *
 * @param {DataView} view
 * @param {number}   offset    - Byte offset of the first UTF-16LE code unit
 * @param {number}   maxBytes  - Maximum number of bytes to scan (field length)
 * @param {number}   totalSize - buffer.byteLength (for bounds guard)
 * @returns {string}
 */
function readUtf16leFixed(view, offset, maxBytes, totalSize) {
  let str = '';
  const limit = Math.min(offset + maxBytes, totalSize);
  for (let i = offset; i + 1 < limit; i += 2) {
    const cp = view.getUint16(i, true);
    if (cp === 0) break; // null terminator
    str += String.fromCodePoint(cp);
  }
  return str;
}

// ---------------------------------------------------------------------------
// STEP 1 — Signature constants and validation helper (used inside parsePrefetch)
// ---------------------------------------------------------------------------

/**
 * Validate the magic bytes at offset 0.
 * Returns 'COMPRESSED', 'RAW', or null if neither matches.
 *
 * @param {DataView} view
 * @param {number}   total - buffer.byteLength
 * @returns {'COMPRESSED'|'RAW'|null}
 */
function validateMagic(view, total) {
  if (!inBounds(0, 4, total)) return null;
  const magic = view.getUint32(0, false); // big-endian for ASCII comparison
  if (magic === MAGIC_COMPRESSED) return 'COMPRESSED';
  if (magic === MAGIC_RAW)        return 'RAW';
  return null;
}

// ---------------------------------------------------------------------------
// Main parser function (contract-named: parsePrefetch)
// ---------------------------------------------------------------------------

/**
 * Parse a Windows Prefetch (.pf) file.
 *
 * @param {ArrayBuffer} buffer   - Raw file bytes
 * @param {string}      fileName - Original filename (for the result shape)
 * @param {string}      fileHash - SHA-256 hex string (computed by dispatcher)
 * @param {string}      type     - 'PREFETCH_COMPRESSED' | 'PREFETCH_RAW'
 * @returns {ParseResult}        - Unified contract shape (Section 4)
 */
export function parsePrefetch(buffer, fileName, fileHash, type) {
  const view     = new DataView(buffer);
  const total    = buffer.byteLength;
  const findings = [];
  const errors   = [];

  // ------------------------------------------------------------------
  // STEP 1 — Re-validate signature (defensive — dispatcher already routed)
  // ------------------------------------------------------------------
  if (total < MIN_FILE_SIZE) {
    return {
      status:       'FAILED',
      fileName,
      fileHash,
      artifactType: 'PREFETCH',
      findings:     [],
      errors: [{ field: null, reason: `File too small (${total} bytes) — cannot be a valid Prefetch file.` }],
    };
  }

  const detectedMagic = validateMagic(view, total);
  if (detectedMagic === null) {
    const got = view.getUint32(0, false).toString(16).toUpperCase().padStart(8, '0');
    return {
      status:       'FAILED',
      fileName,
      fileHash,
      artifactType: 'PREFETCH',
      findings:     [],
      errors: [{ field: null, reason: `Invalid Prefetch magic: expected MAM\\x04 (0x4D414D04) or SCCA (0x53434341), got 0x${got}.` }],
    };
  }

  // ------------------------------------------------------------------
  // Determine final status and return (placeholder until later steps fill findings/errors)
  // ------------------------------------------------------------------
  const status =
    errors.length === 0 && findings.length > 0 ? 'OK'      :
    errors.length > 0  && findings.length > 0  ? 'PARTIAL' :
    errors.length > 0  && findings.length === 0 ? 'FAILED'  :
    'PARTIAL';

  return {
    status,
    fileName,
    fileHash,
    artifactType: 'PREFETCH',
    findings,
    errors,
  };
}
