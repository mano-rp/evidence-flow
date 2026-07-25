import fs from 'fs';
import zlib from 'zlib';
import { parseSteg } from '../src/parsers/steg/parseSteg.js';

function createMockImageData(buffer) {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  let offset = 8;
  let width = 0, height = 0, colorType = 0;
  const idatChunks = [];

  while (offset + 12 <= buffer.length) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...buffer.subarray(offset + 4, offset + 8));
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    
    if (type === 'IHDR') {
      width = view.getUint32(offset + 8);
      height = view.getUint32(offset + 12);
      colorType = buffer[offset + 17];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') break;
    offset += 12 + length;
  }

  const decompressed = zlib.inflateSync(Buffer.concat(idatChunks));
  const bytesPerPixel = colorType === 6 ? 4 : 3;

  let prevScanline = new Uint8Array(width * bytesPerPixel);
  function paeth(a, b, c) {
    const p = a + b - c;
    const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return (pa <= pb && pa <= pc) ? a : (pb <= pc) ? b : c;
  }

  let rawIdx = 0;
  const rgba = new Uint8ClampedArray(width * height * 4);
  let outIdx = 0;

  for (let y = 0; y < height; y++) {
    const filterType = decompressed[rawIdx++];
    const currentScanline = new Uint8Array(width * bytesPerPixel);

    for (let x = 0; x < width * bytesPerPixel; x++) {
      const rawByte = decompressed[rawIdx++];
      const left = x >= bytesPerPixel ? currentScanline[x - bytesPerPixel] : 0;
      const up = prevScanline[x];
      const upLeft = x >= bytesPerPixel ? prevScanline[x - bytesPerPixel] : 0;

      let reconByte = 0;
      if (filterType === 0) reconByte = rawByte;
      else if (filterType === 1) reconByte = (rawByte + left) & 0xff;
      else if (filterType === 2) reconByte = (rawByte + up) & 0xff;
      else if (filterType === 3) reconByte = (rawByte + Math.floor((left + up) / 2)) & 0xff;
      else if (filterType === 4) reconByte = (rawByte + paeth(left, up, upLeft)) & 0xff;
      currentScanline[x] = reconByte;
    }
    prevScanline = currentScanline;

    for (let x = 0; x < width; x++) {
      if (bytesPerPixel === 4) {
        rgba[outIdx] = currentScanline[x * 4];
        rgba[outIdx + 1] = currentScanline[x * 4 + 1];
        rgba[outIdx + 2] = currentScanline[x * 4 + 2];
        rgba[outIdx + 3] = currentScanline[x * 4 + 3];
      } else {
        rgba[outIdx] = currentScanline[x * 3];
        rgba[outIdx + 1] = currentScanline[x * 3 + 1];
        rgba[outIdx + 2] = currentScanline[x * 3 + 2];
        rgba[outIdx + 3] = 255;
      }
      outIdx += 4;
    }
  }

  return { width, height, rgbaData: rgba };
}

async function runTest() {
  console.log('=== Steganography Integration Test ===\n');
  const file = 'test/stegged_pwndora_logo.png';
  const buf = fs.readFileSync(file);
  const abuf = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const { width, height, rgbaData } = createMockImageData(buf);

  // Run analyzeLSB directly
  const { analyzeLSB } = await import('../src/parsers/steg/analyzeLSB.js');
  const { decodeLSBPayload } = await import('../src/parsers/steg/decodeLSBPayload.js');
  
  const lsbResult = analyzeLSB(rgbaData, width, height, false);
  console.log('Before decodeLSBPayload, likelihood is:', lsbResult.embeddingLikelihood);
  
  const decodeRes = decodeLSBPayload(rgbaData, 2048);
  console.log('decodeLSBPayload score:', decodeRes.score);
  console.log('decodeLSBPayload payloadText:', decodeRes.payloadText);

  if (decodeRes.score >= 0.55) {
    lsbResult.embeddingLikelihood = 'HIGH';
  }

  console.log('After decodeLSBPayload, likelihood is:', lsbResult.embeddingLikelihood);
}

runTest();
