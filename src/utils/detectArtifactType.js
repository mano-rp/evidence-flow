const MAGIC = {
  LNK:                  0x4C000000,
  PREFETCH_COMPRESSED:  0x4D414D04,
  PREFETCH_RAW:         0x53434341,
  REGISTRY:             0x72656766,
  EVTX:                 0x456c6646,
  // Image formats (4-byte signatures)
  IMAGE_PNG:            0x89504E47,  // \x89PNG
  IMAGE_GIF:            0x47494638,  // GIF8
};

// 2-byte signatures for formats without clean 4-byte magics
const MAGIC_2BYTE = {
  IMAGE_JPEG:           0xFFD8,      // JPEG SOI marker
  IMAGE_BMP:            0x424D,      // "BM"
};

const EXTENSION_HINTS = {
  '.lnk':  'LNK',
  '.pf':   'PREFETCH_RAW',
  '.dat':  'REGISTRY',
  '.hiv':  'REGISTRY',
  '.evtx': 'EVTX',
  '.png':  'IMAGE_PNG',
  '.jpg':  'IMAGE_JPEG',
  '.jpeg': 'IMAGE_JPEG',
  '.bmp':  'IMAGE_BMP',
  '.gif':  'IMAGE_GIF',
};

const MIME_HINTS = {
  'image/png':  'IMAGE_PNG',
  'image/jpeg': 'IMAGE_JPEG',
  'image/jpg':  'IMAGE_JPEG',
  'image/bmp':  'IMAGE_BMP',
  'image/gif':  'IMAGE_GIF',
};

function detectByMagicBytes(input) {
  try {
    if (!input) return null;

    let buffer;
    let byteOffset = 0;
    let byteLength = 0;

    if (input instanceof ArrayBuffer) {
      buffer = input;
      byteOffset = 0;
      byteLength = input.byteLength;
    } else if (ArrayBuffer.isView(input)) {
      buffer = input.buffer;
      byteOffset = input.byteOffset;
      byteLength = input.byteLength;
    } else {
      return null;
    }

    if (byteLength < 4) return null;

    const view = new DataView(buffer, byteOffset, byteLength);
    const magic4BE = view.getUint32(0, false);
    const magic4LE = view.getUint32(0, true);

    // LNK files start with 4-byte HeaderSize 0x0000004C (76)
    if (magic4BE === MAGIC.LNK || magic4LE === 76 || magic4LE === 0x0000004C) {
      return { type: 'LNK', confidence: 'HIGH', method: 'MAGIC_BYTES' };
    }

    switch (magic4BE) {
      case MAGIC.PREFETCH_COMPRESSED:
        return { type: 'PREFETCH_COMPRESSED', confidence: 'HIGH', method: 'MAGIC_BYTES' };
      case MAGIC.PREFETCH_RAW:
        return { type: 'PREFETCH_RAW', confidence: 'HIGH', method: 'MAGIC_BYTES' };
      case MAGIC.REGISTRY:
        return { type: 'REGISTRY', confidence: 'HIGH', method: 'MAGIC_BYTES' };
      case MAGIC.EVTX:
        return { type: 'EVTX', confidence: 'HIGH', method: 'MAGIC_BYTES' };
      case MAGIC.IMAGE_PNG:
        return { type: 'IMAGE_PNG', confidence: 'HIGH', method: 'MAGIC_BYTES' };
      case MAGIC.IMAGE_GIF:
        return { type: 'IMAGE_GIF', confidence: 'HIGH', method: 'MAGIC_BYTES' };
    }

    // 2-byte magic checks (JPEG, BMP — don't have clean 4-byte signatures)
    const magic2 = view.getUint16(0, false);
    if (magic2 === MAGIC_2BYTE.IMAGE_JPEG) {
      return { type: 'IMAGE_JPEG', confidence: 'HIGH', method: 'MAGIC_BYTES' };
    }
    if (magic2 === MAGIC_2BYTE.IMAGE_BMP) {
      return { type: 'IMAGE_BMP', confidence: 'HIGH', method: 'MAGIC_BYTES' };
    }
  } catch (err) {
    console.error('Magic byte detection error:', err);
  }

  return null;
}

function detectByExtension(fileName) {
  if (!fileName) return null;
  const cleanName = fileName.toLowerCase().trim();

  if (cleanName.endsWith('.lnk')) return { type: 'LNK', confidence: 'LOW', method: 'EXTENSION_FALLBACK' };
  if (cleanName.endsWith('.pf')) return { type: 'PREFETCH_RAW', confidence: 'LOW', method: 'EXTENSION_FALLBACK' };
  if (cleanName.endsWith('.dat') || cleanName.endsWith('.hiv')) return { type: 'REGISTRY', confidence: 'LOW', method: 'EXTENSION_FALLBACK' };
  if (cleanName.endsWith('.evtx')) return { type: 'EVTX', confidence: 'LOW', method: 'EXTENSION_FALLBACK' };

  const dotIdx = cleanName.lastIndexOf('.');
  if (dotIdx === -1) return null;
  const ext = cleanName.slice(dotIdx);
  const type = EXTENSION_HINTS[ext];
  return type ? { type, confidence: 'LOW', method: 'EXTENSION_FALLBACK' } : null;
}

function detectByMimeType(mimeType) {
  if (!mimeType) return null;
  const cleanMime = mimeType.toLowerCase().trim();
  const type = MIME_HINTS[cleanMime];
  if (type) return { type, confidence: 'LOW', method: 'MIME_TYPE_FALLBACK' };
  if (cleanMime.startsWith('image/')) return { type: 'IMAGE_PNG', confidence: 'LOW', method: 'MIME_TYPE_FALLBACK' };
  return null;
}

export function detectArtifactType(buffer, fileName = '', mimeType = '') {
  return (
    detectByMagicBytes(buffer) ||
    detectByExtension(fileName) ||
    detectByMimeType(mimeType) ||
    { type: 'UNKNOWN', confidence: 'LOW', method: 'NONE' }
  );
}
