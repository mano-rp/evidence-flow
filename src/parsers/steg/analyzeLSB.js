/**
 * analyzeLSB.js — LSB (Least Significant Bit) Statistical Analysis Engine
 *
 * Performs three complementary detection methods on decoded pixel data
 * to flag images that likely contain hidden embedded data:
 *
 *   1. Chi-Square Test — compares pixel pair distributions
 *   2. Shannon Entropy — measures randomness of LSB plane
 *   3. Sequential Bit Ratio — measures spatial correlation of LSBs
 *
 * Input:  Uint8ClampedArray of RGBA pixel data (from Canvas getImageData)
 * Output: Object with per-channel stats and combined embedding likelihood
 */

/**
 * Chi-Square analysis on a single channel's pixel values.
 * Natural images have unequal (2k, 2k+1) pair frequencies;
 * LSB embedding equalizes them.
 *
 * @param {Uint8Array} channelValues - single channel (R, G, or B) values
 * @returns {{ chiSquare: number, pValue: number }}
 */
function chiSquareChannel(channelValues) {
  // Build histogram of pixel values 0–255
  const histogram = new Uint32Array(256);
  for (let i = 0; i < channelValues.length; i++) {
    histogram[channelValues[i]]++;
  }

  // Compare pairs: (0,1), (2,3), (4,5), ... (254,255)
  let chiSquare = 0;
  let degreesOfFreedom = 0;

  for (let k = 0; k < 128; k++) {
    const observed0 = histogram[2 * k];
    const observed1 = histogram[2 * k + 1];
    const expected = (observed0 + observed1) / 2;

    if (expected > 0) {
      chiSquare += ((observed0 - expected) ** 2) / expected;
      chiSquare += ((observed1 - expected) ** 2) / expected;
      degreesOfFreedom++;
    }
  }

  // Approximate p-value using normal approximation to chi-square
  // For large df: Z = (X - df) / sqrt(2*df) is approximately N(0,1)
  let pValue = 1.0;
  if (degreesOfFreedom > 0) {
    const z = (chiSquare - degreesOfFreedom) / Math.sqrt(2 * degreesOfFreedom);
    // Simple approximation: p-value from standard normal
    pValue = 0.5 * (1 - erf(z / Math.SQRT2));
  }

  return { chiSquare, degreesOfFreedom, pValue };
}

/**
 * Error function approximation (Abramowitz & Stegun)
 */
function erf(x) {
  const sign = x >= 0 ? 1 : -1;
  x = Math.abs(x);

  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;

  const t = 1.0 / (1.0 + p * x);
  const y = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return sign * y;
}

/**
 * Shannon entropy of the LSB plane for a single channel.
 * Extracts LSBs, counts 0s and 1s, computes binary entropy.
 * Natural images: entropy < ~0.95. Steg: approaches 1.0.
 *
 * @param {Uint8Array} channelValues
 * @returns {{ entropy: number, zeroBits: number, oneBits: number }}
 */
function shannonEntropyChannel(channelValues) {
  let zeroBits = 0;
  let oneBits = 0;

  for (let i = 0; i < channelValues.length; i++) {
    if (channelValues[i] & 1) {
      oneBits++;
    } else {
      zeroBits++;
    }
  }

  const total = zeroBits + oneBits;
  if (total === 0) return { entropy: 0, zeroBits, oneBits };

  const p0 = zeroBits / total;
  const p1 = oneBits / total;

  let entropy = 0;
  if (p0 > 0) entropy -= p0 * Math.log2(p0);
  if (p1 > 0) entropy -= p1 * Math.log2(p1);

  return { entropy, zeroBits, oneBits };
}

/**
 * Sequential bit ratio — measures spatial correlation of consecutive LSBs.
 * Natural images: ~55-65% sequential pairs are identical (spatial correlation).
 * LSB-embedded random data: ratio drops toward 50% (no correlation).
 *
 * @param {Uint8Array} channelValues
 * @returns {{ ratio: number, sequentialPairs: number, totalPairs: number }}
 */
function sequentialBitRatioChannel(channelValues) {
  if (channelValues.length < 2) {
    return { ratio: 0.5, sequentialPairs: 0, totalPairs: 0 };
  }

  let sequentialPairs = 0;
  const totalPairs = channelValues.length - 1;

  for (let i = 0; i < totalPairs; i++) {
    const lsb0 = channelValues[i] & 1;
    const lsb1 = channelValues[i + 1] & 1;
    if (lsb0 === lsb1) {
      sequentialPairs++;
    }
  }

  return {
    ratio: totalPairs > 0 ? sequentialPairs / totalPairs : 0.5,
    sequentialPairs,
    totalPairs,
  };
}

/**
 * Extract a single channel from RGBA pixel data.
 * @param {Uint8ClampedArray} rgba - RGBA pixel data
 * @param {number} channelIndex - 0=R, 1=G, 2=B
 * @returns {Uint8Array}
 */
