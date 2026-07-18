/**
 * test-lnk.mjs
 * ------------
 * Manual test runner for the LNK parser.
 *
 * USAGE:
 *   node test/test-lnk.mjs <path-to-file.lnk>
 *
 * EXAMPLE:
 *   node test/test-lnk.mjs /path/to/some/shortcut.lnk
 *
 * NOTE:
 *   This calls parseLNK() directly — no dispatcher, no Web Worker.
 *   A dummy SHA-256 hash string is passed (the dispatcher normally computes this).
 *   Everything else is exactly what the real workbench calls.
 */

import { readFileSync } from 'fs';
import { basename }     from 'path';
import { parseLNK }     from '../src/parsers/lnk/parseLNK.js';

// ---------------------------------------------------------------------------
// Read CLI arg — path to the .lnk file
// ---------------------------------------------------------------------------
const filePath = process.argv[2];

if (!filePath) {
  console.error('\n❌  No file path provided.\n');
  console.error('Usage: node test/test-lnk.mjs <path-to-file.lnk>\n');
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Load the file and convert Node Buffer → ArrayBuffer
// ---------------------------------------------------------------------------
let nodeBuffer;
try {
  nodeBuffer = readFileSync(filePath);
} catch (err) {
  console.error(`\n❌  Could not read file: ${filePath}`);
  console.error(`    ${err.message}\n`);
  process.exit(1);
}

// Node Buffer → ArrayBuffer (required by DataView)
const arrayBuffer = nodeBuffer.buffer.slice(
  nodeBuffer.byteOffset,
  nodeBuffer.byteOffset + nodeBuffer.byteLength
);

const fileName = basename(filePath);
const dummyHash = 'test-run-no-sha256-computed'; // dispatcher normally provides this

console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log(`  EvidenceFlow — LNK Parser Test`);
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
console.log(`  File   : ${filePath}`);
console.log(`  Size   : ${nodeBuffer.byteLength} bytes`);
console.log(`  Name   : ${fileName}`);
console.log('');

// ---------------------------------------------------------------------------
// Run the parser
// ---------------------------------------------------------------------------
const result = parseLNK(arrayBuffer, fileName, dummyHash);

// ---------------------------------------------------------------------------
// Print top-level result info
// ---------------------------------------------------------------------------
const statusIcon = { OK: '✅', PARTIAL: '⚠️ ', FAILED: '❌', UNSUPPORTED: '🚫' };
console.log(`  Status       : ${statusIcon[result.status] || '?'} ${result.status}`);
console.log(`  Artifact Type: ${result.artifactType}`);
console.log(`  Findings     : ${result.findings.length}`);
console.log(`  Errors       : ${result.errors.length}`);
console.log('');

// ---------------------------------------------------------------------------
// Print findings table
// ---------------------------------------------------------------------------
if (result.findings.length > 0) {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  FINDINGS');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  for (const f of result.findings) {
    const ts = f.timestamp ? new Date(f.timestamp).toISOString() : null;
    console.log(`  ┌─ ${f.field}`);
    console.log(`  │  Value      : ${f.value}`);
    if (ts) {
      console.log(`  │  Timestamp  : ${ts}`);
    }
    console.log(`  │  Offset     : ${f.offset} (0x${f.offset.toString(16).toUpperCase()})`);
    console.log(`  │  Length     : ${f.length} bytes`);
    console.log(`  │  Confidence : ${f.confidence}`);
    if (f.significance) {
      // Wrap significance text at ~70 chars for readability
      const sig = f.significance;
      const wrapped = sig.length > 70
        ? sig.slice(0, 70) + '…'
        : sig;
      console.log(`  │  Forensic   : ${wrapped}`);
    }
    console.log(`  └${'─'.repeat(60)}\n`);
  }
}

// ---------------------------------------------------------------------------
// Print errors (if any)
// ---------------------------------------------------------------------------
if (result.errors.length > 0) {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  ERRORS / WARNINGS');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  for (const e of result.errors) {
    const fieldLabel = e.field ? `[${e.field}]` : '[general]';
    console.log(`  ⚠  ${fieldLabel}`);
    console.log(`     ${e.reason}\n`);
  }
}

console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('  Raw JSON result (copy for debugging):');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
console.log(JSON.stringify(result, null, 2));
console.log('');
