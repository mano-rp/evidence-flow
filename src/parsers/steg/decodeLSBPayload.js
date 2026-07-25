/**
 * decodeLSBPayload.js — Active LSB Payload & Encoded Text Extractor
 *
 * Implements comprehensive multi-variant LSB steganography decoding to extract
 * hidden text data embedded in images (e.g. steganography.js, OpenStego, Python stegano,
 * steghide LSB, custom CTF/DFIR steg scripts, and raw LSB text streams).
 *
 * Probes:
 *   - Bit Orderings: MSB-first (b7..b0) and LSB-first (b0..b7)
 *   - Bit Planes: LSB Bit 0 (0x01) and Bit 1 (0x02)
 *   - Channel Layouts: RGB, BGR, RGBA, BGRA, Red-only, Green-only, Blue-only, Alpha-only
 *   - Payload Formats: Null-terminated, 32-bit BE/LE length header, and raw printable text runs
 *
 * Returns the best recovered payload, text string, confidence score, and detection method.
 */

const MIN_READABLE_LENGTH = 6;
const MAX_PROBE_PIXELS = 500000;

/**
 * Score a decoded byte sequence or text string for natural human-readable text / structured payload.
 * Returns 0.0 (random noise) → 1.0 (confirmed readable text / structured payload).
 *
 * @param {Uint8Array|string} input
 * @returns {number} score 0–1
 */
