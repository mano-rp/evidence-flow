/**
 * parseRegistry.js — Windows REGF Registry Hive Parser
 *
 * Pure JavaScript binary parser for Windows Registry Hive files (NTUSER.DAT, SYSTEM,
 * SOFTWARE, SAM, SECURITY, DEFAULT). Zero external dependencies.
 *
 * Binary REGF Specification:
 *   - Header Block (offset 0..4096): magic "regf" (0x72656766), sequence numbers, FILETIME, root cell offset
 *   - Hive Bins (offset 4096..): "hbin" (0x6862696E), bin size, cell allocations
 *   - Cells:
 *     - "nk" (0x6B6E): Named Key cell (flags, last write FILETIME, subkeys list, values list, name)
 *     - "vk" (0x6B76): Value Key cell (name, type, data size, data offset or inline data)
 *     - "lf" (0x666C) / "lh" (0x686C) / "ri" (0x6972): Subkey list index cells
 *
 * Returns unified ParseResult shape (Section 4 of team contract).
 */

import { filetimeToEpochMs } from '../../utils/filetimeToEpochMs.js';
import { getSignificance } from '../../utils/significanceLookup.js';

const REGF_MAGIC = 0x72656766; // "regf"
const HBIN_MAGIC = 0x6862696E; // "hbin"
const NK_MAGIC   = 0x6B6E;     // "nk"
const VK_MAGIC   = 0x6B76;     // "vk"
const LF_MAGIC   = 0x666C;     // "lf"
const LH_MAGIC   = 0x686C;     // "lh"
const RI_MAGIC   = 0x6972;     // "ri"

const REG_TYPES = {
  0:  'REG_NONE',
  1:  'REG_SZ',
  2:  'REG_EXPAND_SZ',
  3:  'REG_BINARY',
  4:  'REG_DWORD',
  5:  'REG_DWORD_BIG_ENDIAN',
  6:  'REG_LINK',
  7:  'REG_MULTI_SZ',
  8:  'REG_RESOURCE_LIST',
  9:  'REG_FULL_RESOURCE_DESCRIPTOR',
  10: 'REG_RESOURCE_REQUIREMENTS_LIST',
  11: 'REG_QWORD',
};

function inBounds(offset, size, totalSize) {
  return offset >= 0 && (offset + size) <= totalSize;
}

function readASCIIString(buffer, offset, length) {
  if (!inBounds(offset, length, buffer.byteLength)) return '';
  const view = new DataView(buffer);
  let str = '';
  for (let i = 0; i < length; i++) {
    const b = view.getUint8(offset + i);
    if (b === 0) break;
    str += String.fromCharCode(b);
  }
  return str;
}

function readUTF16LEString(buffer, offset, lengthInBytes) {
  if (!inBounds(offset, lengthInBytes, buffer.byteLength)) return '';
  const view = new DataView(buffer);
  let str = '';
  const charCount = Math.floor(lengthInBytes / 2);
  for (let i = 0; i < charCount; i++) {
    const code = view.getUint16(offset + i * 2, true);
    if (code === 0) break;
    str += String.fromCharCode(code);
  }
  return str;
}

function filetimeToISO(filetimeBigInt) {
  if (!filetimeBigInt || filetimeBigInt === 0n) return null;
  const low = Number(filetimeBigInt & 0xFFFFFFFFn);
  const high = Number((filetimeBigInt >> 32n) & 0xFFFFFFFFn);
  const epochMs = filetimeToEpochMs(low, high);
  if (!epochMs || epochMs <= 0 || isNaN(epochMs)) return null;
  try {
    return new Date(epochMs).toISOString();
  } catch {
    return null;
  }
}

/**
 * Read value data from a vk cell data payload.
 */
