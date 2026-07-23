import { filetimeToEpochMs } from '../../utils/filetimeToEpochMs.js';
import { getSignificance    } from '../../utils/significanceLookup.js';

const LNK_MAGIC = 0x4C000000;
const HEADER_SIZE = 76;

const LinkFlags = {
  HasLinkTargetIDList:  0x00000001,
  HasLinkInfo:          0x00000002,
  HasName:              0x00000004,
  HasRelativePath:      0x00000008,
  HasWorkingDir:        0x00000010,
  HasArguments:         0x00000020,
  HasIconLocation:      0x00000040,
  IsUnicode:            0x00000080,
};

const DriveTypes = {
  0: 'DRIVE_UNKNOWN',
  1: 'DRIVE_NO_ROOT_DIR',
  2: 'DRIVE_REMOVABLE',
  3: 'DRIVE_FIXED',
  4: 'DRIVE_REMOTE',
  5: 'DRIVE_CDROM',
  6: 'DRIVE_RAMDISK',
};

const ShowCommands = {
  1: 'SW_SHOWNORMAL',
  2: 'SW_SHOWMAXIMIZED',
  7: 'SW_SHOWMINNOACTIVE',
};

const TRACKER_DATA_BLOCK_SIG = 0xA0000003;

function inBounds(offset, fieldSize, totalSize) {
  return offset >= 0 && (offset + fieldSize) <= totalSize;
}

function readCountedString(view, offset, isUnicode, totalSize) {
  if (!inBounds(offset, 2, totalSize)) return null;
  const charCount = view.getUint16(offset, true);
  const bytesPerChar = isUnicode ? 2 : 1;
  const dataOffset   = offset + 2;
  const dataLength   = charCount * bytesPerChar;

  if (!inBounds(dataOffset, dataLength, totalSize)) return null;

  let value = '';
  if (isUnicode) {
    for (let i = 0; i < charCount; i++) {
      value += String.fromCharCode(view.getUint16(dataOffset + i * 2, true));
    }
  } else {
    for (let i = 0; i < charCount; i++) {
      value += String.fromCharCode(view.getUint8(dataOffset + i));
    }
  }
  return { value, bytesConsumed: 2 + dataLength };
}

function readNullTerminatedString(view, offset, totalSize) {
  if (!inBounds(offset, 1, totalSize)) return null;
  let str = '';
  let i   = offset;
  while (i < totalSize) {
    const byte = view.getUint8(i);
    if (byte === 0x00) {
      return { value: str, length: i - offset + 1 };
    }
    str += String.fromCharCode(byte);
    i++;
  }
  return { value: str, length: i - offset };
}

