/**
 * parseLNK.js
 * -----------
 * LNK (Windows Shell Link / Shortcut) parser for the EvidenceFlow workbench.
 *
 * OWNER: [LNK parser owner — your name here]
 *
 * This file is the LNK parser's exclusive domain. Teammates do NOT modify this.
 * Likewise, this parser does NOT call parsePrefetch or parseRegistry.
 *
 * WHAT THIS FILE MUST DO (per Contract Section 7 — "LNK owner"):
 *   1. Re-validate the LNK signature (defensive check even after dispatcher routing)
 *   2. Parse the fixed 76-byte Shell Link Header
 *   3. Conditionally skip / parse LinkTargetIDList (gated by HasLinkTargetIDList flag)
 *   4. Conditionally parse LinkInfo block (gated by HasLinkInfo flag)
 *      → VolumeSerialNumber, DriveType, DriveLabel, LocalBasePath
 *   5. Conditionally parse StringData blocks in fixed order, each gated by its flag bit:
 *      NAME_STRING, RELATIVE_PATH, WORKING_DIR, COMMAND_LINE_ARGUMENTS, ICON_LOCATION
 *   6. Scan ExtraData chain for TrackerDataBlock (0xA0000003) → MachineID, MAC
 *   7. Return the unified contract shape (Section 4)
 *
 * CONTRACT RULES (Section 4 and 5):
 *   - Every field read must be bounds-checked before access
 *   - Failed field reads push to errors[] — they do NOT throw
 *   - offset + length are MANDATORY on every findings[] entry
 *   - Timestamps are EPOCH MILLISECONDS (use filetimeToEpochMs, not raw FILETIME)
 *   - No DOM / UI logic in this file — return data only
 *
 * REFERENCES:
 *   [MS-SHLLINK] Windows Shell Link Binary File Format specification
 *   https://docs.microsoft.com/en-us/openspecs/windows_protocols/ms-shllink
 */

import { filetimeToEpochMs } from '../../utils/filetimeToEpochMs.js';
import { getSignificance    } from '../../utils/significanceLookup.js';

// ---------------------------------------------------------------------------
// Constants — LNK magic and known offsets
// ---------------------------------------------------------------------------

/** First 4 bytes of every valid LNK file (little-endian CLSID header size = 76) */
const LNK_MAGIC = 0x4C000000;

/** Fixed size of the Shell Link Header in bytes [MS-SHLLINK 2.1] */
const HEADER_SIZE = 76;

// ---------------------------------------------------------------------------
// LinkFlags bitmask — offset 0x14 in the header [MS-SHLLINK 2.1]
// Each bit gates whether the corresponding optional section is present.
// ---------------------------------------------------------------------------
const LinkFlags = {
  HasLinkTargetIDList:  0x00000001, // IDList section follows header
  HasLinkInfo:          0x00000002, // LinkInfo section is present
  HasName:              0x00000004, // NAME_STRING in StringData
  HasRelativePath:      0x00000008, // RELATIVE_PATH in StringData
  HasWorkingDir:        0x00000010, // WORKING_DIR in StringData
  HasArguments:         0x00000020, // COMMAND_LINE_ARGUMENTS in StringData
  HasIconLocation:      0x00000040, // ICON_LOCATION in StringData
  IsUnicode:            0x00000080, // StringData entries are Unicode (UTF-16LE)
  ForceNoLinkInfo:      0x00000100,
  HasExpString:         0x00000200,
  RunInSeparateProcess: 0x00000400,
  Unused1:              0x00000800,
  HasDarwinID:          0x00001000,
  RunAsUser:            0x00002000,
  HasExpIcon:           0x00004000,
  NoPidlAlias:          0x00008000,
  Unused2:              0x00010000,
  RunWithShimLayer:     0x00020000,
  ForceNoLinkTrack:     0x00040000,
  EnableTargetMetadata: 0x00080000,
  DisableLinkPathTracking: 0x00100000,
  DisableKnownFolderTracking: 0x00200000,
  DisableKnownFolderAlias: 0x00400000,
  AllowLinkToLink:      0x00800000,
  UnaliasOnSave:        0x01000000,
  PreferEnvironmentPath: 0x02000000,
  KeepLocalIDListForUNCTarget: 0x04000000,
};

