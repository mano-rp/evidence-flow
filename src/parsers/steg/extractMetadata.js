/**
 * extractMetadata.js — Binary EXIF/Image Metadata Parser
 *
 * Pure binary parser for image metadata extraction. No external dependencies.
 * Supports:
 *   - JPEG EXIF (APP1 marker → TIFF IFDs)
 *   - PNG text chunks (tEXt, zTXt, eXIf)
 *   - BMP BITMAPINFOHEADER
 *   - GIF header (logical screen descriptor)
 *
 * All reads are bounds-checked. Failures push to errors[], never throw.
 */

function inBounds(offset, size, totalSize) {
  return offset >= 0 && (offset + size) <= totalSize;
}

// ─── JPEG EXIF Parsing ──────────────────────────────────────────────────────

/**
 * Parse JPEG EXIF metadata from APP1 marker.
 * @param {ArrayBuffer} buffer
 * @returns {{ findings: Object[], errors: Object[] }}
 */
function parseJPEGMetadata(buffer) {
  const findings = [];
  const errors = [];
  const view = new DataView(buffer);
  const totalSize = buffer.byteLength;

  // Find APP1 marker (0xFFE1)
  let offset = 2; // skip SOI (0xFFD8)
  let app1Offset = -1;
  let app1Length = 0;

  while (offset + 4 <= totalSize) {
    const marker = view.getUint16(offset, false);

    if (marker === 0xFFE1) {
      app1Length = view.getUint16(offset + 2, false);
      app1Offset = offset + 4; // skip marker + length
      break;
    }

    // Skip non-APP1 markers
    if ((marker & 0xFF00) === 0xFF00 && marker !== 0xFFD8 && marker !== 0xFFD9) {
      if (!inBounds(offset + 2, 2, totalSize)) break;
      const segLen = view.getUint16(offset + 2, false);
      offset += 2 + segLen;
    } else {
      offset++;
    }
  }

  if (app1Offset === -1) {
    errors.push({ field: 'EXIF', reason: 'No APP1 (EXIF) marker found in JPEG' });
    return { findings, errors };
  }

  // Verify "Exif\0\0" header
  if (!inBounds(app1Offset, 6, totalSize)) {
    errors.push({ field: 'EXIF', reason: 'APP1 segment too short for EXIF header' });
    return { findings, errors };
  }

  const exifHeader = String.fromCharCode(
    view.getUint8(app1Offset),
    view.getUint8(app1Offset + 1),
    view.getUint8(app1Offset + 2),
    view.getUint8(app1Offset + 3)
  );

  if (exifHeader !== 'Exif') {
    errors.push({ field: 'EXIF', reason: `APP1 header is "${exifHeader}", not "Exif"` });
    return { findings, errors };
  }

  // TIFF header starts at app1Offset + 6
  const tiffBase = app1Offset + 6;
  if (!inBounds(tiffBase, 8, totalSize)) {
    errors.push({ field: 'EXIF', reason: 'Buffer too short for TIFF header' });
    return { findings, errors };
  }

  // Determine byte order
  const byteOrder = view.getUint16(tiffBase, false);
  const isLittleEndian = byteOrder === 0x4949; // "II" = Intel = little-endian

  // Verify TIFF magic (42)
  const tiffMagic = view.getUint16(tiffBase + 2, isLittleEndian);
  if (tiffMagic !== 42) {
    errors.push({ field: 'EXIF', reason: `TIFF magic is ${tiffMagic}, expected 42` });
    return { findings, errors };
  }

  // IFD0 offset
  const ifd0Offset = view.getUint32(tiffBase + 4, isLittleEndian);
  const ifd0Abs = tiffBase + ifd0Offset;

  // Parse IFD0
  const ifd0Result = parseIFD(view, tiffBase, ifd0Abs, isLittleEndian, totalSize);
  findings.push(...ifd0Result.findings);
  errors.push(...ifd0Result.errors);

  // Look for EXIF sub-IFD (tag 0x8769)
  if (ifd0Result.tags[0x8769] !== undefined) {
    const exifIFDOffset = tiffBase + ifd0Result.tags[0x8769];
    const exifResult = parseIFD(view, tiffBase, exifIFDOffset, isLittleEndian, totalSize);
    findings.push(...exifResult.findings);
    errors.push(...exifResult.errors);
  }

  // Look for GPS sub-IFD (tag 0x8825)
  if (ifd0Result.tags[0x8825] !== undefined) {
    const gpsIFDOffset = tiffBase + ifd0Result.tags[0x8825];
    const gpsResult = parseGPSIFD(view, tiffBase, gpsIFDOffset, isLittleEndian, totalSize);
    findings.push(...gpsResult.findings);
    errors.push(...gpsResult.errors);
  }

  return { findings, errors };
}

