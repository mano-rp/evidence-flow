import { deriveWorkspaceAnalysis } from '../UI/src/services/analysisService.ts';
import { createDefaultReportConfig } from '../UI/src/services/reportService.ts';
import { generateReportDocument } from '../UI/src/services/reportGenerator.ts';

console.log('=== Testing Report Generator Engine (reportGenerator.ts) ===\n');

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

// ── Sample Evidence Fixtures ────────────────────────────────────────────────
const sampleLnkArtifact = {
  fileName: 'malicious_shortcut.lnk',
  fileHash: 'hash-lnk-1111',
  artifactType: 'LNK',
  status: 'OK',
  fileSize: 4096,
  durationMs: 12,
  detectionMethod: 'MAGIC_BYTES',
  findings: [
    {
      timestamp: 1717250400000,
      artifactType: 'LNK',
      field: 'CommandLineArguments',
      value: 'powershell.exe -e aW52b2tlLWV4cHJlc3Npb24=',
      offset: 245,
      length: 50,
      significance: 'Encoded PowerShell command execution',
      confidence: 'HIGH',
    },
    {
      timestamp: null,
      artifactType: 'LNK',
      field: 'MachineID',
      value: 'WIN-DESKTOP01',
      offset: 280,
      length: 16,
      significance: 'Host NetBIOS machine name',
      confidence: 'HIGH',
    },
  ],
};

const samplePrefetchArtifact = {
  fileName: 'POWERSHELL.EXE-A1B2C3D4.pf',
  fileHash: 'hash-pf-2222',
  artifactType: 'PREFETCH',
  status: 'OK',
  fileSize: 16384,
  durationMs: 25,
  detectionMethod: 'MAGIC_BYTES',
  findings: [
    {
      timestamp: 1717250430000,
      artifactType: 'PREFETCH',
      field: 'ExecutableName',
      value: 'POWERSHELL.EXE',
      offset: 16,
      length: 28,
      significance: 'Process execution record',
      confidence: 'HIGH',
    },
  ],
};

const sampleArtifacts = [sampleLnkArtifact, samplePrefetchArtifact];
const sampleLnkFindingId = 'hash-lnk-1111-CommandLineArguments-245';
const sampleAnalystMetadata = {
  [sampleLnkFindingId]: {
    noteText: 'PowerShell payload launcher identified during triage.',
    starred: true,
    mitreTechniques: ['T1059.001'],
  },
};

const sampleAnalysis = deriveWorkspaceAnalysis(sampleArtifacts, sampleAnalystMetadata);

// ── 1. Generation of All 5 Report Types ─────────────────────────────────────
console.log('1. Report Type Document Generation Test');
const reportTypes = [
  'OVERALL_INVESTIGATION',
  'INVESTIGATION_SUMMARY',
  'FORENSIC_FINDINGS',
  'ATTACK_ANALYSIS',
  'TIMELINE_ACTIVITY',
];

reportTypes.forEach((type) => {
  const config = createDefaultReportConfig(type);
  const doc = generateReportDocument(sampleAnalysis, config, sampleArtifacts, sampleAnalystMetadata);

  assert(doc.reportType === type, `Generates document for ${type}`);
  assert(doc.sections.length > 0, `${type} includes at least 1 section document`);
  assert(doc.summary.totalSectionsIncluded === doc.sections.length, `${type} summary section count matches sections array length`);
});

// ── 2. Section Inclusion/Exclusion Compliance Test ──────────────────────────
console.log('\n2. Section Inclusion/Exclusion Compliance Test');
const configWithExclusion = createDefaultReportConfig('OVERALL_INVESTIGATION', {
  sections: {
    EXECUTIVE_SUMMARY: true,
    EVIDENCE_INVENTORY: false,
    KEY_STATISTICS: false,
    DETAILED_FINDINGS: true,
  },
});

const docExcluded = generateReportDocument(sampleAnalysis, configWithExclusion, sampleArtifacts, sampleAnalystMetadata);
const sectionIds = docExcluded.sections.map((s) => s.id);

assert(sectionIds.includes('EXECUTIVE_SUMMARY'), 'Includes explicitly enabled EXECUTIVE_SUMMARY');
assert(sectionIds.includes('DETAILED_FINDINGS'), 'Includes explicitly enabled DETAILED_FINDINGS');
assert(!sectionIds.includes('EVIDENCE_INVENTORY'), 'Excludes disabled EVIDENCE_INVENTORY section');
assert(!sectionIds.includes('KEY_STATISTICS'), 'Excludes disabled KEY_STATISTICS section');