// DriveType values from [MS-SHLLINK 2.3.1]
const DriveTypes = {
  0: 'DRIVE_UNKNOWN',
  1: 'DRIVE_NO_ROOT_DIR',
  2: 'DRIVE_REMOVABLE',
  3: 'DRIVE_FIXED',
  4: 'DRIVE_REMOTE',
  5: 'DRIVE_CDROM',
  6: 'DRIVE_RAMDISK',
};

// ShowCommand values [MS-SHLLINK 2.1]
const ShowCommands = {
  1: 'SW_SHOWNORMAL',
  2: 'SW_SHOWMAXIMIZED',
  7: 'SW_SHOWMINNOACTIVE',
};

// ExtraData block signature for TrackerDataBlock
const TRACKER_DATA_BLOCK_SIG = 0xA0000003;

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Safe bounds check before any DataView read.
 * Returns true if the read is safe, false if it would go out of bounds.
 *
 * @param {number} offset
 * @param {number} fieldSize - bytes to read
 * @param {number} totalSize - buffer.byteLength
 * @returns {boolean}
 */
function inBounds(offset, fieldSize, totalSize) {
  return offset >= 0 && (offset + fieldSize) <= totalSize;
}

/**
 * Reads a UTF-16LE or ASCII string from the buffer.
 * LNK StringData blocks: 2-byte count-of-chars prefix, then the string.
 *
 * @param {DataView} view
 * @param {number}   offset   - Offset of the 2-byte length prefix
 * @param {boolean}  isUnicode
 * @param {number}   totalSize
 * @returns {{ value: string, bytesConsumed: number } | null}
 */
