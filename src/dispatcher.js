import { detectArtifactType } from './utils/detectArtifactType.js';
import { computeSHA256 } from './utils/computeSHA256.js';
import { parseLNK } from './parsers/lnk/parseLNK.js';
import { parsePrefetch } from './parsers/prefetch/parsePrefetch.js';
import { parseRegistry } from './parsers/registry/parseRegistry.js';
import { parseEVTX } from './parsers/evtx/parseEVTX.js';
import { parseSteg } from './parsers/steg/parseSteg.js';

function buildUnsupportedResult(fileName, fileHash, method) {
  return {
    status: 'UNSUPPORTED',
    fileName,
    fileHash,
    artifactType: null,
    detectionMethod: method,
    findings: [],
    errors: [
      {
        field: null,
        reason: 'Unrecognized file signature — file does not match any supported ' +
          'artifact format (LNK, Prefetch, Registry hive, EVTX, Image/Steg). ' +
          `Detection method attempted: ${method}.`,
      },
    ],
  };
}

function injectLowConfidenceWarning(parserResult) {
  return {
    ...parserResult,
    errors: [
      {
        field: null,
        reason: '[LOW CONFIDENCE] File was identified by extension fallback, not magic bytes. ' +
          'The file header did not match the expected signature. ' +
          'Parsing was attempted but results should be treated with caution.',
      },
      ...parserResult.errors,
    ],
  };
}

export async function parseArtifact(file) {
  let buffer;
  try {
    buffer = await file.arrayBuffer();
  } catch (readError) {
    return {
      status: 'FAILED',
      fileName: file.name,
      fileHash: null,
      artifactType: null,
      detectionMethod: 'NONE',
      findings: [],
      errors: [
        {
          field: null,
          reason: `Failed to read file into memory: ${readError.message}`,
        },
      ],
    };
  }

  const { type, confidence, method } = detectArtifactType(buffer, file.name, file.type);
  const fileHash = await computeSHA256(buffer);
  let result;

  switch (type) {
    case 'LNK':
      result = parseLNK(buffer, file.name, fileHash);
      break;
    case 'PREFETCH_COMPRESSED':
    case 'PREFETCH_RAW':
      result = parsePrefetch(buffer, file.name, fileHash, type);
      break;
    case 'REGISTRY':
      result = parseRegistry(buffer, file.name, fileHash);
      break;
    case 'EVTX':
      result = await parseEVTX(buffer, file.name, fileHash);
      break;
    case 'IMAGE_PNG':
    case 'IMAGE_JPEG':
    case 'IMAGE_BMP':
    case 'IMAGE_GIF':
      result = await parseSteg(buffer, file.name, fileHash, type);
      break;
    case 'UNKNOWN':
    default:
      return buildUnsupportedResult(file.name, fileHash, method);
  }

  result.detectionMethod = method;
  if (confidence === 'LOW') {
    result = injectLowConfidenceWarning(result);
  }

  return result;
}

