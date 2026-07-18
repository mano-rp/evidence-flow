import fs from 'fs';
import path from 'path';
import { detectArtifactType } from '../src/utils/detectArtifactType.js';
import { computeSHA256 } from '../src/utils/computeSHA256.js';
import { parsePrefetch } from '../src/parsers/prefetch/parsePrefetch.js';
import { parseLNK } from '../src/parsers/lnk/parseLNK.js';
import { parseRegistry } from '../src/parsers/registry/parseRegistry.js';

// Color utilities for terminal
const colors = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  magenta: '\x1b[35m',
  cyan: '\x1b[36m',
  red: '\x1b[31m',
  bgRed: '\x1b[41m',
  bgGreen: '\x1b[42m',
  bgYellow: '\x1b[43m'
};

async function main() {
  const filePath = process.argv[2];
  if (!filePath) {
    console.error(`${colors.red}${colors.bold}Error:${colors.reset} Please provide the path to an artifact file.`);
    console.error(`Usage: ./tester.sh <path-to-artifact>`);
    process.exit(1);
  }

  if (!fs.existsSync(filePath)) {
    console.error(`${colors.red}${colors.bold}Error:${colors.reset} File not found: ${filePath}`);
    process.exit(1);
  }

  console.log(`${colors.cyan}${colors.bold}=== EvidenceFlow Forensic Artifact Tester ===${colors.reset}`);
  console.log(`${colors.dim}Target File:${colors.reset} ${path.resolve(filePath)}`);

  const stats = fs.statSync(filePath);
  const sizeBytes = stats.size;
  console.log(`${colors.dim}File Size  :${colors.reset} ${sizeBytes} bytes`);

  const raw = fs.readFileSync(filePath);
  const buffer = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);

  // 1. Detection
  console.log(`\n${colors.bold}1. Identifying Artifact Type...${colors.reset}`);
  const detection = detectArtifactType(buffer, path.basename(filePath));
  
  const typeColor = detection.type === 'UNKNOWN' ? colors.red : colors.green;
  console.log(`   - ${colors.bold}Detected Type:${colors.reset} ${typeColor}${detection.type}${colors.reset}`);
  console.log(`   - ${colors.bold}Confidence   :${colors.reset} ${detection.confidence === 'HIGH' ? colors.green : colors.yellow}${detection.confidence}${colors.reset}`);
  console.log(`   - ${colors.bold}Method       :${colors.reset} ${colors.cyan}${detection.method}${colors.reset}`);

  // 2. Hashing
  console.log(`\n${colors.bold}2. Computing SHA-256 Digest...${colors.reset}`);
  const sha256 = await computeSHA256(buffer);
  console.log(`   - ${colors.bold}SHA-256:${colors.reset} ${colors.magenta}${sha256}${colors.reset}`);

  // 3. Routing & Parsing
  console.log(`\n${colors.bold}3. Routing and Parsing Artifact...${colors.reset}`);
  let result;
  
  try {
    switch (detection.type) {
      case 'LNK':
        result = parseLNK(buffer, path.basename(filePath), sha256);
        break;
      case 'PREFETCH_COMPRESSED':
      case 'PREFETCH_RAW':
        result = parsePrefetch(buffer, path.basename(filePath), sha256, detection.type);
        break;
      case 'REGISTRY':
        result = parseRegistry(buffer, path.basename(filePath), sha256);
        break;
      default:
        result = {
          status: 'UNSUPPORTED',
          fileName: path.basename(filePath),
          fileHash: sha256,
          artifactType: null,
          detectionMethod: detection.method,
          findings: [],
          errors: [{ field: null, reason: `No parser available for artifact type '${detection.type}'` }]
        };
    }
  } catch (err) {
    result = {
      status: 'FAILED',
      fileName: path.basename(filePath),
      fileHash: sha256,
      artifactType: null,
      detectionMethod: detection.method,
      findings: [],
      errors: [{ field: null, reason: `Unhandled exception during parsing: ${err.message}\n${err.stack}` }]
    };
  }

  // 4. Reporting results
  console.log(`\n${colors.bold}4. Parsing Report Summary${colors.reset}`);
  console.log(`   ---------------------------------------`);
  
  let statusColor = colors.red;
  if (result.status === 'OK') statusColor = colors.green;
  else if (result.status === 'PARTIAL') statusColor = colors.yellow;
  
  console.log(`   - ${colors.bold}Parser Status   :${colors.reset} ${statusColor}${colors.bold}${result.status}${colors.reset}`);
  console.log(`   - ${colors.bold}Decoded Findings:${colors.reset} ${colors.bold}${result.findings.length}${colors.reset} entries`);
  console.log(`   - ${colors.bold}Errors surfaced :${colors.reset} ${colors.bold}${result.errors.length}${colors.reset} entries`);
  console.log(`   ---------------------------------------`);

  if (result.errors.length > 0) {
    console.log(`\n${colors.red}${colors.bold}Errors / Warnings Surfaced during parsing:${colors.reset}`);
    result.errors.forEach((err, idx) => {
      const fieldInfo = err.field ? `[Field: ${err.field}] ` : '';
      console.log(`   ${idx + 1}. ${colors.yellow}${fieldInfo}${colors.reset}${err.reason}`);
    });
  }

  if (result.findings.length > 0) {
    console.log(`\n${colors.green}${colors.bold}Decoded Findings Table:${colors.reset}`);
    console.log(
      `${colors.bold}${'Field'.padEnd(20)} | ${'Value'.padEnd(45)} | ${'Offset'.padEnd(8)} | ${'Len'.padEnd(5)} | ${'Significance'}${colors.reset}`
    );
    console.log(`-`.repeat(100));

    result.findings.forEach(f => {
      let valDisplay = f.value;
      if (valDisplay.length > 45) {
        valDisplay = valDisplay.slice(0, 42) + '...';
      }
      
      const fieldStr = colors.cyan + f.field.padEnd(20) + colors.reset;
      const valStr = colors.yellow + valDisplay.padEnd(45) + colors.reset;
      const offsetStr = String(f.offset).padEnd(8);
      const lenStr = String(f.length).padEnd(5);
      const sigStr = colors.dim + f.significance + colors.reset;
      
      console.log(`${fieldStr} | ${valStr} | ${offsetStr} | ${lenStr} | ${sigStr}`);
    });
  }

  console.log(`\n${colors.cyan}${colors.bold}=== Test Execution Finished ===${colors.reset}`);
  if (result.status === 'FAILED') {
    process.exit(2);
  } else if (result.status === 'UNSUPPORTED') {
    process.exit(3);
  } else {
    process.exit(0);
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
