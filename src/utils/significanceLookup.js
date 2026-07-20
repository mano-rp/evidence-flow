const SIGNIFICANCE_MAP = {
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

  'REGISTRY.KeyLastWriteTime': '',
  'REGISTRY.KeyName': '',
  'REGISTRY.ValueName': '',
  'REGISTRY.ValueData': '',
  'REGISTRY.ValueType': '',

  'EVTX.EventID': 'The specific Windows Event ID associated with the logged event.',
  'EVTX.Timestamp': 'The date and time when the event was recorded by the operating system.',
  'EVTX.ProviderName': 'The software/component that generated the log entry.',
  'EVTX.EventData': 'Detailed parameters and contextual variables specific to this event type.',

  'EVTX.4624': 'Successful account logon — indicates a user successfully authenticated to the system.',
  'EVTX.4625': 'Failed account logon — key indicator of potential brute-force or credential guessing attempts.',
  'EVTX.4688': 'New process creation — logs when a process starts, identifying execution of binaries and commands.',
  'EVTX.4698': 'Scheduled task created — common persistence mechanism used by attackers to maintain long-term access.',
  'EVTX.4720': 'User account created — key indicator of local account creation for persistence or backdoor access.',
  'EVTX.7045': 'Service creation/installation — logs when a new system service is installed, a common persistence or privilege escalation vector.',
};

export function getSignificance(artifactType, fieldName) {
  const key = `${artifactType}.${fieldName}`;
  const result = SIGNIFICANCE_MAP[key];

  if (result === undefined) {
    return `No significance defined for ${artifactType}.${fieldName} — update significanceLookup.js`;
  }
  if (result === '') {
    return `Significance pending — ${artifactType} parser owner must populate this field in significanceLookup.js`;
  }
  return result;
}

export function hasSignificance(artifactType, fieldName) {
  return !!SIGNIFICANCE_MAP[`${artifactType}.${fieldName}`];
}