function readVKData(view, buffer, dataOffsetField, dataSizeField, dataType, totalSize) {
  const isInline = (dataSizeField & 0x80000000) !== 0;
  const rawSize = dataSizeField & 0x7FFFFFFF;

  if (isInline) {
    // Data is stored directly inside the 4-byte dataOffsetField
    if (dataType === 4) { // REG_DWORD
      return dataOffsetField;
    }
    if (dataType === 1 || dataType === 2) { // REG_SZ / REG_EXPAND_SZ
      let str = '';
      for (let i = 0; i < Math.min(rawSize, 4); i++) {
        const b = (dataOffsetField >> (i * 8)) & 0xFF;
        if (b === 0) break;
        str += String.fromCharCode(b);
      }
      return str;
    }
    return `0x${dataOffsetField.toString(16).toUpperCase()}`;
  }

  // External data cell at (4096 + dataOffsetField)
  const cellAbs = 4096 + dataOffsetField;
  if (!inBounds(cellAbs, 4, totalSize)) return '[Out of bounds]';

  // First 4 bytes of data cell is cell size (negative = allocated)
  const actualDataOffset = cellAbs + 4;
  const actualSize = Math.min(rawSize, totalSize - actualDataOffset);

  if (!inBounds(actualDataOffset, actualSize, totalSize)) return '[Data out of bounds]';

  switch (dataType) {
    case 1: // REG_SZ
    case 2: // REG_EXPAND_SZ
    case 6: // REG_LINK
      return readUTF16LEString(buffer, actualDataOffset, actualSize);

    case 4: // REG_DWORD
      if (actualSize >= 4) {
        return view.getUint32(actualDataOffset, true);
      }
      return 0;

    case 5: // REG_DWORD_BIG_ENDIAN
      if (actualSize >= 4) {
        return view.getUint32(actualDataOffset, false);
      }
      return 0;

    case 11: // REG_QWORD
      if (actualSize >= 8) {
        return view.getBigUint64(actualDataOffset, true).toString();
      }
      return '0';

    case 7: { // REG_MULTI_SZ
      const fullStr = readUTF16LEString(buffer, actualDataOffset, actualSize);
      return fullStr.split('\0').filter(Boolean).join('; ');
    }

    case 3: // REG_BINARY
    default: {
      const displayBytes = Math.min(actualSize, 16);
      const hex = [];
      for (let i = 0; i < displayBytes; i++) {
        hex.push(view.getUint8(actualDataOffset + i).toString(16).padStart(2, '0'));
      }
      return `${hex.join(' ')}${actualSize > 16 ? ` ... (${actualSize} bytes)` : ''}`;
    }
  }
}

/**
 * Main parser entry point for REGF Windows Registry Hives.
 *
 * @param {ArrayBuffer} buffer - raw file buffer
 * @param {string} fileName - original file name
 * @param {string} fileHash - SHA-256 hash string
 * @returns {Object} ParseResult shape
 */
