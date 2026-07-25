import assert from 'node:assert';
import {
  createNewCaseObject,
  createTemporaryCaseObject,
  serializeCase,
  deserializeCase,
  migrateCase,
  deriveRecentCaseHeader,
  CURRENT_SCHEMA_VERSION,
} from '../UI/src/utils/caseSerialization.ts';

console.log('\n=== Testing EvidenceFlow Case Domain Model & Serialization ===\n');

let passedCount = 0;
let testCount = 0;

function runTest(name, fn) {
  testCount++;
  try {
    fn();
    console.log(`  ✓ ${name}`);
    passedCount++;
  } catch (err) {
    console.error(`  ❌ ${name}`);
    console.error(err);
  }
}

// 1. Case Object Initialization Test
runTest('Create persistent Case initializes schema v1 with metadata', () => {
  const newCase = createNewCaseObject({
    name: 'Incident 2026-07-25: Workstation Alpha',
    investigator: 'Analyst Jane',
    description: 'Investigating suspicious LNK execution',
    status: 'active',
    tags: ['LNK', 'Workstation'],
  });

  assert.strictEqual(newCase.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.strictEqual(newCase.isTemporary, false);
  assert.strictEqual(newCase.metadata.name, 'Incident 2026-07-25: Workstation Alpha');
  assert.strictEqual(newCase.metadata.investigator, 'Analyst Jane');
  assert.strictEqual(newCase.metadata.status, 'active');
  assert.ok(newCase.metadata.id.startsWith('case_'));
  assert.ok(newCase.metadata.createdAt > 0);
  assert.deepStrictEqual(newCase.evidence, []);
  assert.deepStrictEqual(newCase.findingsData.artifacts, []);
});

runTest('Create temporary investigation initializes in-memory case', () => {
  const tempCase = createTemporaryCaseObject();

  assert.strictEqual(tempCase.schemaVersion, CURRENT_SCHEMA_VERSION);
  assert.strictEqual(tempCase.isTemporary, true);
  assert.strictEqual(tempCase.metadata.status, 'draft');
  assert.ok(tempCase.metadata.id.startsWith('temp_'));
  assert.ok(tempCase.metadata.name.includes('Temporary Investigation'));
});

// 2. Serialization & Deserialization Test
runTest('Serialize and deserialize case round-trip fidelity', () => {
  const original = createNewCaseObject({
    name: 'Test Roundtrip Case',
    investigator: 'Lead Analyst',
  });

  original.evidence.push({
    id: 'hash123',
    fileName: 'security.evtx',
    fileSize: 2048,
    fileType: 'EVTX',
    fileHash: 'hash123',
    addedAt: Date.now(),
  });

  original.analystNotes['finding_1'] = {
    noteText: 'Suspicious logon attempt detected',
    mitreTechniques: ['T1078.003'],
    starred: true,
  };

  const jsonString = serializeCase(original);
  assert.strictEqual(typeof jsonString, 'string');

  const deserialized = deserializeCase(jsonString);
  assert.strictEqual(deserialized.schemaVersion, 1);
  assert.strictEqual(deserialized.metadata.id, original.metadata.id);
  assert.strictEqual(deserialized.metadata.name, 'Test Roundtrip Case');
  assert.strictEqual(deserialized.evidence.length, 1);
  assert.strictEqual(deserialized.evidence[0].fileName, 'security.evtx');
  assert.strictEqual(deserialized.analystNotes['finding_1'].noteText, 'Suspicious logon attempt detected');
  assert.strictEqual(deserialized.analystNotes['finding_1'].starred, true);
});

// 3. Schema Versioning & Migration Readiness
runTest('Migrate case normalizes legacy/partial case payload', () => {
  const partialPayload = {
    schemaVersion: 1,
    metadata: {
      id: 'case_legacy_001',
      name: 'Legacy Case',
    },
    findingsData: {
      artifacts: [{ artifactType: 'LNK', findings: [{ field: 'Target', value: 'cmd.exe' }] }],
    },
  };

  const migrated = migrateCase(partialPayload);
  assert.strictEqual(migrated.schemaVersion, 1);
  assert.strictEqual(migrated.metadata.id, 'case_legacy_001');
  assert.strictEqual(migrated.metadata.status, 'active');
  assert.strictEqual(migrated.metadata.investigator, '');
  assert.deepStrictEqual(migrated.evidence, []);
  assert.strictEqual(migrated.findingsData.artifacts.length, 1);
  assert.deepStrictEqual(migrated.analystNotes, {});
});

// 4. Metrics & Recent Case Header Derivation
runTest('Derive recent case header summarizes metrics accurately', () => {
  const testCase = createNewCaseObject({ name: 'Header Test Case' });

  testCase.evidence.push({
    id: 'h1',
    fileName: 'sample.lnk',
    fileSize: 500,
    fileType: 'LNK',
    fileHash: 'h1',
    addedAt: Date.now(),
  });

  testCase.findingsData.artifacts = [
    {
      artifactType: 'LNK',
      findings: [
        { field: 'Field 1', value: 'Val 1' },
        { field: 'Field 2', value: 'Val 2' },
      ],
    },
  ];

  testCase.analystNotes = {
    'finding_1': { noteText: 'First note', mitreTechniques: [], starred: true },
    'finding_2': { noteText: '', mitreTechniques: [], starred: true },
    'finding_3': { noteText: 'Second note', mitreTechniques: [], starred: false },
  };

  const header = deriveRecentCaseHeader(testCase);
  assert.strictEqual(header.name, 'Header Test Case');
  assert.strictEqual(header.evidenceCount, 1);
  assert.strictEqual(header.findingCount, 2);
  assert.strictEqual(header.noteCount, 2);
  assert.strictEqual(header.starredCount, 2);
});

console.log(`\n========================================`);
console.log(`Results: ${passedCount} passed, ${testCount - passedCount} failed`);
console.log(`========================================\n`);

if (passedCount !== testCount) {
  process.exit(1);
}