function extractChannel(rgba, channelIndex) {
  const pixelCount = rgba.length / 4;
  const channel = new Uint8Array(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    channel[i] = rgba[i * 4 + channelIndex];
  }
  return channel;
}

/**
 * Determine overall embedding likelihood from channel-level results.
 *
 * Scoring philosophy:
 *   Chi-square is the PRIMARY indicator. Entropy and sequential ratio are
 *   SECONDARY — natural images already have high LSB entropy (~0.99+) and
 *   sequential ratios near 50%, so these alone cannot flag steg.
 *
 *   KEY CALIBRATION: JPEG vs PNG/GIF/BMP require DIFFERENT thresholds.
 *   JPEG Canvas decoding is LOSSY — quantization noise itself randomizes LSBs,
 *   causing natural JPEGs to exhibit partially-equalized pair distributions.
 *   PNG/BMP/GIF Canvas decoding is LOSSLESS — natural images have correlated,
 *   non-random LSBs, so steganographic modification is clearly distinguishable.
 *
 * @param {Object[]} channelResults - array of per-channel analysis results
 * @param {Array}    blocks         - block heatmap array
 * @param {boolean}  isLossyFormat  - true for JPEG (strict thresholds), false for PNG/BMP/GIF (lenient)
 * @returns {'NONE' | 'LOW' | 'MODERATE' | 'HIGH'}
 */
function determineEmbeddingLikelihood(channelResults, blocks = [], isLossyFormat = false) {
  let chiSquareFlags = 0;      // Primary: equalized pair distributions
  let secondaryFlags = 0;      // Weak: entropy + sequential combined

  // Chi-square threshold differs by format:
  // - Lossless (PNG/BMP/GIF): 0.70 — even partial steg (short messages) produces moderate equalization.
  // - Lossy (JPEG): 0.85 — quantization already partially equalizes pairs, need strong signal.
  const chiSqThreshold = isLossyFormat ? 0.85 : 0.70;

  for (const ch of channelResults) {
    if (ch.chiSquare.degreesOfFreedom >= 16 && ch.chiSquare.pValue > chiSqThreshold) {
      chiSquareFlags++;
    }

    // Secondary: high entropy (> 0.985) AND sequential ratio extremely close to 50%
    const extremeEntropy = ch.entropy.entropy > 0.985;
    const extremeSeqRatio = Math.abs(ch.sequentialBitRatio.ratio - 0.5) < 0.015;
    if (extremeEntropy && extremeSeqRatio) {
      secondaryFlags++;
    }
  }

  // Check localized block anomalies (catch partial LSB payloads embedded in specific regions).
  // Block score gate is lower for lossless formats: natural PNGs don't produce false block anomalies,
  // so a less strict threshold safely catches even sparsely-embedded steg.
  const blockScoreGate = isLossyFormat ? 0.85 : 0.65;
  let highAnomalyBlocks = 0;
  if (blocks.length > 0) {
    for (const b of blocks) {
      if (b.score > blockScoreGate) highAnomalyBlocks++;
    }
  }
  const blockAnomalyRatio = blocks.length > 0 ? highAnomalyBlocks / blocks.length : 0;

  if (isLossyFormat) {
    // ── JPEG (lossy): stricter block thresholds to suppress quantization noise false positives.
    if (chiSquareFlags >= 3 || (chiSquareFlags >= 2 && secondaryFlags >= 1) || blockAnomalyRatio > 0.40) {
      return 'HIGH';
    }
    if (chiSquareFlags >= 2 || (chiSquareFlags >= 1 && secondaryFlags >= 2) || blockAnomalyRatio > 0.20) {
      return 'MODERATE';
    }
    if (chiSquareFlags >= 1 || secondaryFlags >= 2 || blockAnomalyRatio > 0.08) {
      return 'LOW';
    }
  } else {
    // ── PNG / BMP / GIF (lossless): sensitive thresholds since Canvas decode is lossless.
    if (chiSquareFlags >= 3 || (chiSquareFlags >= 2 && secondaryFlags >= 1) || blockAnomalyRatio > 0.20) {
      return 'HIGH';
    }
    if (chiSquareFlags >= 2 || (chiSquareFlags >= 1 && secondaryFlags >= 2) || blockAnomalyRatio > 0.07) {
      return 'MODERATE';
    }
    if (chiSquareFlags >= 1 || secondaryFlags >= 2 || blockAnomalyRatio > 0.02) {
      return 'LOW';
    }
  }
  return 'NONE';
}

/**
 * Perform block-level chi-square analysis for heatmap generation.
 * Divides the image into blocks and computes chi-square per block.
 *
 * @param {Uint8ClampedArray} rgba - RGBA pixel data
 * @param {number} width - image width
 * @param {number} height - image height
 * @param {number} [blockSize=32] - block size in pixels
 * @returns {{ blocks: Array<{ x: number, y: number, score: number }>, blockSize: number }}
 */