export function parseRegistry(buffer, fileName, fileHash) {
  const view = new DataView(buffer);
  const totalSize = buffer.byteLength;
  const findings = [];
  const errors = [];

  // 1. Validate REGF Magic Signature
  if (!inBounds(0, 4096, totalSize)) {
    return {
      status: 'CORRUPT',
      fileName,
      fileHash,
      artifactType: 'REGISTRY',
      findings: [],
      errors: [{ field: 'Header', reason: 'File buffer too short for REGF header (< 4096 bytes)' }],
    };
  }

  const magic = view.getUint32(0, false);
  if (magic !== REGF_MAGIC) {
    return {
      status: 'CORRUPT',
      fileName,
      fileHash,
      artifactType: 'REGISTRY',
      findings: [],
      errors: [{ field: 'MagicHeader', reason: `Invalid REGF magic 0x${magic.toString(16)}, expected 0x72656766` }],
    };
  }

  // 2. Extract Header Metadata
  const primarySeq = view.getUint32(4, true);
  const secondarySeq = view.getUint32(8, true);
  const headerTimeBig = view.getBigUint64(12, true);
  const headerTimeISO = filetimeToISO(headerTimeBig);
  const rootCellOffset = view.getUint32(36, true);
  const hiveNameRaw = readUTF16LEString(buffer, 48, 64);
  const hiveName = hiveNameRaw.replace(/[^\x20-\x7E]/g, '').trim() || fileName;

  findings.push({
    timestamp: headerTimeISO,
    artifactType: 'REGISTRY',
    field: 'HiveName',
    value: hiveName,
    offset: 48,
    length: 64,
    significance: getSignificance('REGISTRY', 'HiveName'),
    confidence: 'HIGH',
  });

  findings.push({
    timestamp: headerTimeISO,
    artifactType: 'REGISTRY',
    field: 'SequenceNumbers',
    value: `Primary=${primarySeq}, Secondary=${secondarySeq}`,
    offset: 4,
    length: 8,
    significance: getSignificance('REGISTRY', 'HiveName'),
    confidence: 'HIGH',
  });

  // 3. Helper to resolve cell offset relative to 4096 HBIN base
  const visitedCells = new Set();

  function getSubkeyOffsets(listOffset) {
    if (listOffset === 0xFFFFFFFF || listOffset === 0) return [];
    const absList = 4096 + listOffset;
    if (!inBounds(absList, 8, totalSize)) return [];

    const listMagic = view.getUint16(absList + 4, true);
    const count = view.getUint16(absList + 6, true);
    const offsets = [];

    if (listMagic === LF_MAGIC || listMagic === LH_MAGIC) {
      // "lf" / "lh" list: entries are 8 bytes each (4-byte offset + 4-byte hash/checksum)
      let entryPos = absList + 8;
      for (let i = 0; i < count; i++) {
        if (!inBounds(entryPos, 8, totalSize)) break;
        const subkeyOff = view.getUint32(entryPos, true);
        offsets.push(subkeyOff);
        entryPos += 8;
      }
    } else if (listMagic === RI_MAGIC) {
      // "ri" list: index root pointing to child lf/lh lists
      let entryPos = absList + 8;
      for (let i = 0; i < count; i++) {
        if (!inBounds(entryPos, 4, totalSize)) break;
        const childListOff = view.getUint32(entryPos, true);
        offsets.push(...getSubkeyOffsets(childListOff));
        entryPos += 4;
      }
    }

    return offsets;
  }

  // 4. Recursive Key Cell (`nk`) Walker
  let totalKeysParsed = 0;
  let totalValuesParsed = 0;
  const maxKeysLimit = 4000; // safety ceiling

  function parseNKCell(cellRelOffset, parentPath = '') {
    if (cellRelOffset === 0xFFFFFFFF || cellRelOffset === 0) return;
    if (visitedCells.has(cellRelOffset)) return; // loop prevention
    if (totalKeysParsed >= maxKeysLimit) return;

    visitedCells.add(cellRelOffset);
    totalKeysParsed++;

    const nkAbs = 4096 + cellRelOffset;
    if (!inBounds(nkAbs, 76, totalSize)) return;

    const magic = view.getUint16(nkAbs + 4, true);
    if (magic !== NK_MAGIC) return;

    const flags = view.getUint16(nkAbs + 6, true);
    const lastWriteBig = view.getBigUint64(nkAbs + 8, true);
    const lastWriteISO = filetimeToISO(lastWriteBig);

    const subkeyCount = view.getUint32(nkAbs + 24, true);
    const subkeyListOff = view.getUint32(nkAbs + 32, true);
    const valueCount = view.getUint32(nkAbs + 40, true);
    const valueListOff = view.getUint32(nkAbs + 44, true);
    const nameLength = view.getUint16(nkAbs + 76, true);

    const isASCIIName = (flags & 0x0020) !== 0;
    const nameOffset = nkAbs + 80;
    if (!inBounds(nameOffset, nameLength, totalSize)) return;

    const keyNameStr = isASCIIName
      ? readASCIIString(buffer, nameOffset, nameLength)
      : readUTF16LEString(buffer, nameOffset, nameLength);

    const currentPath = parentPath ? `${parentPath}\\${keyNameStr}` : keyNameStr;

    // Check if key is of forensic significance (System info, Run/Persistence, USB, UserAssist)
    const pathUpper = currentPath.toUpperCase();
    const isTargetedKey =
      pathUpper.includes('RUN') ||
      pathUpper.includes('COMPUTERNAME') ||
      pathUpper.includes('CURRENTVERSION') ||
      pathUpper.includes('USBSTOR') ||
      pathUpper.includes('USERASSIST') ||
      pathUpper.includes('SERVICES') ||
      pathUpper.includes('TYPEDPATHS') ||
      pathUpper.includes('RECENTDOCS');

    if (isTargetedKey && lastWriteISO) {
      findings.push({
        timestamp: lastWriteISO,
        artifactType: 'REGISTRY',
        field: 'KeyLastWriteTime',
        value: `${currentPath} [Modified: ${lastWriteISO}]`,
        offset: nkAbs + 8,
        length: 8,
        significance: getSignificance('REGISTRY', 'KeyLastWriteTime'),
        confidence: 'HIGH',
      });
    }

    // Process Values (`vk` cells)
    if (valueCount > 0 && valueListOff !== 0xFFFFFFFF && valueListOff !== 0) {
      const vkListAbs = 4096 + valueListOff;
      const expectedListBytes = valueCount * 4;

      if (inBounds(vkListAbs, expectedListBytes, totalSize)) {
        for (let v = 0; v < valueCount; v++) {
          const vkRelOff = view.getUint32(vkListAbs + 4 + v * 4, true);
          const vkAbs = 4096 + vkRelOff;

          if (!inBounds(vkAbs, 20, totalSize)) continue;
          if (view.getUint16(vkAbs + 4, true) !== VK_MAGIC) continue;

          totalValuesParsed++;
          const valNameLen = view.getUint16(vkAbs + 6, true);
          const valDataSize = view.getUint32(vkAbs + 8, true);
          const valDataOff = view.getUint32(vkAbs + 12, true);
          const valDataType = view.getUint32(vkAbs + 16, true);
          const valFlags = view.getUint16(vkAbs + 20, true);

          const isValASCII = (valFlags & 0x0001) !== 0;
          const valNamePos = vkAbs + 24;
          let valName = '(Default)';

          if (valNameLen > 0 && inBounds(valNamePos, valNameLen, totalSize)) {
            valName = isValASCII
              ? readASCIIString(buffer, valNamePos, valNameLen)
              : readUTF16LEString(buffer, valNamePos, valNameLen);
          }

          const valData = readVKData(view, buffer, valDataOff, valDataSize, valDataType, totalSize);
          const typeLabel = REG_TYPES[valDataType] || `TYPE_${valDataType}`;

          if (isTargetedKey || totalValuesParsed <= 50) {
            findings.push({
              timestamp: lastWriteISO,
              artifactType: 'REGISTRY',
              field: 'ValueData',
              value: `${currentPath}\\${valName} (${typeLabel}) = ${valData}`,
              offset: vkAbs,
              length: 24 + valNameLen,
              significance: getSignificance('REGISTRY', 'ValueData'),
              confidence: isTargetedKey ? 'HIGH' : 'MEDIUM',
            });
          }
        }
      }
    }

    // Traverse Subkeys
    if (subkeyCount > 0 && subkeyListOff !== 0xFFFFFFFF && subkeyListOff !== 0) {
      const childOffsets = getSubkeyOffsets(subkeyListOff);
      for (const childOff of childOffsets) {
        parseNKCell(childOff, currentPath);
      }
    }
  }

  // Start walking from Root Cell
  try {
    parseNKCell(rootCellOffset, '');
  } catch (walkErr) {
    errors.push({ field: 'KeyWalker', reason: `Error walking registry tree: ${walkErr.message}` });
  }

  // Summary finding
  findings.unshift({
    timestamp: headerTimeISO,
    artifactType: 'REGISTRY',
    field: 'RegistrySummary',
    value: `Parsed ${totalKeysParsed} registry keys and ${totalValuesParsed} values from hive "${hiveName}"`,
    offset: 0,
    length: 4096,
    significance: getSignificance('REGISTRY', 'HiveName'),
    confidence: 'HIGH',
  });

  return {
    status: errors.length > 0 ? 'PARTIAL' : 'OK',
    fileName,
    fileHash,
    artifactType: 'REGISTRY',
    findings,
    errors,
  };
}
