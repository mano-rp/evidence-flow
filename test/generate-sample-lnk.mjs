/**
 * generate-sample-lnk.mjs
 * -----------------------
 * Generates a minimal but spec-compliant LNK binary for testing.
 *
 * Produces: test/sample_test.lnk
 *
 * What this sample LNK contains:
 *   - Valid 76-byte Shell Link Header (magic, CLSID, LinkFlags, FileAttributes, timestamps, etc.)
 *   - LinkTargetIDList (minimal — just the 2-byte size + empty list)
 *   - LinkInfo block with VolumeID and LocalBasePath
 *   - StringData: RelativePath, WorkingDirectory, CommandLineArguments
 *   - ExtraData TrackerDataBlock with a fake MachineID and MAC address
 *
 * Reference: [MS-SHLLINK] Windows Shell Link Binary File Format
 */

import { writeFileSync } from 'fs';

// ---------------------------------------------------------------------------
// Helper to write little-endian values into a Uint8Array
// ---------------------------------------------------------------------------
function writeUint16LE(arr, offset, val) {
  arr[offset]   = val & 0xFF;
  arr[offset+1] = (val >> 8) & 0xFF;
}
function writeUint32LE(arr, offset, val) {
  arr[offset]   = val & 0xFF;
  arr[offset+1] = (val >> 8) & 0xFF;
  arr[offset+2] = (val >> 16) & 0xFF;
  arr[offset+3] = (val >> 24) & 0xFF;
}
function writeFiletime(arr, offset, epochMs) {
  // Convert epoch ms → Windows FILETIME (100ns intervals since 1601)
  const epochDiff = 116444736000000000n;
  const ft = BigInt(epochMs) * 10000n + epochDiff;
  const low  = Number(ft & 0xFFFFFFFFn);
  const high = Number((ft >> 32n) & 0xFFFFFFFFn);
  writeUint32LE(arr, offset,   low);
  writeUint32LE(arr, offset+4, high);
}
function writeAscii(arr, offset, str, maxLen) {
  for (let i = 0; i < Math.min(str.length, maxLen - 1); i++) {
    arr[offset + i] = str.charCodeAt(i);
  }
  arr[offset + Math.min(str.length, maxLen - 1)] = 0x00; // null terminator
}
function writeUtf16LE(arr, offset, str) {
  for (let i = 0; i < str.length; i++) {
    writeUint16LE(arr, offset + i * 2, str.charCodeAt(i));
  }
}
function writeCountedString(arr, offset, str) {
  // WORD count + UTF-16LE chars (IsUnicode flag is set in this sample)
  writeUint16LE(arr, offset, str.length);
  writeUtf16LE(arr, offset + 2, str);
  return 2 + str.length * 2;
}

// ---------------------------------------------------------------------------
// Build the binary
// ---------------------------------------------------------------------------

// Sample values
const creationMs   = new Date('2023-03-15T10:00:00Z').getTime();
const accessMs     = new Date('2024-06-01T14:30:00Z').getTime();
const writeMs      = new Date('2024-06-01T14:30:00Z').getTime();
const targetPath   = 'C:\\Users\\John\\Documents\\report.docx';
const relativePath = '.\\report.docx';
const workingDir   = 'C:\\Users\\John\\Documents';
const cmdArgs      = '/readonly';
const driveLabel   = 'Windows';
const machineID    = 'DESKTOP-TEST01';
const macAddress   = [0xAA, 0xBB, 0xCC, 0x11, 0x22, 0x33];

// ---- Section offsets (computed manually) ----

// LinkFlags:
//   HasLinkTargetIDList (bit 0) = 1
//   HasLinkInfo         (bit 1) = 1
//   HasRelativePath     (bit 3) = 1
//   HasWorkingDir       (bit 4) = 1
//   HasArguments        (bit 5) = 1
//   IsUnicode           (bit 7) = 1  ← strings are UTF-16LE
const linkFlags = 0x00000001 | 0x00000002 | 0x00000008 | 0x00000010 | 0x00000020 | 0x00000080;

// --- Section: Shell Link Header (76 bytes) ---
const HEADER_OFFSET = 0;
const HEADER_SIZE   = 76;

// --- Section: IDList (minimal — 2-byte size + 2-byte terminator = 4 bytes total) ---
const IDLIST_OFFSET = HEADER_OFFSET + HEADER_SIZE; // 76
const IDLIST_SIZE   = 4; // 2 (IDListSize field) + 2 (terminator ItemID)

