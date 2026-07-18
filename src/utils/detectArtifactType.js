/**
 * detectArtifactType.js
 * ---------------------
 * Identifies a forensic artifact's format from its binary content.
 *
 * PRIMARY strategy  : magic bytes (first 4 bytes of the ArrayBuffer).
 * SECONDARY strategy: file extension hint — used ONLY when magic bytes are
 *                     inconclusive. Results carry confidence: 'LOW' so that
 *                     downstream consumers can flag the file to the analyst.
 *
 * Contract reference: Section 2 — "File Identification — Never Trust the Extension"
 *
 * Exported function:
 *   detectArtifactType(buffer, fileName?) → { type, confidence, method }
 *
 *   type       : 'LNK' | 'PREFETCH_COMPRESSED' | 'PREFETCH_RAW' | 'REGISTRY' | 'UNKNOWN'
 *   confidence : 'HIGH' (magic match) | 'LOW' (extension fallback)
 *   method     : 'MAGIC_BYTES' | 'EXTENSION_FALLBACK'
 */

// ---------------------------------------------------------------------------
// Magic-byte constants (big-endian uint32 representations)
// ---------------------------------------------------------------------------
const MAGIC = {
  LNK:                  0x4C000000, // 4C 00 00 00 — first 4 bytes of every LNK header
  PREFETCH_COMPRESSED:  0x4D414D04, // "MAM\x04"   — Windows 10+ compressed prefetch
  PREFETCH_RAW:         0x53434341, // "SCCA"       — uncompressed prefetch (older Windows)
  REGISTRY:             0x72656766, // "regf"       — registry hive signature
};

// ---------------------------------------------------------------------------
// Extension-to-type hint map (fallback only)
// ---------------------------------------------------------------------------
const EXTENSION_HINTS = {
  '.lnk': 'LNK',
  '.pf':  'PREFETCH_RAW',   // can't tell if compressed without bytes; default to RAW hint
  '.dat': 'REGISTRY',
  '.hiv': 'REGISTRY',
};

// ---------------------------------------------------------------------------
// Core detection logic
// ---------------------------------------------------------------------------

/**
 * Reads the first 4 bytes of an ArrayBuffer and compares against known magic.
 * Returns null if the buffer is too short or no match found.
 *
 * @param {ArrayBuffer} buffer
 * @returns {{ type: string, confidence: 'HIGH', method: 'MAGIC_BYTES' } | null}
 */
function detectByMagicBytes(buffer) {
  if (buffer.byteLength < 4) return null;

  const view = new DataView(buffer);
  // Read as big-endian uint32 — consistent with the contract's detection snippet
  const magic4 = view.getUint32(0, false);

  switch (magic4) {
    case MAGIC.LNK:
      return { type: 'LNK', confidence: 'HIGH', method: 'MAGIC_BYTES' };

    case MAGIC.PREFETCH_COMPRESSED:
      return { type: 'PREFETCH_COMPRESSED', confidence: 'HIGH', method: 'MAGIC_BYTES' };

    case MAGIC.PREFETCH_RAW:
      return { type: 'PREFETCH_RAW', confidence: 'HIGH', method: 'MAGIC_BYTES' };

    case MAGIC.REGISTRY:
      return { type: 'REGISTRY', confidence: 'HIGH', method: 'MAGIC_BYTES' };

    default:
      return null;
  }
}

/**
 * Derives a type hint from the file's extension.
 * Confidence is always LOW — extension can be renamed or spoofed.
 * Parsing will still be attempted with a warning surfaced to the analyst.
 *
 * @param {string} fileName
 * @returns {{ type: string, confidence: 'LOW', method: 'EXTENSION_FALLBACK' } | null}
 */
function detectByExtension(fileName) {
  if (!fileName) return null;

  // Extract the lowercase extension including the dot
  const dotIdx = fileName.lastIndexOf('.');
  if (dotIdx === -1) return null;

  const ext = fileName.slice(dotIdx).toLowerCase();
  const type = EXTENSION_HINTS[ext];

  if (!type) return null;

  return { type, confidence: 'LOW', method: 'EXTENSION_FALLBACK' };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Detect the artifact type of a forensic file.
 *
 * Always tries magic bytes first. Falls back to extension hinting only if
 * magic bytes are inconclusive. Returns UNKNOWN if both strategies fail.
 *
 * @param {ArrayBuffer} buffer   - Raw file content
 * @param {string}      [fileName] - Original filename (used for extension fallback)
 * @returns {{
 *   type:       'LNK' | 'PREFETCH_COMPRESSED' | 'PREFETCH_RAW' | 'REGISTRY' | 'UNKNOWN',
 *   confidence: 'HIGH' | 'LOW',
 *   method:     'MAGIC_BYTES' | 'EXTENSION_FALLBACK' | 'NONE'
 * }}
 */
export function detectArtifactType(buffer, fileName = '') {
  // --- Primary: magic bytes ---
  const magicResult = detectByMagicBytes(buffer);
  if (magicResult) return magicResult;

  // --- Secondary: extension fallback (LOW confidence, parsing still attempted) ---
  const extResult = detectByExtension(fileName);
  if (extResult) return extResult;

  // --- Nothing matched ---
  return { type: 'UNKNOWN', confidence: 'LOW', method: 'NONE' };
}
