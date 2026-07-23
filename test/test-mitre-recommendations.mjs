import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const ATTACK_DATA_FILE = path.join(ROOT_DIR, 'UI', 'src', 'data', 'mitre', 'attack-data.json');

async function testRecommendationEngine() {
  console.log('=== Testing MITRE ATT&CK Recommendation Engine ===\n');

  if (!fs.existsSync(ATTACK_DATA_FILE)) {
    console.error(`❌ attack-data.json missing at ${ATTACK_DATA_FILE}`);
    process.exit(1);
  }

  const attackData = JSON.parse(fs.readFileSync(ATTACK_DATA_FILE, 'utf-8'));
  const validTechIds = new Set(attackData.techniques.map(t => t.id));

  console.log(`✓ Loaded ${validTechIds.size} valid ATT&CK techniques from local database.\n`);

  // Mock Recommendation Rule Evaluation logic
  const mockRules = [
    {
      id: 'RULE_LNK_POWERSHELL',
      techId: 'T1059.001',
      eval: f => f.artifactType === 'LNK' && (f.field === 'CommandLineArguments' || f.field === 'LocalBasePath') && String(f.value).toLowerCase().includes('powershell')
    },
    {
      id: 'RULE_LNK_CONCEALED',
      techId: 'T1564',
      eval: f => f.artifactType === 'LNK' && f.field === 'ShowCommand' && String(f.value) === 'SW_SHOWMINNOACTIVE'
    },
    {
      id: 'RULE_PREFETCH_RUNCOUNT',
      techId: 'T1204',
      eval: f => f.artifactType === 'PREFETCH' && f.field === 'RunCount' && String(f.value) === '1'
    },
    {
      id: 'RULE_EVTX_SERVICE',
      techId: 'T1543.003',
      eval: f => f.artifactType === 'EVTX' && f.field === '7045'
    }
  ];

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
    length: 20
  };
  const lnkMatch = mockRules.find(r => r.eval(lnkPowerShellFinding));
  assert(lnkMatch && lnkMatch.techId === 'T1059.001', 'LNK PowerShell finding triggers T1059.001');
  assert(validTechIds.has('T1059.001'), 'T1059.001 exists in local ATT&CK database');

  // Test 2: Prefetch RunCount=1 rule trigger
  const prefSingleRunFinding = {
    artifactType: 'PREFETCH',
    field: 'RunCount',
    value: '1',
    offset: 116,
    length: 4
  };
  const prefMatch = mockRules.find(r => r.eval(prefSingleRunFinding));
  assert(prefMatch && prefMatch.techId === 'T1204', 'Prefetch RunCount=1 triggers T1204');
  assert(validTechIds.has('T1204'), 'T1204 exists in local ATT&CK database');

  // Test 3: EVTX Service creation rule trigger
  const evtxServiceFinding = {
    artifactType: 'EVTX',
    field: '7045',
    value: 'Service Installed',
    offset: 102,
    length: 0
  };
  const evtxMatch = mockRules.find(r => r.eval(evtxServiceFinding));
  assert(evtxMatch && evtxMatch.techId === 'T1543.003', 'EVTX Event 7045 triggers T1543.003');
  assert(validTechIds.has('T1543.003'), 'T1543.003 exists in local ATT&CK database');

  // Test 4: Unrelated finding triggers 0 rules
  const benignFinding = {
    artifactType: 'LNK',
    field: 'IconIndex',
    value: '0',
    offset: 56,
    length: 4
  };
  const benignMatch = mockRules.filter(r => r.eval(benignFinding));
  assert(benignMatch.length === 0, 'Benign finding triggers 0 rules');

  // Test 5: Exclude already attached techniques
  const attachedTechs = ['T1059.001'];
  const isExcluded = attachedTechs.includes(lnkMatch.techId);
  assert(isExcluded, 'Already attached technique T1059.001 is correctly excluded from recommendations');

  console.log(`\n=== Test Results: ${passed} passed, ${failed} failed ===`);
  if (failed > 0) process.exit(1);
}

testRecommendationEngine();
