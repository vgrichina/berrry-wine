'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const format = require('../lib/snapshot/format');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-format-'));
const file = path.join(dir, 'state.wasnap');
const saved = zlib.zstdCompressSync;
try {
  const chunks = [{ tag: 'MEMM', id: '', data: Buffer.alloc(65536, 42), compress: true },
    { tag: 'META', id: '', data: Buffer.from('{"batch":7}'), compress: false }];
  // Exercise an older host even when this test runs under a newer Node.
  zlib.zstdCompressSync = undefined;
  format.writeSnapshot(file, chunks);
  assert.equal(fs.readFileSync(file)[16], 0, 'compression request uses raw codec when zstd is unavailable');
  assert.deepEqual(format.readSnapshot(file).map(c => c.data), chunks.map(c => c.data));
  const original = fs.readFileSync(file);
  const corrupt = Buffer.from(original); corrupt[corrupt.length - 40] ^= 1;
  fs.writeFileSync(file, corrupt);
  assert.throws(() => format.readSnapshot(file), /digest mismatch/);
  fs.writeFileSync(file, original.subarray(0, original.length - 50));
  assert.throws(() => format.readSnapshot(file), /truncated/);
  if (typeof saved === 'function') {
    zlib.zstdCompressSync = saved;
    format.writeSnapshot(file, chunks);
    assert.equal(fs.readFileSync(file)[16], 1);
    assert.deepEqual(format.readSnapshot(file).map(c => c.data), chunks.map(c => c.data));
  }
  console.log('PASS snapshot format: optional zstd, lossless chunks, corruption and truncation');
} finally {
  zlib.zstdCompressSync = saved;
  fs.rmSync(dir, { recursive: true, force: true });
}
