/**
 * parseSteg.js — Steganography Quick-Check Parser (Top-Level Orchestrator)
 *
 * Entry point for image artifact analysis. Follows the same skeleton as
 * parseLNK.js / parsePrefetch.js / parseRegistry.js:
 *
 *   1. Re-validate the image signature (defensive)
 *   2. Extract binary metadata (EXIF, PNG chunks, BMP/GIF headers)
 *   3. Decode image pixels via Canvas API for LSB analysis
 *   4. Run LSB statistical analysis (chi-square, entropy, sequential bit ratio)
 *   5. Return unified ParseResult shape (Section 4 of team contract)
 *
 * Returns artifactType: 'IMAGE_STEG'
 */

import { extractMetadata } from './extractMetadata.js';
import { analyzeLSB, extractLSBPlane } from './analyzeLSB.js';
import { decodeLSBPayload } from './decodeLSBPayload.js';
import { getSignificance } from '../../utils/significanceLookup.js';

const IMAGE_FORMAT_LABELS = {
  IMAGE_PNG:  'PNG',
  IMAGE_JPEG: 'JPEG',
  IMAGE_BMP:  'BMP',
  IMAGE_GIF:  'GIF',
};

const MIME_TYPES = {
  IMAGE_PNG:  'image/png',
  IMAGE_JPEG: 'image/jpeg',
  IMAGE_BMP:  'image/bmp',
  IMAGE_GIF:  'image/gif',
};

/**
 * Decode an image buffer into pixel data using Canvas API.
 * Works in both main thread (HTMLCanvasElement) and worker (OffscreenCanvas).
 *
 * @param {ArrayBuffer} buffer
 * @param {string} imageType
 * @returns {Promise<{ width: number, height: number, rgbaData: Uint8ClampedArray } | null>}
 */
async function decodeImagePixels(buffer, imageType) {
  try {
    const mimeType = MIME_TYPES[imageType] || 'image/png';
    const blob = new Blob([buffer], { type: mimeType });
    const bitmap = await createImageBitmap(blob);
    const { width, height } = bitmap;

    // Use OffscreenCanvas if available (works in workers too), else HTMLCanvasElement
    let canvas, ctx;
    if (typeof OffscreenCanvas !== 'undefined') {
      canvas = new OffscreenCanvas(width, height);
      ctx = canvas.getContext('2d');
    } else if (typeof document !== 'undefined') {
      canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      ctx = canvas.getContext('2d');
    } else {
      return null; // No canvas available (pure Node.js)
    }

    ctx.drawImage(bitmap, 0, 0);
    const imageData = ctx.getImageData(0, 0, width, height);
    bitmap.close();

    return { width, height, rgbaData: imageData.data };
  } catch {
    return null;
  }
}

/**
 * Main parser entry point.
 *
 * @param {ArrayBuffer} buffer - raw file buffer
 * @param {string} fileName - original filename
 * @param {string} fileHash - pre-computed SHA-256 hex string
 * @param {string} imageType - 'IMAGE_PNG' | 'IMAGE_JPEG' | 'IMAGE_BMP' | 'IMAGE_GIF'
 * @returns {Promise<Object>} - unified ParseResult shape
 */
