export const MAGIC_COMPRESSED = 0x4D414D04;
export const MAGIC_RAW = 0x53434341;
export const MIN_FILE_SIZE = 8;

export function inBounds(offset, fieldSize, totalSize) {
  return offset >= 0 && (offset + fieldSize) <= totalSize;
}

export function readUtf16leFixed(view, offset, maxBytes, totalSize) {
  let str = '';
  const limit = Math.min(offset + maxBytes, totalSize);
  for (let i = offset; i + 1 < limit; i += 2) {
    const cp = view.getUint16(i, true);
    if (cp === 0) break;
    str += String.fromCodePoint(cp);
  }
  return str;
}

export function validateMagic(view, total) {
  if (inBounds(0, 4, total)) {
    const magicCompressed = view.getUint32(0, false);
    if (magicCompressed === MAGIC_COMPRESSED) return 'COMPRESSED';
  }
  if (inBounds(4, 4, total)) {
    const magicRaw = view.getUint32(4, false);
    if (magicRaw === MAGIC_RAW) return 'RAW';
  }
  return null;
}

export function readUtf16leNullTerminated(view, pos, fsEnd, totalSize) {
  const strStart = pos;
  let strLen = 0;
  
  while (pos + 1 < fsEnd) {
    const cp = view.getUint16(pos, true);
    pos += 2;
    if (cp === 0x0000) break;
    strLen++;
  }
  
  let path = '';
  for (let c = 0; c < strLen; c++) {
    const cpOffset = strStart + c * 2;
    if (!inBounds(cpOffset, 2, totalSize)) break;
    path += String.fromCodePoint(view.getUint16(cpOffset, true));
  }
  
  const byteLength = strLen * 2 + 2;
  return { path, byteLength, nextPos: pos };
}
