/**
 * significanceLookup.js
 * ---------------------
 * Static lookup table mapping artifact fields to their forensic significance.
 *
 * Keys   : "<ARTIFACT_TYPE>.<fieldName>"  e.g. "LNK.CreationTime"
 * Values : Human-readable forensic significance string shown in the Findings Viewer.
 *
 * Contract reference: Section 6 — "Forensic Significance — Static Lookup, Not Per-File Generation"
 *
 * OWNERSHIP:
 *   - LNK section       → [your name] (LNK parser owner)
 *   - PREFETCH section  → [teammate — Prefetch parser owner]
 *   - REGISTRY section  → [teammate — Registry parser owner]
 *
 * HOW TO USE in a parser:
 *   import { getSignificance } from '../utils/significanceLookup.js';
 *   const significance = getSignificance('LNK', 'VolumeSerialNumber');
 *
 * HOW TO ADD NEW FIELDS:
 *   Add a new entry in the relevant section below. Never hardcode significance
 *   text inside a parser file — all text lives here.
 */

// ---------------------------------------------------------------------------
// The lookup map
// ---------------------------------------------------------------------------
const SIGNIFICANCE_MAP = {

  // ==========================================================================
  // LNK (Windows Shortcut) fields
  // Owner: LNK parser owner
  // ==========================================================================

  'LNK.CreationTime':
    'Time the target file was created on the originating system — useful for ' +
    'establishing a timeline of file origin, especially on removable media.',

  'LNK.AccessTime':
    'Last access time of the target file — indicates when the file was most recently opened.',

  'LNK.WriteTime':
    'Last modification time of the target file — key timestamp for activity timeline construction.',

  'LNK.FileSize':
    'Size of the target file at the time the shortcut was created — can identify ' +
    'the file even after deletion and aid in volume/media correlation.',

  'LNK.FileAttributes':
    'Bitmask of file attributes (hidden, system, archive, etc.) of the target at ' +
    'link creation time — may reveal deliberate concealment (hidden/system flags).',

  'LNK.ShowCommand':
    'Window state the target was launched in (normal, maximized, minimized) — ' +
    'minimized launches are sometimes used to hide malicious execution.',

  'LNK.IconIndex':
    'Index of the icon used for the shortcut — low forensic value alone, ' +
    'useful for UI reconstruction.',

  'LNK.VolumeSerialNumber':
    'Serial number of the volume containing the target file — can correlate ' +
    'with a specific removable drive used in data movement or lateral transfer.',

  'LNK.DriveType':
    'Type of drive the target resided on (local, removable, network, CD-ROM) — ' +
    'removable or network types indicate potential data exfiltration paths.',

  'LNK.DriveLabel':
    'Volume label of the target drive — may reveal drive nicknames (e.g. "USB_BACKUP") ' +
    'providing context about media used.',

  'LNK.LocalBasePath':
    'Full local path of the target file — primary indicator of where the file ' +
    'existed on the original system; survives target deletion.',

  'LNK.NameString':
    'Description or name of the shortcut target — may provide context on the file or tool referenced by the link.',

  'LNK.RelativePath':
    'Relative path from the shortcut to its target — useful for reconstructing ' +
    'directory structure when the absolute path is unavailable.',

  'LNK.WorkingDirectory':
    'Working directory set for the target at launch — may point to staging directories ' +
    'or reveal operational context of the execution.',

  'LNK.CommandLineArguments':
    'Arguments passed to the target on launch — critical for detecting malicious ' +
    'command execution (e.g., encoded PowerShell, script paths).',

  'LNK.IconLocation':
    'Path to the icon file — can reveal additional file paths on the system; ' +
    'low forensic value in isolation.',

  'LNK.MachineID':
    'NetBIOS hostname of the machine where the shortcut was created (from ' +
    'TrackerDataBlock) — identifies the originating system, even across renames.',

  'LNK.MACAddress':
    'MAC address of the NIC on the machine where the shortcut was created — ' +
    'ties the artifact to specific physical hardware.',

  'LNK.LinkTargetIDList':
    'Shell namespace path to the target (ItemID list) — provides a structured ' +
    'path that can survive drive-letter reassignment.',

  // ==========================================================================
  // PREFETCH fields
  // Owner: Prefetch owner
  // ==========================================================================

  'PREFETCH.Version':
    'Prefetch format version identifies the Windows OS that produced the file ' +
    '(17=XP, 23=Vista/7, 26=Win8, 30=Win10, 31=Win11) — critical for interpreting ' +
    'the correct struct layout and understanding the system\'s age.',

  'PREFETCH.ExecutableName':
    'Name of the executable that triggered prefetch collection — primary indicator ' +
    'of which program ran on the system. Malware often mimics legitimate names; ' +
    'cross-reference with path and hash to detect masquerading.',

  'PREFETCH.RunCount':
    'Number of times the executable has been launched — execution frequency. ' +
    'An anomalously low count (e.g. 1) on a system binary may indicate ' +
    'first-run/malicious execution. A very high count suggests persistent or ' +
    'automated execution, potentially a scheduled task or persistence mechanism.',

  'PREFETCH.LastRunTime':
    'Most recent execution timestamp of the executable — critical for timeline ' +
    'reconstruction. Win8+ stores up to 8 historical run times, enabling ' +
    'detection of execution patterns and correlating with other artifact timestamps.',

  'PREFETCH.ReferencedFiles':
    'Files and DLLs loaded during the first 10 seconds of the process\'s execution — ' +
    'reveals the full dependency chain. Can uncover hidden tools, staging paths, ' +
    'lateral movement indicators (UNC paths), or injected DLLs not visible in ' +
    'static analysis.',

  'PREFETCH.PrefetchHash':
    'Hash of the executable\'s full path computed by the Windows prefetch hash ' +
    'algorithm — embeds the launch path in the filename (e.g. NOTEPAD.EXE-XXXXXXXX.pf). ' +
    'A mismatch between this hash and the current path indicates the file was moved ' +
    'or renamed after prefetch was created, a common anti-forensics indicator.',

  // ==========================================================================
  // REGISTRY fields
  // Owner: Registry parser owner — fill in below
  // ==========================================================================

  'REGISTRY.KeyLastWriteTime':
    '', // TODO: Registry parser owner — add significance text

  'REGISTRY.KeyName':
    '', // TODO: Registry parser owner — add significance text

  'REGISTRY.ValueName':
    '', // TODO: Registry parser owner — add significance text

  'REGISTRY.ValueData':
    '', // TODO: Registry parser owner — add significance text

  'REGISTRY.ValueType':
    '', // TODO: Registry parser owner — add significance text

};

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Retrieve the forensic significance string for a given artifact field.
 *
 * @param {string} artifactType - 'LNK' | 'PREFETCH' | 'REGISTRY'
 * @param {string} fieldName    - The field key, e.g. 'VolumeSerialNumber'
 * @returns {string}            - Significance text, or a generic fallback if not found
 */
export function getSignificance(artifactType, fieldName) {
  const key = `${artifactType}.${fieldName}`;
  const result = SIGNIFICANCE_MAP[key];

  if (result === undefined) {
    // Field not in table yet — return a generic fallback rather than crashing
    return `No significance defined for ${artifactType}.${fieldName} — update significanceLookup.js`;
  }

  if (result === '') {
    // Placeholder slot exists but owner hasn't filled it in
    return `Significance pending — ${artifactType} parser owner must populate this field in significanceLookup.js`;
  }

  return result;
}

/**
 * Check whether a significance entry has been populated (not a placeholder).
 * Useful for test coverage / lint passes.
 *
 * @param {string} artifactType
 * @param {string} fieldName
 * @returns {boolean}
 */
export function hasSignificance(artifactType, fieldName) {
  const key = `${artifactType}.${fieldName}`;
  return !!SIGNIFICANCE_MAP[key];
}