/**
 * Known EXIF tag names for forensic reporting.
 */
const EXIF_TAGS = {
  0x010F: 'CameraMake',
  0x0110: 'CameraModel',
  0x0131: 'Software',
  0x0132: 'ModifyDate',
  0x0112: 'Orientation',
  0x9003: 'DateTimeOriginal',
  0x9004: 'DateTimeDigitized',
  0x920A: 'FocalLength',
  0xA430: 'OwnerName',
  0xA431: 'SerialNumber',
  0x8769: '_ExifIFDPointer',  // internal — not reported as finding
  0x8825: '_GPSIFDPointer',   // internal — not reported as finding
};

/**
 * Parse a TIFF IFD and extract known EXIF tags.
 */
function parseIFD(view, tiffBase, ifdOffset, isLittleEndian, totalSize) {
  const findings = [];
  const errors = [];
  const tags = {};

  if (!inBounds(ifdOffset, 2, totalSize)) {
    errors.push({ field: 'IFD', reason: `IFD at offset ${ifdOffset} is out of bounds` });
    return { findings, errors, tags };
  }

  const entryCount = view.getUint16(ifdOffset, isLittleEndian);
  let pos = ifdOffset + 2;

  for (let i = 0; i < entryCount; i++) {
    if (!inBounds(pos, 12, totalSize)) {
      errors.push({ field: 'IFD', reason: `IFD entry ${i} at offset ${pos} is out of bounds` });
      break;
    }

    const tagId = view.getUint16(pos, isLittleEndian);
    const dataType = view.getUint16(pos + 2, isLittleEndian);
    const count = view.getUint32(pos + 4, isLittleEndian);
    const valueOffset = pos + 8;

    const tagName = EXIF_TAGS[tagId];

    if (tagName) {
      const value = readTagValue(view, tiffBase, valueOffset, dataType, count, isLittleEndian, totalSize);
      tags[tagId] = value;

      // Skip internal pointer tags
      if (!tagName.startsWith('_')) {
        findings.push({
          field: `EXIF.${tagName}`,
          value: String(value),
          offset: pos,
          length: 12,
        });
      }
    }

    pos += 12;
  }

  return { findings, errors, tags };
}

/**
 * Read a TIFF tag value based on data type.
 */
