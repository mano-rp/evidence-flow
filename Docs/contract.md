DFIR Artifact Workbench — Team Build Contract
BSCDS26-DILE-01 · Browser-Native Forensic Workbench
This is the shared contract for the project. Read this before writing any parser code. It defines the seams between our modules so we can build in parallel without integration pain later. If you change anything in Sections 2 or 3, tell the team immediately — everyone else's code depends on this shape staying stable.

1. Scope
We are building 3 parsers, in pure JS/TypeScript, each running inside a Web Worker (keeps the UI thread responsive for the 5MB performance requirement):
Format	Owner	Difficulty
.lnk (Shortcut files)	—	Easiest — flat structure, no compression
.pf (Prefetch)	—	Medium — needs MAM/XPRESS decompression first
Registry hive (.dat/.hiv)	—	Hardest — recursive tree walk (nk/vk/sk cells)

EVTX is explicitly out of scope — the problem statement requires "at least 2 of 4," and we're covering 3. EVTX's binary-XML template resolution carries too much edge-case risk for the time we have; better to have 3 airtight parsers than 4 where one might crash on a judge's file.

2. File Identification — Never Trust the Extension
Every file gets identified by magic bytes, not filename. This happens once, at the dispatcher level, before any parser is called.
Format	Signature	Offset
LNK	4C 00 00 00 (first 4 bytes of the 76-byte header)	0
Prefetch (Win10+, compressed)	MAM\x04	0
Prefetch (older, uncompressed)	SCCA	0
Registry hive	regf (ASCII)	0

function detectArtifactType(arrayBuffer) {
  const view = new DataView(arrayBuffer);
  const magic4 = view.getUint32(0, false); // big-endian for ASCII comparison

  if (magic4 === 0x4C000000) return 'LNK';
  if (magic4 === 0x4D414D04) return 'PREFETCH_COMPRESSED'; // "MAM\x04"
  if (magic4 === 0x53434341) return 'PREFETCH_RAW';        // "SCCA"
  if (magic4 === 0x72656766) return 'REGISTRY';             // "regf"

  return 'UNKNOWN';
}


3. The Dispatcher — Single Entry Point
Nobody's parser is called directly from the UI. Every file goes through this function, which reads the buffer, detects type, and routes:
async function parseArtifact(file) {
  const buffer = await file.arrayBuffer();
  const type = detectArtifactType(buffer);
  const fileHash = await computeSHA256(buffer); // computed once here, not per-parser

  switch (type) {
    case 'LNK':
      return parseLNK(buffer, file.name, fileHash);
    case 'PREFETCH_COMPRESSED':
    case 'PREFETCH_RAW':
      return parsePrefetch(buffer, file.name, fileHash, type);
    case 'REGISTRY':
      return parseRegistry(buffer, file.name, fileHash);
    default:
      return {
        status: 'UNSUPPORTED',
        fileName: file.name,
        fileHash,
        artifactType: null,
        findings: [],
        errors: [{ field: null, reason: 'Unrecognized file signature' }]
      };
  }
}

Rule: whoever owns a parser writes the function that matches the name above (parseLNK, parsePrefetch, parseRegistry) and nothing else calls it directly. This means you can build and unit-test your parser completely standalone, and it'll slot in without anyone else touching their code.

4. The Return Contract — Every Parser Returns This Exact Shape
This is the most important part of this doc. All three parsers, regardless of format or who writes them, return this identical structure. The Findings Viewer, Notes panel, and Export feature are all built against this shape — not against LNK-specific or Registry-specific fields. If your parser returns something different, nothing downstream will render it.
{
  status: 'OK' | 'PARTIAL' | 'FAILED',
  fileName: string,
  fileHash: string,              // SHA-256 hex string
  artifactType: 'LNK' | 'PREFETCH' | 'REGISTRY',
  findings: [
    {
      timestamp: number | null,   // epoch milliseconds, or null if this field has no time value
      artifactType: string,       // same as top-level artifactType, repeated for row-level use
      field: string,               // e.g. "VolumeSerialNumber", "LastRunTime", "KeyLastWriteTime"
      value: string,               // stringified, display-ready
      offset: number,              // byte offset in the ORIGINAL file — required for hex inspector
      length: number,               // byte length of this field — required for hex inspector
      significance: string,        // static lookup text, see Section 6
      confidence: 'HIGH' | 'LOW'   // LOW if partially recovered / inferred
    }
    // ... one entry per extracted field
  ],
  errors: [
    { field: string | null, reason: string }
    // one entry per field that failed to parse — do NOT let one bad field kill the whole file
  ]
}

