import { deriveActivityDensity, determineAdaptiveResolution } from '../UI/src/utils/densityUtils.ts';
import { getFindingId } from '../UI/src/utils/findingUtils.ts';

async function testDensityDerivation() {
  console.log('=== Testing Activity Density Derivation Logic ===\n');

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

  // 1. Adaptive Resolution Unit Tests
  assert(determineAdaptiveResolution(0) === '1h', 'Resolution for 0 duration defaults to 1h');
  assert(determineAdaptiveResolution(1800 * 1000) === '1m', 'Resolution for <= 1h duration is 1m');
  assert(determineAdaptiveResolution(12 * 3600 * 1000) === '15m', 'Resolution for <= 24h duration is 15m');
  assert(determineAdaptiveResolution(3 * 86400 * 1000) === '1h', 'Resolution for <= 7d duration is 1h');
  assert(determineAdaptiveResolution(20 * 86400 * 1000) === '6h', 'Resolution for <= 30d duration is 6h');
  assert(determineAdaptiveResolution(100 * 86400 * 1000) === '1d', 'Resolution for <= 365d duration is 1d');
  assert(determineAdaptiveResolution(400 * 86400 * 1000) === '1w', 'Resolution for > 365d duration is 1w');

  // 2. Test Empty Input
  const emptyResult = deriveActivityDensity([]);
  assert(emptyResult.buckets.length === 0, 'Empty input produces 0 buckets');
  assert(emptyResult.totalDatedFindings === 0, 'Empty input yields 0 dated findings');
  assert(emptyResult.totalUndatedFindings === 0, 'Empty input yields 0 undated findings');

  // 3. Test Only Undated Findings
  const undatedFindings = [
    { artifactType: 'LNK', field: 'FileAttributes', value: '0x20', offset: 24, timestamp: null },
    { artifactType: 'PREFETCH', field: 'ExecutableName', value: 'CMD.EXE', offset: 16, timestamp: 'null/unset' }
  ];
  const undatedResult = deriveActivityDensity(undatedFindings);
  assert(undatedResult.buckets.length === 0, 'Only undated findings produce 0 temporal buckets');
  assert(undatedResult.totalUndatedFindings === 2, 'All 2 findings classified as undated');
  assert(undatedResult.totalDatedFindings === 0, '0 dated findings recorded');

  // 4. Test Single & Multiple Timestamps + Bucket Aggregation
  const baseMs = 1700000000000; // 2023-11-14T22:13:20.000Z
  const sampleFindings = [
    {
      timestamp: baseMs,
      artifactType: 'EVTX',
      field: '4624',
      value: 'Successful Logon',
      offset: 100,
      fileHash: 'hash-evtx-1'
    },
    {
      timestamp: baseMs + 30 * 1000, // +30s (22:13:50, same 15m bucket 22:00-22:15)
      artifactType: 'LNK',
      field: 'CreationTime',
      value: '2023-11-14',
      offset: 28,
      fileHash: 'hash-lnk-1'
    },
    {
      timestamp: baseMs + 3600 * 1000, // +1 hour (subsequent 15m bucket)
      artifactType: 'PREFETCH',
      field: 'ExecutableName',
      value: 'POWERSHELL.EXE',
      offset: 16,
      fileHash: 'hash-pf-1'
    },
    {
      timestamp: null,
      artifactType: 'LNK',
      field: 'IconIndex',
      value: '0',
      offset: 56,
      fileHash: 'hash-lnk-1'
    }
  ];

  // Analyst Metadata mock for MITRE tag testing
  const lnkFindingId = getFindingId(sampleFindings[1]);
  const analystMetadata = {
    [lnkFindingId]: { noteText: 'Suspicious LNK creation', mitreTechniques: ['T1059.001', 'T1564'] }
  };

  const originalCopy = JSON.stringify(sampleFindings);
  const result = deriveActivityDensity(sampleFindings, analystMetadata, { resolutionOverride: '15m' });

  // Non-mutation check
  assert(JSON.stringify(sampleFindings) === originalCopy, 'Original findings array is NOT mutated during density derivation');

  // Classification & Duration check
  assert(result.totalDatedFindings === 3, 'Correctly classified 3 dated findings');
  assert(result.totalUndatedFindings === 1, 'Correctly classified 1 undated finding');
  assert(result.timeRange.durationMs === 3600 * 1000, 'Calculated exact 1-hour temporal duration');

  // Buckets structure check
  assert(result.buckets.length > 0, 'Generates temporal buckets');
  const firstBucket = result.buckets[0];
  assert(firstBucket.totalCount === 2, 'First 15m bucket aggregates 2 findings');
  assert(firstBucket.artifactCounts['EVTX'] === 1 && firstBucket.artifactCounts['LNK'] === 1, 'Correct per-artifact breakdown in bucket');
  assert(firstBucket.mitreTechniques.includes('T1059.001'), 'Aggregates MITRE technique T1059.001 in bucket metadata');
  assert(firstBucket.mitreTechniques.includes('T1564'), 'Aggregates MITRE technique T1564 in bucket metadata');

  // Density ratio check
  assert(result.maxBucketCount === 2, 'Identifies max bucket count of 2');
  assert(firstBucket.densityRatio === 1.0, 'First bucket density ratio is 1.0 (peak intensity)');

  // 5. Artifact Filtering in Derivation Layer & Persistent Workspace Artifact Options
  const filteredLnkResult = deriveActivityDensity(sampleFindings, analystMetadata, { artifactFilter: 'LNK' });
  assert(filteredLnkResult.totalDatedFindings === 1, 'Artifact filter LNK yields 1 dated finding');
  assert(filteredLnkResult.totalUndatedFindings === 1, 'Artifact filter LNK yields 1 undated finding');
  assert(filteredLnkResult.activeArtifactTypes.includes('LNK'), 'Active artifact types list includes LNK');
  assert(Object.keys(filteredLnkResult.overallArtifactCounts).length === 3, 'overallArtifactCounts preserves all workspace artifact types (EVTX, LNK, PREFETCH) during single artifact filter');

  console.log(`\n=== Test Results: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

testDensityDerivation();