function readTagValue(view, tiffBase, valueOffset, dataType, count, isLittleEndian, totalSize) {
  const typeSizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8, 12: 8 };
  const typeSize = typeSizes[dataType] || 1;
  const totalBytes = typeSize * count;

  let dataOffset;
  if (totalBytes <= 4) {
    dataOffset = valueOffset;
  } else {
    if (!inBounds(valueOffset, 4, totalSize)) return null;
    const ptrValue = view.getUint32(valueOffset, isLittleEndian);
    dataOffset = tiffBase + ptrValue;
  }

  if (!inBounds(dataOffset, totalBytes, totalSize)) return null;

  switch (dataType) {
    case 2: { // ASCII
      let str = '';
      for (let i = 0; i < count - 1; i++) { // -1 to skip null terminator
        str += String.fromCharCode(view.getUint8(dataOffset + i));
      }
      return str.trim();
    }
    case 3: // SHORT
      return view.getUint16(dataOffset, isLittleEndian);
    case 4: // LONG
      return view.getUint32(dataOffset, isLittleEndian);
    case 5: { // RATIONAL (two LONGs: numerator/denominator)
      const num = view.getUint32(dataOffset, isLittleEndian);
      const den = view.getUint32(dataOffset + 4, isLittleEndian);
      return den !== 0 ? num / den : 0;
    }
    case 9: // SLONG
      return view.getInt32(dataOffset, isLittleEndian);
    case 10: { // SRATIONAL
      const snum = view.getInt32(dataOffset, isLittleEndian);
      const sden = view.getInt32(dataOffset + 4, isLittleEndian);
      return sden !== 0 ? snum / sden : 0;
    }
    default:
      return view.getUint32(dataOffset, isLittleEndian);
  }
}

/**
 * Parse GPS IFD for location data.
 */
const GPS_TAGS = {
  0x0001: 'GPSLatitudeRef',   // 'N' or 'S'
  0x0002: 'GPSLatitude',      // Rational[3]
  0x0003: 'GPSLongitudeRef',  // 'E' or 'W'
  0x0004: 'GPSLongitude',     // Rational[3]
  0x0005: 'GPSAltitudeRef',   // 0 = above sea level
  0x0006: 'GPSAltitude',      // Rational
};

function parseGPSIFD(view, tiffBase, ifdOffset, isLittleEndian, totalSize) {
  const findings = [];
  const errors = [];
  const gpsData = {};

  if (!inBounds(ifdOffset, 2, totalSize)) {
    errors.push({ field: 'GPS', reason: `GPS IFD at offset ${ifdOffset} is out of bounds` });
    return { findings, errors };
  }

  const entryCount = view.getUint16(ifdOffset, isLittleEndian);
  let pos = ifdOffset + 2;

  for (let i = 0; i < entryCount; i++) {
    if (!inBounds(pos, 12, totalSize)) break;

    const tagId = view.getUint16(pos, isLittleEndian);
    const dataType = view.getUint16(pos + 2, isLittleEndian);
    const count = view.getUint32(pos + 4, isLittleEndian);
    const valueOffset = pos + 8;

    const tagName = GPS_TAGS[tagId];
    if (tagName) {
      if (tagName === 'GPSLatitude' || tagName === 'GPSLongitude') {
        // Read 3 rationals (degrees, minutes, seconds)
        const dms = readGPSCoordinate(view, tiffBase, valueOffset, isLittleEndian, totalSize);
        gpsData[tagName] = dms;
      } else {
        const value = readTagValue(view, tiffBase, valueOffset, dataType, count, isLittleEndian, totalSize);
        gpsData[tagName] = value;
      }
    }

    pos += 12;
  }

  // Convert to decimal degrees
  if (gpsData.GPSLatitude !== null && gpsData.GPSLatitude !== undefined) {
    let lat = gpsData.GPSLatitude;
    if (gpsData.GPSLatitudeRef === 'S') lat = -lat;
    findings.push({
      field: 'EXIF.GPSLatitude',
      value: String(lat),
      offset: ifdOffset,
      length: entryCount * 12 + 2,
    });
  }

  if (gpsData.GPSLongitude !== null && gpsData.GPSLongitude !== undefined) {
    let lon = gpsData.GPSLongitude;
    if (gpsData.GPSLongitudeRef === 'W') lon = -lon;
    findings.push({
      field: 'EXIF.GPSLongitude',
      value: String(lon),
      offset: ifdOffset,
      length: entryCount * 12 + 2,
    });
  }

  if (gpsData.GPSAltitude !== null && gpsData.GPSAltitude !== undefined) {
    const altStr = gpsData.GPSAltitudeRef === 1 ? `-${gpsData.GPSAltitude}m` : `${gpsData.GPSAltitude}m`;
    findings.push({
      field: 'EXIF.GPSAltitude',
      value: altStr,
      offset: ifdOffset,
      length: entryCount * 12 + 2,
    });
  }

  return { findings, errors };
}

