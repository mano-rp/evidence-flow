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
 *   [MS-XCA]   https://docs.microsoft.com/en-us/openspecs/windows_protocols/ms-xca
 *   [mam-fmt]  https://github.com/libyal/libscca/blob/main/documentation/Windows%20Prefetch%20File%20Format.asciidoc#compression
 *
 * @param {ArrayBuffer} buffer    - Raw file bytes (pre-read by dispatcher)
 * @param {string}      fileName  - Original filename
 * @param {string}      fileHash  - SHA-256 hex (computed by dispatcher — do NOT recompute)
 * @param {string}      type      - 'PREFETCH_COMPRESSED' | 'PREFETCH_RAW'
 * @returns {ParseResult}          - Unified contract shape (Section 4)
 */

import { filetimeToEpochMs } from '../../utils/filetimeToEpochMs.js';
import { getSignificance } from '../../utils/significanceLookup.js';
import { decompressMAM } from './decompressMAM.js';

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
  if (inBounds(0, 4, total)) {
    const magicCompressed = view.getUint32(0, false);
    if (magicCompressed === MAGIC_COMPRESSED) return 'COMPRESSED';
  }
  if (inBounds(4, 4, total)) {
    const magicRaw = view.getUint32(4, false);
    if (magicRaw === MAGIC_RAW) return 'RAW';
  }
  return null;
}