export async function parseSteg(buffer, fileName, fileHash, imageType) {
  const result = {
    status: 'OK',
    fileName,
    fileHash,
    artifactType: 'IMAGE_STEG',
    findings: [],
    errors: [],
    // Steg-specific extra data (for the StegVisualizer component)
    _stegData: null,
  };

  // 1. Record basic image info
  const formatLabel = IMAGE_FORMAT_LABELS[imageType] || imageType;
  result.findings.push({
    timestamp: null,
    artifactType: 'IMAGE_STEG',
    field: 'ImageFormat',
    value: formatLabel,
    offset: 0,
    length: 4,
    significance: getSignificance('IMAGE_STEG', 'ImageFormat'),
    confidence: 'HIGH',
  });

  result.findings.push({
    timestamp: null,
    artifactType: 'IMAGE_STEG',
    field: 'FileSize',
    value: `${buffer.byteLength} bytes`,
    offset: 0,
    length: buffer.byteLength,
    significance: getSignificance('IMAGE_STEG', 'FileSize'),
    confidence: 'HIGH',
  });

  // 2. Extract binary metadata (EXIF, PNG chunks, etc.)
  try {
    const meta = extractMetadata(buffer, imageType);

    for (const finding of meta.findings) {
      result.findings.push({
        timestamp: parseTimestamp(finding.value, finding.field),
        artifactType: 'IMAGE_STEG',
        field: finding.field,
        value: finding.value,
        offset: finding.offset,
        length: finding.length,
        significance: getSignificance('IMAGE_STEG', finding.field),
        confidence: 'HIGH',
      });
    }

    for (const error of meta.errors) {
      result.errors.push(error);
    }
  } catch (metaError) {
    result.errors.push({
      field: 'metadata',
      reason: `Metadata extraction failed: ${metaError.message}`,
    });
  }

  // 3. Decode image pixels for LSB analysis
  let pixelData = null;
  try {
    pixelData = await decodeImagePixels(buffer, imageType);
    if (!pixelData) {
      result.errors.push({
        field: 'LSB',
        reason: 'Could not decode image pixels — Canvas API unavailable in this environment',
      });
    }
  } catch (decodeError) {
    result.errors.push({
      field: 'LSB',
      reason: `Image pixel decoding failed: ${decodeError.message}`,
    });
  }

  // 4. Run LSB analysis if we got pixels
  if (pixelData) {
    const { width, height, rgbaData } = pixelData;

    // Add image dimensions if not already added by metadata extraction
    const hasDimensions = result.findings.some(f => f.field === 'ImageDimensions');
    if (!hasDimensions) {
      result.findings.push({
        timestamp: null,
        artifactType: 'IMAGE_STEG',
        field: 'ImageDimensions',
        value: `${width}×${height}`,
        offset: 0,
        length: 0,
        significance: getSignificance('IMAGE_STEG', 'ImageDimensions'),
        confidence: 'HIGH',
      });
    }

    try {
      const lsbResult = analyzeLSB(rgbaData, width, height, imageType === 'IMAGE_JPEG');

      // Check if AppendedData finding exists (EOF trailing payload).
      // Only auto-escalate to HIGH for clearly malicious recognized archive signatures.
      // "Appended Raw Binary Payload" alone should NOT override LSB statistics —
      // many camera JPEGs have minor trailing padding after EOI.
      const appendedFinding = result.findings.find(f => f.field === 'AppendedData');
      if (appendedFinding) {
        const val = appendedFinding.value || '';
        const isRecognizedArchive = val.includes('ZIP') || val.includes('7z') || val.includes('RAR');
        if (isRecognizedArchive) {
          lsbResult.embeddingLikelihood = 'HIGH';
        }
      }

      // Overall embedding likelihood
      result.findings.push({
        timestamp: null,
        artifactType: 'IMAGE_STEG',
        field: 'LSB.EmbeddingLikelihood',
        value: lsbResult.embeddingLikelihood,
        offset: 0,
        length: buffer.byteLength,
        significance: getSignificance('IMAGE_STEG', 'LSB.EmbeddingLikelihood'),
        confidence: 'HIGH',
      });

      // Per-channel stats
      for (const ch of lsbResult.channels) {
        result.findings.push({
          timestamp: null,
          artifactType: 'IMAGE_STEG',
          field: `LSB.ChiSquare.${ch.channel}`,
          value: `χ²=${ch.chiSquare.chiSquare.toFixed(2)}, p=${ch.chiSquare.pValue.toFixed(6)}`,
          offset: 0,
          length: 0,
          significance: getSignificance('IMAGE_STEG', 'LSB.ChiSquareScore'),
          confidence: 'HIGH',
        });

        result.findings.push({
          timestamp: null,
          artifactType: 'IMAGE_STEG',
          field: `LSB.Entropy.${ch.channel}`,
          value: ch.entropy.entropy.toFixed(6),
          offset: 0,
          length: 0,
          significance: getSignificance('IMAGE_STEG', 'LSB.Randomness'),
          confidence: 'HIGH',
        });

        result.findings.push({
          timestamp: null,
          artifactType: 'IMAGE_STEG',
          field: `LSB.SeqRatio.${ch.channel}`,
          value: `${(ch.sequentialBitRatio.ratio * 100).toFixed(2)}%`,
          offset: 0,
          length: 0,
          significance: getSignificance('IMAGE_STEG', 'LSB.SequentialBitRatio'),
          confidence: 'HIGH',
        });
      }

      // Attach raw steg data for visualization (not part of ParseResult contract,
      // but consumed by StegVisualizer component)
      const lsbPlaneAll = extractLSBPlane(rgbaData, 'all');
      const lsbPlaneRed = extractLSBPlane(rgbaData, 'red');
      const lsbPlaneGreen = extractLSBPlane(rgbaData, 'green');
      const lsbPlaneBlue = extractLSBPlane(rgbaData, 'blue');

      result._stegData = {
        width,
        height,
        lsbResult,
        lsbPlanes: {
          all: lsbPlaneAll,
          red: lsbPlaneRed,
          green: lsbPlaneGreen,
          blue: lsbPlaneBlue,
        },
        // Store the original image blob URL for preview
        imageBlob: new Blob([buffer], { type: MIME_TYPES[imageType] || 'image/png' }),
      };
      // ── Step 5: Active LSB Decode (steganography.js algorithm + variants)
      // Tries to actually extract and decode a hidden payload from LSBs.
      // If a readable/structured payload is recovered (score >= 0.55), this is
      // a HIGH-confidence confirmation of steganography — much stronger than stats alone.
      try {
        const decodeResult = decodeLSBPayload(rgbaData, 2048);
        if (decodeResult.score >= 0.55) {
          // Escalate to HIGH — we actually found readable hidden data
          lsbResult.embeddingLikelihood = 'HIGH';

          result.findings.push({
            timestamp: null,
            artifactType: 'IMAGE_STEG',
            field: 'LSB.RecoveredPayload',
            value: decodeResult.payloadText
              ? `"${decodeResult.payloadText.substring(0, 200)}" [via ${decodeResult.method}]`
              : `Binary payload recovered (${decodeResult.payload?.length ?? 0} bytes) [via ${decodeResult.method}]`,
            offset: 0,
            length: decodeResult.payload?.length ?? 0,
            significance: 'Active LSB decode successfully extracted a readable payload from the image LSB plane. This is a high-confidence confirmation of intentional steganographic data embedding.',
            confidence: 'HIGH',
          });

          // Store decode result in _stegData for UI
          if (result._stegData) {
            result._stegData.decodedPayload = {
              text: decodeResult.payloadText,
              score: decodeResult.score,
              method: decodeResult.method,
              byteLength: decodeResult.payload?.length ?? 0,
            };
          }
        }
      } catch (decodeErr) {
        // Non-fatal
      }

    } catch (lsbError) {
      result.errors.push({
        field: 'LSB',
        reason: `LSB analysis failed: ${lsbError.message}`,
      });
    }
  }

  // 5. Determine final status
  if (result.findings.length === 0 && result.errors.length > 0) {
    result.status = 'FAILED';
  } else if (result.errors.length > 0) {
    result.status = 'PARTIAL';
  }

  return result;
}

/**
 * Try to parse EXIF date strings into epoch milliseconds.
 * EXIF dates are formatted as "YYYY:MM:DD HH:MM:SS"
 */
function parseTimestamp(value, field) {
  if (!field || !value) return null;
  if (!field.includes('Date') && !field.includes('Time')) return null;

  // EXIF format: "2024:01:15 14:30:00"
  const match = String(value).match(/^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/);
  if (match) {
    const [, y, m, d, h, min, s] = match;
    const date = new Date(`${y}-${m}-${d}T${h}:${min}:${s}`);
    return isNaN(date.getTime()) ? null : date.getTime();
  }

  return null;
}