// --- Section: LinkInfo ---
const LINKINFO_OFFSET = IDLIST_OFFSET + IDLIST_SIZE; // 80
// VolumeID sub-block:
//   4 (VolumeIDSize) + 4 (DriveType) + 4 (DriveSerialNumber) + 4 (VolumeLabelOffset) + label + null
const driveSerial     = 0xABCD1234;
const driveType       = 3; // DRIVE_FIXED
const volumeLabelSize = driveLabel.length + 1; // include null
const volumeIDPayload = 16 + volumeLabelSize; // header fields (4+4+4+4) + label
// Pad to 4-byte alignment
const volumeIDSize    = volumeIDPayload + ((4 - volumeIDPayload % 4) % 4);

// LocalBasePath (null-terminated ASCII):
const localBasePathSize = targetPath.length + 1;

// LinkInfo header fields:
//   [0]  DWORD LinkInfoSize
//   [4]  DWORD LinkInfoHeaderSize  = 28
//   [8]  DWORD LinkInfoFlags       = 1 (VolumeIDAndLocalBasePath)
//   [12] DWORD VolumeIDOffset      = 28
//   [16] DWORD LocalBasePathOffset = 28 + volumeIDSize
//   [20] DWORD CommonNetRelOffset  = 0
//   [24] DWORD CommonPathSuffix    = 28 + volumeIDSize + localBasePathSize - 1 (empty suffix)
const liHeaderSize    = 28;
const liVolIDOffset   = liHeaderSize;
const liLocalOffset   = liHeaderSize + volumeIDSize;
const liCommonSuffix  = liLocalOffset + localBasePathSize; // points to empty string at end
const LINKINFO_SIZE   = liHeaderSize + volumeIDSize + localBasePathSize + 1; // +1 for empty suffix null

// --- Section: StringData (UTF-16LE counted strings) ---
const STRINGDATA_OFFSET = LINKINFO_OFFSET + LINKINFO_SIZE;

const relPathBytes  = 2 + relativePath.length * 2;
const workDirBytes  = 2 + workingDir.length * 2;
const cmdArgsBytes  = 2 + cmdArgs.length * 2;
const STRINGDATA_SIZE = relPathBytes + workDirBytes + cmdArgsBytes;

// --- Section: ExtraData TrackerDataBlock ---
const EXTRADATA_OFFSET = STRINGDATA_OFFSET + STRINGDATA_SIZE;
const TRACKER_BLOCK_SIZE = 96; // fixed per spec (0x60)

// Total buffer size
const TOTAL_SIZE = EXTRADATA_OFFSET + TRACKER_BLOCK_SIZE;

const buf = new Uint8Array(TOTAL_SIZE);

// ---------------------------------------------------------------------------
// Write Shell Link Header (76 bytes) [MS-SHLLINK 2.1]
// ---------------------------------------------------------------------------
const SHELL_LINK_CLASS_ID = [
  0x01,0x14,0x02,0x00, 0x00,0x00,0x00,0x00,
  0xC0,0x00,0x00,0x00, 0x00,0x00,0x00,0x46
];

// HeaderSize = 0x4C = 76 (offset 0, LE DWORD)
writeUint32LE(buf, 0, 0x0000004C);
// LinkCLSID (offset 4, 16 bytes)
for (let i = 0; i < 16; i++) buf[4 + i] = SHELL_LINK_CLASS_ID[i];
// LinkFlags (offset 20)
writeUint32LE(buf, 20, linkFlags);
// FileAttributes (offset 24) — FILE_ATTRIBUTE_ARCHIVE (0x20)
writeUint32LE(buf, 24, 0x00000020);
// CreationTime (offset 28)
writeFiletime(buf, 28, creationMs);
// AccessTime (offset 36)
writeFiletime(buf, 36, accessMs);
// WriteTime (offset 44)
writeFiletime(buf, 44, writeMs);
// FileSize (offset 52) — 45678 bytes
writeUint32LE(buf, 52, 45678);
// IconIndex (offset 56)
writeUint32LE(buf, 56, 0);
// ShowCommand (offset 60) — SW_SHOWNORMAL = 1
writeUint32LE(buf, 60, 1);
// HotKey (offset 64), Reserved1 (66), Reserved2 (68), Reserved3 (72) — all zero

// ---------------------------------------------------------------------------
// Write IDList (minimal) [MS-SHLLINK 2.2]
// ---------------------------------------------------------------------------
// IDListSize = 2 (just the 2-byte null terminator ItemID)
writeUint16LE(buf, IDLIST_OFFSET, 2);
// Null ItemID (2 bytes of 0x00) — terminates the list
buf[IDLIST_OFFSET + 2] = 0x00;
buf[IDLIST_OFFSET + 3] = 0x00;

