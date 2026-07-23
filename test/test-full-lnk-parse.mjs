import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArtifact } from '../src/dispatcher.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

async function testFullLNK() {
  const lnkPath = path.join(ROOT_DIR, 'test', 'sample_test.lnk');
  const buf = fs.readFileSync(lnkPath);
  const arrayBuf = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);

  // Mock File object
  const mockFile = {
    name: 'sample_test.lnk',
    size: buf.byteLength,
    arrayBuffer: async () => arrayBuf,
  };

  const result = await parseArtifact(mockFile);
  console.log('Full parseArtifact result:', JSON.stringify(result, null, 2));
}

testFullLNK();
