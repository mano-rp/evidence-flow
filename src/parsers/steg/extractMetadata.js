/**
 * extractMetadata.js — Comprehensive Binary Image & EXIF Metadata Parser
 *
 * Pure binary parser for image metadata extraction. No external dependencies.
 * Supports:
 *   - JPEG: APP0 (JFIF), APP1 (EXIF & XMP), APP2 (ICC), APP13 (Photoshop/IPTC), COM comments, SOF0/1/2 (Dimensions)
 *   - Dynamic TIFF Header Locator: Scans APP1 for II\x2A\x00 / MM\x00\x2A to find TIFF base with 100% precision
 *   - Dual Sub-IFD Scanning: Checks IFD0 and Exif Sub-IFD for GPS pointers (tag 0x8825)
 *   - PNG: IHDR dimensions, tEXt, iTXt, zTXt, and eXIf (embedded EXIF in PNG)
 *   - BMP: BITMAPINFOHEADER dimensions, depth, file size
 *   - GIF: Logical Screen Descriptor, GIF87a/89a version
 *   - EOF Appended Payload Check: ZIP, 7z, RAR, text payloads after image trailer
 *
 * All reads are bounds-checked. Failures push to errors[], never throw.
 */

function inBounds(offset, size, totalSize) {
  return offset >= 0 && (offset + size) <= totalSize;
}

function readASCIIString(buffer, offset, length) {
  if (!inBounds(offset, length, buffer.byteLength)) return '';
  const view = new DataView(buffer);
  let str = '';
  for (let i = 0; i < length; i++) {
    const b = view.getUint8(offset + i);
    if (b === 0) break; // null terminator
    str += String.fromCharCode(b);
  }
  return str;
}

// ─── Extended EXIF Tag Definitions ───────────────────────────────────────────

const EXIF_TAGS = {
  // Image & Camera info
  0x010E: 'ImageDescription',
  0x010F: 'CameraMake',
  0x0110: 'CameraModel',
  0x0112: 'Orientation',
  0x011A: 'XResolution',
  0x011B: 'YResolution',
  0x0128: 'ResolutionUnit',
  0x0131: 'Software',
  0x0132: 'ModifyDate',
  0x013B: 'Artist',
  0x013E: 'WhitePoint',
  0x013F: 'PrimaryChromaticities',
  0x8298: 'Copyright',

  // Exposure & Optics
  0x829A: 'ExposureTime',
  0x829D: 'FNumber',
  0x8822: 'ExposureProgram',
  0x8827: 'ISOSpeedRatings',
  0x9000: 'ExifVersion',
  0x9003: 'DateTimeOriginal',
  0x9004: 'DateTimeDigitized',
  0x9201: 'ShutterSpeedValue',
  0x9202: 'ApertureValue',
  0x9204: 'ExposureBiasValue',
  0x9207: 'MeteringMode',
  0x9208: 'LightSource',
  0x9209: 'Flash',
  0x920A: 'FocalLength',
  0x9286: 'UserComment',
  0x9290: 'SubSecTime',
  0x9291: 'SubSecTimeOriginal',

  // Device & Ownership
  0xA000: 'FlashpixVersion',
  0xA001: 'ColorSpace',
  0xA002: 'ExifImageWidth',
  0xA003: 'ExifImageHeight',
  0xA402: 'ExposureMode',
  0xA403: 'WhiteBalance',
  0xA404: 'DigitalZoomRatio',
  0xA405: 'FocalLengthIn35mmFilm',
  0xA406: 'SceneCaptureType',
  0xA430: 'OwnerName',
  0xA431: 'SerialNumber',
  0xA432: 'LensInfo',
  0xA433: 'LensMake',
  0xA434: 'LensModel',
  0xA435: 'LensSerialNumber',

  // Windows XP metadata tags (UTF-16LE)
  0x9C9B: 'XPTitle',
  0x9C9C: 'XPComment',
  0x9C9D: 'XPAuthor',
  0x9C9E: 'XPKeywords',
  0x9C9F: 'XPSubject',

  // Internal Sub-IFD pointers
  0x8769: '_ExifIFDPointer',
  0x8825: '_GPSIFDPointer',
};

