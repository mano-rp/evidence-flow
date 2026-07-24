import { deriveWorkspaceAnalysis } from '../UI/src/services/analysisService.ts';

console.log('=== Testing Shared Analysis Derivation Service ===\n');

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

// ── 1. Empty Workspace Test ──────────────────────────────────────────────────
console.log('1. Empty Workspace Test');
const emptyAnalysis = deriveWorkspaceAnalysis([], {});
assert(emptyAnalysis.inventory.totalFiles === 0, 'Total files is 0');
assert(emptyAnalysis.findings.totalFindings === 0, 'Total findings is 0');
assert(emptyAnalysis.temporal.datedFindingsCount === 0, 'Dated findings count is 0');
assert(emptyAnalysis.temporal.undatedFindingsCount === 0, 'Undated findings count is 0');
assert(emptyAnalysis.mitre.totalAttachedTechniques === 0, 'Attached techniques count is 0');
assert(emptyAnalysis.analyst.annotatedFindingsCount === 0, 'Annotated findings count is 0');
assert(emptyAnalysis.crossArtifact.relationships.length === 0, 'Cross-artifact relationships is empty');

// ── 2. Single Artifact Test ──────────────────────────────────────────────────
console.log('\n2. Single Artifact Test');
const sampleLnkArtifact = {
  fileName: 'shortcut.lnk',
  fileHash: 'hash-lnk-01',
  artifactType: 'LNK',
  status: 'OK',
  stats: { fileSize: 1024, durationMs: 15, findingsCount: 3, errorsCount: 0 },
  findings: [
    {
      timestamp: 1678874400000,
      artifactType: 'LNK',
      field: 'CreationTime',
      value: '2023-03-15T10:00:00.000Z',
      offset: 28,
      length: 8,
      significance: 'Time shortcut was created',
      confidence: 'HIGH'
    },
    {
      timestamp: null,
      artifactType: 'LNK',
      field: 'CommandLineArguments',
      value: 'powershell.exe -enc AAAA',
      offset: 100,
      length: 24,
      significance: 'Arguments passed to launch target',
      confidence: 'HIGH'
    },
    {
      timestamp: null,
      artifactType: 'LNK',
      field: 'MachineID',
      value: 'DESKTOP-TEST01',
      offset: 200,
      length: 16,
      significance: 'Originating hostname',
      confidence: 'HIGH'
    }
  ]
};

const singleAnalysis = deriveWorkspaceAnalysis([sampleLnkArtifact], {});
assert(singleAnalysis.inventory.totalFiles === 1, 'Total files is 1');
assert(singleAnalysis.inventory.parsedFilesCount === 1, 'Parsed files count is 1');
assert(singleAnalysis.findings.totalFindings === 3, 'Total findings is 3');
assert(singleAnalysis.findings.findingsByArtifactType.LNK === 3, 'Findings by LNK is 3');
assert(singleAnalysis.temporal.datedFindingsCount === 1, 'Dated findings count is 1');
assert(singleAnalysis.temporal.undatedFindingsCount === 2, 'Undated findings count is 2');
assert(singleAnalysis.recommendations.unresolvedRecommendationsCount > 0, 'Generates pending recommendations for PowerShell argument');

// ── 3. Multiple Artifact Types & Cross-Artifact Relationships Test ─────────────
console.log('\n3. Multiple Artifact Types & Cross-Artifact Correlations Test');
const samplePrefetchArtifact = {
  fileName: 'POWERSHELL.EXE-12345.pf',
  fileHash: 'hash-pf-01',
  artifactType: 'PREFETCH',
  status: 'OK',
  stats: { fileSize: 2048, durationMs: 25, findingsCount: 2, errorsCount: 0 },
  findings: [
    {
      timestamp: 1678875000000,
      artifactType: 'PREFETCH',
      field: 'ExecutableName',
      value: 'POWERSHELL.EXE',
      offset: 16,
      length: 16,
      significance: 'Name of executed binary',
      confidence: 'HIGH'
    },
    {
      timestamp: null,
      artifactType: 'PREFETCH',
      field: 'RunCount',
      value: '1',
      offset: 32,
      length: 4,
      significance: 'Execution count',
      confidence: 'HIGH'
    }
  ]
};