export function parseLNK(buffer, fileName, fileHash) {
  const view     = new DataView(buffer);
  const total    = buffer.byteLength;
  const findings = [];
  const errors   = [];

  if (!inBounds(0, 4, total)) {
    return {
      status:       'FAILED',
      fileName,
      fileHash,
      artifactType: 'LNK',
      findings:     [],
      errors: [{ field: null, reason: 'File too small to contain a valid LNK header (< 4 bytes).' }],
    };
  }

  const magicBE = view.getUint32(0, false);
  const magicLE = view.getUint32(0, true);
  if (magicBE !== LNK_MAGIC && magicLE !== HEADER_SIZE && magicLE !== 0x0000004C) {
    return {
      status:       'FAILED',
      fileName,
      fileHash,
      artifactType: 'LNK',
      findings:     [],
      errors: [{ field: null, reason: `Invalid LNK magic: expected 0x4C000000 (HeaderSize 76), got 0x${magicBE.toString(16).toUpperCase().padStart(8, '0')}.` }],
    };
  }

  if (total < HEADER_SIZE) {
    return {
      status:       'FAILED',
      fileName,
      fileHash,
      artifactType: 'LNK',
      findings:     [],
      errors: [{ field: null, reason: `File is ${total} bytes — too small to contain the full 76-byte LNK header.` }],
    };
  }

  let linkFlags = 0;
  if (inBounds(20, 4, total)) {
    linkFlags = view.getUint32(20, true);
  } else {
    errors.push({ field: 'LinkFlags', reason: 'Offset 20 out of bounds — cannot read LinkFlags.' });
  }

  if (inBounds(24, 4, total)) {
    const fileAttr = view.getUint32(24, true);
    findings.push({
      timestamp:    null,
      artifactType: 'LNK',
      field:        'FileAttributes',
      value:        '0x' + fileAttr.toString(16).toUpperCase().padStart(8, '0'),
      offset:       24,
      length:       4,
      significance: getSignificance('LNK', 'FileAttributes'),
      confidence:   'HIGH',
    });
  } else {
    errors.push({ field: 'FileAttributes', reason: 'Offset 24 out of bounds.' });
  }

  if (inBounds(28, 8, total)) {
    const ctLow  = view.getUint32(28, true);
    const ctHigh = view.getUint32(32, true);
    const ctMs   = filetimeToEpochMs(ctLow, ctHigh);
    findings.push({
      timestamp:    ctMs,
      artifactType: 'LNK',
      field:        'CreationTime',
      value:        ctMs ? new Date(ctMs).toISOString() : 'null/unset',
      offset:       28,
      length:       8,
      significance: getSignificance('LNK', 'CreationTime'),
      confidence:   'HIGH',
    });
  } else {
    errors.push({ field: 'CreationTime', reason: 'Offset 28 out of bounds.' });
  }

  if (inBounds(36, 8, total)) {
    const atLow  = view.getUint32(36, true);
    const atHigh = view.getUint32(40, true);
    const atMs   = filetimeToEpochMs(atLow, atHigh);
    findings.push({
      timestamp:    atMs,
      artifactType: 'LNK',
      field:        'AccessTime',
      value:        atMs ? new Date(atMs).toISOString() : 'null/unset',
      offset:       36,
      length:       8,
      significance: getSignificance('LNK', 'AccessTime'),
      confidence:   'HIGH',
    });
  } else {
    errors.push({ field: 'AccessTime', reason: 'Offset 36 out of bounds.' });
  }

  if (inBounds(44, 8, total)) {
    const wtLow  = view.getUint32(44, true);
    const wtHigh = view.getUint32(48, true);
    const wtMs   = filetimeToEpochMs(wtLow, wtHigh);
    findings.push({
      timestamp:    wtMs,
      artifactType: 'LNK',
      field:        'WriteTime',
      value:        wtMs ? new Date(wtMs).toISOString() : 'null/unset',
      offset:       44,
      length:       8,
      significance: getSignificance('LNK', 'WriteTime'),
      confidence:   'HIGH',
    });
  } else {
    errors.push({ field: 'WriteTime', reason: 'Offset 44 out of bounds.' });
  }

  if (inBounds(52, 4, total)) {
    const fileSize = view.getUint32(52, true);
    findings.push({
      timestamp:    null,
      artifactType: 'LNK',
      field:        'FileSize',
      value:        `${fileSize} bytes`,
      offset:       52,
      length:       4,
      significance: getSignificance('LNK', 'FileSize'),
      confidence:   'HIGH',
    });
  } else {
    errors.push({ field: 'FileSize', reason: 'Offset 52 out of bounds.' });
  }

  if (inBounds(56, 4, total)) {
    const iconIdx = view.getInt32(56, true);
    findings.push({
      timestamp:    null,
      artifactType: 'LNK',
      field:        'IconIndex',
      value:        String(iconIdx),
      offset:       56,
      length:       4,
      significance: getSignificance('LNK', 'IconIndex'),
      confidence:   'HIGH',
    });
  } else {
    errors.push({ field: 'IconIndex', reason: 'Offset 56 out of bounds.' });
  }

  if (inBounds(60, 4, total)) {
    const showCmd = view.getUint32(60, true);
    findings.push({
      timestamp:    null,
      artifactType: 'LNK',
      field:        'ShowCommand',
      value:        ShowCommands[showCmd] || `Unknown (0x${showCmd.toString(16).toUpperCase()})`,
      offset:       60,
      length:       4,
      significance: getSignificance('LNK', 'ShowCommand'),
      confidence:   'HIGH',
    });
  } else {
    errors.push({ field: 'ShowCommand', reason: 'Offset 60 out of bounds.' });
  }

  const isUnicode = !!(linkFlags & LinkFlags.IsUnicode);
  let cursor = HEADER_SIZE;

  if (linkFlags & LinkFlags.HasLinkTargetIDList) {
    if (inBounds(cursor, 2, total)) {
      const idListSize = view.getUint16(cursor, true);
      findings.push({
        timestamp:    null,
        artifactType: 'LNK',
        field:        'LinkTargetIDList',
        value:        `IDList present — ${idListSize} bytes of shell namespace path data`,
        offset:       cursor,
        length:       2 + idListSize,
        significance: getSignificance('LNK', 'LinkTargetIDList'),
        confidence:   'HIGH',
      });
      cursor += 2 + idListSize;
    } else {
      errors.push({ field: 'LinkTargetIDList', reason: 'IDListSize WORD at offset ' + cursor + ' is out of bounds.' });
    }
  }

  if (linkFlags & LinkFlags.HasLinkInfo) {
    const liBase = cursor;
    if (!inBounds(liBase, 28, total)) {
      errors.push({ field: 'LinkInfo', reason: `LinkInfo header at offset ${liBase} is out of bounds.` });
    } else {
      const linkInfoSize     = view.getUint32(liBase,      true);
      const linkInfoFlags    = view.getUint32(liBase + 8,  true);
      const volumeIDOffset   = view.getUint32(liBase + 12, true);
      const localBaseOffset  = view.getUint32(liBase + 16, true);

      const hasVolumeAndPath = !!(linkInfoFlags & 0x00000001);

      if (hasVolumeAndPath) {
        const volBase = liBase + volumeIDOffset;
        if (inBounds(volBase, 16, total)) {
          const driveTypeRaw       = view.getUint32(volBase + 4,  true);
          const driveSerial        = view.getUint32(volBase + 8,  true);
          const volLabelOffset     = view.getUint32(volBase + 12, true);

          findings.push({
            timestamp:    null,
            artifactType: 'LNK',
            field:        'DriveType',
            value:        DriveTypes[driveTypeRaw] || `Unknown (${driveTypeRaw})`,
            offset:       volBase + 4,
            length:       4,
            significance: getSignificance('LNK', 'DriveType'),
            confidence:   'HIGH',
          });

          findings.push({
            timestamp:    null,
            artifactType: 'LNK',
            field:        'VolumeSerialNumber',
            value:        '0x' + driveSerial.toString(16).toUpperCase().padStart(8, '0'),
            offset:       volBase + 8,
            length:       4,
            significance: getSignificance('LNK', 'VolumeSerialNumber'),
            confidence:   'HIGH',
          });

          const labelAbsOffset = volBase + volLabelOffset;
          const labelResult    = readNullTerminatedString(view, labelAbsOffset, total);
          if (labelResult) {
            findings.push({
              timestamp:    null,
              artifactType: 'LNK',
              field:        'DriveLabel',
              value:        labelResult.value || '(empty)',
              offset:       labelAbsOffset,
              length:       labelResult.length,
              significance: getSignificance('LNK', 'DriveLabel'),
              confidence:   'HIGH',
            });
          } else {
            errors.push({ field: 'DriveLabel', reason: `VolumeLabel offset ${labelAbsOffset} out of bounds.` });
          }
        } else {
          errors.push({ field: 'VolumeID', reason: `VolumeID sub-block at offset ${volBase} out of bounds.` });
        }

        const pathAbsOffset = liBase + localBaseOffset;
        const pathResult    = readNullTerminatedString(view, pathAbsOffset, total);
        if (pathResult) {
          findings.push({
            timestamp:    null,
            artifactType: 'LNK',
            field:        'LocalBasePath',
            value:        pathResult.value || '(empty)',
            offset:       pathAbsOffset,
            length:       pathResult.length,
            significance: getSignificance('LNK', 'LocalBasePath'),
            confidence:   'HIGH',
          });
        } else {
          errors.push({ field: 'LocalBasePath', reason: `LocalBasePath offset ${pathAbsOffset} out of bounds.` });
        }
      }
      cursor += linkInfoSize;
    }
  }

  const stringDataOrder = [
    { flag: LinkFlags.HasName,         field: 'NameString'             },
    { flag: LinkFlags.HasRelativePath, field: 'RelativePath'           },
    { flag: LinkFlags.HasWorkingDir,   field: 'WorkingDirectory'       },
    { flag: LinkFlags.HasArguments,    field: 'CommandLineArguments'   },
    { flag: LinkFlags.HasIconLocation, field: 'IconLocation'           },
  ];

  for (const { flag, field } of stringDataOrder) {
    if (!(linkFlags & flag)) continue;

    const strResult = readCountedString(view, cursor, isUnicode, total);
    if (!strResult) {
      errors.push({
        field,
        reason: `Failed to read StringData block '${field}' at offset ${cursor} — buffer too short or malformed.`,
      });
      break;
    }

    findings.push({
      timestamp:    null,
      artifactType: 'LNK',
      field,
      value:        strResult.value,
      offset:       cursor,
      length:       strResult.bytesConsumed,
      significance: getSignificance('LNK', field),
      confidence:   'HIGH',
    });
    cursor += strResult.bytesConsumed;
  }

  while (inBounds(cursor, 8, total)) {
    const blockSize = view.getUint32(cursor,     true);
    const blockSig  = view.getUint32(cursor + 4, true);

    if (blockSize < 8) break;

    if (blockSig === TRACKER_DATA_BLOCK_SIG) {
      const machineIDOffset = cursor + 16;
      if (inBounds(machineIDOffset, 16, total)) {
        const machineIDResult = readNullTerminatedString(view, machineIDOffset, Math.min(total, machineIDOffset + 16));
        if (machineIDResult && machineIDResult.value.length > 0) {
          findings.push({
            timestamp:    null,
            artifactType: 'LNK',
            field:        'MachineID',
            value:        machineIDResult.value,
            offset:       machineIDOffset,
            length:       16,
            significance: getSignificance('LNK', 'MachineID'),
            confidence:   'HIGH',
          });
        }
      } else {
        errors.push({ field: 'MachineID', reason: `TrackerDataBlock MachineID at offset ${machineIDOffset} out of bounds.` });
      }

      const macOffset = cursor + 58;
      if (inBounds(macOffset, 6, total)) {
        const macBytes = [];
        for (let b = 0; b < 6; b++) {
          macBytes.push(view.getUint8(macOffset + b).toString(16).padStart(2, '0').toUpperCase());
        }
        findings.push({
          timestamp:    null,
          artifactType: 'LNK',
          field:        'MACAddress',
          value:        macBytes.join(':'),
          offset:       macOffset,
          length:       6,
          significance: getSignificance('LNK', 'MACAddress'),
          confidence:   'HIGH',
        });
      } else {
        errors.push({ field: 'MACAddress', reason: `TrackerDataBlock MAC at offset ${macOffset} out of bounds.` });
      }
    }
    cursor += blockSize;
  }

  const status =
    errors.length === 0 && findings.length > 0 ? 'OK'      :
    errors.length > 0  && findings.length > 0  ? 'PARTIAL' :
    errors.length > 0  && findings.length === 0 ? 'FAILED'  :
    'PARTIAL';

  return {
    status,
    fileName,
    fileHash,
    artifactType: 'LNK',
    findings,
    errors,
  };
}
