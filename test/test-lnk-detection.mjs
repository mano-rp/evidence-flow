import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectArtifactType } from '../src/utils/detectArtifactType.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const lnkPath = path.join(ROOT_DIR, 'test', 'sample_test.lnk');
const buf = fs.readFileSync(lnkPath);
const arrayBuf = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);

const detection = detectArtifactType(arrayBuf, 'sample_test.lnk');
console.log('Detection result for sample_test.lnk:', detection);
