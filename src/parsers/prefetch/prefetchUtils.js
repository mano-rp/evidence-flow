/**
 * prefetchUtils.js
 * ----------------
 * Utility functions and constants for parsing Prefetch files.
 */

/** MAM\x04 magic — first 4 bytes of a Win10+ compressed prefetch */
export const MAGIC_COMPRESSED = 0x4D414D04; // "MAM\x04" big-endian

/** SCCA magic — first 4 bytes of an uncompressed prefetch */
export const MAGIC_RAW = 0x53434341; // "SCCA" big-endian

/** Minimum valid file size — MAM header (8) or SCCA header (84) */
export const MIN_FILE_SIZE = 8;

/**
 * Safe bounds check before any DataView read.
 * @param {number} offset
 * @param {number} fieldSize
 * @param {number} totalSize
 * @returns {boolean}
 */
export function inBounds(offset, fieldSize, totalSize) {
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
export function readUtf16leFixed(view, offset, maxBytes, totalSize) {
  let str = '';
  const limit = Math.min(offset + maxBytes, totalSize);
  for (let i = offset; i + 1 < limit; i += 2) {
    const cp = view.getUint16(i, true);
    if (cp === 0) break; // null terminator
    str += String.fromCodePoint(cp);
  }
  return str;
}

/**
 * Validate the magic bytes at offset 0.
 * Returns 'COMPRESSED', 'RAW', or null if neither matches.
 *
 * @param {DataView} view
 * @param {number}   total - buffer.byteLength
 * @returns {'COMPRESSED'|'RAW'|null}
 */
export function validateMagic(view, total) {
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

/**
 * Read a null-terminated UTF-16LE string from a DataView, starting at offset pos and ending before fsEnd.
 * Returns an object containing the decoded string, its byte length (including null terminator), and the next pos.
 *
 * @param {DataView} view
 * @param {number}   pos
 * @param {number}   fsEnd
 * @param {number}   totalSize
 * @returns {{ path: string, byteLength: number, nextPos: number }}
 */
export function readUtf16leNullTerminated(view, pos, fsEnd, totalSize) {
  const strStart = pos;
  let strLen = 0;
  
  while (pos + 1 < fsEnd) {
    const cp = view.getUint16(pos, true);
    pos += 2;
    if (cp === 0x0000) break; // null terminator consumed
    strLen++;
  }
  
  let path = '';
  for (let c = 0; c < strLen; c++) {
    const cpOffset = strStart + c * 2;
    if (!inBounds(cpOffset, 2, totalSize)) break;
    path += String.fromCodePoint(view.getUint16(cpOffset, true));
  }
  
  const byteLength = strLen * 2 + 2;
  return { path, byteLength, nextPos: pos };
}
