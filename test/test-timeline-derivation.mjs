import { deriveTimelineData, parseFindingTimestamp } from '../UI/src/utils/timelineUtils.ts';
import { getFindingId } from '../UI/src/utils/findingUtils.ts';

async function testTimelineDerivation() {
  console.log('=== Testing Timeline Data Derivation ===\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, message) {
    if (condition) {
      console.log(`  ✓ ${message}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${message}`);
      failed++;
    }
  }

  // 1. Timestamp parser tests
  assert(parseFindingTimestamp(1678874400000) === 1678874400000, 'Parses numeric epoch milliseconds');
  assert(parseFindingTimestamp('2023-03-15T10:00:00.000Z') === 1678874400000, 'Parses ISO date string');
  assert(parseFindingTimestamp(null) === null, 'Returns null for null timestamp');
  assert(parseFindingTimestamp('null/unset') === null, 'Returns null for "null/unset" string');
  assert(parseFindingTimestamp(undefined) === null, 'Returns null for undefined timestamp');

  // 2. Sample findings derivation
  const rawFindings = [
    {
      timestamp: 1717252200000, // 2024-06-01T14:30:00.000Z
      artifactType: 'LNK',
      field: 'AccessTime',
      value: '2024-06-01T14:30:00.000Z',
      offset: 36,
      length: 8,
      significance: 'Last access time',
      confidence: 'HIGH',
      fileHash: 'hash-lnk-1',
      fileName: 'sample.lnk'
    },
    {
      timestamp: null,
      artifactType: 'LNK',
      field: 'FileAttributes',
      value: '0x00000020',
      offset: 24,
      length: 4,
      significance: 'File attributes',
      confidence: 'HIGH',
      fileHash: 'hash-lnk-1',
      fileName: 'sample.lnk'
    },
    {
      timestamp: 1678874400000, // 2023-03-15T10:00:00.000Z (Earlier!)
      artifactType: 'LNK',
      field: 'CreationTime',
      value: '2023-03-15T10:00:00.000Z',
      offset: 28,
      length: 8,
      significance: 'Creation time',
      confidence: 'HIGH',
      fileHash: 'hash-lnk-1',
      fileName: 'sample.lnk'
    },
    {
      timestamp: 'null/unset',
      artifactType: 'PREFETCH',
      field: 'ExecutableName',
      value: 'POWERSHELL.EXE',
      offset: 16,
      length: 60,
      significance: 'Executable name',
      confidence: 'HIGH',
      fileHash: 'hash-pf-1',
      fileName: 'POWERSHELL.EXE.pf'
    }
  ];

  const originalCopy = JSON.stringify(rawFindings);
  const result = deriveTimelineData(rawFindings);

  assert(result.totalFindings === 4, 'Total findings count matches input');
  assert(result.datedEvents.length === 2, 'Exactly 2 findings classified as dated events');
  assert(result.undatedFindings.length === 2, 'Exactly 2 findings classified as undated findings');

  // Chronological sorting check
  assert(result.datedEvents[0].timestampMs === 1678874400000, 'Dated events sorted chronologically (earliest first)');
  assert(result.datedEvents[1].timestampMs === 1717252200000, 'Dated events sorted chronologically (latest second)');

  // Provenance & Non-mutation check
  assert(JSON.stringify(rawFindings) === originalCopy, 'Original raw findings array is NOT mutated during derivation');
  assert(result.datedEvents[0].rawFinding === rawFindings[2], 'Preserves exact reference to raw finding');
  assert(result.datedEvents[0].eventId === getFindingId(rawFindings[2]), 'Event ID matches stable getFindingId provenance');

  // Time range calculation
  assert(result.timeRange.minMs === 1678874400000, 'Calculates min timestamp correctly');
  assert(result.timeRange.maxMs === 1717252200000, 'Calculates max timestamp correctly');
  assert(result.timeRange.durationMs === 1717252200000 - 1678874400000, 'Calculates time range duration correctly');

  // Empty state handling
  const emptyResult = deriveTimelineData([]);
  assert(emptyResult.datedEvents.length === 0 && emptyResult.undatedFindings.length === 0, 'Empty findings produce clean empty result');

  console.log(`\n=== Test Results: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

testTimelineDerivation();