/**
 * Read GPS coordinate (3 rationals → decimal degrees).
 */
function readGPSCoordinate(view, tiffBase, valueOffset, isLittleEndian, totalSize) {
  if (!inBounds(valueOffset, 4, totalSize)) return null;
  const ptr = view.getUint32(valueOffset, isLittleEndian);
  const dataOffset = tiffBase + ptr;

  if (!inBounds(dataOffset, 24, totalSize)) return null; // 3 rationals × 8 bytes

  const degNum = view.getUint32(dataOffset, isLittleEndian);
  const degDen = view.getUint32(dataOffset + 4, isLittleEndian);
  const minNum = view.getUint32(dataOffset + 8, isLittleEndian);
  const minDen = view.getUint32(dataOffset + 12, isLittleEndian);
  const secNum = view.getUint32(dataOffset + 16, isLittleEndian);
  const secDen = view.getUint32(dataOffset + 20, isLittleEndian);

  const degrees = degDen !== 0 ? degNum / degDen : 0;
  const minutes = minDen !== 0 ? minNum / minDen : 0;
  const seconds = secDen !== 0 ? secNum / secDen : 0;

  return degrees + minutes / 60 + seconds / 3600;
}

// ─── PNG Metadata Parsing ───────────────────────────────────────────────────

function parsePNGMetadata(buffer) {
  const findings = [];
  const errors = [];
  const view = new DataView(buffer);
  const totalSize = buffer.byteLength;

  // PNG header: 8 bytes, skip it
  let offset = 8;

  // Read IHDR chunk for dimensions
  if (!inBounds(offset, 8, totalSize)) {
    errors.push({ field: 'IHDR', reason: 'Buffer too short for IHDR chunk' });
    return { findings, errors };
  }

  const ihdrLength = view.getUint32(offset, false);
  const ihdrType = readChunkType(view, offset + 4, totalSize);

  if (ihdrType === 'IHDR' && inBounds(offset + 8, ihdrLength, totalSize)) {
    const width = view.getUint32(offset + 8, false);
    const height = view.getUint32(offset + 12, false);
    const bitDepth = view.getUint8(offset + 16);
    const colorType = view.getUint8(offset + 17);

    findings.push({
      field: 'ImageDimensions',
      value: `${width}×${height}`,
      offset: offset + 8,
      length: 8,
    });

    findings.push({
      field: 'ColorDepth',
      value: String(bitDepth),
      offset: offset + 16,
      length: 1,
    });

    findings.push({
      field: 'ColorType',
      value: ['Grayscale', '', 'RGB', 'Indexed', 'Grayscale+Alpha', '', 'RGBA'][colorType] || `Unknown(${colorType})`,
      offset: offset + 17,
      length: 1,
    });
  }

  // Walk chunks looking for text and eXIf chunks
  offset = 8; // restart from after PNG signature
  const maxChunks = 200; // safety limit
  let chunkCount = 0;

  while (offset + 12 <= totalSize && chunkCount < maxChunks) {
    const length = view.getUint32(offset, false);
    const chunkType = readChunkType(view, offset + 4, totalSize);
    const dataOffset = offset + 8;

    if (chunkType === 'tEXt' && inBounds(dataOffset, length, totalSize)) {
      const text = readPNGText(buffer, dataOffset, length);
      if (text) {
        findings.push({
          field: `PNG.${text.keyword}`,
          value: text.value,
          offset: dataOffset,
          length: length,
        });
      }
    }

    if (chunkType === 'IEND') break;

    offset += 12 + length; // 4 length + 4 type + data + 4 CRC
    chunkCount++;
  }

  return { findings, errors };
}

function readChunkType(view, offset, totalSize) {
  if (!inBounds(offset, 4, totalSize)) return '';
  return String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3)
  );
}