// ── 3. Attribution & Provenance Test ─────────────────────────────────────────
console.log('\n3. Attribution & Provenance Test');
const docOverall = generateReportDocument(sampleAnalysis, createDefaultReportConfig('OVERALL_INVESTIGATION'), sampleArtifacts, sampleAnalystMetadata);

const detailedSection = docOverall.sections.find((s) => s.id === 'DETAILED_FINDINGS');
assert(Boolean(detailedSection), 'Contains DETAILED_FINDINGS section');

const findingRecord = detailedSection.blocks.find((b) => b.type === 'FINDING_RECORD');
assert(Boolean(findingRecord), 'Contains FINDING_RECORD block');
if (findingRecord && findingRecord.type === 'FINDING_RECORD') {
  assert(findingRecord.fileName === 'malicious_shortcut.lnk', 'Finding record preserves source fileName');
  assert(findingRecord.field === 'CommandLineArguments', 'Finding record preserves field name');
  assert(findingRecord.offset === 245, 'Finding record preserves byte offset provenance');
  assert(findingRecord.provenance.fileHash === 'hash-lnk-1111', 'Finding record preserves fileHash provenance');
  assert(findingRecord.analystNote.includes('PowerShell payload launcher'), 'Finding record attaches analyst note');
}

// ── 4. Manual vs Accepted ATT&CK Distinction Test ───────────────────────────
console.log('\n4. Manual vs Accepted ATT&CK Distinction Test');
const attackSection = docOverall.sections.find((s) => s.id === 'ATTACK_OVERVIEW');
assert(Boolean(attackSection), 'Contains ATTACK_OVERVIEW section');

if (attackSection) {
  const techRecords = attackSection.blocks.filter((b) => b.type === 'TECHNIQUE_RECORD');
  assert(techRecords.length > 0, 'Contains TECHNIQUE_RECORD blocks');
  const t1059 = techRecords.find((r) => r.type === 'TECHNIQUE_RECORD' && r.techniqueId === 'T1059.001');
  assert(Boolean(t1059), 'Includes technique T1059.001 record');
}

// ── 5. Empty Workspace Test ─────────────────────────────────────────────────
console.log('\n5. Empty Workspace Test');
const emptyAnalysis = deriveWorkspaceAnalysis([], {});
const emptyDoc = generateReportDocument(emptyAnalysis, createDefaultReportConfig('OVERALL_INVESTIGATION'), [], {});

assert(emptyDoc.sections.length > 0, 'Empty workspace produces valid document without crashing');
const emptyExec = emptyDoc.sections.find((s) => s.id === 'EXECUTIVE_SUMMARY');
assert(Boolean(emptyExec), 'Empty workspace includes EXECUTIVE_SUMMARY');
const emptyCallout = emptyExec.blocks.find((b) => b.type === 'CALLOUT' && b.title === 'Empty Workspace Scope');
assert(Boolean(emptyCallout), 'Empty workspace contains explicit Empty Workspace Scope callout notice');

// ── 6. Determinism & Non-Mutation Test ───────────────────────────────────────
console.log('\n6. Determinism & Non-Mutation Test');
const artifactsCopy = JSON.parse(JSON.stringify(sampleArtifacts));
const configCopy = createDefaultReportConfig('OVERALL_INVESTIGATION');

const docRun1 = generateReportDocument(sampleAnalysis, configCopy, sampleArtifacts, sampleAnalystMetadata);
const docRun2 = generateReportDocument(sampleAnalysis, configCopy, sampleArtifacts, sampleAnalystMetadata);

docRun2.id = docRun1.id;
docRun2.generatedAtIso = docRun1.generatedAtIso;
assert(JSON.stringify(docRun1) === JSON.stringify(docRun2), 'Repeated document generation yields 100% identical block structure');
assert(JSON.stringify(sampleArtifacts) === JSON.stringify(artifactsCopy), 'Input artifact array is unmodified (pure derivation)');

// ── Test Summary ─────────────────────────────────────────────────────────────
console.log(`\n========================================`);
console.log(`Results: ${passedTests} passed, ${failedTests} failed`);
console.log(`========================================\n`);

if (failedTests > 0) {
  process.exit(1);
}
