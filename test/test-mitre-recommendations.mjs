import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseLNK } from '../src/parsers/lnk/parseLNK.js';
import { parsePrefetch } from '../src/parsers/prefetch/parsePrefetch.js';
import { getRecommendationsForFinding } from '../UI/src/services/mitreRecommendationEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const ATTACK_DATA_FILE = path.join(ROOT_DIR, 'UI', 'src', 'data', 'mitre', 'attack-data.json');

function toArrayBuffer(nodeBuf) {
  return nodeBuf.buffer.slice(nodeBuf.byteOffset, nodeBuf.byteOffset + nodeBuf.byteLength);
}

async function testRecommendationEngine() {
  console.log('=== Testing MITRE ATT&CK Recommendation Engine ===\n');

  if (!fs.existsSync(ATTACK_DATA_FILE)) {
    console.error(`❌ attack-data.json missing at ${ATTACK_DATA_FILE}`);
    process.exit(1);
  }

  const attackData = JSON.parse(fs.readFileSync(ATTACK_DATA_FILE, 'utf-8'));
  const validTechIds = new Set(attackData.techniques.map(t => t.id));

  console.log(`✓ Loaded ${validTechIds.size} valid ATT&CK techniques from local database.\n`);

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

  // Test 1: LNK PowerShell rule trigger
  const lnkPowerShellFinding = {
    artifactType: 'LNK',
    field: 'CommandLineArguments',
    value: '-enc AAAA== powershell',
    offset: 245,
    length: 20,
    timestamp: null,
    significance: 'CommandLineArguments',
    confidence: 'HIGH'
  };
  const lnkRecs = getRecommendationsForFinding(lnkPowerShellFinding, 'lnk-1', []);
  assert(lnkRecs.some(r => r.techniqueId === 'T1059.001'), 'LNK PowerShell finding triggers T1059.001');

  // Test 2: LNK Concealed Window Launch rule trigger
  const lnkConcealedFinding = {
    artifactType: 'LNK',
    field: 'ShowCommand',
    value: 'SW_SHOWMINNOACTIVE',
    offset: 60,
    length: 4,
    timestamp: null,
    significance: 'ShowCommand',
    confidence: 'HIGH'
  };
  const lnkConcealedRecs = getRecommendationsForFinding(lnkConcealedFinding, 'lnk-2', []);
  assert(lnkConcealedRecs.some(r => r.techniqueId === 'T1564'), 'LNK ShowCommand SW_SHOWMINNOACTIVE triggers T1564');

  // Test 3: LNK Removable Drive Target rule trigger
  const lnkRemovableFinding = {
    artifactType: 'LNK',
    field: 'DriveType',
    value: 'DRIVE_REMOVABLE',
    offset: 112,
    length: 4,
    timestamp: null,
    significance: 'DriveType',
    confidence: 'HIGH'
  };
  const lnkRemovableRecs = getRecommendationsForFinding(lnkRemovableFinding, 'lnk-3', []);
  assert(lnkRemovableRecs.some(r => r.techniqueId === 'T1091'), 'LNK DRIVE_REMOVABLE triggers T1091');

  // Test 4: Prefetch POWERSHELL.EXE rule trigger from real prefetch sample
  const pfPath = path.join(ROOT_DIR, 'test', 'prefetch_samples', 'POWERSHELL.EXE-022A1004.pf');
  const pfBuf = fs.readFileSync(pfPath);
  const pfResult = parsePrefetch(toArrayBuffer(pfBuf), 'POWERSHELL.EXE-022A1004.pf', 'hash-pf');
  const execNameFinding = pfResult.findings.find(f => f.field === 'ExecutableName');
  assert(Boolean(execNameFinding), 'Real Prefetch sample yields ExecutableName finding');
  const pfRecs = getRecommendationsForFinding(execNameFinding, 'pf-exec', []);
  assert(pfRecs.some(r => r.techniqueId === 'T1059.001'), 'Real Prefetch POWERSHELL.EXE finding triggers T1059.001');

  // Test 5: EVTX Event 4720 rule trigger
  const evtxAccountFinding = {
    artifactType: 'EVTX',
    field: '4720',
    value: JSON.stringify({ EventID: 4720 }),
    offset: 102,
    length: 0,
    timestamp: null,
    significance: 'User Account Created',
    confidence: 'HIGH'
  };
  const evtxRecs = getRecommendationsForFinding(evtxAccountFinding, 'evtx-4720', []);
  assert(evtxRecs.some(r => r.techniqueId === 'T1136.001'), 'EVTX Event 4720 triggers T1136.001');

  // Test 6: Benign LNK file (sample_test.lnk) yields 0 recommendations
  const lnkPath = path.join(ROOT_DIR, 'test', 'sample_test.lnk');
  const lnkBuf = fs.readFileSync(lnkPath);
  const lnkResult = parseLNK(toArrayBuffer(lnkBuf), 'sample_test.lnk', 'hash-lnk');
  let benignLNKRecCount = 0;
  lnkResult.findings.forEach(f => {
    const recs = getRecommendationsForFinding(f, 'benign-lnk', []);
    benignLNKRecCount += recs.length;
  });
  assert(benignLNKRecCount === 0, 'Benign sample_test.lnk produces 0 recommendations');

  // Test 7: Exclude already attached techniques
  const attachedTechs = ['T1059.001'];
  const excludedRecs = getRecommendationsForFinding(lnkPowerShellFinding, 'lnk-1', attachedTechs);
  assert(!excludedRecs.some(r => r.techniqueId === 'T1059.001'), 'Already attached technique T1059.001 is correctly excluded');

  console.log(`\n=== Test Results: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

testRecommendationEngine();
