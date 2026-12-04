'use strict';
// Authored finite containers only; no emulator or retained checkpoints.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { sha, writeSnapshot, readSnapshot } = require('../lib/snapshot/format');
const { readSnapshotMetadata: inspect, MAX_METADATA_BYTES, MAX_ID_BYTES, MAX_CHUNKS } = require('../lib/snapshot/metadata');

const meta = { moduleSha: 'authored-base-module', config: { app: 'synthetic', threads: false },
  batch: 1700, schemaHash: 'authored-schema' };
const metaBytes = Buffer.from(JSON.stringify(meta));
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-metadata-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, 'test.wasnap');
}
function u64(b, pos, n) { b.writeBigUInt64LE(BigInt(n), pos); }
function head(tag, data, { id = '', codec = 0, raw = data.length, stored = data.length } = {}) {
  const idBytes = Buffer.from(id), b = Buffer.alloc(60 + idBytes.length);
  b.write(tag, 0, 4, 'latin1'); b.writeUInt32LE(idBytes.length, 4); idBytes.copy(b, 8);
  const p = 8 + idBytes.length; b[p] = codec;
  u64(b, p + 4, raw); u64(b, p + 12, stored); sha(data).copy(b, p + 20);
  return b;
}
function container(chunks) {
  return Buffer.concat([Buffer.from('WSNP\x01\x00\x00\x00'),
    ...chunks.flatMap(c => [c.h, c.data]), Buffer.from('WEND'),
    sha(Buffer.concat(chunks.map(c => c.h.subarray(c.h.length - 32))))]);
}
const chunk = (tag, data, opts) => ({ h: head(tag, data, opts), data });
const valid = () => container([chunk('META', metaBytes)]);
function put(file, b) { fs.writeFileSync(file, b); return file; }
// Instrument the real fs boundary, including close on throws and short reads.
function instrument(fn, { short = false, zero = false, failRead = false, failStat = false } = {}) {
  const old = Object.fromEntries(['openSync', 'readSync', 'closeSync', 'fstatSync'].map(k => [k, fs[k]]));
  const fds = new Set(), reads = []; let opened = 0, closed = 0;
  fs.openSync = (...a) => { const fd = old.openSync(...a); fds.add(fd); opened++; return fd; };
  fs.readSync = (fd, b, offset, length, pos) => {
    reads.push({ pos, length });
    if (failRead) throw Error('authored read failure');
    if (zero) return 0;
    return old.readSync(fd, b, offset, short ? Math.min(3, length) : length, pos);
  };
  fs.fstatSync = (...a) => { if (failStat) throw Error('authored stat failure'); return old.fstatSync(...a); };
  fs.closeSync = fd => { assert(fds.delete(fd)); closed++; return old.closeSync(fd); };
  try { fn(reads); } finally {
    Object.assign(fs, old);
    assert.equal(opened, closed, 'all opened descriptors closed');
    assert.equal(fds.size, 0);
  }
}

test('valid raw META matches full reader, before or after unrelated compressed chunks', t => {
  const file = fixture(t);
  for (const metaFirst of [true, false]) {
    const m = { tag: 'META', data: metaBytes }, mem = { tag: 'MEMM', id: 'memory', data: Buffer.alloc(8192, 7), compress: true };
    writeSnapshot(file, metaFirst ? [m, mem] : [mem, m]);
    instrument(() => {
      const got = inspect(file);
      assert.deepEqual(got.metadata, meta);
      assert.equal(got.verification.skippedChunks, 1);
      assert.match(got.verification.skippedChunkPayloads, /NOT verified/);
    });
    assert.deepEqual(inspect(file).metadata, JSON.parse(readSnapshot(file).find(c => c.tag === 'META').data));
  }
});

