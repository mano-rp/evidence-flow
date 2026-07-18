/**
 * test-prefetch.mjs
 * -----------------
 * Node.js test suite for parsePrefetch.js
 *
 * Run with:   node --experimental-vm-modules test/test-prefetch.mjs
 * Or simply:  node test/test-prefetch.mjs
 *
 * Tests:
 *   1. Invalid magic → FAILED
 *   2. Raw SCCA v23 minimal buffer → OK / PARTIAL, correct fields
 *   3. Raw SCCA v17 (XP) buffer    → version = 17, RunCount, 1 LastRunTime
 *   4. Raw SCCA v30 (Win10) buffer → version = 30, 8-slot LastRunTimes
 *   5. Truncated buffer            → FAILED (too small)
 */

import assert from 'node:assert/strict';
import { parsePrefetch } from '../src/parsers/prefetch/parsePrefetch.js';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Build a minimal but structurally valid SCCA v23 prefetch buffer.
 * All unspecified bytes are 0x00 (zeroed).
 *
 * SCCA header (88 bytes used):
 *   [0]   'S','C','C','A'
 *   [4]   version   uint32LE
 *   [8]   fileSize  uint32LE
 *   [16]  execName  60 bytes UTF-16LE
 *   [76]  pfHash    uint32LE
 *   [80]  fileInfoOffset uint32LE  → points to byte 88
 *   [84]  fileInfoLength uint32LE  → 72 (covers v23 layout)
 *
 * FileInformation section (v23, 72 bytes starting at offset 88):
 *   [+0]  fileMetricsOffset  → 0 (not parsed in our scope)
 *   [+4]  fileMetricsCount   → 0
 *   [+8]  traceChainsOffset  → 0
 *   [+12] traceChainsCount   → 0
 *   [+16] filenameStringsOffset → 160  (= 88 + 72)
 *   [+20] filenameStringsSize  → varies
 *   [+24] volumesOffset → 0
 *   [+28] volumesCount  → 0
 *   [+32..39] (unknown, zeroed)
 *   [+40..43] (unknown, zeroed)
 *   [+44] lastRunTime FILETIME (8 bytes)
 *   [+52..67] unknown / gap
 *   [+68] runCount uint32LE
 *
 * Filename strings section starting at offset 160:
 *   UTF-16LE null-terminated strings
 *
 * @param {object} opts
 * @param {number} opts.version
 * @param {number} opts.runCount
 * @param {BigInt} opts.lastRunTimeFiletime  - 64-bit Windows FILETIME as BigInt
 * @param {string[]} opts.referencedFiles    - Array of path strings
 * @returns {ArrayBuffer}
 */
function buildSCCA(opts) {
  const {
    version             = 23,
    runCount            = 5,
    lastRunTimeFiletime = 133000000000000000n, // arbitrary valid filetime
    referencedFiles     = ['\\DEVICE\\HARDDISKVOLUME3\\WINDOWS\\SYSTEM32\\NTDLL.DLL'],
    execName            = 'NOTEPAD.EXE',
    pfHash              = 0xABCD1234,
  } = opts;

  // Encode filename strings block
  const strBufs = referencedFiles.map(s => {
    const encoded = [];
    for (const ch of s) {
      const cp = ch.codePointAt(0);
      encoded.push(cp & 0xFF, (cp >> 8) & 0xFF);
    }
    encoded.push(0, 0); // null terminator
    return encoded;
  });
  const strBytes   = strBufs.flat();
  const strSection = new Uint8Array(strBytes);

  const FILE_INFO_OFFSET = 88;
  const FILE_INFO_LEN    = 120; // large enough for v30 layout too
  const STR_OFFSET       = FILE_INFO_OFFSET + FILE_INFO_LEN;
  const totalSize        = STR_OFFSET + strSection.byteLength;

  const buf  = new ArrayBuffer(totalSize);
  const view = new DataView(buf);
  const u8   = new Uint8Array(buf);

  // --- SCCA header ---
  view.setUint8(0, 0x53); // S
  view.setUint8(1, 0x43); // C
  view.setUint8(2, 0x43); // C
  view.setUint8(3, 0x41); // A

  view.setUint32(4,  version,  true); // version
  view.setUint32(8,  totalSize, true); // declared file size
  // offset 12: unknown, zeroed

  // Executable name (60 bytes UTF-16LE at offset 16)
  for (let i = 0; i < Math.min(execName.length, 29); i++) {
    view.setUint16(16 + i * 2, execName.codePointAt(i), true);
  }
  // Rest stays 0 (null-padded)

  view.setUint32(76, pfHash,            true); // prefetch hash
  view.setUint32(80, FILE_INFO_OFFSET,  true); // fileInfoOffset
  view.setUint32(84, FILE_INFO_LEN,     true); // fileInfoLength

  // --- FileInformation section (version-aware) ---
  const fi = FILE_INFO_OFFSET;

  view.setUint32(fi + 16, STR_OFFSET,             true); // filenameStringsOffset
  view.setUint32(fi + 20, strSection.byteLength,  true); // filenameStringsSize

  // LastRunTime and RunCount placement by version
  let lrtRel, rcRel;
  if (version === 17) {
    lrtRel = 36; rcRel = 52;
  } else if (version === 23 || version === 26) {
    lrtRel = 44; rcRel = 68;
  } else {
    lrtRel = 44; rcRel = 116;
  }

  // Write FILETIME (low DWORD then high DWORD, both LE)
  const ftLow  = Number(lastRunTimeFiletime & 0xFFFFFFFFn);
  const ftHigh = Number(lastRunTimeFiletime >> 32n);
  view.setUint32(fi + lrtRel,     ftLow,  true);
  view.setUint32(fi + lrtRel + 4, ftHigh, true);

  view.setUint32(fi + rcRel, runCount, true);

  // --- Filename strings ---
  u8.set(strSection, STR_OFFSET);

  return buf;
}

