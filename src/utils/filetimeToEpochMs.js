/**
 * filetimeToEpochMs.js
 * --------------------
 * Converts a Windows FILETIME value to a JavaScript-compatible Unix timestamp
 * (epoch milliseconds).
 *
 * Windows FILETIME is a 64-bit unsigned integer representing the number of
 * 100-nanosecond intervals since January 1, 1601 (UTC).
 *
 * This is the canonical implementation from the Team Build Contract (Section 4).
 * All three parsers MUST use this function — do NOT reimplement per-parser.
 *
 * Contract reference: Section 4 — "Shared helper — FILETIME conversion"
 *
 * Exported function:
 *   filetimeToEpochMs(low, high) → number | null
 *
 *   low  : DWORD — lower 32 bits of the FILETIME (read at offset + 0, little-endian)
 *   high : DWORD — upper 32 bits of the FILETIME (read at offset + 4, little-endian)
 *
 *   Returns epoch milliseconds as a JS number, or null if the timestamp is
 *   zero / before the Unix epoch (invalid / unset field).
 *
 * Usage example inside a parser:
 *   const low  = view.getUint32(offset,     true); // little-endian
 *   const high = view.getUint32(offset + 4, true); // little-endian
 *   const ts   = filetimeToEpochMs(low, high);     // epoch ms or null
 */

// Difference between Windows epoch (1601-01-01) and Unix epoch (1970-01-01)
// expressed in 100-nanosecond intervals: 116,444,736,000,000,000 intervals.
const EPOCH_DIFF_100NS = 116444736000000000n;

/**
 * @param {number} low  - Lower 32 bits of the 64-bit FILETIME
 * @param {number} high - Upper 32 bits of the 64-bit FILETIME
 * @returns {number|null} Unix timestamp in milliseconds, or null if invalid/unset
 */
export function filetimeToEpochMs(low, high) {
  // Reconstruct the full 64-bit FILETIME using BigInt to avoid precision loss
  const filetime = (BigInt(high) << 32n) | BigInt(low >>> 0); // >>> 0 ensures unsigned

  // Subtract the epoch difference to get 100ns intervals since Unix epoch
  const unix100ns = filetime - EPOCH_DIFF_100NS;

  // Convert 100-nanosecond intervals → milliseconds
  const unixMs = Number(unix100ns / 10000n);

  // Return null for zero timestamps (field not set) or pre-epoch values (corrupt)
  return unixMs > 0 ? unixMs : null;
}
