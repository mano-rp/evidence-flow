import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const RAW_FILE = path.join(ROOT_DIR, 'data', 'mitre', 'raw', 'enterprise-attack.json');
const VERSION_RAW_FILE = path.join(ROOT_DIR, 'data', 'mitre', 'raw', 'version.json');

const OUTPUT_DIR = path.join(ROOT_DIR, 'UI', 'src', 'data', 'mitre');
const OUTPUT_DATA_FILE = path.join(OUTPUT_DIR, 'attack-data.json');
const OUTPUT_VERSION_FILE = path.join(OUTPUT_DIR, 'attack-version.json');

function cleanDescription(desc = '') {
  if (!desc) return '';
  // Strip markdown links [Text](URL) -> Text
  let text = desc.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  // Strip HTML tags if any
  text = text.replace(/<[^>]*>/g, '');
  // Collapse whitespace
  text = text.replace(/\s+/g, ' ').trim();
  // Truncate to a reasonable length for browser memory efficiency (max 300 chars for list views)
  if (text.length > 350) {
    text = text.slice(0, 347) + '...';
  }
  return text;
}

function buildMitreDatabase() {
  console.log('=== Building Compact ATT&CK Application Dataset ===');

  if (!fs.existsSync(RAW_FILE)) {
    console.error(`❌ Raw file missing: ${RAW_FILE}`);
    console.error(`Run "npm run fetch:mitre" first.`);
    process.exit(1);
  }

  const rawData = JSON.parse(fs.readFileSync(RAW_FILE, 'utf-8'));
  const versionMeta = fs.existsSync(VERSION_RAW_FILE) 
    ? JSON.parse(fs.readFileSync(VERSION_RAW_FILE, 'utf-8'))
    : { fetchedAt: new Date().toISOString() };

  const objects = rawData.objects || [];

  // 1. Extract Tactics Map
  const tacticsMap = new Map(); // shortName -> { name, description }
  for (const obj of objects) {
    if (obj.type === 'x-mitre-tactic' && !obj.x_mitre_deprecated && !obj.revoked) {
      tacticsMap.set(obj.x_mitre_shortname, {
        name: obj.name,
        description: cleanDescription(obj.description),
      });
    }
  }

  // 2. Extract Sub-technique relationships
  // subtechnique-of: source_ref (subtechnique STIX ID) -> target_ref (parent STIX ID)
  const subToParentMap = new Map(); // subtechniqueStixId -> parentStixId
  const parentToSubMap = new Map(); // parentStixId -> Array of subtechniqueStixId

  for (const obj of objects) {
    if (
      obj.type === 'relationship' &&
      obj.relationship_type === 'subtechnique-of' &&
      !obj.x_mitre_deprecated &&
      !obj.revoked
    ) {
      subToParentMap.set(obj.source_ref, obj.target_ref);
      if (!parentToSubMap.has(obj.target_ref)) {
        parentToSubMap.set(obj.target_ref, []);
      }
      parentToSubMap.get(obj.target_ref).push(obj.source_ref);
    }
  }

  // 3. Extract Attack Patterns (Techniques)
  const stixIdToTechnique = new Map();
  const techniquesList = [];

  for (const obj of objects) {
    if (obj.type === 'attack-pattern' && !obj.x_mitre_deprecated && !obj.revoked) {
      const mitreRef = (obj.external_references || []).find(
        ref => ref.source_name === 'mitre-attack' && ref.external_id
      );

      if (!mitreRef) continue;

      const techId = mitreRef.external_id; // e.g. T1204 or T1204.002
      const isSub = !!obj.x_mitre_is_subtechnique;

      const tactics = (obj.kill_chain_phases || [])
        .filter(phase => phase.kill_chain_name === 'mitre-attack')
        .map(phase => phase.phase_name);

      const tacticNames = tactics.map(t => tacticsMap.get(t)?.name || t);

      const techObj = {
        stixId: obj.id,
        id: techId,
        name: obj.name,
        isSubtechnique: isSub,
        tactics,
        tacticNames,
        platforms: obj.x_mitre_platforms || [],
        description: cleanDescription(obj.description),
        url: mitreRef.url || `https://attack.mitre.org/techniques/${techId.replace('.', '/')}`,
      };

      stixIdToTechnique.set(obj.id, techObj);
    }
  }

  // 4. Resolve Parent/Sub-technique relationships & Full Names
  const finalTechniques = [];
  let parentCount = 0;
  let subCount = 0;

  for (const [stixId, techObj] of stixIdToTechnique.entries()) {
    if (techObj.isSubtechnique) {
      subCount++;
      const parentStixId = subToParentMap.get(stixId);
      const parentTech = stixIdToTechnique.get(parentStixId);
      if (parentTech) {
        techObj.parentId = parentTech.id;
        techObj.parentName = parentTech.name;
        techObj.fullName = `${parentTech.name}: ${techObj.name}`;
      } else {
        techObj.fullName = techObj.name;
      }
    } else {
      parentCount++;
      techObj.fullName = techObj.name;
      const subStixIds = parentToSubMap.get(stixId) || [];
      const subIds = subStixIds
        .map(subStixId => stixIdToTechnique.get(subStixId)?.id)
        .filter(Boolean);
      if (subIds.length > 0) {
        techObj.subtechniqueIds = subIds;
      }
    }

    // Strip internal stixId from final application export
    const { stixId: _, ...cleanTech } = techObj;
    finalTechniques.push(cleanTech);
  }

  // Sort techniques deterministically by ID (T1001, T1001.001, etc.)
  finalTechniques.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));

  // Ensure output directory exists
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  const outputPayload = {
    tactics: Array.from(tacticsMap.entries()).map(([shortName, val]) => ({
      shortName,
      name: val.name,
    })),
    techniques: finalTechniques,
  };

  fs.writeFileSync(OUTPUT_DATA_FILE, JSON.stringify(outputPayload), 'utf-8');

  const appVersionMeta = {
    generatedAt: new Date().toISOString(),
    stixObjectCount: objects.length,
    techniqueCount: finalTechniques.length,
    parentTechniqueCount: parentCount,
    subTechniqueCount: subCount,
    tacticCount: tacticsMap.size,
    fetchedAt: versionMeta.fetchedAt,
    attackVersion: versionMeta.attackVersion || 'Enterprise ATT&CK',
    datasetSizeBytes: fs.statSync(OUTPUT_DATA_FILE).size,
  };

  fs.writeFileSync(OUTPUT_VERSION_FILE, JSON.stringify(appVersionMeta, null, 2), 'utf-8');

  console.log(`✓ Transformation complete!`);
  console.log(`  Output Dataset: ${path.relative(ROOT_DIR, OUTPUT_DATA_FILE)}`);
  console.log(`  Dataset Size: ${(appVersionMeta.datasetSizeBytes / 1024).toFixed(2)} KB (compressed from 44.5 MB raw STIX)`);
  console.log(`  Techniques Extracted: ${finalTechniques.length} (${parentCount} parent, ${subCount} sub-techniques)`);
  console.log(`  Tactics Extracted: ${tacticsMap.size}`);
}

buildMitreDatabase();
