const MAGIC = {
  LNK:                  0x4C000000,
  PREFETCH_COMPRESSED:  0x4D414D04,
  PREFETCH_RAW:         0x53434341,
  REGISTRY:             0x72656766,
  EVTX:                 0x456c6646,
};

const EXTENSION_HINTS = {
  '.lnk':  'LNK',
  '.pf':   'PREFETCH_RAW',
  '.dat':  'REGISTRY',
  '.hiv':  'REGISTRY',
  '.evtx': 'EVTX',
};

function detectByMagicBytes(buffer) {
  if (buffer.byteLength < 4) return null;
  const view = new DataView(buffer);
  const magic4 = view.getUint32(0, false);

  switch (magic4) {
    case MAGIC.LNK:
      return { type: 'LNK', confidence: 'HIGH', method: 'MAGIC_BYTES' };
    case MAGIC.PREFETCH_COMPRESSED:
      return { type: 'PREFETCH_COMPRESSED', confidence: 'HIGH', method: 'MAGIC_BYTES' };
    case MAGIC.PREFETCH_RAW:
      return { type: 'PREFETCH_RAW', confidence: 'HIGH', method: 'MAGIC_BYTES' };
    case MAGIC.REGISTRY:
      return { type: 'REGISTRY', confidence: 'HIGH', method: 'MAGIC_BYTES' };
    case MAGIC.EVTX:
      return { type: 'EVTX', confidence: 'HIGH', method: 'MAGIC_BYTES' };
    default:
      return null;
  }
}

function detectByExtension(fileName) {
  if (!fileName) return null;
  const dotIdx = fileName.lastIndexOf('.');
  if (dotIdx === -1) return null;
  const ext = fileName.slice(dotIdx).toLowerCase();
  const type = EXTENSION_HINTS[ext];
  return type ? { type, confidence: 'LOW', method: 'EXTENSION_FALLBACK' } : null;
}

export function detectArtifactType(buffer, fileName = '') {
  return detectByMagicBytes(buffer) || detectByExtension(fileName) || { type: 'UNKNOWN', confidence: 'LOW', method: 'NONE' };
}


