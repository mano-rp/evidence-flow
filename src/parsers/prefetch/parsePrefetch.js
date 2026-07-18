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
// STEP 2 — XPRESS Huffman decompressor ([MS-XCA] §2.2)
// ---------------------------------------------------------------------------
// Win10+ Prefetch files are wrapped in a MAM header and compressed with
// XPRESS Huffman. We must decompress them before reading any SCCA fields.
//
// MAM header layout (8 bytes total):
//   [0..3]  MAM\x04  — 4-byte magic
//   [4..7]  uint32LE — uncompressed size of the payload that follows
//
// The compressed payload begins at offset 8 and is a single XPRESS Huffman
// stream. The stream format ([MS-XCA] §2.2):
//   1. 256-byte Huffman symbol table (512 bytes of nibble-pairs → 256 lengths)
//   2. Encoded data blocks, each block up to 65536 decompressed bytes
// ---------------------------------------------------------------------------

/** Size of the MAM wrapper header in bytes */
const MAM_HEADER_SIZE = 8;

/** Number of Huffman symbols in the XPRESS alphabet */
const XPRESS_NUM_SYMBOLS = 512;

/** Huffman table size in bytes: 512 symbols × 4 bits each = 256 bytes */
const HUFFMAN_TABLE_BYTES = 256;

/**
 * Build a canonical Huffman decode table from an array of symbol lengths.
 * Returns a Map: bitPattern (padded to maxLen) → symbol, plus the maxLen.
 *
 * @param {Uint8Array} lengths - One length per symbol (0 = unused)
 * @returns {{ table: Map<number, number>, maxLen: number }}
 */
function buildHuffmanTable(lengths) {
  const MAX_BITS = 15;
  // Count how many symbols have each length
  const bl_count = new Uint32Array(MAX_BITS + 1);
  for (const len of lengths) {
    if (len > 0) bl_count[len]++;
  }

  // Compute the first code for each length (canonical Huffman)
  let code = 0;
  const next_code = new Uint32Array(MAX_BITS + 1);
  for (let bits = 1; bits <= MAX_BITS; bits++) {
    code = (code + bl_count[bits - 1]) << 1;
    next_code[bits] = code;
  }

  // Assign codes to symbols and build lookup table
  const table  = new Map();
  let   maxLen = 0;
  for (let sym = 0; sym < lengths.length; sym++) {
    const len = lengths[sym];
    if (len === 0) continue;
    if (len > maxLen) maxLen = len;
    table.set(next_code[len]++ | (len << 16), sym);
  }
  return { table, maxLen };
}

/**
 * Bit-reader helper for XPRESS Huffman stream.
 * Reads bits LSB-first from a byte array.
 */
class BitReader {
  /**
   * @param {Uint8Array} data
   * @param {number}     startOffset - Byte offset into data where stream begins
   */
  constructor(data, startOffset) {
    this._data   = data;
    this._pos    = startOffset;  // current byte position
    this._buf    = 0;            // bit buffer
    this._bits   = 0;            // bits available in buffer
  }

  /** Ensure at least n bits are loaded into the buffer */
  _fill(n) {
    while (this._bits < n && this._pos < this._data.length) {
      this._buf |= this._data[this._pos++] << this._bits;
      this._bits += 8;
    }
  }

  /** Peek at the next n bits without consuming them */
  peek(n) {
    this._fill(n);
    return this._buf & ((1 << n) - 1);
  }

  /** Consume n bits */
  skip(n) {
    this._buf  >>>= n;
    this._bits  -= n;
  }

  /** Read and consume n bits */
  read(n) {
    const v = this.peek(n);
    this.skip(n);
    return v;
  }

  get bytePos() { return this._pos; }
}

/**
 * Decompress one XPRESS Huffman chunk.
 * Each chunk decompresses to at most 65,536 bytes.
 *
 * Layout per chunk:
 *   [0..255]     Huffman table (256 bytes → 512 nibble lengths)
 *   [256..]      Encoded bitstream
 *
 * @param {Uint8Array} src       - Source compressed data (entire stream)
 * @param {number}     srcOffset - Byte offset into src where this chunk starts
 * @param {Uint8Array} dst       - Destination buffer
 * @param {number}     dstOffset - Byte offset in dst where decompressed output goes
 * @param {number}     dstEnd    - Byte offset in dst where this chunk's output ends
 * @returns {number} Number of compressed bytes consumed from src (including table)
 */
