import fs from 'fs';
import zlib from 'zlib';
import { parseSteg } from '../src/parsers/steg/parseSteg.js';
import { analyzeLSB } from '../src/parsers/steg/analyzeLSB.js';
import { decodeLSBPayload } from '../src/parsers/steg/decodeLSBPayload.js';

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
  console.log('=== Steganography & Encoded Text Detection Test ===\n');

  // Test 1: Real stegged image with text payload
  const file1 = 'test/stegged_pwndora_logo.png';
  const buf1 = fs.readFileSync(file1);
  const { width: w1, height: h1, rgbaData: rgba1 } = createMockImageData(buf1);
  
  const decodeRes1 = decodeLSBPayload(rgba1, 2048);
  console.log('Test 1 (stegged_pwndora_logo.png):');
  console.log('  Score:', decodeRes1.score);
  console.log('  Payload Text:', decodeRes1.payloadText);
  console.log('  Method:', decodeRes1.method);
  
  if (decodeRes1.score < 0.55 || !decodeRes1.payloadText) {
    throw new Error('Test 1 failed: Text payload not detected!');
  }
  console.log('  ✓ Encoded text payload detected successfully.\n');

  // Test 2: Synthetically encoded text payload (MSB & LSB-first)
  const secretText = 'FLAG{steg_text_detection_verified_2026}';
  const synthWidth = 100;
  const synthHeight = 100;
  const synthRgba = new Uint8ClampedArray(synthWidth * synthHeight * 4);
  synthRgba.fill(200);

  // Encode secretText into LSB of RGB channels
  let bitIndex = 0;
  for (let i = 0; i < secretText.length; i++) {
    const charCode = secretText.charCodeAt(i);
    for (let b = 7; b >= 0; b--) {
      const bit = (charCode >> b) & 1;
      const pixelIdx = Math.floor(bitIndex / 3);
      const ch = bitIndex % 3;
      const byteIdx = pixelIdx * 4 + ch;
      synthRgba[byteIdx] = (synthRgba[byteIdx] & 0xfe) | bit;
      bitIndex++;
    }
  }
  // Null terminator
  for (let b = 7; b >= 0; b--) {
    const pixelIdx = Math.floor(bitIndex / 3);
    const ch = bitIndex % 3;
    const byteIdx = pixelIdx * 4 + ch;
    synthRgba[byteIdx] = (synthRgba[byteIdx] & 0xfe);
    bitIndex++;
  }

  const decodeRes2 = decodeLSBPayload(synthRgba, 2048);
  console.log('Test 2 (Synthetic Text Steg Payload):');
  console.log('  Score:', decodeRes2.score);
  console.log('  Payload Text:', decodeRes2.payloadText);
  console.log('  Method:', decodeRes2.method);

  if (decodeRes2.score < 0.55 || decodeRes2.payloadText !== secretText) {
    throw new Error(`Test 2 failed: Expected "${secretText}", got "${decodeRes2.payloadText}"`);
  }
  console.log('  ✓ Synthetic text payload decoded with 100% fidelity.\n');

  console.log('=== All Steganography Text Detection Tests Passed! ===');
}

runTest();