function readCountedString(view, offset, isUnicode, totalSize) {
  // Each StringData block starts with a 2-byte CountCharacters field
  if (!inBounds(offset, 2, totalSize)) return null;
  const charCount = view.getUint16(offset, true); // little-endian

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

/**
 * Reads a null-terminated ASCII byte string from the buffer.
 * Used for LinkInfo path fields (LocalBasePath, DriveLabel) and
 * ExtraData MachineID — all stored as C-style null-terminated ASCII.
 *
 * @param {DataView} view
 * @param {number}   offset    - Byte offset of the first character
 * @param {number}   totalSize - buffer.byteLength (for bounds guard)
 * @returns {{ value: string, length: number } | null}
 *   value  - the decoded string (without the null terminator)
 *   length - total bytes consumed INCLUDING the null terminator byte
 *   Returns null if offset is already out of bounds.
 */
function readNullTerminatedString(view, offset, totalSize) {
  if (!inBounds(offset, 1, totalSize)) return null;

  let str = '';
  let i   = offset;

  while (i < totalSize) {
    const byte = view.getUint8(i);
    if (byte === 0x00) {
      // Include the null terminator in the consumed length
      return { value: str, length: i - offset + 1 };
    }
    str += String.fromCharCode(byte);
    i++;
  }

  // Reached end of buffer without finding a null — return what we have
  // This is technically a malformed field but we don't throw
  return { value: str, length: i - offset };
}

// ---------------------------------------------------------------------------
// Main parser function (contract-named: parseLNK)
// ---------------------------------------------------------------------------

/**
 * Parse a Windows LNK (Shell Link) file.
 *
 * @param {ArrayBuffer} buffer   - Raw file bytes
 * @param {string}      fileName - Original filename (for the result shape)
 * @param {string}      fileHash - SHA-256 hex string (computed by dispatcher)
 * @returns {ParseResult}        - Unified contract shape (Section 4)
 */
export function parseLNK(buffer, fileName, fileHash) {
  const view     = new DataView(buffer);
  const total    = buffer.byteLength;
  const findings = [];
  const errors   = [];

  // -------------------------------------------------------------------------
  // STEP 1 — Re-validate LNK signature (defensive, dispatcher already checked)
  // -------------------------------------------------------------------------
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

  const magic = view.getUint32(0, false); // big-endian for magic comparison
  if (magic !== LNK_MAGIC) {
    return {
      status:       'FAILED',
      fileName,
      fileHash,
      artifactType: 'LNK',
      findings:     [],
      errors: [{ field: null, reason: `Invalid LNK magic: expected 0x4C000000, got 0x${magic.toString(16).toUpperCase().padStart(8, '0')}.` }],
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

  // -------------------------------------------------------------------------
  // STEP 2 — Parse the fixed 76-byte Shell Link Header [MS-SHLLINK 2.1]
  // -------------------------------------------------------------------------

  // --- LinkFlags (offset 0x14 / 20) — MUST be read first; gates ALL optional sections ---
  let linkFlags = 0;
  if (inBounds(20, 4, total)) {
    linkFlags = view.getUint32(20, true);
  } else {
    errors.push({ field: 'LinkFlags', reason: 'Offset 20 out of bounds — cannot read LinkFlags.' });
  }

  // --- FileAttributes (offset 0x18 / 24) ---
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

  // --- CreationTime (offset 0x1C / 28) — 8-byte FILETIME, little-endian low/high DWORDs ---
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

  // --- AccessTime (offset 0x24 / 36) — 8-byte FILETIME ---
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

  // --- WriteTime (offset 0x2C / 44) — 8-byte FILETIME ---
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

  // --- FileSize (offset 0x34 / 52) — size of the target file when the LNK was created ---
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

  // --- IconIndex (offset 0x38 / 56) — signed int32 ---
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

  // --- ShowCommand (offset 0x3C / 60) — window state on launch ---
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

  // Determine IsUnicode flag for StringData reading later
  const isUnicode = !!(linkFlags & LinkFlags.IsUnicode);

  // -------------------------------------------------------------------------
  // STEP 3 — LinkTargetIDList (optional, gated by HasLinkTargetIDList flag)
  // -------------------------------------------------------------------------
  // Position cursor after the header; advance past IDList if present.
  let cursor = HEADER_SIZE;

  if (linkFlags & LinkFlags.HasLinkTargetIDList) {
    // IDListSize is a WORD at cursor — number of bytes that follow (not including this WORD itself)
    if (inBounds(cursor, 2, total)) {
      const idListSize = view.getUint16(cursor, true);

      // Record the presence and location of the IDList — shell item parsing is out of scope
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

      cursor += 2 + idListSize; // advance past the WORD prefix and the IDList payload
    } else {
      errors.push({ field: 'LinkTargetIDList', reason: 'IDListSize WORD at offset ' + cursor + ' is out of bounds.' });
    }
  }

  // -------------------------------------------------------------------------
  // STEP 4 — LinkInfo block (optional, gated by HasLinkInfo flag)
  // -------------------------------------------------------------------------
  if (linkFlags & LinkFlags.HasLinkInfo) {
    const liBase = cursor; // store block start — all offsets inside are relative to this

    if (!inBounds(liBase, 28, total)) {
      // Can't even read the full LinkInfo header — skip and note the error
      errors.push({ field: 'LinkInfo', reason: `LinkInfo header at offset ${liBase} is out of bounds.` });
    } else {
      // --- LinkInfo header fields ---
      const linkInfoSize     = view.getUint32(liBase,      true); // total block size
      const linkInfoHeaderSz = view.getUint32(liBase + 4,  true); // header-only size (28 or 36)
      const linkInfoFlags    = view.getUint32(liBase + 8,  true); // bit 0 = VolumeIDAndLocalBasePath
      const volumeIDOffset   = view.getUint32(liBase + 12, true); // relative to liBase
      const localBaseOffset  = view.getUint32(liBase + 16, true); // relative to liBase

      // Bit 0 of LinkInfoFlags — VolumeIDAndLocalBasePath is valid
      const hasVolumeAndPath = !!(linkInfoFlags & 0x00000001);

      if (hasVolumeAndPath) {
        // --- VolumeID sub-block [MS-SHLLINK 2.3.1] ---
        // Located at (liBase + volumeIDOffset)
        const volBase = liBase + volumeIDOffset;

        if (inBounds(volBase, 16, total)) {
          const volIDSize          = view.getUint32(volBase,      true); // total VolumeID size
          const driveTypeRaw       = view.getUint32(volBase + 4,  true);
          const driveSerial        = view.getUint32(volBase + 8,  true);
          const volLabelOffset     = view.getUint32(volBase + 12, true); // relative to volBase

          // DriveType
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

          // VolumeSerialNumber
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

          // DriveLabel — null-terminated ASCII at (volBase + volLabelOffset)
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

        // --- LocalBasePath — null-terminated ASCII at (liBase + localBaseOffset) ---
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

      // Advance cursor past the entire LinkInfo block using the declared size
      cursor += linkInfoSize;
    }
  }

  // -------------------------------------------------------------------------
  // STEP 5 — StringData blocks (each gated by its own LinkFlags bit)
  // Order is FIXED per the spec: Name, RelativePath, WorkingDir, Arguments, IconLocation
  // -------------------------------------------------------------------------
  const stringDataOrder = [
    { flag: LinkFlags.HasName,         field: 'NameString'             },
    { flag: LinkFlags.HasRelativePath, field: 'RelativePath'           },
    { flag: LinkFlags.HasWorkingDir,   field: 'WorkingDirectory'       },
    { flag: LinkFlags.HasArguments,    field: 'CommandLineArguments'   },
    { flag: LinkFlags.HasIconLocation, field: 'IconLocation'           },
  ];

  for (const { flag, field } of stringDataOrder) {
    if (!(linkFlags & flag)) continue; // this StringData section is absent — skip

    // Each StringData block: WORD CountCharacters + char[] data (UTF-16LE or ASCII)
    const strResult = readCountedString(view, cursor, isUnicode, total);

    if (!strResult) {
      // Can't determine the block length — cursor integrity is lost, stop here
      errors.push({
        field,
        reason: `Failed to read StringData block '${field}' at offset ${cursor} — buffer too short or malformed.`,
      });
      break; // don't guess where the next block starts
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

    cursor += strResult.bytesConsumed; // advance to the next StringData block
  }

  // -------------------------------------------------------------------------
  // STEP 6 — ExtraData chain scan for TrackerDataBlock [MS-SHLLINK 2.5.10]
  // Signature: 0xA0000003
  // Contains: MachineID (NetBIOS hostname) and MAC address of origin machine
  // -------------------------------------------------------------------------

  // Walk every ExtraData block — each has a size+signature header (8 bytes minimum)
  // We only extract TrackerDataBlock but skip all others safely
  while (inBounds(cursor, 8, total)) {
    const blockSize = view.getUint32(cursor,     true);
    const blockSig  = view.getUint32(cursor + 4, true);

    // Sentinel block or malformed — stop immediately to prevent infinite loop
    if (blockSize < 8) break;

    if (blockSig === TRACKER_DATA_BLOCK_SIG) {
      // TrackerDataBlock layout [MS-SHLLINK 2.5.10]:
      //   [0]   DWORD BlockSize      (= 0x60 / 96 bytes)
      //   [4]   DWORD BlockSignature (= 0xA0000003)
      //   [8]   DWORD Length         (= 0x58 / 88)
      //   [12]  DWORD Version
      //   [16]  char  MachineID[16]  — null-terminated ASCII (NetBIOS hostname)
      //   [32]  GUID  Droid[0]       — 16 bytes
      //   [48]  GUID  Droid[1]       — 16 bytes (bytes 10–15 = MAC address of origin NIC)
      //   [64]  GUID  DroidBirth[0]  — 16 bytes
      //   [80]  GUID  DroidBirth[1]  — 16 bytes

      // --- MachineID at cursor+16, max 16 bytes ---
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
            length:       16, // fixed field size regardless of string length
            significance: getSignificance('LNK', 'MachineID'),
            confidence:   'HIGH',
          });
        }
      } else {
        errors.push({ field: 'MachineID', reason: `TrackerDataBlock MachineID at offset ${machineIDOffset} out of bounds.` });
      }

      // --- MAC address from Droid[1] bytes 10–15 ---
      // Droid[1] starts at cursor+48; MAC occupies bytes 10–15 of that GUID
      const macOffset = cursor + 58; // cursor + 48 (Droid[1]) + 10 (MAC within GUID)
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

    // Advance past this block — whether we handled it or not
    cursor += blockSize;
  }


  // -------------------------------------------------------------------------
  // STEP 7 — Determine final status and return
  // -------------------------------------------------------------------------
  const status = errors.length === 0 && findings.length > 0
    ? 'OK'
    : errors.length > 0 && findings.length > 0
      ? 'PARTIAL'
      : errors.length > 0 && findings.length === 0
        ? 'FAILED'
        : 'PARTIAL'; // skeleton — no fields implemented yet

  return {
    status:       'PARTIAL', // override to PARTIAL until implementation is complete
    fileName,
    fileHash,
    artifactType: 'LNK',
    findings,
    errors: [
      ...errors,
      {
        field:  null,
        reason: '[STUB] LNK parser skeleton in place — field parsing not yet implemented. ' +
                'See parseLNK.js TODO blocks to implement each section.',
      },
    ],
  };
}