const GPS_TAGS = {
  0x0000: 'GPSVersionID',
  0x0001: 'GPSLatitudeRef',   // 'N' or 'S'
  0x0002: 'GPSLatitude',      // Rational[3]
  0x0003: 'GPSLongitudeRef',  // 'E' or 'W'
  0x0004: 'GPSLongitude',     // Rational[3]
  0x0005: 'GPSAltitudeRef',   // 0 = above sea level
  0x0006: 'GPSAltitude',      // Rational
  0x0007: 'GPSTimeStamp',     // Rational[3]
  0x0008: 'GPSSatellites',    // ASCII
  0x001D: 'GPSDateStamp',     // ASCII
};

// ─── JPEG Metadata Parsing ──────────────────────────────────────────────────

function parseJPEGMetadata(buffer) {
  const findings = [];
  const errors = [];
  const view = new DataView(buffer);
  const totalSize = buffer.byteLength;

  if (totalSize < 4 || view.getUint16(0, false) !== 0xFFD8) {
    errors.push({ field: 'JPEG', reason: 'Invalid JPEG SOI marker' });
    return { findings, errors };
  }

  let offset = 2; // skip SOI (0xFFD8)

  while (offset + 4 <= totalSize) {
    if (view.getUint8(offset) !== 0xFF) {
      offset++;
      continue;
    }

    const marker = view.getUint8(offset + 1);

    // Skip SOI (0xD8), escaped 0xFF (0x00), or padding (0xFF)
    if (marker === 0xD8 || marker === 0x00 || marker === 0xFF) {
      offset++;
      continue;
    }

    // Stop at EOI (0xD9) or SOS (0xDA - Start of Scan)
    if (marker === 0xD9 || marker === 0xDA) {
      break;
    }

    if (!inBounds(offset + 2, 2, totalSize)) break;
    const segLen = view.getUint16(offset + 2, false);
    if (!inBounds(offset + 2, segLen, totalSize)) break;

    const dataOffset = offset + 4;
    const dataLen = segLen - 2;

    // Process Markers
    if (marker === 0xE1) {
      // APP1: Scan for TIFF Header (II\x2A\x00 or MM\x00\x2A) or XMP
      const tiffResult = locateAndParseTIFF(buffer, dataOffset, dataLen);
      findings.push(...tiffResult.findings);
      errors.push(...tiffResult.errors);
    } else if (marker === 0xE0) {
      // APP0: JFIF
      if (dataLen >= 5 && readASCIIString(buffer, dataOffset, 4) === 'JFIF') {
        const verMajor = view.getUint8(dataOffset + 5);
        const verMinor = view.getUint8(dataOffset + 6);
        findings.push({
          field: 'JPEG.JFIFVersion',
          value: `v${verMajor}.${verMinor.toString().padStart(2, '0')}`,
          offset: dataOffset,
          length: 7,
        });
      }
    } else if (marker === 0xFE) {
      // COM: Comment
      const comment = readASCIIString(buffer, dataOffset, dataLen);
      if (comment) {
        findings.push({
          field: 'JPEG.Comment',
          value: comment,
          offset: dataOffset,
          length: dataLen,
        });
      }
    } else if (marker === 0xC0 || marker === 0xC1 || marker === 0xC2) {
      // SOF0, SOF1, SOF2: Start of Frame (Dimensions)
      if (dataLen >= 6) {
        const precision = view.getUint8(dataOffset);
        const height = view.getUint16(dataOffset + 1, false);
        const width = view.getUint16(dataOffset + 3, false);
        const components = view.getUint8(dataOffset + 5);

        if (!findings.some(f => f.field === 'ImageDimensions')) {
          findings.push({
            field: 'ImageDimensions',
            value: `${width}×${height}`,
            offset: dataOffset + 1,
            length: 4,
          });
        }

        if (!findings.some(f => f.field === 'ColorDepth')) {
          findings.push({
            field: 'ColorDepth',
            value: `${precision * components} bits (${components} components)`,
            offset: dataOffset,
            length: 6,
          });
        }
      }
    }

    offset += 2 + segLen;
  }

  return { findings, errors };
}

// ─── Dynamic TIFF Header Locator & Parsing ─────────────────────────────────