export function scoreTextMeaningfulness(input) {
  let text = '';
  let bytes = null;

  if (typeof input === 'string') {
    text = input;
  } else if (input instanceof Uint8Array || Array.isArray(input)) {
    bytes = input;
    let t = '';
    for (const b of input) {
      if ((b >= 32 && b <= 126) || b === 9 || b === 10 || b === 13) {
        t += String.fromCharCode(b);
      }
    }
    text = t;
  }

  if (!text || text.length < MIN_READABLE_LENGTH) return 0;

  // Check known archive / binary magic headers first
  if (bytes && bytes.length >= 4) {
    const isZip  = bytes[0] === 0x50 && bytes[1] === 0x4B; // PK..
    const isPdf  = bytes[0] === 0x25 && bytes[1] === 0x50; // %PDF
    const isPng  = bytes[0] === 0x89 && bytes[1] === 0x50; // \x89PNG
    const isElf  = bytes[0] === 0x7F && bytes[1] === 0x45; // \x7FELF
    const isRar  = bytes[0] === 0x52 && bytes[1] === 0x61; // Rar!
    const is7z   = bytes[0] === 0x37 && bytes[1] === 0x7A; // 7z
    if (isZip || isPdf || isPng || isElf || isRar || is7z) return 0.95;
  }

  // High-confidence structured text patterns (Flags, URLs, credentials, key-value, common protocols)
  const highConfRegex = /^(flag\{|ctf\{|key\{|secret\{|http:\/\/|https:\/\/|steganography|password|admin|user|bearer|ssh-|pgp|-----begin|\{\s*"|\[\s*\{)/i;
  if (highConfRegex.test(text)) return 1.0;

  // Analyze character composition for natural English text
  let letters = 0;
  let vowels = 0;
  let spaces = 0;
  let digits = 0;
  let commonPunct = 0;
  let weirdSymbols = 0;

  const vowelSet = new Set(['a', 'e', 'i', 'o', 'u', 'A', 'E', 'I', 'O', 'U']);

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const code = text.charCodeAt(i);
    if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) {
      letters++;
      if (vowelSet.has(ch)) vowels++;
    } else if (code >= 48 && code <= 57) {
      digits++;
    } else if (code === 32) {
      spaces++;
    } else if (code === 44 || code === 46 || code === 33 || code === 63 || code === 58 || code === 59 || code === 45 || code === 95) {
      commonPunct++;
    } else {
      weirdSymbols++;
    }
  }

  const len = text.length;
  const letterRatio = letters / len;
  const vowelRatio = letters > 0 ? vowels / letters : 0;
  const weirdRatio = weirdSymbols / len;

  // Natural English text criteria:
  // - High letter ratio (> 50%) or healthy mix of letters + spaces
  // - Vowel ratio between 15% and 60% of letters
  // - Low weird symbol density (< 15%)
  if (letterRatio > 0.60 && vowelRatio >= 0.15 && vowelRatio <= 0.60 && weirdRatio < 0.15) {
    if (len >= 15 && spaces === 0 && !text.includes('_') && !text.includes('-') && !text.includes('.')) {
      return 0.45; // Suspicious continuous block without spaces/separators
    }
    return 0.90;
  }

  // Base64 or Hex encoded string check
  const isHex = /^[0-9a-fA-F]{16,}$/.test(text);
  const isBase64 = /^[A-Za-z0-9+/=]{16,}$/.test(text);
  if (isHex || isBase64) return 0.85;

  return 0.20;
}

/**
 * Extract raw byte stream from RGBA pixel array for given channel mask, bit plane, and bit order.
 *
 * @param {Uint8ClampedArray} rgba
 * @param {number[]}          channelMask - channel indices (0=R, 1=G, 2=B, 3=A)
 * @param {number}            bitPlane    - bit plane to read (0=LSB 0x01, 1=Bit 0x02)
 * @param {boolean}           msbFirst    - true for MSB-first bit order, false for LSB-first
 * @param {number}            maxBytes    - max bytes to extract
 * @returns {Uint8Array}
 */
function extractRawBytes(rgba, channelMask, bitPlane = 0, msbFirst = true, maxBytes = 2048) {
  const pixelCount = Math.min(rgba.length / 4, MAX_PROBE_PIXELS);
  const bitMask = 1 << bitPlane;
  const bytes = [];
  let currentByte = 0;
  let bitCount = 0;

  for (let i = 0; i < pixelCount; i++) {
    const base = i * 4;
    for (const ch of channelMask) {
      const bit = (rgba[base + ch] & bitMask) ? 1 : 0;
      if (msbFirst) {
        currentByte = (currentByte << 1) | bit;
      } else {
        currentByte = currentByte | (bit << bitCount);
      }
      bitCount++;

      if (bitCount === 8) {
        bytes.push(currentByte);
        currentByte = 0;
        bitCount = 0;
        if (bytes.length >= maxBytes) return new Uint8Array(bytes);
      }
    }
  }

  return new Uint8Array(bytes);
}

/**
 * Main LSB Payload & Text Decoder Entry Point.
 * Probes all LSB bit plane, bit order, channel layout, and length/text formatting combinations.
 *
 * @param {Uint8ClampedArray} rgbaData - RGBA pixel data
 * @param {number}            maxBytes - max bytes to probe
 * @returns {{ payload: Uint8Array|null, payloadText: string|null, score: number, method: string }}
 */
export function decodeLSBPayload(rgbaData, maxBytes = 2048) {
  const channelConfigs = [
    { name: 'RGB-interleaved (steganography.js)', channels: [0, 1, 2] },
    { name: 'BGR-interleaved',                    channels: [2, 1, 0] },
    { name: 'RGBA-interleaved (4-channel)',        channels: [0, 1, 2, 3] },
    { name: 'BGRA-interleaved',                   channels: [2, 1, 0, 3] },
    { name: 'Red-channel-only',                   channels: [0] },
    { name: 'Green-channel-only',                 channels: [1] },
    { name: 'Blue-channel-only',                  channels: [2] },
    { name: 'Alpha-channel-only',                 channels: [3] },
  ];

  let bestResult = { payload: null, payloadText: null, score: 0, method: 'none' };

  for (let bitPlane = 0; bitPlane < 2; bitPlane++) {
    for (const cfg of channelConfigs) {
      for (const msbFirst of [true, false]) {
        try {
          const rawBytes = extractRawBytes(rgbaData, cfg.channels, bitPlane, msbFirst, maxBytes);
          if (rawBytes.length < MIN_READABLE_LENGTH) continue;

          const planeLabel = bitPlane > 0 ? ` (Bit Plane ${bitPlane})` : '';
          const bitOrderLabel = msbFirst ? 'MSB-first' : 'LSB-first';
          const baseMethod = `${cfg.name}${planeLabel} [${bitOrderLabel}]`;

          // ── Strategy A: 32-bit Length Prefix (BE / LE) ──
          if (rawBytes.length > 8) {
            const lenBE = (rawBytes[0] << 24) | (rawBytes[1] << 16) | (rawBytes[2] << 8) | rawBytes[3];
            if (lenBE >= MIN_READABLE_LENGTH && lenBE <= maxBytes && lenBE + 4 <= rawBytes.length) {
              const payload = rawBytes.subarray(4, 4 + lenBE);
              const score = scoreTextMeaningfulness(payload);
              if (score > bestResult.score) {
                const text = String.fromCharCode(...payload);
                bestResult = {
                  payload,
                  payloadText: text.trim(),
                  score,
                  method: `${baseMethod} (BE Length Prefix)`,
                };
              }
            }

            const lenLE = (rawBytes[3] << 24) | (rawBytes[2] << 16) | (rawBytes[1] << 8) | rawBytes[0];
            if (lenLE >= MIN_READABLE_LENGTH && lenLE <= maxBytes && lenLE + 4 <= rawBytes.length) {
              const payload = rawBytes.subarray(4, 4 + lenLE);
              const score = scoreTextMeaningfulness(payload);
              if (score > bestResult.score) {
                const text = String.fromCharCode(...payload);
                bestResult = {
                  payload,
                  payloadText: text.trim(),
                  score,
                  method: `${baseMethod} (LE Length Prefix)`,
                };
              }
            }
          }

          // ── Strategy B: Null-Terminated String (skipping initial 0s if any) ──
          let offset = 0;
          while (offset < Math.min(64, rawBytes.length) && rawBytes[offset] === 0) offset++;
          if (offset < rawBytes.length) {
            const nullIdx = rawBytes.indexOf(0, offset);
            const endIdx = nullIdx !== -1 ? nullIdx : Math.min(rawBytes.length, offset + maxBytes);
            const payload = rawBytes.subarray(offset, endIdx);

            if (payload.length >= MIN_READABLE_LENGTH) {
              const score = scoreTextMeaningfulness(payload);
              if (score > bestResult.score) {
                let text = '';
                for (const b of payload) {
                  if ((b >= 32 && b <= 126) || b === 9 || b === 10 || b === 13) {
                    text += String.fromCharCode(b);
                  } else break;
                }
                if (text.trim().length >= MIN_READABLE_LENGTH) {
                  bestResult = {
                    payload,
                    payloadText: text.trim(),
                    score,
                    method: baseMethod,
                  };
                }
              }
            }
          }

          // ── Strategy C: Contiguous Printable Text Run ──
          let currentRun = [];
          let maxRun = [];
          for (const b of rawBytes) {
            if ((b >= 32 && b <= 126) || b === 9 || b === 10 || b === 13) {
              currentRun.push(b);
            } else {
              if (currentRun.length > maxRun.length) maxRun = currentRun;
              currentRun = [];
            }
          }
          if (currentRun.length > maxRun.length) maxRun = currentRun;

          if (maxRun.length >= MIN_READABLE_LENGTH) {
            const payload = new Uint8Array(maxRun);
            const score = scoreTextMeaningfulness(payload);
            if (score > bestResult.score) {
              const text = String.fromCharCode(...payload);
              bestResult = {
                payload,
                payloadText: text.trim(),
                score,
                method: `${baseMethod} (Text Scan)`,
              };
            }
          }
        } catch (_) {
          // Non-fatal: skip this probe
        }
      }
    }
  }

  return bestResult;
}
