/**
 * computeSHA256.js
 * ----------------
 * Computes a SHA-256 digest of an ArrayBuffer using the Web Crypto API
 * (SubtleCrypto — available in both browser and Web Worker contexts).
 *
 * Per the contract dispatcher (Section 3), the hash is computed ONCE at the
 * dispatcher level and passed into each parser as a parameter.
 * Parsers must NOT call this themselves.
 *
 * Contract reference: Section 3 — "const fileHash = await computeSHA256(buffer)"
 *
 * Exported function:
 *   computeSHA256(buffer) → Promise<string>
 *
 *   Returns a lowercase hex string, e.g.:
 *   "3b4c5d6e7f8a9b0c1d2e3f4a5b6c7d8e9f0a1b2c3d4e5f6a7b8c9d0e1f2a3b4"
 */

/**
 * @param {ArrayBuffer} buffer - Raw file content
 * @returns {Promise<string>}  - Lowercase SHA-256 hex digest
 */
export async function computeSHA256(buffer) {
  // SubtleCrypto is available in both Window and WorkerGlobalScope
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);

  // Convert the raw 32-byte result into a hex string
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex   = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

  return hashHex;
}