const multiAnalysis = deriveWorkspaceAnalysis([sampleLnkArtifact, samplePrefetchArtifact], {});
assert(multiAnalysis.inventory.totalFiles === 2, 'Total files is 2');
assert(multiAnalysis.inventory.artifactTypeCounts.LNK === 1, 'Artifact count LNK is 1');
assert(multiAnalysis.inventory.artifactTypeCounts.PREFETCH === 1, 'Artifact count PREFETCH is 1');
assert(multiAnalysis.crossArtifact.relationships.length > 0, 'Detects cross-artifact relationship between LNK target and Prefetch executable');
assert(multiAnalysis.crossArtifact.relationships[0].type === 'EXECUTABLE_MATCH', 'Relationship type is EXECUTABLE_MATCH');

// ── 4. Malformed/Missing Timestamps & Undated Handling Test ──────────────────
console.log('\n4. Malformed/Missing Timestamps & Undated Handling Test');
const malformedTsArtifact = {
  fileName: 'malformed.dat',
  fileHash: 'hash-malformed-01',
  artifactType: 'REGISTRY',
  status: 'OK',
  findings: [
    { timestamp: 'invalid-date-string', artifactType: 'REGISTRY', field: 'Key1', value: 'Val1', offset: 0, length: 4, significance: 'Sig', confidence: 'LOW' },
    { timestamp: -500, artifactType: 'REGISTRY', field: 'Key2', value: 'Val2', offset: 4, length: 4, significance: 'Sig', confidence: 'LOW' },
    { timestamp: undefined, artifactType: 'REGISTRY', field: 'Key3', value: 'Val3', offset: 8, length: 4, significance: 'Sig', confidence: 'LOW' },
    { timestamp: 1717252200000, artifactType: 'REGISTRY', field: 'Key4', value: 'Val4', offset: 12, length: 4, significance: 'Sig', confidence: 'HIGH' },
  ]
};

const malformedAnalysis = deriveWorkspaceAnalysis([malformedTsArtifact], {});
assert(malformedAnalysis.temporal.datedFindingsCount === 1, 'Dated findings correctly identifies 1 valid timestamp');
assert(malformedAnalysis.temporal.undatedFindingsCount === 3, 'Undated findings correctly captures 3 invalid/unset timestamps');

// ── 5. ATT&CK Associations & Analyst Metadata Test ───────────────────────────
console.log('\n5. ATT&CK Associations & Analyst Metadata Test');
const findingId1 = 'hash-lnk-01-CommandLineArguments-100';
const sampleMeta = {
  [findingId1]: {
    noteText: 'Analyst note: Suspected encoded powershell dropper',
    mitreTechniques: ['T1059.001'],
    starred: true
  }
};

const metadataAnalysis = deriveWorkspaceAnalysis([sampleLnkArtifact], sampleMeta);
assert(metadataAnalysis.analyst.annotatedFindingsCount === 1, 'Annotated findings count is 1');
assert(metadataAnalysis.analyst.starredFindingsCount === 1, 'Starred findings count is 1');
assert(metadataAnalysis.mitre.totalAttachedTechniques === 1, 'Total attached techniques is 1');
assert(metadataAnalysis.mitre.recommendationAcceptedCount === 1, 'Correctly identifies T1059.001 as recommendation-accepted technique');
assert(metadataAnalysis.highSignalQueue.length > 0, 'High signal queue contains prioritized item');
assert(metadataAnalysis.highSignalQueue[0].priorityTier === 'CRITICAL' || metadataAnalysis.highSignalQueue[0].priorityTier === 'HIGH', 'Prioritizes suspicious item with high tier');

// ── 6. Idempotency & Non-Mutation Test ───────────────────────────────────────
console.log('\n6. Idempotency & Non-Mutation Test');
const lnkCopy = JSON.parse(JSON.stringify(sampleLnkArtifact));
const metaCopy = JSON.parse(JSON.stringify(sampleMeta));

const run1 = deriveWorkspaceAnalysis([sampleLnkArtifact], sampleMeta);
const run2 = deriveWorkspaceAnalysis([sampleLnkArtifact], sampleMeta);
run2.generatedAtIso = run1.generatedAtIso;

assert(JSON.stringify(run1) === JSON.stringify(run2), 'Repeated derivation yields 100% identical deterministic output');
assert(JSON.stringify(sampleLnkArtifact) === JSON.stringify(lnkCopy), 'Input artifact array is unmodified (pure derivation)');
assert(JSON.stringify(sampleMeta) === JSON.stringify(metaCopy), 'Input analyst metadata object is unmodified (pure derivation)');

// ── Test Summary ─────────────────────────────────────────────────────────────
console.log(`\n========================================`);
console.log(`Results: ${passedTests} passed, ${failedTests} failed`);
console.log(`========================================\n`);

if (failedTests > 0) {
  process.exit(1);
}
