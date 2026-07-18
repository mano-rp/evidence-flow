/**
 * dispatcher.js
 * -------------
 * Central entry point for all artifact parsing in the EvidenceFlow workbench.
 *
 * HOW IT WORKS:
 *  1. Reads the file into an ArrayBuffer.
 *  2. Detects the artifact type via magic bytes (extension fallback if needed).
 *  3. Computes the SHA-256 hash ONCE — parsers do NOT recompute this.
 *  4. Routes to the correct parser function.
 *  5. Returns the unified result shape defined in Section 4 of the contract.
 *
 * Contract reference: Section 3 — "The Dispatcher — Single Entry Point"
 *
 * RULE: Nobody calls parseLNK / parsePrefetch / parseRegistry directly.
 *       All files go through parseArtifact().
 *
 * Exported function:
 *   parseArtifact(file) → Promise<ParseResult>
 *
 * ParseResult shape (defined in Section 4 of the contract):
 * {
 *   status:       'OK' | 'PARTIAL' | 'FAILED' | 'UNSUPPORTED',
 *   fileName:     string,
 *   fileHash:     string,       // SHA-256 hex
 *   artifactType: string|null,  // 'LNK' | 'PREFETCH' | 'REGISTRY' | null
 *   detectionMethod: string,    // 'MAGIC_BYTES' | 'EXTENSION_FALLBACK' | 'NONE'
 *   findings:     Finding[],
 *   errors:       ParseError[]
 * }
 */

import { detectArtifactType } from './utils/detectArtifactType.js';
import { computeSHA256       } from './utils/computeSHA256.js';
import { parseLNK            } from './parsers/lnk/parseLNK.js';
import { parsePrefetch       } from './parsers/prefetch/parsePrefetch.js';
import { parseRegistry       } from './parsers/registry/parseRegistry.js';

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Build a standardised UNSUPPORTED result when no parser can handle the file.
 *
 * @param {string} fileName
 * @param {string} fileHash
 * @param {string} method    - Detection method that was used
 * @returns {ParseResult}
 */
function buildUnsupportedResult(fileName, fileHash, method) {
  return {
    status:          'UNSUPPORTED',
    fileName,
    fileHash,
    artifactType:    null,
    detectionMethod: method,
    findings:        [],
    errors: [
      {
        field:  null,
        reason: 'Unrecognized file signature — file does not match any supported ' +
                'artifact format (LNK, Prefetch, Registry hive). ' +
                `Detection method attempted: ${method}.`,
      },
    ],
  };
}

/**
 * Build a result that flags a LOW-confidence detection to the analyst.
 * Injects a warning into errors[] without marking the parse as FAILED.
 * The parser's own status ('OK' / 'PARTIAL' / 'FAILED') is preserved.
 *
 * @param {ParseResult} parserResult - Result returned by the individual parser
 * @returns {ParseResult}
 */
function injectLowConfidenceWarning(parserResult) {
  return {
    ...parserResult,
    errors: [
      {
        field:  null,
        reason: '[LOW CONFIDENCE] File was identified by extension fallback, not magic bytes. ' +
                'The file header did not match the expected signature. ' +
                'Parsing was attempted but results should be treated with caution.',
      },
      ...parserResult.errors,
    ],
  };
}

// ---------------------------------------------------------------------------
// Public dispatcher
// ---------------------------------------------------------------------------

/**
 * Parse a forensic artifact file.
 *
 * This is the ONLY function the UI / Worker should call.
 * It handles detection, hashing, routing, and result normalisation.
 *
 * @param   {File}           file - A browser File object (from drag-drop or file input)
 * @returns {Promise<ParseResult>}
 */
export async function parseArtifact(file) {
  // ------------------------------------------------------------------
  // Step 1: Read the file into a raw ArrayBuffer
  // ------------------------------------------------------------------
  let buffer;
  try {
    buffer = await file.arrayBuffer();
  } catch (readError) {
    // Cannot even read the file — return a minimal FAILED result
    return {
      status:          'FAILED',
      fileName:        file.name,
      fileHash:        null,
      artifactType:    null,
      detectionMethod: 'NONE',
      findings:        [],
      errors: [
        {
          field:  null,
          reason: `Failed to read file into memory: ${readError.message}`,
        },
      ],
    };
  }

  // ------------------------------------------------------------------
  // Step 2: Detect artifact type (magic bytes → extension fallback)
  // ------------------------------------------------------------------
  const { type, confidence, method } = detectArtifactType(buffer, file.name);

  // ------------------------------------------------------------------
  // Step 3: Compute SHA-256 hash ONCE — passed into parsers, not recomputed
  // ------------------------------------------------------------------
  const fileHash = await computeSHA256(buffer);

  // ------------------------------------------------------------------
  // Step 4: Route to the correct parser
  // ------------------------------------------------------------------
  let result;

  switch (type) {

    case 'LNK': {
      result = parseLNK(buffer, file.name, fileHash);
      break;
    }

    case 'PREFETCH_COMPRESSED':
    case 'PREFETCH_RAW': {
      result = parsePrefetch(buffer, file.name, fileHash, type);
      break;
    }

    case 'REGISTRY': {
      result = parseRegistry(buffer, file.name, fileHash);
      break;
    }

    case 'UNKNOWN':
    default: {
      // No parser available — return UNSUPPORTED
      return buildUnsupportedResult(file.name, fileHash, method);
    }
  }

  // ------------------------------------------------------------------
  // Step 5: Stamp the detection method onto the result, inject LOW-confidence
  //         warning if we fell back to extension detection
  // ------------------------------------------------------------------
  result.detectionMethod = method;

  if (confidence === 'LOW') {
    result = injectLowConfidenceWarning(result);
  }

  return result;
}