function blockAnalysis(rgba, width, height, blockSize = 32) {
  const blocks = [];
  const blocksX = Math.ceil(width / blockSize);
  const blocksY = Math.ceil(height / blockSize);

  for (let by = 0; by < blocksY; by++) {
    for (let bx = 0; bx < blocksX; bx++) {
      const startX = bx * blockSize;
      const startY = by * blockSize;
      const endX = Math.min(startX + blockSize, width);
      const endY = Math.min(startY + blockSize, height);

      // Collect pixel values for this block — AVERAGE of R+G+B channels
      // (using only R misses steg embedded in G or B channels)
      const blockPixels = [];
      for (let y = startY; y < endY; y++) {
        for (let x = startX; x < endX; x++) {
          const idx = (y * width + x) * 4;
          // Average the three channels to catch steg in any channel
          const avg = Math.round((rgba[idx] + rgba[idx + 1] + rgba[idx + 2]) / 3);
          blockPixels.push(avg);
        }
      }

      if (blockPixels.length < 16) {
        blocks.push({ x: bx, y: by, score: 0 });
        continue;
      }

      const channelData = new Uint8Array(blockPixels);
      const { pValue } = chiSquareChannel(channelData);
      // Score: 0 = normal (low p-value), 1 = highly suspicious (high p-value / equalized pairs)
      const score = Math.max(0, Math.min(1, pValue));
      blocks.push({ x: bx, y: by, score });
    }
  }

  return { blocks, blockSize, blocksX, blocksY };
}

/**
 * Main LSB analysis entry point.
 *
 * @param {Uint8ClampedArray} rgbaData   - RGBA pixel data from canvas getImageData
 * @param {number}            width      - image width in pixels
 * @param {number}            height     - image height in pixels
 * @param {boolean}           isLossyFormat - true for JPEG (strict thresholds), false for PNG/BMP/GIF
 * @returns {{ channels: Object[], embeddingLikelihood: string, blockAnalysis: Object }}
 */
export function analyzeLSB(rgbaData, width, height, isLossyFormat = false) {
  const channelNames = ['Red', 'Green', 'Blue'];
  const channelResults = [];

  for (let c = 0; c < 3; c++) {
    const channelData = extractChannel(rgbaData, c);
    const chiSq = chiSquareChannel(channelData);
    const entropy = shannonEntropyChannel(channelData);
    const seqRatio = sequentialBitRatioChannel(channelData);

    channelResults.push({
      channel: channelNames[c],
      chiSquare: chiSq,
      entropy,
      sequentialBitRatio: seqRatio,
    });
  }

  const blocks = blockAnalysis(rgbaData, width, height, 32);
  const embeddingLikelihood = determineEmbeddingLikelihood(channelResults, blocks.blocks, isLossyFormat);
  const heatmap = blockAnalysis(rgbaData, width, height);

  return {
    channels: channelResults,
    embeddingLikelihood,
    blockAnalysis: heatmap,
  };
}

/**
 * Extract the LSB plane as a visual representation.
 * Returns an RGBA Uint8ClampedArray where each pixel's brightness
 * is determined solely by its LSB (0 = black, 1 = white).
 *
 * @param {Uint8ClampedArray} rgbaData - source RGBA pixel data
 * @param {'red' | 'green' | 'blue' | 'all'} channel - which channel to visualize
 * @returns {Uint8ClampedArray} - RGBA pixel data for the LSB plane visualization
 */
export function extractLSBPlane(rgbaData, channel = 'all') {
  const output = new Uint8ClampedArray(rgbaData.length);
  const pixelCount = rgbaData.length / 4;

  for (let i = 0; i < pixelCount; i++) {
    const baseIdx = i * 4;
    let lsbValue;

    if (channel === 'red') {
      lsbValue = (rgbaData[baseIdx] & 1) * 255;
    } else if (channel === 'green') {
      lsbValue = (rgbaData[baseIdx + 1] & 1) * 255;
    } else if (channel === 'blue') {
      lsbValue = (rgbaData[baseIdx + 2] & 1) * 255;
    } else {
      // 'all' — combine R, G, B LSBs
      const rLsb = rgbaData[baseIdx] & 1;
      const gLsb = rgbaData[baseIdx + 1] & 1;
      const bLsb = rgbaData[baseIdx + 2] & 1;
      lsbValue = Math.round(((rLsb + gLsb + bLsb) / 3) * 255);
    }

    output[baseIdx] = lsbValue;       // R
    output[baseIdx + 1] = lsbValue;   // G
    output[baseIdx + 2] = lsbValue;   // B
    output[baseIdx + 3] = 255;        // A (fully opaque)
  }

  return output;
}