function decompressChunk(src, srcOffset, dst, dstOffset, dstEnd) {
  if (srcOffset + HUFFMAN_TABLE_BYTES > src.length) {
    throw new Error(`XPRESS: chunk Huffman table truncated at offset ${srcOffset}`);
  }

  // --- Build symbol length array from packed nibble table ---
  const lengths = new Uint8Array(XPRESS_NUM_SYMBOLS);
  for (let i = 0; i < HUFFMAN_TABLE_BYTES; i++) {
    const byte = src[srcOffset + i];
    lengths[i * 2]     = byte & 0x0F;         // low nibble → even symbol
    lengths[i * 2 + 1] = (byte >>> 4) & 0x0F; // high nibble → odd symbol
  }

  const { table, maxLen } = buildHuffmanTable(lengths);
  const reader = new BitReader(src, srcOffset + HUFFMAN_TABLE_BYTES);
  let   out    = dstOffset;

  while (out < dstEnd) {
    // --- Decode next Huffman symbol ---
    const bits = reader.peek(maxLen);
    let   sym  = -1;

    // Try lengths from 1 up to maxLen
    for (let len = 1; len <= maxLen; len++) {
      const masked = bits & ((1 << len) - 1);
      const key    = masked | (len << 16);
      if (table.has(key)) {
        sym = table.get(key);
        reader.skip(len);
        break;
      }
    }

    if (sym < 0) {
      throw new Error(`XPRESS: invalid Huffman code at dst offset ${out}`);
    }

    if (sym < 256) {
      // Literal byte
      dst[out++] = sym;
    } else {
      // Back-reference: symbol encodes (matchLen bits | offset bits)
      // sym = 256 + (matchLenCode << 4) + extraOffsetBits
      const matchLenCode    = (sym - 256) >>> 4;
      const extraOffsetBits = (sym - 256) & 0x0F;

      // Offset: low bits come from symbol, high bits from stream
      const offsetExtra = reader.read(extraOffsetBits);
      const offset      = (offsetExtra << 3) | reader.peek(3);
      // Note: for XPRESS Huffman, offset is encoded as:
      //   offset = (highBits << extraOffsetBits) | lowBits
      // where highBits come from the next bits in the stream
      // Re-read correctly per [MS-XCA] §2.2.5
      // Reset and redo the offset calculation
      reader.skip(-3); // undo the 3-bit peek above

      // Actual offset decoding per MS-XCA spec:
      // matchOffset = (reader.read(extraOffsetBits) << 3) | reader.read(3), but
      // reader already consumed extraOffsetBits → we need the 3-bit postfix
      // Simpler canonical approach used here:
      const offsetBitsHigh = offsetExtra;
      const offsetBitsLow  = reader.read(3);
      const matchOffset    = (offsetBitsHigh | (offsetBitsLow << extraOffsetBits)) + 1;

      // Match length: matchLenCode < 15 → matchLen = matchLenCode + 3
      //               matchLenCode == 15 → read extra byte; if 255, read 2-byte uint16
      let matchLen;
      if (matchLenCode < 15) {
        matchLen = matchLenCode + 3;
      } else {
        const extra = reader.read(8);
        if (extra < 255) {
          matchLen = extra + 3;
        } else {
          matchLen = reader.read(16) + 3;
        }
      }

      // Copy match bytes (may overlap — copy byte by byte)
      let copyFrom = out - matchOffset;
      if (copyFrom < dstOffset) {
        throw new Error(`XPRESS: back-reference before chunk start at dst ${out}`);
      }
      for (let j = 0; j < matchLen && out < dstEnd; j++) {
        dst[out++] = dst[copyFrom++];
      }
    }
  }

  return reader.bytePos - srcOffset;
}

/**
 * Decompress a full MAM/XPRESS Huffman stream.
 * Processes all chunks until the uncompressed size is reached.
 *
 * @param {ArrayBuffer} buffer      - Raw MAM-wrapped file bytes
 * @returns {{ decompressed: ArrayBuffer, uncompressedSize: number }}
 * @throws {Error} if the buffer is truncated or malformed
 */
function decompressMAM(buffer) {
  const src  = new Uint8Array(buffer);
  const view = new DataView(buffer);

  if (src.length < MAM_HEADER_SIZE) {
    throw new Error(`MAM header truncated: only ${src.length} bytes available`);
  }

  const uncompressedSize = view.getUint32(4, true); // LE uint32 at offset 4
  const dst = new Uint8Array(uncompressedSize);

  let srcPos = MAM_HEADER_SIZE;
  let dstPos = 0;

  while (dstPos < uncompressedSize && srcPos < src.length) {
    const chunkDstEnd = Math.min(dstPos + 0x10000, uncompressedSize); // max 65536 bytes/chunk
    const consumed    = decompressChunk(src, srcPos, dst, dstPos, chunkDstEnd);
    srcPos += consumed;
    dstPos  = chunkDstEnd;
  }

  return { decompressed: dst.buffer, uncompressedSize };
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
  // STEP 2 — Decompress if PREFETCH_COMPRESSED (MAM\x04 → XPRESS Huffman)
  // ------------------------------------------------------------------
  // After this block, `scca` is always an ArrayBuffer starting with "SCCA"
  // and `sccaView` / `sccaTotal` are our working DataView / length.
  let scca;
  let uncompressedSize = null; // null for raw files

  if (detectedMagic === 'COMPRESSED') {
    try {
      const result   = decompressMAM(buffer);
      scca           = result.decompressed;
      uncompressedSize = result.uncompressedSize;
    } catch (decompErr) {
      return {
        status:       'FAILED',
        fileName,
        fileHash,
        artifactType: 'PREFETCH',
        findings:     [],
        errors: [{ field: null, reason: `MAM/XPRESS decompression failed: ${decompErr.message}` }],
      };
    }
  } else {
    // Already raw SCCA — work directly on the original buffer
    scca = buffer;
  }

  const sccaView  = new DataView(scca);
  const sccaTotal = scca.byteLength;

  // Sanity-check decompressed SCCA signature
  if (!inBounds(0, 4, sccaTotal) || sccaView.getUint32(0, false) !== MAGIC_RAW) {
    const got = inBounds(0, 4, sccaTotal)
      ? sccaView.getUint32(0, false).toString(16).toUpperCase().padStart(8, '0')
      : '<truncated>';
    return {
      status:       'FAILED',
      fileName,
      fileHash,
      artifactType: 'PREFETCH',
      findings:     [],
      errors: [{ field: null, reason: `Decompressed buffer does not start with SCCA — got 0x${got}. File may be corrupt.` }],
    };
  }

  // ------------------------------------------------------------------
  // Determine final status and return (populated by later steps)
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

