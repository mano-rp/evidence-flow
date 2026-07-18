import fs from 'fs';
import path from 'path';
import { detectArtifactType } from '../src/utils/detectArtifactType.js';
import { computeSHA256 } from '../src/utils/computeSHA256.js';
import { parsePrefetch } from '../src/parsers/prefetch/parsePrefetch.js';
import { parseLNK } from '../src/parsers/lnk/parseLNK.js';
import { parseRegistry } from '../src/parsers/registry/parseRegistry.js';
import { parseEVTX } from '../src/parsers/evtx/parseEVTX.js';

async function main() {
  const filePath = process.argv[2];
  if (!filePath) {
    console.error("Error: Please provide the path to an artifact file.");
    console.error("Usage: ./tester.sh <path-to-artifact>");
    process.exit(1);
  }

  if (!fs.existsSync(filePath)) {
    console.error(`Error: File not found: ${filePath}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(filePath);
  const buffer = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);

  // 1. Detect type
  const detection = detectArtifactType(buffer, path.basename(filePath));

  // 2. Compute SHA-256
  const sha256 = await computeSHA256(buffer);

  // 3. Route to parser
  let parserResult;
  try {
    switch (detection.type) {
      case 'LNK':
        parserResult = parseLNK(buffer, path.basename(filePath), sha256);
        break;
      case 'PREFETCH_COMPRESSED':
      case 'PREFETCH_RAW':
        parserResult = parsePrefetch(buffer, path.basename(filePath), sha256, detection.type);
        break;
      case 'REGISTRY':
        parserResult = parseRegistry(buffer, path.basename(filePath), sha256);
        break;
      case 'EVTX':
        parserResult = await parseEVTX(buffer, path.basename(filePath), sha256);
        break;
      default:
        // Conforms to dispatcher unsupported result
        parserResult = {
          status: 'FAILED', // or UNSUPPORTED, but contract Section 4 only lists 'OK' | 'PARTIAL' | 'FAILED'
          fileName: path.basename(filePath),
          fileHash: sha256,
          artifactType: null,
          findings: [],
          errors: [{ field: null, reason: `Unrecognized file signature (detected: ${detection.type})` }]
        };
    }
  } catch (err) {
    parserResult = {
      status: 'FAILED',
      fileName: path.basename(filePath),
      fileHash: sha256,
      artifactType: detection.type === 'UNKNOWN' ? null : (detection.type.startsWith('PREFETCH') ? 'PREFETCH' : detection.type),
      findings: [],
      errors: [{ field: null, reason: `Unhandled exception during parsing: ${err.message}` }]
    };
  }

  // Ensure strict conformance to Section 4 contract fields only
  const contractResult = {
    status: parserResult.status,
    fileName: parserResult.fileName,
    fileHash: parserResult.fileHash,
    artifactType: parserResult.artifactType === 'PREFETCH_COMPRESSED' || parserResult.artifactType === 'PREFETCH_RAW'
      ? 'PREFETCH'
      : parserResult.artifactType,
    findings: parserResult.findings.map(f => ({
      timestamp: f.timestamp,
      artifactType: f.artifactType === 'PREFETCH_COMPRESSED' || f.artifactType === 'PREFETCH_RAW' ? 'PREFETCH' : f.artifactType,
      field: f.field,
      value: f.value,
      offset: f.offset,
      length: f.length,
      significance: f.significance,
      confidence: f.confidence
    })),
    errors: parserResult.errors.map(e => ({
      field: e.field,
      reason: e.reason
    }))
  };

  // Print exact JSON format described in Section 4 of the contract.md
  console.log(JSON.stringify(contractResult, null, 2));

  if (contractResult.status === 'FAILED') {
    process.exit(2);
  } else {
    process.exit(0);
  }
}

main().catch(err => {
  console.error("Fatal error:", err);
  process.exit(1);
});
