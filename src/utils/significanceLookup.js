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

  'REGISTRY.HiveName':
    'Embedded hive name from REGF header — identifies the Windows registry hive ' +
    'type (e.g. NTUSER.DAT, SYSTEM, SOFTWARE, SAM, SECURITY).',

  'REGISTRY.KeyLastWriteTime':
    'Timestamp when the registry key was last modified — equivalent to file modification time. ' +
    'Critical for timeline analysis, establishing when persistence keys, installed applications, ' +
    'or system settings were modified.',

  'REGISTRY.KeyName':
    'Full path of the registry key — identifies the configuration location, ' +
    'system subsystem, or persistence mechanism (e.g. Run/RunOnce keys, Services, USBSTOR).',

  'REGISTRY.ValueName':
    'Name of the registry value entry — identifies specific settings, ' +
    'executable startup names, or hardware identifiers.',

  'REGISTRY.ValueData':
    'Data stored within the registry value — contains configuration strings, ' +
    'executable command lines, binary blobs, or numeric flags. Essential for uncovering ' +
    'malicious commands, staging paths, or device serial numbers.',

  'REGISTRY.ValueType':
    'Windows registry data type (REG_SZ, REG_DWORD, REG_BINARY, REG_MULTI_SZ, etc.) — ' +
    'defines data encoding and interpretation rules.',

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

  // ─── IMAGE_STEG (Steganography Quick-Check) ────────────────────────────
  'IMAGE_STEG.ImageFormat':
    'Image file format — determines which steganographic embedding techniques ' +
    'are applicable and what metadata structures to expect.',

  'IMAGE_STEG.FileSize':
    'Total file size — unusually large file sizes relative to image dimensions ' +
    'may indicate appended data or embedded payloads beyond the image payload.',

  'IMAGE_STEG.ImageDimensions':
    'Image width and height in pixels — very large images provide more LSB ' +
    'capacity for hidden data. Cross-reference with file size for anomalies.',

  'IMAGE_STEG.ColorDepth':
    'Bits per pixel / color depth — higher bit depths provide more steganographic ' +
    'capacity per pixel. 24-bit and 32-bit images are preferred targets for LSB embedding.',

  'IMAGE_STEG.ColorType':
    'PNG color type (Grayscale, RGB, RGBA, Indexed) — RGB and RGBA provide 3-4 ' +
    'channels for LSB embedding; indexed color images have limited steg capacity.',

  'IMAGE_STEG.EXIF.CameraMake':
    'Camera manufacturer from EXIF data — establishes device attribution. ' +
    'Absence of camera metadata on a "photo" may indicate synthetic/generated image.',

  'IMAGE_STEG.EXIF.CameraModel':
    'Camera model from EXIF data — specific device identification for attribution. ' +
    'Can correlate with other evidence to establish device ownership.',

  'IMAGE_STEG.EXIF.Software':
    'Software used to create or edit the image — steganography tools like steghide, ' +
    'OpenStego, or SilentEye may leave identifiable software tags. Image editors like ' +
    'Photoshop or GIMP indicate post-processing that could mask or apply steg techniques.',

  'IMAGE_STEG.EXIF.ModifyDate':
    'Date the image was last modified — useful for timeline correlation. ' +
    'A modify date significantly after the original date may indicate tampering.',

  'IMAGE_STEG.EXIF.DateTimeOriginal':
    'Original capture date/time from camera — primary timestamp for timeline ' +
    'reconstruction. Discrepancy with file system timestamps may indicate manipulation.',

  'IMAGE_STEG.EXIF.DateTimeDigitized':
    'Date/time the image was digitized — usually matches DateTimeOriginal for ' +
    'direct camera captures. Differences may indicate scanning or re-processing.',

  'IMAGE_STEG.EXIF.Orientation':
    'Image orientation flag — indicates if the image has been rotated or flipped. ' +
    'May reveal post-processing but limited forensic value in isolation.',

  'IMAGE_STEG.EXIF.FocalLength':
    'Camera focal length — can help establish shooting conditions and verify ' +
    'authenticity of claimed photographic evidence.',

  'IMAGE_STEG.EXIF.OwnerName':
    'Camera owner name stored in EXIF — directly identifies the device owner. ' +
    'Strong attribution evidence if present.',

  'IMAGE_STEG.EXIF.SerialNumber':
    'Camera serial number — unique device identifier. Can tie multiple images ' +
    'to the same physical camera for attribution and correlation.',

  'IMAGE_STEG.EXIF.GPSLatitude':
    'GPS latitude embedded in the image — establishes the physical location ' +
    'where the photo was taken. Critical geolocation evidence for placing a ' +
    'suspect or device at a specific location.',

  'IMAGE_STEG.EXIF.GPSLongitude':
    'GPS longitude embedded in the image — combined with latitude, pinpoints ' +
    'the exact location of photo capture. Key evidence for geographic analysis.',

  'IMAGE_STEG.EXIF.GPSAltitude':
    'GPS altitude from EXIF — elevation data that can corroborate location ' +
    'claims and provide additional geospatial context.',

  'IMAGE_STEG.LSB.EmbeddingLikelihood':
    'Combined assessment of steganographic embedding likelihood based on ' +
    'chi-square distribution analysis, Shannon entropy, and sequential bit ' +
    'correlation tests across RGB channels. HIGH indicates strong statistical ' +
    'evidence of hidden data; MODERATE warrants further investigation.',

  'IMAGE_STEG.LSB.ChiSquareScore':
    'Chi-square statistic comparing pixel value pair distributions (2k, 2k+1) — ' +
    'natural images have unequal pair frequencies; LSB steganography equalizes them. ' +
    'A low p-value (< 0.05) indicates suspiciously uniform pair distributions ' +
    'consistent with embedded data.',

  'IMAGE_STEG.LSB.Randomness':
    'Shannon entropy of the LSB plane — measures the randomness of least ' +
    'significant bits across the image. Natural images typically have entropy ' +
    'below 0.95; steganographic content pushes entropy toward 1.0 (maximum ' +
    'randomness) as embedded data destroys natural pixel correlations.',

  'IMAGE_STEG.LSB.SequentialBitRatio':
    'Ratio of consecutive identical LSBs in the pixel stream — natural images ' +
    'exhibit spatial correlation with ~55-65% sequential identical LSBs. ' +
    'Random embedded data breaks this correlation, pushing the ratio toward ' +
    '50%. Values near 50% are suspicious for LSB steganography.',

  'IMAGE_STEG.GIFVersion':
    'GIF specification version (87a or 89a) — GIF89a supports extensions ' +
    'like comments and application data blocks that can conceal hidden data.',

  'IMAGE_STEG.BMPFileSize':
    'BMP file size from header — discrepancy between header-declared size and ' +
    'actual file size may indicate appended data after the BMP payload.',

  'IMAGE_STEG.BMPDataOffset':
    'Offset to pixel data in BMP — unusually large offsets may indicate ' +
    'data hidden between the header and pixel array.',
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
