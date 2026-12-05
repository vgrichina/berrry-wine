'use strict';
// Production writer, authored bytes, real filesystem; no snapshot session or guest.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { execFileSync } = require('node:child_process');
const formatPath = require.resolve('../lib/snapshot/format');
const { writeSnapshot } = require(formatPath);
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-writer-owner-'));
const chunks = [{ tag: 'DATA', id: 'small', data: Buffer.from('authored snapshot bytes') }];
const prior = Buffer.from('previous final snapshot');
const foreign = Buffer.from('unrelated temporary file');
const failures = [];
let checks = 0;
const hash = b => crypto.createHash('sha256').update(b).digest();
// Independently author the expected raw v1 container, without calling the reader.
const header = Buffer.alloc(21);
header.write('WSNP'); header.writeUInt32LE(1, 4); header.write('DATA', 8);
header.writeUInt32LE(5, 12); header.write('small', 16);
// codec/padding begin at 21; lengths begin at 25 (20 bytes total).
const lengths = Buffer.alloc(20);
lengths.writeUInt32LE(chunks[0].data.length, 4);
lengths.writeUInt32LE(chunks[0].data.length, 12);
const digest = hash(chunks[0].data);
const expected = Buffer.concat([header, lengths, digest,
  chunks[0].data, Buffer.from('WEND'), hash(digest)]);