// ---------------------------------------------------------------------------
// Write LinkInfo block [MS-SHLLINK 2.3]
// ---------------------------------------------------------------------------
const li = LINKINFO_OFFSET;
writeUint32LE(buf, li,      LINKINFO_SIZE);  // LinkInfoSize
writeUint32LE(buf, li + 4,  liHeaderSize);   // LinkInfoHeaderSize = 28
writeUint32LE(buf, li + 8,  0x00000001);     // LinkInfoFlags: VolumeIDAndLocalBasePath
writeUint32LE(buf, li + 12, liVolIDOffset);  // VolumeIDOffset
writeUint32LE(buf, li + 16, liLocalOffset);  // LocalBasePathOffset
writeUint32LE(buf, li + 20, 0);              // CommonNetworkRelativeLinkOffset (absent)
writeUint32LE(buf, li + 24, liCommonSuffix); // CommonPathSuffixOffset → empty string

// VolumeID sub-block at (li + liVolIDOffset)
const vi = li + liVolIDOffset;
writeUint32LE(buf, vi,      volumeIDSize);   // VolumeIDSize
writeUint32LE(buf, vi + 4,  driveType);      // DriveType = DRIVE_FIXED
writeUint32LE(buf, vi + 8,  driveSerial);    // DriveSerialNumber
writeUint32LE(buf, vi + 12, 16);             // VolumeLabelOffset = 16 (relative to vi)
writeAscii(buf,    vi + 16, driveLabel, volumeLabelSize + 4);

// LocalBasePath at (li + liLocalOffset)
writeAscii(buf, li + liLocalOffset, targetPath, localBasePathSize + 4);

// CommonPathSuffix (empty null byte) at liCommonSuffix
buf[li + liCommonSuffix] = 0x00;

// ---------------------------------------------------------------------------
// Write StringData blocks [MS-SHLLINK 2.4] — UTF-16LE counted strings
// ---------------------------------------------------------------------------
let sdCursor = STRINGDATA_OFFSET;
sdCursor += writeCountedString(buf, sdCursor, relativePath);
sdCursor += writeCountedString(buf, sdCursor, workingDir);
sdCursor += writeCountedString(buf, sdCursor, cmdArgs);

// ---------------------------------------------------------------------------
// Write ExtraData — TrackerDataBlock [MS-SHLLINK 2.5.10]
// ---------------------------------------------------------------------------
const td = EXTRADATA_OFFSET;
writeUint32LE(buf, td,      96);             // BlockSize = 0x60
writeUint32LE(buf, td + 4,  0xA0000003);     // BlockSignature
writeUint32LE(buf, td + 8,  88);             // Length = 0x58
writeUint32LE(buf, td + 12, 0);              // Version
// MachineID at td+16, max 16 bytes null-terminated
writeAscii(buf, td + 16, machineID, 16);
// Droid[0] GUID at td+32 — fill with random-ish bytes
for (let i = 0; i < 16; i++) buf[td + 32 + i] = 0xDE + i;
// Droid[1] GUID at td+48 — MAC is at bytes 10–15
for (let i = 0; i < 10; i++) buf[td + 48 + i] = 0xCA + i;
for (let i = 0; i < 6;  i++) buf[td + 58 + i] = macAddress[i];
// DroidBirth GUIDs at td+64 and td+80
for (let i = 0; i < 32; i++) buf[td + 64 + i] = 0xBE + i;

// ---------------------------------------------------------------------------
// Write to file
// ---------------------------------------------------------------------------
const outPath = 'test/sample_test.lnk';
writeFileSync(outPath, buf);

console.log(`\n✅  Generated: ${outPath}`);
console.log(`   Size     : ${buf.byteLength} bytes`);
console.log(`   Magic    : 0x${buf[0].toString(16).padStart(2,'0').toUpperCase()}${buf[1].toString(16).padStart(2,'0').toUpperCase()}... (should be 4C 00)`);
console.log('\n   Contains:');
console.log('   • Valid 76-byte Shell Link Header');
console.log('   • LinkTargetIDList (minimal)');
console.log('   • LinkInfo → DriveType=DRIVE_FIXED, Serial=0xABCD1234, Label="Windows"');
console.log(`   • LocalBasePath → "${targetPath}"`);
console.log('   • StringData → RelativePath, WorkingDirectory, CommandLineArguments');
console.log(`   • TrackerDataBlock → MachineID="${machineID}", MAC=AA:BB:CC:11:22:33`);
console.log('\n   Run the parser:');
console.log('   node test/test-lnk.mjs test/sample_test.lnk\n');
