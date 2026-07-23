import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const RAW_DIR = path.join(ROOT_DIR, 'data', 'mitre', 'raw');
const RAW_FILE = path.join(RAW_DIR, 'enterprise-attack.json');
const VERSION_FILE = path.join(RAW_DIR, 'version.json');

const OFFICIAL_MITRE_URL = 'https://raw.githubusercontent.com/mitre-attack/attack-stix-data/master/enterprise-attack/enterprise-attack.json';

async function fetchMitreData(force = false) {
  console.log('=== Official MITRE ATT&CK Source Acquisition ===');

  if (!fs.existsSync(RAW_DIR)) {
    fs.mkdirSync(RAW_DIR, { recursive: true });
  }

  // Check if raw source already exists and is valid
  if (!force && fs.existsSync(RAW_FILE) && fs.existsSync(VERSION_FILE)) {
    try {
      const stats = fs.statSync(RAW_FILE);
      if (stats.size > 1000000) {
        const rawContent = fs.readFileSync(RAW_FILE, 'utf-8');
        const parsed = JSON.parse(rawContent);
        if (parsed.type === 'bundle' && Array.isArray(parsed.objects)) {
          const versionData = JSON.parse(fs.readFileSync(VERSION_FILE, 'utf-8'));
          console.log(`✓ Local raw MITRE ATT&CK dataset already exists and is valid.`);
          console.log(`  File Size: ${(stats.size / (1024 * 1024)).toFixed(2)} MB`);
          console.log(`  Version/Date: ${versionData.fetchedAt} (${parsed.objects.length} STIX objects)`);
          console.log(`  (Use --force to redownload)`);
          return;
        }
      }
    } catch (err) {
      console.warn('⚠️ Existing raw file invalid or unparseable. Re-downloading...');
    }
  }

  console.log(`Downloading official MITRE ATT&CK STIX 2.1 dataset from:`);
  console.log(`  ${OFFICIAL_MITRE_URL}`);

  try {
    const response = await fetch(OFFICIAL_MITRE_URL);
    if (!response.ok) {
      throw new Error(`HTTP error! Status: ${response.status} ${response.statusText}`);
    }

    const stixText = await response.text();
    const stixBundle = JSON.parse(stixText);

    if (stixBundle.type !== 'bundle' || !Array.isArray(stixBundle.objects)) {
      throw new Error('Downloaded payload is not a valid STIX 2.1 bundle.');
    }

    // Save exact immutable raw copy
    fs.writeFileSync(RAW_FILE, JSON.stringify(stixBundle, null, 2), 'utf-8');

    // Extract version metadata from identity or x-mitre-matrix object
    let attackVersion = 'v16.1'; // Default fallback
    const matrixObj = stixBundle.objects.find(o => o.type === 'x-mitre-matrix');
    if (matrixObj && matrixObj.spec_version) {
      attackVersion = `STIX-${matrixObj.spec_version}`;
    }

    const versionMeta = {
      source: OFFICIAL_MITRE_URL,
      stixType: stixBundle.type,
      specVersion: stixBundle.spec_version || '2.1',
      fetchedAt: new Date().toISOString(),
      objectCount: stixBundle.objects.length,
      fileSizeBytes: fs.statSync(RAW_FILE).size,
      attackVersion
    };

    fs.writeFileSync(VERSION_FILE, JSON.stringify(versionMeta, null, 2), 'utf-8');

    console.log(`✓ Successfully acquired official MITRE ATT&CK dataset!`);
    console.log(`  Saved raw source to: ${path.relative(ROOT_DIR, RAW_FILE)}`);
    console.log(`  Saved version metadata to: ${path.relative(ROOT_DIR, VERSION_FILE)}`);
    console.log(`  STIX Objects: ${stixBundle.objects.length}`);
    console.log(`  File Size: ${(versionMeta.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB`);
  } catch (error) {
    console.error(`❌ Acquisition failed: ${error.message}`);
    process.exit(1);
  }
}

const isForce = process.argv.includes('--force');
fetchMitreData(isForce);