// ---------------------------------------------------------------------------
// Test runner
// ---------------------------------------------------------------------------

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ✗ ${name}`);
    console.error(`    ${err.message}`);
    failed++;
  }
}

console.log('\nparsePrefetch test suite\n');

// ---------------------------------------------------------------------------
// Test 1 — Invalid magic → FAILED
// ---------------------------------------------------------------------------
test('Invalid magic → FAILED result', () => {
  const buf  = new ArrayBuffer(16);
  const view = new DataView(buf);
  view.setUint32(0, 0xDEADBEEF, false); // garbage magic

  const result = parsePrefetch(buf, 'bad.pf', 'fakehash', 'PREFETCH_RAW');

  assert.equal(result.status,       'FAILED',    'status should be FAILED');
  assert.equal(result.artifactType, 'PREFETCH',  'artifactType should be PREFETCH');
  assert.equal(result.findings.length, 0,        'no findings on FAILED');
  assert.equal(result.errors.length > 0, true,   'at least one error');
  assert.match(result.errors[0].reason, /magic/i, 'error mentions magic');
});

// ---------------------------------------------------------------------------
// Test 2 — Truncated buffer → FAILED (too small)
// ---------------------------------------------------------------------------
test('Truncated buffer (<8 bytes) → FAILED', () => {
  const buf    = new ArrayBuffer(4);
  const result = parsePrefetch(buf, 'tiny.pf', 'fakehash', 'PREFETCH_RAW');

  assert.equal(result.status,         'FAILED');
  assert.match(result.errors[0].reason, /too small/i);
});

// ---------------------------------------------------------------------------
// Test 3 — Raw SCCA v23: correct fields parsed
// ---------------------------------------------------------------------------
test('Raw SCCA v23 — version, execName, pfHash, runCount, lastRunTime, referencedFiles', () => {
  const FILETIME = 133000000000000000n;
  const buf = buildSCCA({
    version:             23,
    runCount:            7,
    lastRunTimeFiletime: FILETIME,
    referencedFiles:     ['\\DEVICE\\HARDDISKVOLUME3\\WINDOWS\\SYSTEM32\\NTDLL.DLL'],
    execName:            'NOTEPAD.EXE',
    pfHash:              0xABCD1234,
  });

  const result = parsePrefetch(buf, 'NOTEPAD.EXE-ABCD1234.pf', 'fakehash', 'PREFETCH_RAW');

  assert.notEqual(result.status, 'FAILED', `Parser returned FAILED: ${JSON.stringify(result.errors)}`);
  assert.equal(result.artifactType, 'PREFETCH');

  const f = field => result.findings.find(x => x.field === field);

  // Version
  const ver = f('Version');
  assert.ok(ver,                    'Version finding present');
  assert.equal(ver.value, '23',     'Version value = 23');
  assert.equal(ver.confidence, 'HIGH');

  // ExecutableName
  const exec = f('ExecutableName');
  assert.ok(exec,                             'ExecutableName finding present');
  assert.equal(exec.value, 'NOTEPAD.EXE',    'ExecutableName correct');
  assert.equal(exec.offset, 16,              'ExecutableName offset = 16');
  assert.equal(exec.length, 60,              'ExecutableName length = 60');

  // PrefetchHash
  const pfh = f('PrefetchHash');
  assert.ok(pfh,                              'PrefetchHash finding present');
  assert.equal(pfh.value, '0xABCD1234',       'PrefetchHash value correct');

  // RunCount
  const rc = f('RunCount');
  assert.ok(rc,                   'RunCount finding present');
  assert.equal(rc.value, '7',     'RunCount value = 7');

  // LastRunTime — should be present and have a valid ISO timestamp
  const lrt = f('LastRunTime');
  assert.ok(lrt,                       'LastRunTime finding present');
  assert.ok(lrt.timestamp > 0,         'LastRunTime timestamp is positive epoch ms');
  assert.match(lrt.value, /^\d{4}-/,   'LastRunTime value is ISO string');

  // ReferencedFiles
  const refs = result.findings.filter(x => x.field === 'ReferencedFiles');
  assert.ok(refs.length > 0, 'at least one ReferencedFiles finding');
  assert.ok(refs[0].value.includes('NTDLL.DLL'), 'NTDLL.DLL present in referenced files');

  // Every finding must have offset (number) and length (> 0) — hex inspector contract
  for (const finding of result.findings) {
    assert.equal(typeof finding.offset, 'number',  `${finding.field}.offset must be number`);
    assert.ok(finding.length > 0,                  `${finding.field}.length must be > 0`);
    assert.ok(finding.significance.length > 0,     `${finding.field}.significance must be non-empty`);
    assert.ok(['HIGH', 'LOW'].includes(finding.confidence), `${finding.field}.confidence must be HIGH/LOW`);
  }
});

// ---------------------------------------------------------------------------
// Test 4 — Raw SCCA v17 (WinXP): version=17, 1 LastRunTime, RunCount at +52
// ---------------------------------------------------------------------------
test('Raw SCCA v17 (WinXP) — version=17 struct offsets', () => {
  const buf = buildSCCA({
    version:             17,
    runCount:            3,
    lastRunTimeFiletime: 130000000000000000n,
    referencedFiles:     ['\\DEVICE\\HARDDISKVOLUME1\\WINDOWS\\SYSTEM32\\KERNEL32.DLL'],
    execName:            'CMD.EXE',
    pfHash:              0x12345678,
  });

  const result = parsePrefetch(buf, 'CMD.EXE-12345678.pf', 'fakehash', 'PREFETCH_RAW');

  assert.notEqual(result.status, 'FAILED', `v17 parse FAILED: ${JSON.stringify(result.errors)}`);

  const ver = result.findings.find(x => x.field === 'Version');
  assert.ok(ver && ver.value === '17', 'Version = 17');

  const rc = result.findings.find(x => x.field === 'RunCount');
  assert.ok(rc && rc.value === '3', 'RunCount = 3 for v17');

  // v17 only has 1 LastRunTime (not numbered)
  const lrt = result.findings.find(x => x.field === 'LastRunTime');
  assert.ok(lrt, 'LastRunTime present for v17');
});

// ---------------------------------------------------------------------------
// Test 5 — Raw SCCA v30 (Win10): 8-slot LastRunTimes, RunCount at +116
// ---------------------------------------------------------------------------
test('Raw SCCA v30 (Win10) — version=30 struct offsets', () => {
  const buf = buildSCCA({
    version:             30,
    runCount:            12,
    lastRunTimeFiletime: 133100000000000000n,
    referencedFiles:     ['\\DEVICE\\HARDDISKVOLUME3\\WINDOWS\\SYSTEM32\\KERNELBASE.DLL'],
    execName:            'POWERSHELL.EXE',
    pfHash:              0xCAFEBABE,
  });

  const result = parsePrefetch(buf, 'POWERSHELL.EXE-CAFEBABE.pf', 'fakehash', 'PREFETCH_RAW');

  assert.notEqual(result.status, 'FAILED', `v30 parse FAILED: ${JSON.stringify(result.errors)}`);

  const ver = result.findings.find(x => x.field === 'Version');
  assert.ok(ver && ver.value === '30', 'Version = 30');

  const rc = result.findings.find(x => x.field === 'RunCount');
  assert.ok(rc && rc.value === '12', 'RunCount = 12 for v30');

  // v30 uses LastRunTime_0 naming
  const lrt0 = result.findings.find(x => x.field === 'LastRunTime_0');
  assert.ok(lrt0, 'LastRunTime_0 present for v30');
  assert.ok(lrt0.timestamp > 0, 'LastRunTime_0 has valid epoch ms');
});

// ---------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------
console.log(`\n${'─'.repeat(40)}`);
console.log(`Results: ${passed} passed, ${failed} failed`);
console.log(`${'─'.repeat(40)}\n`);

if (failed > 0) process.exit(1);