test('sparse memory above 4GiB is skipped, META is not first, and reads stay bounded', t => {
  const file = fixture(t), memorySize = 2 ** 32 + 17;
  const memoryHead = head('MEMM', Buffer.alloc(0), { stored: memorySize, raw: memorySize });
  const m = chunk('META', metaBytes, { id: 'nonempty-meta-id' });
  const payloadStart = 8 + memoryHead.length, metaStart = payloadStart + memorySize;
  const fd = fs.openSync(file, 'w');
  try {
    fs.writeSync(fd, Buffer.from('WSNP\x01\0\0\0'), 0, 8, 0);
    fs.writeSync(fd, memoryHead, 0, memoryHead.length, 8);
    const tail = Buffer.concat([m.h, m.data, Buffer.from('WEND'), sha(Buffer.concat([memoryHead.subarray(28), m.h.subarray(m.h.length - 32)]))]);
    fs.writeSync(fd, tail, 0, tail.length, metaStart);
  } finally { fs.closeSync(fd); }
  instrument(reads => {
    const got = inspect(file);
    assert.deepEqual(got.metadata, meta);
    assert.equal(got.verification.skippedStoredBytes, memorySize);
    for (const r of reads) assert(r.pos + r.length <= payloadStart || r.pos >= metaStart, 'memory payload unread');
    const requestedBytes = reads.reduce((n, r) => n + r.length, 0);
    assert(requestedBytes < 1024, 'total requested reads under 1KiB');
    t.diagnostic(JSON.stringify({ sparseStoredMemoryBytes: memorySize, requestedBytes, reads: reads.length, memoryPayloadBytesRead: 0 }));
    assert(reads.every(r => r.length <= Math.max(52, metaBytes.length)));
  });
});

test('skipped corruption is explicitly outside verification; full reader rejects it', t => {
  const file = fixture(t), b = container([chunk('MEMM', Buffer.from('memory')), chunk('META', metaBytes)]);
  b[68] ^= 1; put(file, b);
  assert.deepEqual(inspect(file).metadata, meta);
  assert.match(inspect(file).verification.skippedChunkPayloads, /NOT verified/);
  assert.throws(() => readSnapshot(file), /digest mismatch/);
});

test('every truncation of a small authored file rejects and closes', t => {
  const file = fixture(t), b = valid();
  for (let n = 0; n < b.length; n++) {
    put(file, b.subarray(0, n));
    instrument(() => assert.throws(() => inspect(file), /snapshot metadata:/));
  }
});

test('exact end, trailer hash, META digest, and JSON checked', t => {
  const file = fixture(t);
  const cases = [
    [Buffer.concat([valid(), Buffer.from('extra')]), /trailer or trailing/],
    [(() => { const b = valid(); b[b.length - 1] ^= 1; return b; })(), /trailer digest/],
    [(() => { const b = valid(); b[68] ^= 1; return b; })(), /META hash/],
    [container([chunk('META', Buffer.from('{'))]), /JSON|position|property/],
  ];
  for (const [b, error] of cases) {
    put(file, b); instrument(() => assert.throws(() => inspect(file), error));
  }
});

test('META required exactly once, including duplicates after unrelated chunks', t => {
  const file = fixture(t);
  for (const chunks of [[], [chunk('MEMM', Buffer.alloc(0))],
    [chunk('META', metaBytes), chunk('HOST', Buffer.from('x')), chunk('META', metaBytes)]]) {
    put(file, container(chunks));
    instrument(() => assert.throws(() => inspect(file), /META missing|duplicate META/));
  }
});

test('META compressed/unknown codecs clearly refused without decompression', t => {
  const file = fixture(t);
  for (const codec of [1, 2, 255]) {
    put(file, container([chunk('META', metaBytes, { codec })]));
    assert.throws(() => inspect(file), new RegExp(`unsupported META codec ${codec}`));
  }
});

test('bad magic/version, oversized IDs, unsafe lengths, and raw mismatch refused before payload reads', t => {
  const file = fixture(t);
  const cases = [
    [b => b.write('FAIL'), /not a WASNAP/],
    [b => b.writeUInt32LE(2, 4), /format version/],
    [b => b.writeUInt32LE(MAX_ID_BYTES + 1, 12), /id length limit/],
    [b => u64(b, 20, 2n ** 53n), /unsafe chunk length/],
    [b => u64(b, 28, 2n ** 53n), /unsafe chunk length/],
    [b => u64(b, 28, 1000000), /truncated input/],
    [b => u64(b, 20, 1), /raw\/stored length/],
  ];
  for (const [mutate, error] of cases) {
    const b = valid(); mutate(b); put(file, b);
    instrument(reads => {
      assert.throws(() => inspect(file), error);
      assert(reads.every(r => r.pos < 68));
    });
  }
});

