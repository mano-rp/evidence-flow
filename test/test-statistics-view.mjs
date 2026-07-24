import { deriveWorkspaceAnalysis } from '../UI/src/services/analysisService.ts';

console.log('=== Testing Statistics View Integration & Data Pipeline ===\n');

let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ ${message}`);
    passedTests++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failedTests++;
  }
}

// ── 1. Empty Workspace State Test ───────────────────────────────────────────
console.log('1. Empty Workspace State Test');
const emptyAnalysis = deriveWorkspaceAnalysis([], {});
assert(emptyAnalysis.inventory.totalFiles === 0, 'Empty state inventory file count is 0');
assert(emptyAnalysis.inventory.fileSummaries.length === 0, 'Empty state file summaries is empty array');
assert(emptyAnalysis.findings.totalFindings === 0, 'Empty state findings count is 0');

// ── 2. Single Artifact State Test ────────────────────────────────────────────
console.log('\n2. Single Artifact State Test');
const singleLnk = {
  fileName: 'sample_test.lnk',
  fileHash: 'hash-single-01',
  artifactType: 'LNK',
  status: 'OK',
  stats: { fileSize: 512, durationMs: 10, findingsCount: 2, errorsCount: 0 },
  findings: [
    { timestamp: 1678874400000, artifactType: 'LNK', field: 'CreationTime', value: '2023-03-15T10:00:00.000Z', offset: 28, length: 8, significance: 'Shortcut creation time', confidence: 'HIGH' },
    { timestamp: null, artifactType: 'LNK', field: 'LocalBasePath', value: 'C:\\Windows\\System32\\cmd.exe', offset: 100, length: 30, significance: 'Target local path', confidence: 'HIGH' }
  ]
};

const singleAnalysis = deriveWorkspaceAnalysis([singleLnk], {});
assert(singleAnalysis.inventory.totalFiles === 1, 'Single artifact total files is 1');
assert(singleAnalysis.inventory.parsedFilesCount === 1, 'Single artifact parsed count is 1');
assert(singleAnalysis.findings.totalFindings === 2, 'Single artifact total findings is 2');
assert(singleAnalysis.temporal.datedFindingsCount === 1, 'Single artifact dated count is 1');
assert(singleAnalysis.temporal.undatedFindingsCount === 1, 'Single artifact undated count is 1');

// ── 3. Multi-Artifact Workspace State Test ──────────────────────────────────
console.log('\n3. Multi-Artifact Workspace State Test');
const prefetchArt = {
  fileName: 'CMD.EXE-ABC12345.pf',
  fileHash: 'hash-pf-01',
  artifactType: 'PREFETCH',
  status: 'OK',
  stats: { fileSize: 1024, durationMs: 12, findingsCount: 2, errorsCount: 0 },
  findings: [
    { timestamp: 1678875000000, artifactType: 'PREFETCH', field: 'ExecutableName', value: 'CMD.EXE', offset: 16, length: 16, significance: 'Executed binary', confidence: 'HIGH' },
    { timestamp: null, artifactType: 'PREFETCH', field: 'RunCount', value: '5', offset: 32, length: 4, significance: 'Run count', confidence: 'HIGH' }
  ]
};

const multiAnalysis = deriveWorkspaceAnalysis([singleLnk, prefetchArt], {});
assert(multiAnalysis.inventory.totalFiles === 2, 'Multi-artifact total files is 2');
assert(multiAnalysis.inventory.artifactTypeCounts.LNK === 1, 'LNK count is 1');
assert(multiAnalysis.inventory.artifactTypeCounts.PREFETCH === 1, 'PREFETCH count is 1');
assert(multiAnalysis.crossArtifact.relationships.length > 0, 'Multi-artifact triggers cross-artifact correlation (LNK target matches Prefetch executable)');

// ── 4. Undated-Only Findings State Test ──────────────────────────────────────
console.log('\n4. Undated-Only Findings State Test');
const undatedLnk = {
  fileName: 'undated.lnk',
  fileHash: 'hash-undated-01',
  artifactType: 'LNK',
  status: 'OK',
  findings: [
    { timestamp: null, artifactType: 'LNK', field: 'ShowCommand', value: 'SW_SHOWNORMAL', offset: 60, length: 4, significance: 'Show command', confidence: 'HIGH' },
    { timestamp: null, artifactType: 'LNK', field: 'DriveType', value: 'DRIVE_FIXED', offset: 112, length: 4, significance: 'Drive type', confidence: 'HIGH' }
  ]
};

const undatedAnalysis = deriveWorkspaceAnalysis([undatedLnk], {});
assert(undatedAnalysis.temporal.datedFindingsCount === 0, 'Undated workspace dated count is 0');
assert(undatedAnalysis.temporal.undatedFindingsCount === 2, 'Undated workspace undated count is 2');
assert(undatedAnalysis.temporal.datedRatio === 0, 'Undated workspace dated ratio is 0');
assert(undatedAnalysis.temporal.minTimestampMs === null, 'Undated workspace min timestamp is null');

// ── 5. Populated Statistics & High-Signal Queue Test ────────────────────────
console.log('\n5. Populated Statistics & High-Signal Queue Test');
const findingId = 'hash-single-01-LocalBasePath-100';
const analystMeta = {
  [findingId]: {
    noteText: 'Analyst note: Susppected proxy command execution',
    mitreTechniques: ['T1059'],
    starred: true
  }
};

const populatedAnalysis = deriveWorkspaceAnalysis([singleLnk, prefetchArt], analystMeta);
assert(populatedAnalysis.analyst.annotatedFindingsCount === 1, 'Annotated findings count is 1');
assert(populatedAnalysis.analyst.starredFindingsCount === 1, 'Starred findings count is 1');
assert(populatedAnalysis.mitre.totalAttachedTechniques === 1, 'Attached techniques is 1');
assert(populatedAnalysis.highSignalQueue.length > 0, 'High signal queue contains items');

// ── 6. Selection & Inspector Integration Check ──────────────────────────────
console.log('\n6. Selection & Inspector Integration Check');
const topItem = populatedAnalysis.highSignalQueue[0];
assert(typeof topItem.findingId === 'string', 'Top queue item has valid findingId string');
assert(topItem.finding !== undefined, 'Top queue item retains full Finding object for Inspector binding');

// ── Test Summary ─────────────────────────────────────────────────────────────
console.log(`\n========================================`);
console.log(`Results: ${passedTests} passed, ${failedTests} failed`);
console.log(`========================================\n`);

if (failedTests > 0) {
  process.exit(1);
}
