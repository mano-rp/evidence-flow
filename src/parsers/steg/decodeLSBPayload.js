/**
 * decodeLSBPayload.js — Active LSB Payload Extractor
 *
 * Implements the steganography.js LSB decode algorithm (Peter Eigenschink):
 *   - Reads 1 bit per R, G, B channel LSB in scan order
 *   - Assembles bits into bytes (8 bits = 1 byte)
 *   - Reads until null terminator or non-printable byte
 *
 * Additionally probes common LSB variants:
 *   - Sequential R/G/B interleaved (steganography.js default)
 *   - Red-channel-only
 *   - Green-channel-only
 *   - Blue-channel-only
 *   - Alpha-channel (4th channel, sometimes used)
 *   - R+G+B+A 4-bit per pixel (wide-band)
 *
 * Returns the best recovered payload and the method that produced it.
 */

const MIN_READABLE_LENGTH = 6;   // minimum meaningful text (bytes)
const MAX_PROBE_PIXELS   = 500000; // cap to avoid long loops on huge images

/**
 * Score a decoded byte sequence for "meaningfulness".
 * Returns 0.0 (random noise) → 1.0 (clearly readable text / file header).
 *
 * @param {Uint8Array} bytes
 * @returns {number} score 0–1
 */
function scoreMeaningfulness(bytes) {
  if (!bytes || bytes.length < MIN_READABLE_LENGTH) return 0;

  let printable = 0;
  let controlOk = 0; // \n \r \t are acceptable
  let zeros = 0;

  for (const b of bytes) {
    if (b === 0) { zeros++; continue; }
    if (b >= 32 && b <= 126) { printable++; continue; }
    if (b === 9 || b === 10 || b === 13) { controlOk++; continue; }
  }

  const total = bytes.length;
  const printableRatio = (printable + controlOk) / (total - zeros || 1);

  // Known file magic bytes
  const isZipMagic  = bytes[0] === 0x50 && bytes[1] === 0x4B;
  const isPdfMagic  = bytes[0] === 0x25 && bytes[1] === 0x50; // %P
  const isPngMagic  = bytes[0] === 0x89 && bytes[1] === 0x50;
  const isElfMagic  = bytes[0] === 0x7F && bytes[1] === 0x45;
  const isArchMagic = isZipMagic || isPdfMagic || isPngMagic || isElfMagic;

  if (isArchMagic)      return 0.95;
  if (printableRatio > 0.90) return 0.90;
  if (printableRatio > 0.75) return 0.75;
  if (printableRatio > 0.55) return 0.55;
  return printableRatio * 0.5;
}

/**
 * Extract LSB bits from the RGBA pixel array using a given channel mask.
 * channelMask: array of channel indices to read (e.g. [0,1,2] = R,G,B)
 *
 * @param {Uint8ClampedArray} rgba
 * @param {number[]}          channelMask  - which channels to read LSBs from (0=R,1=G,2=B,3=A)
 * @param {number}            maxBytes     - stop after this many bytes
 * @returns {Uint8Array}
 */
function extractBytesFromChannels(rgba, channelMask, maxBytes) {
  const pixelCount = Math.min(rgba.length / 4, MAX_PROBE_PIXELS);
  const bitsPerPixel = channelMask.length; // bits produced per pixel
  const totalBitsNeeded = maxBytes * 8;

  const bytes = [];
  let currentByte = 0;
  let bitsAccumulated = 0;

  outer:
  for (let i = 0; i < pixelCount; i++) {
    const base = i * 4;
    for (const ch of channelMask) {
      const lsb = rgba[base + ch] & 1;
      // MSB first (steganography.js convention)
      currentByte = (currentByte << 1) | lsb;
      bitsAccumulated++;

      if (bitsAccumulated === 8) {
        // Null terminator → stop
        if (currentByte === 0) break outer;
        bytes.push(currentByte);
        currentByte = 0;
        bitsAccumulated = 0;

        if (bytes.length >= maxBytes) break outer;
      }
    }
  }

  return new Uint8Array(bytes);
}

/**
 * Probe all known LSB variants and return the best result.
 *
 * @param {Uint8ClampedArray} rgbaData - RGBA pixel data
 * @param {number}            maxBytes - max bytes to extract per probe
 * @returns {{ payload: Uint8Array|null, payloadText: string|null, score: number, method: string }}
 */
export function decodeLSBPayload(rgbaData, maxBytes = 1024) {
  const probes = [
    { method: 'RGB-interleaved (steganography.js)',  channels: [0, 1, 2]    },
    { method: 'RGBA-interleaved (4-channel)',         channels: [0, 1, 2, 3] },
    { method: 'Red-channel-only',                    channels: [0]          },
    { method: 'Green-channel-only',                  channels: [1]          },
    { method: 'Blue-channel-only',                   channels: [2]          },
    { method: 'Alpha-channel-only',                  channels: [3]          },
  ];

  let bestScore = 0;
  let bestResult = { payload: null, payloadText: null, score: 0, method: 'none' };

  for (const probe of probes) {
    try {
      const bytes = extractBytesFromChannels(rgbaData, probe.channels, maxBytes);
      if (bytes.length < MIN_READABLE_LENGTH) continue;

      const score = scoreMeaningfulness(bytes);
      if (score > bestScore) {
        bestScore = score;

        // Convert to string (stop at first non-printable)
        let text = '';
        for (const b of bytes) {
          if (b < 32 && b !== 9 && b !== 10 && b !== 13) break;
          text += String.fromCharCode(b);
        }

        bestResult = {
          payload: bytes,
          payloadText: text.trim() || null,
          score,
          method: probe.method,
        };
      }
    } catch (_) {
      // Non-fatal: skip this probe
    }
  }

  return bestResult;
}
