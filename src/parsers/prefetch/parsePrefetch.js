import { getSignificance } from '../../utils/significanceLookup.js';
import { decompressMAM } from './decompressMAM.js';
import { parseFileInfo } from './parseFileInfo.js';
import {
  MAGIC_RAW,
  MIN_FILE_SIZE,
  inBounds,
  readUtf16leFixed,
  validateMagic,
  readUtf16leNullTerminated
} from './prefetchUtils.js';

export function parsePrefetch(buffer, fileName, fileHash, type) {
  const view = new DataView(buffer);
  const total = buffer.byteLength;
  const findings = [];
  const errors = [];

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

  let scca;
  if (detectedMagic === 'COMPRESSED') {
    try {
      const result = decompressMAM(buffer);
      scca = result.decompressed;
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
    scca = buffer;
  }

  const sccaView = new DataView(scca);
  const sccaTotal = scca.byteLength;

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

  let filenameStringsOffset = 0;
  let filenameStringsSize = 0;
  let fileInfoOffset = 84;
  if (inBounds(80, 4, sccaTotal)) {
    const parsedOffset = sccaView.getUint32(80, true);
    if (parsedOffset >= 84 && parsedOffset < sccaTotal) {
      fileInfoOffset = parsedOffset;
    }
  }

  if (sccaTotal < fileInfoOffset + 40) {
    errors.push({ field: 'FileInformationOffset', reason: `SCCA buffer too small for FileInformation block at offset ${fileInfoOffset}.` });
  } else {
    const parsed = parseFileInfo(version, fileInfoOffset, sccaView, sccaTotal, findings, errors);
    filenameStringsOffset = parsed.filenameStringsOffset;
    filenameStringsSize = parsed.filenameStringsSize;
  }

  if (filenameStringsOffset > 0 && filenameStringsSize > 0) {
    const fsBase = filenameStringsOffset;
    const fsEnd = fsBase + filenameStringsSize;

    if (!inBounds(fsBase, filenameStringsSize, sccaTotal)) {
      errors.push({
        field: 'ReferencedFiles',
        reason: `FilenameStrings block at offset ${fsBase} length ${filenameStringsSize} exceeds buffer (${sccaTotal} bytes).`,
      });
    } else {
      let pos = fsBase;
      let fileIndex = 0;

      while (pos < fsEnd) {
        const strStart = pos;
        const decoded = readUtf16leNullTerminated(sccaView, pos, fsEnd, sccaTotal);
        pos = decoded.nextPos;

        if (decoded.path.length > 0) {
          findings.push({
            timestamp: null,
            artifactType: 'PREFETCH',
            field: 'ReferencedFiles',
            value: decoded.path,
            offset: strStart,
            length: decoded.byteLength,
            significance: getSignificance('PREFETCH', 'ReferencedFiles'),
            confidence: 'HIGH',
          });
          fileIndex++;
        }
        if (pos >= fsEnd) break;
      }

      if (fileIndex === 0) {
        errors.push({ field: 'ReferencedFiles', reason: 'FilenameStrings block present but no valid paths decoded.' });
      }
    }
  }

  const status =
    errors.length === 0 && findings.length > 0 ? 'OK' :
      errors.length > 0 && findings.length > 0 ? 'PARTIAL' :
        errors.length > 0 && findings.length === 0 ? 'FAILED' :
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