function patched(method, replacement, fn) {
  const original = fs[method];
  fs[method] = (...args) => replacement(original, ...args);
  try { return fn(); } finally { fs[method] = original; }
}
function check(name, fn) {
  const dir = fs.mkdtempSync(path.join(root, 'case-'));
  const file = path.join(dir, 'save.wasnap');
  fs.writeFileSync(file, prior);
  fs.writeFileSync(file + '.tmp', foreign);
  try { fn(file, dir); checks++; console.log('PASS ' + name); }
  catch (error) { failures.push(name + ': ' + error.message); console.log('FAIL ' + name + ': ' + error.message); }
}
function untouched(file, dir) {
  assert.deepEqual(fs.readFileSync(file), prior, 'previous final preserved');
  assert.deepEqual(fs.readFileSync(file + '.tmp'), foreign, 'foreign .tmp preserved');
  assert.deepEqual(fs.readdirSync(dir).sort(), ['save.wasnap', 'save.wasnap.tmp'], 'owned staging retired');
}
// Small, independently framed multi-chunk oracle, including binary views,
// UTF-8 IDs, repeated tags, raw bytes and empty compressed payloads.
const backing = Buffer.alloc(65552);
let seed = 12345;
for (let i = 0; i < backing.length; i++) {
  seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
  backing[i] = seed & 255;
}
const multi = [
  { tag: 'META', data: Buffer.from('{"batch":7}') },
  { tag: 'DATA', id: 'memory-é', data: backing.subarray(7, 65543), compress: true },
  { tag: 'DATA', id: 'raw', data: backing.subarray(11, 8203) },
  { tag: 'HOST', id: 'empty', data: Buffer.alloc(0), compress: true },
  { tag: 'DATA', id: '', data: Buffer.alloc(32768, 65), compress: true },
];
function container(entries, codec) {
  const parts = [Buffer.from('WSNP\x01\0\0\0')], digests = [];
  for (const c of entries) {
    const id = Buffer.from(c.id || '');
    const stored = !c.compress ? c.data : codec === 1 ? zlib.zstdCompressSync(c.data, {
      params: { [zlib.constants.ZSTD_c_compressionLevel]: 3 },
    }) : zlib.deflateSync(c.data);
    const framing = Buffer.alloc(8 + id.length + 20);
    framing.write(c.tag, 0, 4, 'latin1');
    framing.writeUInt32LE(id.length, 4); id.copy(framing, 8);
    framing[8 + id.length] = c.compress ? codec : 0;
    framing.writeBigUInt64LE(BigInt(c.data.length), 12 + id.length);
    framing.writeBigUInt64LE(BigInt(stored.length), 20 + id.length);
    const d = hash(c.data); digests.push(d);
    parts.push(framing, d, stored);
  }
  return Buffer.concat([...parts, Buffer.from('WEND'), hash(Buffer.concat(digests))]);
}
try {
  const native = zlib.zstdCompressSync;
  try {
    for (const codec of [2, ...(typeof native === 'function' ? [1] : [])]) {
      zlib.zstdCompressSync = codec === 1 ? native : undefined;
      for (const entries of [[], multi.map(c => ({ ...c, compress: false })), multi]) {
        check(`streamed exact v1 bytes codec=${codec} chunks=${entries.length}`, (file, dir) => {
          const want = container(entries, codec);
          const ends = entries.map((c, i) => container(entries.slice(0, i + 1), codec).length - 36);
          let stage, writes = 0, consumed = 0;
          const iterable = {
            *[Symbol.iterator]() {
              for (const c of entries) {
                // Advancing the producer requires the previous payload to be
                // fully on disk, with final publication still untouched.
                if (consumed) {
                  assert.ok(writes > 0);
                  const partial = fs.readFileSync(stage);
                  assert.deepEqual(partial, want.subarray(0, partial.length));
                  assert.equal(partial.length, ends[consumed - 1], 'previous payload fully written');
                }
                assert.deepEqual(fs.readFileSync(file), prior);
                consumed++;
                yield c;
              }
            },
          };
          patched('openSync', (original, target, flags) => {
            if (flags === 'r') return original(target, flags); // fixture observations
            assert.equal(flags, 'wx'); stage = target;
            return original(target, flags);
          }, () => patched('writeFileSync', (original, fd, bytes) => {
            assert.equal(typeof fd, 'number'); writes++;
            original(fd, bytes);
          }, () => {
            // Raw encoding needs no concatenation at all, including the
            // trailer digest. Keep the oracle outside this guarded scope.
            const concat = Buffer.concat;
            if (entries.every(c => !c.compress)) Buffer.concat = () => {
              throw new Error('writer must not concatenate raw container buffers');
            };
            try { writeSnapshot(file, iterable); } finally { Buffer.concat = concat; }
          }));
          assert.equal(consumed, entries.length);
          assert.deepEqual(fs.readFileSync(file), want);
          assert.deepEqual(fs.readFileSync(file + '.tmp'), foreign);
          assert.equal(fs.readdirSync(dir).length, 2);
        });
      }
    }
  } finally { zlib.zstdCompressSync = native; }
  console.log(`Native zstd byte equivalence: ${typeof native === 'function' ? 'tested' : 'unavailable; not tested'}`);
  check('short underlying writes complete all multi-chunk bytes', (file, dir) => {
    const entries = multi.map(c => ({ ...c, compress: false }));
    const want = container(entries, 0);
    let shortWrites = 0;
    patched('writeSync', (original, fd, bytes, offset, length, position) => {
      if (length > 7) shortWrites++;
      return original(fd, bytes, offset, Math.min(length, 7), position);
    }, () => writeSnapshot(file, entries));
    assert.ok(shortWrites > 100, 'actual short-write loop exercised');
    assert.deepEqual(fs.readFileSync(file), want);
    assert.deepEqual(fs.readFileSync(file + '.tmp'), foreign);
    assert.equal(fs.readdirSync(dir).length, 2);
  });
  for (const at of [12, 14]) {
    check(`late partial write failure at call ${at} cleans staging`, (file, dir) => {
      const error = Object.assign(new Error('late write failure'), { code: 'ENOSPC' });
      let writes = 0, fd;
      patched('writeFileSync', (original, target, bytes) => {
        fd = target;
        assert.deepEqual(fs.readFileSync(file), prior);
        if (++writes === at) {
          original(target, bytes.subarray(0, 3));
          throw error;
        }
        return original(target, bytes);
      }, () => assert.throws(() => writeSnapshot(file, multi.slice(0, 2)), e => e === error));
      assert.equal(writes, at, 'second payload or final trailer digest reached');
      untouched(file, dir);
      assert.throws(() => fs.fstatSync(fd), { code: 'EBADF' });
    });
  }
  check('encoding failure after a completed chunk preserves error and cleans staging', (file, dir) => {
    const error = new Error('finite encoding failure');
    let fd;
    const broken = { tag: 'DATA', get data() { throw error; } };
    patched('writeFileSync', (original, target, bytes) => {
      fd = target; return original(target, bytes);
    }, () => assert.throws(() => writeSnapshot(file, [multi[0], broken]), e => e === error));
    untouched(file, dir);
    assert.throws(() => fs.fstatSync(fd), { code: 'EBADF' });
  });
  check('compression failure leaves absent destination absent and closes staging', (file, dir) => {
    fs.unlinkSync(file);
    const error = new Error('finite compression failure');
    const compress = zlib.deflateSync, native = zlib.zstdCompressSync;
    let fd;
    try {
      zlib.zstdCompressSync = undefined;
      zlib.deflateSync = () => { throw error; };
      patched('writeFileSync', (original, target, bytes) => {
        fd = target; return original(target, bytes);
      }, () => assert.throws(() => writeSnapshot(file, multi), e => e === error));
    } finally { zlib.deflateSync = compress; zlib.zstdCompressSync = native; }
    assert.deepEqual(fs.readdirSync(dir), ['save.wasnap.tmp']);
    assert.deepEqual(fs.readFileSync(file + '.tmp'), foreign);
    assert.throws(() => fs.fstatSync(fd), { code: 'EBADF' });
  });
  check('successful publication preserves foreign .tmp and exact format bytes', (file, dir) => {
    writeSnapshot(file, chunks);
    assert.deepEqual(fs.readFileSync(file), expected);
    assert.deepEqual(fs.readFileSync(file + '.tmp'), foreign);
    assert.equal(fs.readdirSync(dir).length, 2);
  });
  check('partial write failure preserves exact error and retires staging', (file, dir) => {
    const error = Object.assign(new Error('finite partial write failure'), { code: 'ENOSPC' });
    let fd;
    patched('writeFileSync', (original, target, bytes, ...rest) => {
      fd = target;
      original(target, bytes.subarray(0, 7), ...rest);
      throw error;
    }, () => assert.throws(() => writeSnapshot(file, chunks), e => e === error));
    untouched(file, dir);
    assert.throws(() => fs.fstatSync(fd), { code: 'EBADF' }, 'owned descriptor closed');
  });
  for (const method of ['writeFileSync', 'renameSync']) {
    check(method + ' failure without foreign .tmp leaves no owned staging', (file, dir) => {
      fs.unlinkSync(file + '.tmp');
      const error = new Error('finite ' + method + ' failure');
      patched(method, (original, ...args) => {
        if (method === 'writeFileSync') original(args[0], args[1].subarray(0, 7));
        throw error;
      }, () => assert.throws(() => writeSnapshot(file, chunks), e => e === error));
      assert.deepEqual(fs.readFileSync(file), prior);
      assert.deepEqual(fs.readdirSync(dir), ['save.wasnap']);
    });
  }
  check('rename failure preserves exact error and retires staging', (file, dir) => {
    const error = Object.assign(new Error('finite rename failure'), { code: 'EIO' });
    patched('renameSync', () => { throw error; }, () =>
      assert.throws(() => writeSnapshot(file, chunks), e => e === error));
    untouched(file, dir);
  });
  check('real rename refusal against directory retires staging', (file, dir) => {
    const destination = path.join(dir, 'directory');
    fs.mkdirSync(destination);
    fs.writeFileSync(path.join(destination, 'sentinel'), prior);
    assert.throws(() => writeSnapshot(destination, chunks), e => ['EISDIR', 'ENOTDIR', 'EEXIST', 'EPERM'].includes(e.code));
    assert.deepEqual(fs.readFileSync(path.join(destination, 'sentinel')), prior);
    assert.deepEqual(fs.readdirSync(dir).sort(), ['directory', 'save.wasnap', 'save.wasnap.tmp']);
  });
  check('real missing-parent open refusal creates nothing', (file, dir) => {
    assert.throws(() => writeSnapshot(path.join(dir, 'missing', 'save'), chunks), { code: 'ENOENT' });
    untouched(file, dir);
  });
  check('foreign .tmp symlink target remains untouched', (file, dir) => {
    fs.unlinkSync(file + '.tmp');
    const target = path.join(dir, 'foreign');
    fs.writeFileSync(target, foreign);
    fs.symlinkSync(target, file + '.tmp');
    writeSnapshot(file, chunks);
    assert.deepEqual(fs.readFileSync(target), foreign);
    assert.ok(fs.lstatSync(file + '.tmp').isSymbolicLink());
    assert.deepEqual(fs.readFileSync(file), expected);
  });
  check('independent process can publish between staging and rename', (file, dir) => {
    let calls = 0;
    patched('renameSync', (original, source, destination) => {
      calls++;
      assert.deepEqual(fs.readFileSync(file), prior);
      execFileSync(process.execPath, ['-e', `require(${JSON.stringify(formatPath)}).writeSnapshot(process.argv[1], [{tag:'DATA',data:Buffer.from('peer')}]);`, file], { timeout: 10000 });
      assert.notDeepEqual(fs.readFileSync(file), prior, 'peer published');
      return original(source, destination);
    }, () => writeSnapshot(file, chunks));
    assert.equal(calls, 1);
    assert.deepEqual(fs.readFileSync(file), expected, 'last rename publishes its own bytes');
    assert.deepEqual(fs.readFileSync(file + '.tmp'), foreign);
    assert.equal(fs.readdirSync(dir).length, 2);
  });
  check('exclusive open collision preserves foreign staging and exact error', (file, dir) => {
    const uuid = 'authored-collision';
    const occupied = file + '.tmp-' + uuid;
    fs.writeFileSync(occupied, foreign);
    let caught;
    const originalUUID = crypto.randomUUID;
    crypto.randomUUID = () => uuid;
    try {
      patched('openSync', (original, target, flags) => {
        assert.equal(target, occupied);
        assert.equal(flags, 'wx');
        try { return original(target, flags); } catch (error) { caught = error; throw error; }
      }, () => assert.throws(() => writeSnapshot(file, chunks), e => e === caught && e.code === 'EEXIST'));
    } finally { crypto.randomUUID = originalUUID; }
    assert.deepEqual(fs.readFileSync(occupied), foreign);
    assert.deepEqual(fs.readFileSync(file), prior);
    assert.deepEqual(fs.readFileSync(file + '.tmp'), foreign);
    assert.equal(fs.readdirSync(dir).length, 3);
  });
  check('close failure preserves exact error and retires staging', (file, dir) => {
    const error = new Error('finite close failure');
    let fd;
    patched('closeSync', (original, target) => {
      fd = target;
      original(target);
      throw error;
    }, () => assert.throws(() => writeSnapshot(file, chunks), e => e === error));
    untouched(file, dir);
    assert.throws(() => fs.fstatSync(fd), { code: 'EBADF' });
  });
  check('secondary close error preserves original write error', (file, dir) => {
    const error = new Error('original write failure');
    patched('writeFileSync', () => { throw error; }, () =>
      patched('closeSync', (original, fd) => {
        original(fd);
        throw new Error('finite cleanup close failure');
      }, () => assert.throws(() => writeSnapshot(file, chunks), e => e === error)));
    untouched(file, dir);
  });
  check('cleanup refusal does not replace original rename error', (file, dir) => {
    const error = new Error('original rename failure');
    let stage;
    patched('renameSync', (original, source) => { stage = source; throw error; }, () =>
      patched('unlinkSync', () => { throw new Error('finite cleanup refusal'); }, () =>
        assert.throws(() => writeSnapshot(file, chunks), e => e === error)));
    assert.deepEqual(fs.readFileSync(file), prior);
    assert.deepEqual(fs.readFileSync(file + '.tmp'), foreign);
    assert.ok(stage && fs.existsSync(stage), 'unremovable owned staging remains observable');
    fs.unlinkSync(stage); // injection is restored; retire this fixture only.
  });
  console.log(JSON.stringify({ checks, failures, rawSha256: hash(expected).toString('hex') }));
  assert.deepEqual(failures, []);
} finally {
  fs.rmSync(root, { recursive: true });
}