// ---------------------------------------------------------------------------
// STEP 2 — XPRESS Huffman decompressor ([MS-XCA] §2.2)
// ---------------------------------------------------------------------------
// Win10+ Prefetch files are wrapped in a MAM header and compressed with
// XPRESS Huffman. The implementation has been refactored out to
// ./decompressMAM.js.
// ---------------------------------------------------------------------------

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
  const view = new DataView(buffer);
  const total = buffer.byteLength;
  const findings = [];
  const errors = [];

  // ------------------------------------------------------------------
  // STEP 1 — Re-validate signature (defensive — dispatcher already routed)
  // ------------------------------------------------------------------
  if (total < MIN_FILE_SIZE) {
    return {
      status: 'FAILED',
      fileName,
      fileHash,
      artifactType: 'PREFETCH',
      findings: [],
      errors: [{ field: null, reason: `File too small (${total} bytes) — cannot be a valid Prefetch file.` }],
    };
  }

  const detectedMagic = validateMagic(view, total);
  if (detectedMagic === null) {
    const got = view.getUint32(0, false).toString(16).toUpperCase().padStart(8, '0');
    return {
      status: 'FAILED',
      fileName,
      fileHash,
      artifactType: 'PREFETCH',
      findings: [],
      errors: [{ field: null, reason: `Invalid Prefetch magic: expected MAM\\x04 (0x4D414D04) or SCCA (0x53434341), got 0x${got}.` }],
    };
  }

  // ------------------------------------------------------------------
  // STEP 2 — Decompress if PREFETCH_COMPRESSED (MAM\x04 → XPRESS Huffman)
  // ------------------------------------------------------------------
  // After this block, `scca` is always an ArrayBuffer starting with "SCCA"
  // and `sccaView` / `sccaTotal` are our working DataView / length.
  let scca;
  let uncompressedSize = null; // null for raw files

  if (detectedMagic === 'COMPRESSED') {
    try {
      const result = decompressMAM(buffer);
      scca = result.decompressed;
      uncompressedSize = result.uncompressedSize;
    } catch (decompErr) {
      return {
        status: 'FAILED',
        fileName,
        fileHash,
        artifactType: 'PREFETCH',
        findings: [],
        errors: [{ field: null, reason: `MAM/XPRESS decompression failed: ${decompErr.message}` }],
      };
    }
  } else {
    // Already raw SCCA — work directly on the original buffer
    scca = buffer;
  }

  const sccaView = new DataView(scca);
  const sccaTotal = scca.byteLength;

  // Sanity-check decompressed SCCA signature
  if (!inBounds(4, 4, sccaTotal) || sccaView.getUint32(4, false) !== MAGIC_RAW) {
    const got = inBounds(4, 4, sccaTotal)
      ? sccaView.getUint32(4, false).toString(16).toUpperCase().padStart(8, '0')
      : '<truncated>';
    return {
      status: 'FAILED',
      fileName,
      fileHash,
      artifactType: 'PREFETCH',
      findings: [],
      errors: [{ field: null, reason: `Decompressed buffer does not contain SCCA at offset 4 — got 0x${got}. File may be corrupt.` }],
    };
  }


  // ------------------------------------------------------------------
  // STEP 3 — Read version byte and branch on struct layout
  // ------------------------------------------------------------------
  // The version DWORD sits at SCCA offset 0.
  // Versions: 17 (XP), 23 (Vista/7), 26 (Win8/8.1), 30 (Win10), 31 (Win11)
  // All versions ≥ 23 share the same FileInformation layout except for the
  // number of run times (1 for v23, 8 for v26/30/31) and the RunCount offset.
  // ------------------------------------------------------------------

  if (!inBounds(0, 4, sccaTotal)) {
    return {
      status: 'FAILED',
      fileName,
      fileHash,
      artifactType: 'PREFETCH',
      findings: [],
      errors: [{ field: null, reason: 'SCCA buffer too small to read version field at offset 0.' }],
    };
  }

  const version = sccaView.getUint32(0, true);
  const SUPPORTED_VERSIONS = new Set([17, 23, 26, 30, 31]);

  findings.push({
    timestamp: null,
    artifactType: 'PREFETCH',
    field: 'Version',
    value: `${version}`,
    offset: 0,
    length: 4,
    significance: getSignificance('PREFETCH', 'Version'),
    confidence: SUPPORTED_VERSIONS.has(version) ? 'HIGH' : 'LOW',
  });

  if (!SUPPORTED_VERSIONS.has(version)) {
    errors.push({
      field: 'Version',
      reason: `Unknown Prefetch version ${version} — struct layout unrecognised. Parsing continues on a best-effort basis.`,
    });
  }

  // ------------------------------------------------------------------
  // STEP 4 — Parse FileInformation
  // ------------------------------------------------------------------
  // Fixed-offset SCCA header fields (same across all versions):
  //   [0]   SCCA signature (4)
  //   [4]   Version        (4)
  //   [8]   File size      (4)
  //   [12]  Unknown        (4)
  //   [16]  Executable name (60 bytes, UTF-16LE, null-padded)
  //   [76]  Prefetch hash  (4)
  //   [80]  FileInformation offset (4) — relative to start of SCCA
  //   [84]  FileInformation length (4)
  // ------------------------------------------------------------------

  // --- Executable name (SCCA offset 16, 60 bytes UTF-16LE) ---
  if (inBounds(16, 60, sccaTotal)) {
    const execName = readUtf16leFixed(sccaView, 16, 60, sccaTotal);
    findings.push({
      timestamp: null,
      artifactType: 'PREFETCH',
      field: 'ExecutableName',
      value: execName || '(empty)',
      offset: 16,
      length: 60,
      significance: getSignificance('PREFETCH', 'ExecutableName'),
      confidence: 'HIGH',
    });
  } else {
    errors.push({ field: 'ExecutableName', reason: 'SCCA offset 16 out of bounds — cannot read executable name.' });
  }

  // --- Prefetch hash (SCCA offset 76, 4 bytes) ---
  if (inBounds(76, 4, sccaTotal)) {
    const pfHash = sccaView.getUint32(76, true);
    findings.push({
      timestamp: null,
      artifactType: 'PREFETCH',
      field: 'PrefetchHash',
      value: '0x' + pfHash.toString(16).toUpperCase().padStart(8, '0'),
      offset: 76,
      length: 4,
      significance: getSignificance('PREFETCH', 'PrefetchHash'),
      confidence: 'HIGH',
    });
  } else {
    errors.push({ field: 'PrefetchHash', reason: 'SCCA offset 76 out of bounds.' });
  }

  // --- FileInformation section offset (SCCA offset 80) ---
  let _filenameStringsOffset = 0;
  let _filenameStringsSize = 0;

  let fileInfoOffset = 84;
  if (inBounds(80, 4, sccaTotal)) {
    const parsedOffset = sccaView.getUint32(80, true);
    if (parsedOffset >= 84 && parsedOffset < sccaTotal) {
      fileInfoOffset = parsedOffset;
    }
  }

  if (sccaTotal < fileInfoOffset + 40) {
    errors.push({ field: 'FileInformationOffset', reason: `SCCA buffer too small for FileInformation block at offset ${fileInfoOffset}.` });
    // Fall through to final status block
  } else {

    // Resolve version-specific offsets within the FileInformation section.
    // All offsets below are RELATIVE to fileInfoOffset.
    //
    // fileInfo layout:
    //   [+00]  FileMetricsOffset        (4)
    //   [+04]  FileMetricsCount         (4)
    //   [+08]  TraceChainsOffset        (4)
    //   [+12]  TraceChainsCount         (4)
    //   [+16]  FilenameStringsOffset    (4)  ← absolute offset into SCCA
    //   [+20]  FilenameStringsSize      (4)  ← byte length of strings block
    //   [+24]  VolumesInfoOffset        (4)
    //   [+28]  VolumesCount             (4)
    //
    // Then version-dependent:
    //   v17:  LastRunTime  @ +36 (1 × FILETIME = 8 bytes)
    //         RunCount     @ +52 (4 bytes)
    //   v23:  LastRunTime  @ +44 (1 × FILETIME = 8 bytes)
    //         RunCount     @ +68 (4 bytes)
    //   v26:  LastRunTimes @ +44 (8 × FILETIME = 64 bytes)
    //         RunCount     @ +68 (4 bytes)
    //   v30/31: LastRunTimes @ +44 (8 × FILETIME = 64 bytes)
    //           RunCount     @ +116 (4 bytes)

    const fi = fileInfoOffset; // shorthand

    // --- FilenameStrings pointer (fileInfo+16 and +20) — stored for Step 5 ---

    if (inBounds(fi + 16, 8, sccaTotal)) {
      _filenameStringsOffset = sccaView.getUint32(fi + 16, true);
      _filenameStringsSize = sccaView.getUint32(fi + 20, true);
    } else {
      errors.push({ field: 'FilenameStringsOffset', reason: `fileInfo+16 (abs ${fi + 16}) out of bounds.` });
    }

    // --- RunCount and LastRunTime(s) — version-dependent ---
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
    // We emit each valid non-null timestamp as a separate numbered finding so
    // the findings viewer can display all execution timestamps on the timeline.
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
  }

  // ------------------------------------------------------------------
  // STEP 5 — Parse filename strings section (referenced DLLs / files)
  // ------------------------------------------------------------------
  // The section is a contiguous block of null-terminated UTF-16LE strings.
  // _filenameStringsOffset is an absolute offset into the SCCA buffer.
  // _filenameStringsSize   is the total byte length of the block.
  // We walk string-by-string, pushing one finding per path, until we
  // exhaust the declared byte range or hit an out-of-bounds access.
  // ------------------------------------------------------------------

  if (_filenameStringsOffset > 0 && _filenameStringsSize > 0) {
    const fsBase = _filenameStringsOffset;
    const fsEnd = fsBase + _filenameStringsSize;

    if (!inBounds(fsBase, _filenameStringsSize, sccaTotal)) {
      errors.push({
        field: 'ReferencedFiles',
        reason: `FilenameStrings block at offset ${fsBase} length ${_filenameStringsSize} exceeds buffer (${sccaTotal} bytes).`,
      });
    } else {
      let pos = fsBase;
      let fileIndex = 0;

      while (pos < fsEnd) {
        // Each string is null-terminated UTF-16LE.
        // Scan forward to find the double-null (0x0000) terminator.
        const strStart = pos;
        let strLen = 0; // chars found

        while (pos + 1 < fsEnd) {
          const cp = sccaView.getUint16(pos, true);
          pos += 2;
          if (cp === 0x0000) break; // null terminator consumed
          strLen++;
        }

        // Reconstruct the string from its start offset
        let path = '';
        for (let c = 0; c < strLen; c++) {
          const cpOffset = strStart + c * 2;
          if (!inBounds(cpOffset, 2, sccaTotal)) break;
          path += String.fromCodePoint(sccaView.getUint16(cpOffset, true));
        }

        // Byte length = (chars × 2) + 2 bytes for null terminator
        const byteLength = strLen * 2 + 2;

        if (path.length > 0) {
          findings.push({
            timestamp: null,
            artifactType: 'PREFETCH',
            field: 'ReferencedFiles',
            value: path,
            offset: strStart,
            length: byteLength,
            significance: getSignificance('PREFETCH', 'ReferencedFiles'),
            confidence: 'HIGH',
          });
          fileIndex++;
        }

        // Guard against malformed block with no null terminators — stop if
        // we have consumed past the declared end.
        if (pos >= fsEnd) break;
      }

      if (fileIndex === 0) {
        errors.push({ field: 'ReferencedFiles', reason: 'FilenameStrings block present but no valid paths decoded.' });
      }
    }
  } else if (_filenameStringsOffset === 0) {
    // FileInformation section was unreachable — error already recorded above.
  }

  // ------------------------------------------------------------------
  // STEP 7 — Determine final status and return
  // ------------------------------------------------------------------
  // OK      — findings present, no errors
  // PARTIAL — at least one finding AND at least one error (normal on messy/synthetic files)
  // FAILED  — no findings at all, only errors (structural failure)
  const status =
    errors.length === 0 && findings.length > 0 ? 'OK' :
      errors.length > 0 && findings.length > 0 ? 'PARTIAL' :
        errors.length > 0 && findings.length === 0 ? 'FAILED' :
          'PARTIAL'; // edge case: no errors, no findings (e.g., corrupted but valid header)

  return {
    status,
    fileName,
    fileHash,
    artifactType: 'PREFETCH',
    findings,
    errors,
  };
}