test('oversized META rejected without reading its payload', t => {
  const file = fixture(t), b = container([chunk('META', Buffer.alloc(MAX_METADATA_BYTES + 1))]);
  put(file, b);
  instrument(reads => {
    assert.throws(() => inspect(file), /META size limit/);
    assert(reads.every(r => r.pos < 68));
  });
});

test('ID/META allocation limits include their boundary; excessive chunk count rejected', t => {
  const file = fixture(t);
  const padded = Buffer.concat([metaBytes, Buffer.alloc(MAX_METADATA_BYTES - metaBytes.length, 32)]);
  put(file, container([chunk('META', padded, { id: 'i'.repeat(MAX_ID_BYTES) })]));
  instrument(reads => {
    assert.deepEqual(inspect(file).metadata, meta);
    assert(!reads.some(r => r.pos >= 16 && r.pos < 16 + MAX_ID_BYTES), 'ID bytes skipped');
    assert(Math.max(...reads.map(r => r.length)) <= MAX_METADATA_BYTES);
  });
  // Finite zero-payload headers, approximately 6MiB; no retained checkpoint.
  const empty = chunk('HOST', Buffer.alloc(0));
  put(file, container([chunk('META', metaBytes), ...Array(MAX_CHUNKS).fill(empty)]));
  instrument(() => assert.throws(() => inspect(file), /chunk count limit/));
});

test('post-META lengths remain checked and invalid compressed memory is never decoded', t => {
  const file = fixture(t);
  const b = container([chunk('META', metaBytes), chunk('MEMM', Buffer.from('not compressed'), { codec: 2, raw: 100 })]);
  put(file, b);
  assert.deepEqual(inspect(file).metadata, meta);
  assert.throws(() => readSnapshot(file));
  // Stored length of the later memory chunk exceeds the file boundary.
  u64(b, 68 + metaBytes.length + 20, Number.MAX_SAFE_INTEGER);
  put(file, b);
  instrument(() => assert.throws(() => inspect(file), /truncated input/));
});

test('file-size changes detected and nonregular inputs rejected with fd retirement', t => {
  const file = put(fixture(t), valid());
  const old = fs.fstatSync;
  instrument(() => {
    let calls = 0;
    fs.fstatSync = (...args) => { const s = old(...args); if (++calls === 2) s.size--; return s; };
    assert.throws(() => inspect(file), /file size changed/);
  });
  instrument(() => {
    fs.fstatSync = (...args) => ({ size: old(...args).size, isFile: () => false });
    assert.throws(() => inspect(file), /file type\/size/);
  });
});

test('short reads are completed; zero reads and fs failures close descriptors', t => {
  const file = put(fixture(t), valid());
  instrument(() => assert.deepEqual(inspect(file).metadata, meta), { short: true });
  for (const options of [{ zero: true }, { failRead: true }, { failStat: true }]) {
    instrument(() => assert.throws(() => inspect(file), /short read|authored .* failure/), options);
  }
});

test('metadata CLI reports scope and finite failures; snapshot-part META keeps full verification', t => {
  const file = put(fixture(t), valid());
  const run = (tool, args) => spawnSync(process.execPath, [path.join(__dirname, '../tools', tool), ...args],
    { encoding: 'utf8', timeout: 5000, maxBuffer: 1024 * 1024 });
  const ok = run('snapshot-metadata.js', [file]);
  assert.equal(ok.status, 0, ok.stderr); assert.deepEqual(JSON.parse(ok.stdout).metadata, meta);
  assert.equal(JSON.parse(ok.stdout).verification.restoreValidation, 'not performed');
  assert.equal(run('snapshot-metadata.js', []).status, 2);
  put(file, Buffer.from('bad'));
  const bad = run('snapshot-metadata.js', [file]);
  assert.equal(bad.status, 1); assert.equal(bad.stdout, '');
  const b = container([chunk('META', metaBytes), chunk('MEMM', Buffer.from('memory'))]);
  b[68 + metaBytes.length + 60] ^= 1; put(file, b);
  assert.equal(run('snapshot-metadata.js', [file]).status, 0);
  assert.notEqual(run('snapshot-part.js', [file, 'META']).status, 0);
});