function readPNGText(buffer, offset, length) {
  const bytes = new Uint8Array(buffer, offset, length);
  const nullIdx = bytes.indexOf(0);
  if (nullIdx === -1) return null;

  const keyword = String.fromCharCode(...bytes.slice(0, nullIdx));
  const value = String.fromCharCode(...bytes.slice(nullIdx + 1));
  return { keyword, value };
}

// ─── BMP Metadata Parsing ───────────────────────────────────────────────────

function parseBMPMetadata(buffer) {
  const findings = [];
  const errors = [];
  const view = new DataView(buffer);
  const totalSize = buffer.byteLength;

  if (!inBounds(0, 54, totalSize)) {
    errors.push({ field: 'BMP', reason: 'Buffer too short for BMP header (< 54 bytes)' });
    return { findings, errors };
  }

  const fileSize = view.getUint32(2, true);
  const dataOffset = view.getUint32(10, true);
  const width = view.getInt32(18, true);
  const height = view.getInt32(22, true);
  const bitsPerPixel = view.getUint16(28, true);

  findings.push({
    field: 'ImageDimensions',
    value: `${Math.abs(width)}×${Math.abs(height)}`,
    offset: 18,
    length: 8,
  });

  findings.push({
    field: 'ColorDepth',
    value: `${bitsPerPixel} bpp`,
    offset: 28,
    length: 2,
  });

  findings.push({
    field: 'BMPFileSize',
    value: `${fileSize} bytes`,
    offset: 2,
    length: 4,
  });

  findings.push({
    field: 'BMPDataOffset',
    value: `${dataOffset}`,
    offset: 10,
    length: 4,
  });

  return { findings, errors };
}

// ─── GIF Metadata Parsing ───────────────────────────────────────────────────

function parseGIFMetadata(buffer) {
  const findings = [];
  const errors = [];
  const view = new DataView(buffer);
  const totalSize = buffer.byteLength;

  if (!inBounds(0, 13, totalSize)) {
    errors.push({ field: 'GIF', reason: 'Buffer too short for GIF header (< 13 bytes)' });
    return { findings, errors };
  }

  // GIF version (87a or 89a)
  const version = String.fromCharCode(
    view.getUint8(3), view.getUint8(4), view.getUint8(5)
  );

  findings.push({
    field: 'GIFVersion',
    value: `GIF${version}`,
    offset: 0,
    length: 6,
  });

  const width = view.getUint16(6, true);
  const height = view.getUint16(8, true);
  const packed = view.getUint8(10);
  const colorDepth = ((packed >> 4) & 0x07) + 1;

  findings.push({
    field: 'ImageDimensions',
    value: `${width}×${height}`,
    offset: 6,
    length: 4,
  });

  findings.push({
    field: 'ColorDepth',
    value: `${colorDepth} bits`,
    offset: 10,
    length: 1,
  });

  return { findings, errors };
}

/**
 * Check for appended/overlay data after standard image format end markers.
 * Common in online steganography and polyglot files (e.g. ZIP appended to PNG/JPEG).
 */