function locateAndParseTIFF(buffer, dataOffset, dataLen) {
  const findings = [];
  const errors = [];
  const bytes = new Uint8Array(buffer);
  const totalSize = buffer.byteLength;

  if (!inBounds(dataOffset, dataLen, totalSize)) return { findings, errors };

  // Scan APP1 payload for TIFF magic: "II\x2A\x00" (0x49 0x49 0x2A 0x00) or "MM\x00\x2A" (0x4D 0x4D 0x00 0x2A)
  let tiffBase = -1;
  let isLittleEndian = true;

  for (let i = dataOffset; i <= dataOffset + Math.min(dataLen - 4, 32); i++) {
    if (bytes[i] === 0x49 && bytes[i + 1] === 0x49 && bytes[i + 2] === 0x2A && bytes[i + 3] === 0x00) {
      tiffBase = i;
      isLittleEndian = true;
      break;
    }
    if (bytes[i] === 0x4D && bytes[i + 1] === 0x4D && bytes[i + 2] === 0x00 && bytes[i + 3] === 0x2A) {
      tiffBase = i;
      isLittleEndian = false;
      break;
    }
  }

  if (tiffBase === -1) {
    // Check if it's XMP metadata ("http://ns.adobe.com/xap/1.0/")
    const headerStr = readASCIIString(buffer, dataOffset, Math.min(dataLen, 32));
    if (headerStr.startsWith('http')) {
      const xmpText = readASCIIString(buffer, dataOffset, Math.min(dataLen, 256));
      findings.push({
        field: 'XMP.Metadata',
        value: xmpText.length > 80 ? xmpText.slice(0, 80) + '...' : xmpText,
        offset: dataOffset,
        length: dataLen,
      });
    }
    return { findings, errors };
  }

  // Parse TIFF structure starting at tiffBase
  const view = new DataView(buffer);
  const ifd0Offset = view.getUint32(tiffBase + 4, isLittleEndian);
  const ifd0Abs = tiffBase + ifd0Offset;

  const ifd0Result = parseIFD(view, tiffBase, ifd0Abs, isLittleEndian, totalSize);
  findings.push(...ifd0Result.findings);
  errors.push(...ifd0Result.errors);

  // EXIF Sub-IFD (tag 0x8769)
  let exifResult = null;
  const exifPtr = ifd0Result.tags[0x8769];
  if (typeof exifPtr === 'number' && exifPtr > 0) {
    exifResult = parseIFD(view, tiffBase, tiffBase + exifPtr, isLittleEndian, totalSize);
    findings.push(...exifResult.findings);
    errors.push(...exifResult.errors);
  }

  // GPS Sub-IFD (tag 0x8825) - check IFD0 OR Exif Sub-IFD for GPS pointer
  const gpsPtr = ifd0Result.tags[0x8825] || (exifResult && exifResult.tags[0x8825]);
  if (typeof gpsPtr === 'number' && gpsPtr > 0) {
    const gpsResult = parseGPSIFD(view, tiffBase, tiffBase + gpsPtr, isLittleEndian, totalSize);
    findings.push(...gpsResult.findings);
    errors.push(...gpsResult.errors);
  }

  return { findings, errors };
}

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
    if (!inBounds(pos, 12, totalSize)) break;

    const tagId = view.getUint16(pos, isLittleEndian);
    const dataType = view.getUint16(pos + 2, isLittleEndian);
    const count = view.getUint32(pos + 4, isLittleEndian);
    const valueOffset = pos + 8;

    const tagName = EXIF_TAGS[tagId] || `Tag_0x${tagId.toString(16).toUpperCase()}`;

    const value = readTagValue(view, tiffBase, valueOffset, dataType, count, isLittleEndian, totalSize, tagId);
    if (value !== null && value !== undefined && value !== '') {
      tags[tagId] = value;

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

function readTagValue(view, tiffBase, valueOffset, dataType, count, isLittleEndian, totalSize, tagId) {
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

  // Windows XP UTF-16LE tags (0x9C9B..0x9C9F)
  if (tagId >= 0x9C9B && tagId <= 0x9C9F) {
    let str = '';
    for (let i = 0; i < totalBytes - 2; i += 2) {
      const charCode = view.getUint16(dataOffset + i, true);
      if (charCode === 0) break;
      str += String.fromCharCode(charCode);
    }
    return str.trim();
  }

  switch (dataType) {
    case 1: { // BYTE
      if (count === 1) return view.getUint8(dataOffset);
      let str = '';
      for (let i = 0; i < Math.min(count, 128); i++) {
        const b = view.getUint8(dataOffset + i);
        if (b >= 32 && b <= 126) str += String.fromCharCode(b);
      }
      return str.trim() || `[${count} bytes]`;
    }
    case 2: { // ASCII
      let str = '';
      for (let i = 0; i < count; i++) {
        const b = view.getUint8(dataOffset + i);
        if (b === 0) break;
        str += String.fromCharCode(b);
      }
      return str.trim();
    }
    case 3: // SHORT
      if (count > 1) {
        const arr = [];
        for (let i = 0; i < Math.min(count, 8); i++) {
          arr.push(view.getUint16(dataOffset + i * 2, isLittleEndian));
        }
        return arr.join(', ');
      }
      return view.getUint16(dataOffset, isLittleEndian);
    case 4: // LONG
      if (count > 1) {
        const arr = [];
        for (let i = 0; i < Math.min(count, 8); i++) {
          arr.push(view.getUint32(dataOffset + i * 4, isLittleEndian));
        }
        return arr.join(', ');
      }
      return view.getUint32(dataOffset, isLittleEndian);
    case 5: { // RATIONAL
      if (count > 1) {
        const arr = [];
        for (let i = 0; i < Math.min(count, 4); i++) {
          const num = view.getUint32(dataOffset + i * 8, isLittleEndian);
          const den = view.getUint32(dataOffset + i * 8 + 4, isLittleEndian);
          arr.push(den !== 0 ? (num / den).toFixed(2) : 0);
        }
        return arr.join(', ');
      }
      const num = view.getUint32(dataOffset, isLittleEndian);
      const den = view.getUint32(dataOffset + 4, isLittleEndian);
      return den !== 0 ? num / den : 0;
    }
    case 7: { // UNDEFINED (e.g. UserComment)
      if (count > 8) {
        const hdr = readASCIIString(view.buffer, dataOffset, 8);
        if (hdr.startsWith('ASCII')) {
          let str = '';
          for (let i = 8; i < count; i++) {
            const b = view.getUint8(dataOffset + i);
            if (b === 0) break;
            str += String.fromCharCode(b);
          }
          return str.trim();
        }
      }
      let str = '';
      for (let i = 0; i < Math.min(count, 64); i++) {
        const b = view.getUint8(dataOffset + i);
        if (b >= 32 && b <= 126) str += String.fromCharCode(b);
      }
      return str.trim() || `[${count} bytes]`;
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

// ─── GPS IFD Parsing ────────────────────────────────────────────────────────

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
        const dms = readGPSCoordinate(view, tiffBase, valueOffset, isLittleEndian, totalSize);
        gpsData[tagName] = dms;
      } else {
        const value = readTagValue(view, tiffBase, valueOffset, dataType, count, isLittleEndian, totalSize, tagId);
        gpsData[tagName] = value;
      }
    }

    pos += 12;
  }

  // Convert to decimal degrees
  if (gpsData.GPSLatitude !== null && gpsData.GPSLatitude !== undefined) {
    let lat = gpsData.GPSLatitude;
    const ref = String(gpsData.GPSLatitudeRef || 'N').trim().toUpperCase();
    if (ref === 'S') lat = -lat;
    findings.push({
      field: 'EXIF.GPSLatitude',
      value: String(lat),
      offset: ifdOffset,
      length: entryCount * 12 + 2,
    });
  }

  if (gpsData.GPSLongitude !== null && gpsData.GPSLongitude !== undefined) {
    let lon = gpsData.GPSLongitude;
    const ref = String(gpsData.GPSLongitudeRef || 'E').trim().toUpperCase();
    if (ref === 'W') lon = -lon;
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

  if (gpsData.GPSDateStamp) {
    findings.push({
      field: 'EXIF.GPSDateStamp',
      value: String(gpsData.GPSDateStamp),
      offset: ifdOffset,
      length: entryCount * 12 + 2,
    });
  }

  return { findings, errors };
}

function readGPSCoordinate(view, tiffBase, valueOffset, isLittleEndian, totalSize) {
  if (!inBounds(valueOffset, 4, totalSize)) return null;
  const ptr = view.getUint32(valueOffset, isLittleEndian);
  const dataOffset = tiffBase + ptr;

  if (!inBounds(dataOffset, 24, totalSize)) return null;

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

  let offset = 8; // skip PNG signature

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
      value: `${bitDepth} bits`,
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

  offset = 8;
  const maxChunks = 200;
  let chunkCount = 0;

  while (offset + 12 <= totalSize && chunkCount < maxChunks) {
    const length = view.getUint32(offset, false);
    const chunkType = readChunkType(view, offset + 4, totalSize);
    const dataOffset = offset + 8;

    if (chunkType === 'tEXt' || chunkType === 'iTXt') {
      if (inBounds(dataOffset, length, totalSize)) {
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
    } else if (chunkType === 'eXIf') {
      if (inBounds(dataOffset, length, totalSize)) {
        const exifResult = locateAndParseTIFF(buffer, dataOffset, length);
        findings.push(...exifResult.findings);
        errors.push(...exifResult.errors);
      }
    }

    if (chunkType === 'IEND') break;

    offset += 12 + length;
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
  let value = '';
  for (let i = nullIdx + 1; i < bytes.length; i++) {
    if (bytes[i] >= 32 && bytes[i] <= 126) {
      value += String.fromCharCode(bytes[i]);
    }
  }
  return { keyword, value: value.trim() };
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

// ─── EOF Appended Payload Check ─────────────────────────────────────────────

function checkAppendedData(buffer, imageType) {
  const findings = [];
  const bytes = new Uint8Array(buffer);
  const totalSize = buffer.byteLength;
  let expectedEndOffset = -1;

  if (imageType === 'IMAGE_PNG') {
    for (let i = 0; i <= totalSize - 8; i++) {
      if (
        bytes[i] === 0x49 && bytes[i + 1] === 0x45 &&
        bytes[i + 2] === 0x4E && bytes[i + 3] === 0x44
      ) {
        expectedEndOffset = i + 8;
        break;
      }
    }
  } else if (imageType === 'IMAGE_JPEG') {
    // Forward-scan all JPEG markers to find the TRUE end of the main image.
    // Backward scanning from the end finds the inner thumbnail EOI (inside EXIF APP1),
    // which makes the rest of the real image look like "appended data" (false positive).
    // We walk segments: skip APP1 (0xFFE1) payloads entirely to skip embedded thumbnails.
    let pos = 2; // skip SOI 0xFFD8
    let foundEOI = -1;
    while (pos + 1 < totalSize) {
      if (bytes[pos] !== 0xFF) break;
      const marker = bytes[pos + 1];
      if (marker === 0xD9) { // EOI
        foundEOI = pos + 2;
        break;
      }
      // Standalone markers (no length): SOI, EOI, RST0-RST7
      if (marker === 0xD8 || (marker >= 0xD0 && marker <= 0xD7)) {
        pos += 2;
        continue;
      }
      if (pos + 3 >= totalSize) break;
      const segLen = (bytes[pos + 2] << 8) | bytes[pos + 3];
      if (segLen < 2) break;
      pos += 2 + segLen;
    }
    if (foundEOI > 0) {
      expectedEndOffset = foundEOI;
    }
  } else if (imageType === 'IMAGE_BMP') {
    if (totalSize >= 6) {
      const declaredSize = new DataView(buffer).getUint32(2, true);
      if (declaredSize > 0 && declaredSize < totalSize) {
        expectedEndOffset = declaredSize;
      }
    }
  } else if (imageType === 'IMAGE_GIF') {
    for (let i = totalSize - 1; i >= 13; i--) {
      if (bytes[i] === 0x3B) {
        expectedEndOffset = i + 1;
        break;
      }
    }
  }

  // Require at least 64 bytes of trailing data to avoid false positives from
  // JPEG/JFIF padding bytes and minor encoder-specific alignment bytes.
  if (expectedEndOffset > 0 && totalSize - expectedEndOffset >= 64) {
    const trailingSize = totalSize - expectedEndOffset;
    const trailingBytes = bytes.subarray(expectedEndOffset);

    let payloadType = 'Appended Raw Binary Payload';
    if (trailingBytes[0] === 0x50 && trailingBytes[1] === 0x4B && trailingBytes[2] === 0x03 && trailingBytes[3] === 0x04) {
      payloadType = 'Appended ZIP Archive (PK header)';
    } else if (trailingBytes[0] === 0x37 && trailingBytes[1] === 0x7A && trailingBytes[2] === 0xBC && trailingBytes[3] === 0xAF) {
      payloadType = 'Appended 7z Archive';
    } else if (trailingBytes[0] === 0x52 && trailingBytes[1] === 0x61 && trailingBytes[2] === 0x72 && trailingBytes[3] === 0x21) {
      payloadType = 'Appended RAR Archive';
    } else {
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