Rules for populating this shape:
·	status: 'PARTIAL' — use this whenever some fields parsed and some didn't. This is normal and expected on messy/synthetic files, not a bug you need to hide. 'FAILED' is only for total structural failure (e.g., header itself is corrupt/unreadable).
·	offset and length are mandatory, not optional. These feed the hex-inspector-linked-to-findings feature — if you skip them, that feature breaks for your format.
·	Every individual field read must be defensively bounds-checked before dereferencing: if (offset + fieldSize > buffer.byteLength) { errors.push(...); continue; } — never let one malformed field throw and kill the whole parse.
·	Timestamps are always epoch milliseconds (JS Date-compatible), already converted from FILETIME. Do the FILETIME math inside your own parser — don't push raw Windows FILETIME values downstream.
Shared helper — FILETIME conversion (use this exact function, don't reimplement):
function filetimeToEpochMs(low, high) {
  const filetime = (BigInt(high) << 32n) | BigInt(low);
  const epochDiff = 116444736000000000n; // FILETIME epoch (1601) -> Unix epoch (1970), in 100ns units
  const unixMs = Number((filetime - epochDiff) / 10000n);
  return unixMs > 0 ? unixMs : null;
}


5. Internal Parser Structure — Same Skeleton for All Three
Whoever writes a parser follows this order. This isn't just style — it's what makes the parsers reviewable by teammates who didn't write them:
1. Re-validate the signature (defensive — even though the dispatcher already routed you here)
2. Read fixed header fields at known offsets
3. Branch on flags/version (LinkFlags for LNK, version byte for Prefetch, none needed for regf)
4. Walk variable-length sections using offsets/counts read from the header
5. For every field extracted -> push a findings[] entry with offset + length recorded
6. Bounds-check before every read; on failure, push to errors[] and continue — never throw
7. Return the Section 4 shape


6. Forensic Significance — Static Lookup, Not Per-File Generation
The significance field in every finding comes from a shared static lookup table, keyed by artifactType + field (or Event ID, if we ever add EVTX later). This is textbook DFIR knowledge that's true regardless of which file produced it — e.g.:
·	LNK VolumeSerialNumber → "Can correlate with removable media used in data movement"
·	Prefetch RunCount → "Execution frequency — anomalously low count on a system binary may indicate first-run/malicious execution"
·	Registry KeyLastWriteTime → "Indicates most recent modification to this key — useful for establishing activity timeline"
This table lives in one shared file (significanceLookup.js or similar) — don't hardcode significance text inside individual parsers. One person should own this file; everyone else just calls into it.

7. What Each Owner Needs to Deliver
LNK owner:
·	Header parse (76 bytes, fixed) — LinkFlags, FileAttributes, 3x FILETIME, FileSize, IconIndex, ShowCommand
·	Conditional LinkTargetIDList skip (based on HasLinkTargetIDList flag bit)
·	Conditional LinkInfo parse (based on HasLinkInfo flag bit) → VolumeSerialNumber, LocalBasePath
·	Conditional StringData blocks in fixed order (Name / RelativePath / WorkingDir / Arguments / IconLocation), each gated by its own flag bit
·	ExtraData chain scan for TrackerDataBlock (signature 0xA0000003) → machine ID
Prefetch owner:
·	Detect compressed (MAM\x04) vs raw (SCCA) at the top, decompress first if needed (XPRESS Huffman)
·	Version byte branch (17/23/26/30/31 have different struct layouts)
·	FileInformation struct → executable name, run count, last-run FILETIME(s)
·	Follow offset into filename-strings section for referenced file paths
Registry hive owner:
·	regf header (4KB) → last-write FILETIME, root key cell offset
·	Recursive walk from root nk cell through HBIN blocks
·	Handle vk (value) cells — watch for inline vs. external data storage split
·	Handle lf/lh/ri subkey index cells (layout varies by subkey count)
·	Bounds-check and cycle-guard the recursion — a malformed synthetic file should not infinite-loop or crash

8. Do NOT Do This
·	Don't call another person's parser function directly with custom params — go through the dispatcher contract.
·	Don't invent your own findings shape "because it's easier for my format" — flag it to the team and we update Section 4 together, not silently.
·	Don't fabricate or guess field values when a read fails — push to errors[] and move on.
·	Don't put UI/display logic inside parser files — parsers only return data, they never touch the DOM.