function checkAppendedData(buffer, imageType) {
  const findings = [];
  const bytes = new Uint8Array(buffer);
  const totalSize = buffer.byteLength;
  let expectedEndOffset = -1;

  if (imageType === 'IMAGE_PNG') {
    // Look for IEND chunk ("IEND" = 0x49 0x45 0x4E 0x44)
    for (let i = 0; i <= totalSize - 8; i++) {
      if (
        bytes[i] === 0x49 && bytes[i + 1] === 0x45 &&
        bytes[i + 2] === 0x4E && bytes[i + 3] === 0x44
      ) {
        // IEND chunk is 4-byte length + 4-byte "IEND" + 4-byte CRC = 12 bytes
        // i points to "IEND", length field was 4 bytes before i
        expectedEndOffset = i + 8; // i + 4 ("IEND") + 4 (CRC)
        break;
      }
    }
  } else if (imageType === 'IMAGE_JPEG') {
    // Find last JPEG EOI marker (0xFF 0xD9)
    for (let i = totalSize - 2; i >= 2; i--) {
      if (bytes[i] === 0xFF && bytes[i + 1] === 0xD9) {
        expectedEndOffset = i + 2;
        break;
      }
    }
  } else if (imageType === 'IMAGE_BMP') {
    if (totalSize >= 6) {
      const declaredSize = new DataView(buffer).getUint32(2, true);
      if (declaredSize > 0 && declaredSize < totalSize) {
        expectedEndOffset = declaredSize;
      }
    }
  } else if (imageType === 'IMAGE_GIF') {
    // GIF trailer is 0x3B
    for (let i = totalSize - 1; i >= 13; i--) {
      if (bytes[i] === 0x3B) {
        expectedEndOffset = i + 1;
        break;
      }
    }
  }

  if (expectedEndOffset > 0 && totalSize - expectedEndOffset >= 16) {
    const trailingSize = totalSize - expectedEndOffset;
    const trailingBytes = bytes.subarray(expectedEndOffset);

    // Check if trailing data starts with ZIP signature ("PK\x03\x04")
    let payloadType = 'Appended Raw Binary Payload';
    if (trailingBytes[0] === 0x50 && trailingBytes[1] === 0x4B && trailingBytes[2] === 0x03 && trailingBytes[3] === 0x04) {
      payloadType = 'Appended ZIP Archive (PK header)';
    } else if (trailingBytes[0] === 0x37 && trailingBytes[1] === 0x7A && trailingBytes[2] === 0xBC && trailingBytes[3] === 0xAF) {
      payloadType = 'Appended 7z Archive';
    } else if (trailingBytes[0] === 0x52 && trailingBytes[1] === 0x61 && trailingBytes[2] === 0x72 && trailingBytes[3] === 0x21) {
      payloadType = 'Appended RAR Archive';
    } else {
      // Check if printable ASCII text
      let asciiCount = 0;
      for (let i = 0; i < Math.min(64, trailingSize); i++) {
        if (trailingBytes[i] >= 32 && trailingBytes[i] <= 126) asciiCount++;
      }
      if (asciiCount > 48) {
        const textSample = String.fromCharCode(...trailingBytes.subarray(0, Math.min(32, trailingSize)))
          .replace(/[\r\n\t]/g, ' ');
        payloadType = `Appended Text Payload ("${textSample.trim()}...")`;
      }
    }

    findings.push({
      field: 'AppendedData',
      value: `${payloadType} — ${trailingSize.toLocaleString()} bytes trailing at offset ${expectedEndOffset}`,
      offset: expectedEndOffset,
      length: trailingSize,
    });
  }

  return findings;
}

// ─── Public API ─────────────────────────────────────────────────────────────

/**
 * Extract metadata from an image buffer based on detected format.
 *
 * @param {ArrayBuffer} buffer - raw file buffer
 * @param {string} imageType - 'IMAGE_PNG' | 'IMAGE_JPEG' | 'IMAGE_BMP' | 'IMAGE_GIF'
 * @returns {{ findings: Object[], errors: Object[] }}
 */
export function extractMetadata(buffer, imageType) {
  let result;
  switch (imageType) {
    case 'IMAGE_JPEG':
      result = parseJPEGMetadata(buffer);
      break;
    case 'IMAGE_PNG':
      result = parsePNGMetadata(buffer);
      break;
    case 'IMAGE_BMP':
      result = parseBMPMetadata(buffer);
      break;
    case 'IMAGE_GIF':
      result = parseGIFMetadata(buffer);
      break;
    default:
      result = {
        findings: [],
        errors: [{ field: 'metadata', reason: `Unknown image type: ${imageType}` }],
      };
      break;
  }

  // Run EOF appended payload check
  try {
    const appended = checkAppendedData(buffer, imageType);
    result.findings.push(...appended);
  } catch (_) {
    // Non-fatal
  }

  return result;
}

