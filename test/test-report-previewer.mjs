import { deriveWorkspaceAnalysis } from '../UI/src/services/analysisService.ts';
import { createDefaultReportConfig } from '../UI/src/services/reportService.ts';
import { generateReportDocument } from '../UI/src/services/reportGenerator.ts';

console.log('=== Testing Report Previewer Data Pipeline & Block Rendering ===\n');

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
  fileName: 'shortcut.lnk',
  fileHash: 'hash-lnk-999',
  artifactType: 'LNK',
  status: 'OK',
  fileSize: 2048,
  durationMs: 10,
  detectionMethod: 'MAGIC_BYTES',
  findings: [
    {
      timestamp: 1717250400000,
      artifactType: 'LNK',
      field: 'CommandLineArguments',
      value: 'powershell.exe -e aW52b2tl',
      offset: 120,
      length: 24,
      significance: 'PowerShell execution',
      confidence: 'HIGH',
    },
  ],
};

const samplePrefetchArtifact = {
  fileName: 'POWERSHELL.EXE-11223344.pf',
  fileHash: 'hash-pf-888',
  artifactType: 'PREFETCH',
  status: 'OK',
  fileSize: 8192,
  durationMs: 15,
  detectionMethod: 'MAGIC_BYTES',
  findings: [
    {
      timestamp: 1717250410000,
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
const sampleLnkFindingId = 'hash-lnk-999-CommandLineArguments-120';
const sampleAnalystMetadata = {
  [sampleLnkFindingId]: {
    noteText: 'PowerShell payload launcher.',
    starred: true,
    mitreTechniques: ['T1059.001'],
  },
};

const sampleAnalysis = deriveWorkspaceAnalysis(sampleArtifacts, sampleAnalystMetadata);
const overallConfig = createDefaultReportConfig('OVERALL_INVESTIGATION');
const doc = generateReportDocument(sampleAnalysis, overallConfig, sampleArtifacts, sampleAnalystMetadata);

// ── 1. Document Structure Test ────────────────────────────────────────────────
console.log('1. Report Previewer Document Structure Test');
assert(doc.title.length > 0, 'Report document has non-empty title');
assert(doc.sections.length > 0, 'Report document has rendered sections');
assert(doc.summary.totalSectionsIncluded === doc.sections.length, 'Summary section count matches rendered sections');

// ── 2. Block Type Diversity Test ─────────────────────────────────────────────
console.log('\n2. Block Type Diversity Test');
const allBlocks = doc.sections.flatMap((s) => s.blocks);
const blockTypes = new Set(allBlocks.map((b) => b.type));

assert(blockTypes.has('PARAGRAPH'), 'Contains PARAGRAPH blocks');
assert(blockTypes.has('METRICS_GRID'), 'Contains METRICS_GRID blocks');
assert(blockTypes.has('EVIDENCE_TABLE'), 'Contains EVIDENCE_TABLE blocks');
assert(blockTypes.has('FINDING_RECORD'), 'Contains FINDING_RECORD blocks');
assert(blockTypes.has('TECHNIQUE_RECORD'), 'Contains TECHNIQUE_RECORD blocks');
assert(blockTypes.has('CORRELATION_RECORD'), 'Contains CORRELATION_RECORD blocks');

// ── 3. Attribution & Provenance Preservation Test ─────────────────────────────
console.log('\n3. Attribution & Provenance Preservation Test');
const paragraphs = allBlocks.filter((b) => b.type === 'PARAGRAPH');
assert(paragraphs.length > 0, 'Document contains paragraphs with attribution tags');
const attributions = new Set(paragraphs.map((p) => p.attribution));
assert(attributions.has('GENERATED_SUMMARY') || attributions.has('PARSER_FACT'), 'Paragraphs contain valid attribution tags');

const findingRecords = allBlocks.filter((b) => b.type === 'FINDING_RECORD');
assert(findingRecords.length > 0, 'Document contains itemized FINDING_RECORD blocks');
if (findingRecords.length > 0) {
  const fRec = findingRecords[0];
  assert(Boolean(fRec.findingId), 'FINDING_RECORD contains valid findingId for Inspector selection');
  assert(Boolean(fRec.provenance), 'FINDING_RECORD contains provenance object');
}

// ── Test Summary ─────────────────────────────────────────────────────────────
console.log(`\n========================================`);
console.log(`Results: ${passedTests} passed, ${failedTests} failed`);
console.log(`========================================\n`);

if (failedTests > 0) {
  process.exit(1);
}
