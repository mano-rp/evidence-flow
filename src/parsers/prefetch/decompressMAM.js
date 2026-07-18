/**
 * decompressMAM.js
 * ----------------
 * XPRESS Huffman decompressor ([MS-XCA] §2.2) for MAM-wrapped prefetch files.
 */

/** Size of the MAM wrapper header in bytes */
const MAM_HEADER_SIZE = 8;

class HuffmanNode {
  constructor(symbol = null, isLeaf = false) {
    this.symbol = symbol;
    this.isLeaf = isLeaf;
    this.children = [null, null];
  }
}

function addLeaf(nodes, idx, mask, bits) {
  let node = nodes[0];
  let i = idx + 1;

  while (bits > 1) {
    bits--;
    const childidx = (mask >>> bits) & 1;
    if (node.children[childidx] === null) {
      node.children[childidx] = nodes[i];
      nodes[i].isLeaf = false;
      i++;
    }
    node = node.children[childidx];
  }

  node.children[mask & 1] = nodes[idx];
  return i;
}

function buildHuffmanTree(tableData) {
  const nodes = Array.from({ length: 1024 }, () => new HuffmanNode());
  const symbols = [];

  for (let i = 0; i < 256; i++) {
    const c = tableData[i];
    symbols.push({ length: c & 0x0f, symbol: i * 2 });
    symbols.push({ length: (c >>> 4) & 0x0f, symbol: i * 2 + 1 });
  }

  // Sort by length first, then by symbol index
  symbols.sort((a, b) => {
    if (a.length !== b.length) {
      return a.length - b.length;
    }
    return a.symbol - b.symbol;
  });

  let symbolIndexStart = 0;
  for (let s of symbols) {
    if (s.length > 0) {
      break;
    }
    symbolIndexStart++;
  }

  let mask = 0;
  let bits = 1;
  const root = nodes[0];
  let treeIndex = 1;

  for (let symbolIndex = symbolIndexStart; symbolIndex < 512; symbolIndex++) {
    const s = symbols[symbolIndex];
    const node = nodes[treeIndex];
    node.symbol = s.symbol;
    node.isLeaf = true;

    mask = (mask << (s.length - bits)) >>> 0;
    bits = s.length;

    treeIndex = addLeaf(nodes, treeIndex, mask, bits);
    mask++;
  }

  return root;
}

class BitString {
  constructor(src, startOffset) {
    this.source = src;
    this.pos = startOffset;
    this.mask = 0;
    this.bits = 0;
  }

  read16() {
    if (this.pos + 1 < this.source.length) {
      const lo = this.source[this.pos];
      const hi = this.source[this.pos + 1];
      this.pos += 2;
      return (hi << 8) | lo;
    } else if (this.pos < this.source.length) {
      const val = this.source[this.pos];
      this.pos += 1;
      return val;
    }
    return 0;
  }

  init() {
    const w0 = this.read16();
    const w1 = this.read16();
    this.mask = ((w0 << 16) | w1) >>> 0;
    this.bits = 32;
  }

  readByte() {
    if (this.pos < this.source.length) {
      const val = this.source[this.pos];
      this.pos += 1;
      return val;
    }
    return 0;
  }

  lookup(n) {
    if (n === 0) return 0;
    return this.mask >>> (32 - n);
  }

  skip(n) {
    this.mask = (this.mask << n) >>> 0;
    this.bits -= n;
    if (this.bits < 16) {
      const nextWord = this.read16();
      this.mask = (this.mask + (nextWord << (16 - this.bits))) >>> 0;
      this.bits += 16;
    }
  }

  decode(root) {
    let node = root;
    while (!node.isLeaf) {
      const bit = this.lookup(1);
      this.skip(1);
      node = node.children[bit];
      if (node === null) {
        throw new Error("XPRESS: Huffman decoding path went to null node");
      }
    }
    return node.symbol;
  }
}

/**
 * Decompress a full MAM/XPRESS Huffman stream into an ArrayBuffer.
 *
 * @param {ArrayBuffer} buffer - Raw MAM-wrapped file bytes
 * @returns {{ decompressed: ArrayBuffer, uncompressedSize: number }}
 */
export function decompressMAM(buffer) {
  const src = new Uint8Array(buffer);
  if (src.length < 8) {
    throw new Error(`MAM header truncated: only ${src.length} bytes available`);
  }
  
  const view = new DataView(buffer);
  const uncompressedSize = view.getUint32(4, true);
  const dst = new Uint8Array(uncompressedSize);
  
  let srcPos = MAM_HEADER_SIZE;
  let dstPos = 0;
  
  const bitstring = new BitString(src, srcPos);
  
  while (srcPos < src.length && dstPos < uncompressedSize) {
    if (srcPos + 256 > src.length) {
      break;
    }
    
    const tableData = src.subarray(srcPos, srcPos + 256);
    srcPos += 256;
    
    const root = buildHuffmanTree(tableData);
    bitstring.pos = srcPos;
    bitstring.init();
    
    let chunkSize = 0;
    while (chunkSize < 65536 && dstPos < uncompressedSize) {
      const symbol = bitstring.decode(root);
      if (symbol < 256) {
        dst[dstPos++] = symbol;
        chunkSize++;
      } else {
        let symVal = symbol - 256;
        let length = symVal & 0x0f;
        const offsetBits = symVal >>> 4;
        
        const offset = (1 << offsetBits) + bitstring.lookup(offsetBits);
        
        if (length === 15) {
          length = bitstring.readByte() + 15;
          if (length === 270) {
            length = bitstring.read16();
          }
        }
        
        bitstring.skip(offsetBits);
        
        length += 3;
        
        let remaining = length;
        while (remaining > 0) {
          const matchSize = Math.min(remaining, offset);
          let copyFrom = dstPos - offset;
          for (let i = 0; i < matchSize; i++) {
            dst[dstPos++] = dst[copyFrom++];
          }
          remaining -= matchSize;
        }
        chunkSize += length;
      }
    }
    srcPos = bitstring.pos;
  }
  
  return { decompressed: dst.buffer, uncompressedSize };
}
