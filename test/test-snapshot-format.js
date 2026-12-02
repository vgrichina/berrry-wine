'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const format = require('../lib/snapshot/format');
const wasm = require('../lib/snapshot/wasm-state');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-format-'));
const file = path.join(dir, 'state.wasnap');
const saved = zlib.zstdCompressSync;
const savedDecompress = zlib.zstdDecompressSync;
try {
  // Bounded guest-like memory: zero, patterned and sparse pages.
  const memory = new WebAssembly.Memory({ initial: 4 });
  const bytes = new Uint8Array(memory.buffer);
  for (let i = 65536; i < 131072; i++) bytes[i] = i % 251;
  bytes[196609] = 77;
  const expected = Buffer.from(bytes);
  const chunks = [{ tag: 'MEMM', id: '', data: wasm.saveMemory(memory).data, compress: true },
    { tag: 'HOST', id: 'state', data: format.encodeHost({ batch: 7 }, [bytes.subarray(65536, 66560)]), compress: true },
    { tag: 'META', id: '', data: Buffer.from('{"batch":7}'), compress: false },
    { tag: 'GLOB', id: '', data: Buffer.alloc(0), compress: true }];
  const firstLens = 16, firstHash = 36, firstPayload = 68;
  const roundtrip = () => {
    const restored = format.readSnapshot(file);
    assert.deepEqual(restored.map(c => [c.tag, c.id, c.data]), chunks.map(c => [c.tag, c.id, c.data]));
    bytes.fill(123);
    wasm.restoreMemory(memory, restored[0].data);
    assert.deepEqual(Buffer.from(bytes), expected, 'complete restored memory including skipped zero pages');
    const host = format.decodeHost(restored[1].data);
    assert.deepEqual(host.json, { batch: 7 });
    assert.deepEqual(Buffer.from(host.blobs[0]), expected.subarray(65536, 66560));
  };
  zlib.zstdCompressSync = undefined;
  format.writeSnapshot(file, chunks);
  assert.ok(fs.statSync(file).size < 4096, 'representative memory and host chunks compress to <4 KiB');
  assert.equal(fs.readFileSync(file)[firstLens], 2, 'compression without zstd uses explicit portable codec 2');
  roundtrip();
  const portable = fs.readFileSync(file);
  const reject = (mutate, pattern, opts) => {
    const corrupt = Buffer.from(portable); mutate(corrupt); fs.writeFileSync(file, corrupt);
    assert.throws(() => format.readSnapshot(file, opts), pattern);
  };
  reject(b => { b[firstPayload] ^= 0xff; }, /header|compression|data|check/i);
  reject(b => { b[firstPayload + b.readUInt32LE(firstLens + 12) - 1] ^= 1; }, /data check/i);
  reject(b => b.writeUInt32LE(1, firstLens + 4), /length mismatch/);
  reject(b => b.writeUInt32LE(b.length, firstLens + 12), /truncated chunk/);
  reject(b => { b[firstHash] ^= 1; }, /chunk MEMM\/ digest mismatch/);
  reject(b => { b[b.length - 1] ^= 1; }, /trailer digest mismatch/);
  reject(b => { b[firstLens] = 99; }, /unknown codec 99/);
  reject(b => b.writeUInt32LE(99, 4), /format version 99/);
  reject(b => b.writeUInt32LE(1, firstLens + 4), /length mismatch/, { verify: false });
  fs.writeFileSync(file, portable.subarray(0, firstPayload + 1));
  assert.throws(() => format.readSnapshot(file), /truncated chunk/);
  format.writeSnapshot(file, chunks.map(c => ({ ...c, compress: false })));
  assert.equal(fs.readFileSync(file)[firstLens], 0, 'legacy raw codec 0');
  roundtrip();
  if (typeof saved === 'function') {
    zlib.zstdCompressSync = saved;
    format.writeSnapshot(file, chunks);
    assert.equal(fs.readFileSync(file)[firstLens], 1, 'legacy zstd codec 1');
    roundtrip();
    zlib.zstdDecompressSync = undefined;
    assert.throws(() => format.readSnapshot(file), /requires a Node host with zstd support/);
    zlib.zstdDecompressSync = savedDecompress;
    fs.writeFileSync(file, portable);
    roundtrip();
  }
  console.log(`PASS snapshot format ${process.version}: portable=${portable.length}B, complete restore, raw${saved ? ', zstd' : ''}, corruption/length/hash rejection`);
} finally {
  zlib.zstdCompressSync = saved;
  zlib.zstdDecompressSync = savedDecompress;
  fs.rmSync(dir, { recursive: true, force: true });
}
