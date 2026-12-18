'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const zlib = require('node:zlib');
const { Readable } = require('node:stream');
const { spawn } = require('node:child_process');
const E = require('../tools/evidence-exact-store.cjs');
const C = require('../tools/evidence-exact-consumer.cjs');
const R = require('../tools/evidence-exact-receipts.cjs');
const Recovery = require('../tools/benchmark-command-recovery.cjs');
const pin = b => ({ bytes: b.length, sha256: crypto.createHash('sha256').update(b).digest('hex') });
async function main() {
  // Test fallback and composition explicitly, independent of an optional
  // enclosing custody adapter. The enclosing physical wrappers remain active.
  const enclosing = ['open', 'openSync', 'mkdirSync', 'renameSync', 'write', 'writev', 'writeFileSync'].map(n => [fs[n], fs[n][E.WRITE_ADMISSION]]);
  for (const [operation] of enclosing) delete operation[E.WRITE_ADMISSION];
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'evidence-exact-'));
  const options = { scopeRoot: root, totalCap: 24 * 1048576, reserveBytes: 65536, minimumFreeBytes: 1500000000, timeoutMs: 10000 };
  try {
    if (typeof zlib.zstdCompressSync === 'function') {
      const frame = zlib.zstdCompressSync(Buffer.from('independent exact frame envelope'), { params: { [zlib.constants.ZSTD_c_checksumFlag]: 1 } });
      const run = async b => { const chunks = []; await require('node:stream/promises').pipeline(Readable.from([...b].map(n => Buffer.from([n]))), E.frameEnvelope(), new (require('node:stream').Writable)({ write(b,e,cb) { chunks.push(b); cb(); } })); return Buffer.concat(chunks); };
      assert.deepEqual(await run(frame), frame);
      const joined = Buffer.concat([frame, zlib.zstdCompressSync(Buffer.alloc(0))]);
      assert.deepEqual(await run(joined), joined), 'complete concatenated ordinary frames stay byte exact';
      for (let cut = 0; cut < frame.length; cut++) await assert.rejects(run(frame.subarray(0, cut)), /frame/);
      await assert.rejects(run(Buffer.concat([frame, Buffer.from([0])])), /trailing/);
      const reserved = Buffer.from(frame); reserved[4] |= 8; await assert.rejects(run(reserved), /reserved/);
    }
    {
    // Fresh bounded encoded windows avoid four preads per frame. Count actual
    // reads rather than asserting a timing, and mutate a later window between
    // independent calls to prove there is no retained validation/byte cache.
    {
      const buffered = new E.Store(root + '/windowed', { ...options, receipts: 'literal-gzip-v1' });
      const entries = Array.from({ length: 24 }, (_, i) => ({
        target: buffered.root + '/journal/window-' + i + '.json', raw: crypto.randomBytes(6000)
      }));
      const actualWrite = fs.writeSync; let largestPublication = 0, publicationWrites = 0;
      try {
        fs.writeSync = function (fd, b, offset, length, position) {
          if (fs.readlinkSync('/proc/self/fd/' + fd) === R.file(buffered.root)) {
            publicationWrites++; largestPublication = Math.max(largestPublication, length);
          }
          return actualWrite(fd, b, offset, length, position);
        };
        R.publishMany(buffered, entries);
      } finally { fs.writeSync = actualWrite; }
      assert(publicationWrites > 1 && largestPublication > 4096 && largestPublication <= E.HWM,
        'publication uses bounded windows while retaining actual syscall guards');
      const file = R.file(buffered.root), saved = fs.readFileSync(file);
      const open = fs.openSync, read = fs.readSync; let packfd, reads = 0, largest = 0;
      try {
        fs.openSync = function (f, ...args) { const fd = open(f, ...args); if (f === file) packfd = fd; return fd; };
        fs.readSync = function (fd, b, offset, length, position) {
          if (fd === packfd) { reads++; largest = Math.max(largest, length); }
          return read(fd, b, offset, length, position);
        };
        assert.deepEqual(R.read(buffered.root, entries[23].target), entries[23].raw);
      } finally { fs.openSync = open; fs.readSync = read; }
      assert(reads <= Math.ceil(saved.length / 65536), 'one pread per bounded encoded window');
      assert(largest <= 65536);
      const changed = Buffer.from(saved); changed[65536 + 37] ^= 1; fs.writeFileSync(file, changed);
      assert.throws(() => R.read(buffered.root, entries[23].target), /seal/);
      fs.writeFileSync(file, saved);
      assert.deepEqual(R.read(buffered.root, entries[23].target), entries[23].raw);
      fs.rmSync(buffered.root, { recursive: true });
    }
    // Literal publication is opt-in. Recover unknown fields and lexical JSON
    // bytes from a fresh file descriptor, including after an interrupted append.
    const literal = new E.Store(root + '/literal', { ...options, receipts: 'literal-gzip-v1' });
    const target = literal.root + '/bases/opaque.json';
    const opaque = Buffer.from(' {"duplicate":1,"duplicate":2,"signed":-0,"future":{"unknown":[null,"\\u0041"]}}\r\n');
    R.publish(literal, target, opaque);
    assert(!fs.existsSync(target));
    assert.deepEqual(literal.receiptBytes(target), opaque);
    assert.deepEqual(E.Store.open(literal.root).receiptBytes(target), opaque);
    assert.throws(() => R.publish(literal, target, opaque), /exists/);
    const second = literal.root + '/bases/second.json';
    const pack = R.file(literal.root), originalPack = fs.readFileSync(pack);
    const watermark = fs.readFileSync(pack + '.head');
    const realWrite = fs.writeSync; let bytesWritten = 0;
    try {
      fs.writeSync = (fd, b, offset, length, position) => {
        if (fs.readlinkSync('/proc/self/fd/' + fd) === pack) {
          if (bytesWritten) throw Error('interrupted literal append');
          const n = realWrite(fd, b, offset, Math.min(7, length), position); bytesWritten += n; return n;
        }
        return realWrite(fd, b, offset, length, position);
      };
      assert.throws(() => R.publishMany(literal, [{ target: second, raw: opaque }, { target: literal.root + '/bases/fourth.json', raw: opaque }]), /interrupted literal/);
    } finally { fs.writeSync = realWrite; }
    assert(R.scan(literal.root).tornTail);
    assert(!R.has(literal.root, second)); assert(!R.has(literal.root, literal.root + '/bases/fourth.json'));
    assert.deepEqual(R.read(literal.root, target), opaque);
    assert.deepEqual(fs.readFileSync(pack + '.head'), watermark);
    assert.throws(() => R.publish(literal, second, opaque), /quarantined/);
    // Restore only this controlled fixture, never a production failed pack.
    fs.writeFileSync(pack, originalPack); fs.rmdirSync(pack + '.publishing');
    const corrupt = Buffer.from(originalPack); corrupt[20] ^= 1; fs.writeFileSync(pack, corrupt);
    assert.throws(() => R.read(literal.root, target), /seal/);
    fs.writeFileSync(pack, originalPack.subarray(0, originalPack.length - 1));
    assert.throws(() => R.read(literal.root, target), /offset|truncation/);
    fs.writeFileSync(pack, originalPack);
    fs.chmodSync(pack + '.head', 0o600);
    fs.writeFileSync(pack + '.head', JSON.stringify({ version: 1, bytes: 17 }));
    assert.throws(() => R.read(literal.root, target), /truncation/);
    fs.writeFileSync(pack + '.head', watermark);
    // Existing append opens have no create/truncate flags; their actual write
    // must still re-enter the Store/enclosing admission after that open.
    const appendOpen = fs.openSync, appendWrite = fs.writeFileSync[E.WRITE_ADMISSION];
    let appendFlags, appendRefusals = 0;
    try {
      fs.openSync = function (f, flags, ...args) { if (f === pack) appendFlags = flags; return appendOpen(f, flags, ...args); };
      fs.writeFileSync[E.WRITE_ADMISSION] = (requirement, fd) => {
        assert.equal(fs.readlinkSync('/proc/self/fd/' + fd), pack);
        E.checkAllocations([requirement]);appendRefusals++;throw Error('fresh append physical refusal');
      };
      assert.throws(() => R.publish(literal, second, opaque), /fresh append physical refusal/);
    } finally { fs.openSync = appendOpen;if(appendWrite)fs.writeFileSync[E.WRITE_ADMISSION]=appendWrite;else delete fs.writeFileSync[E.WRITE_ADMISSION]; }
    assert.equal(appendFlags, fs.constants.O_WRONLY | fs.constants.O_APPEND | fs.constants.O_NOFOLLOW);
    assert.equal(appendRefusals, 1);assert.deepEqual(fs.readFileSync(pack), originalPack);
    assert.deepEqual(fs.readFileSync(pack + '.head'), watermark);
    fs.rmdirSync(pack + '.publishing'); // Controlled fixture, zero appended bytes.
    // A failed guard must run before pack/open/write and retain every byte.
    const check = literal.check.bind(literal); literal.check = () => { throw Error('literal cap/floor refusal'); };
    assert.throws(() => R.publish(literal, second, opaque), /cap\/floor/);
    assert.deepEqual(fs.readFileSync(pack), originalPack);
    literal.check = check;
    const third = literal.root + '/bases/third.json';
    const sync = fs.fsyncSync;
    try {
      fs.fsyncSync = fd => { if (fs.readlinkSync('/proc/self/fd/' + fd) === pack) throw Error('literal durability failure'); return sync(fd); };
      assert.throws(() => R.publish(literal, third, opaque), /durability/);
    } finally { fs.fsyncSync = sync; }
    assert(!R.has(literal.root, third)); assert.deepEqual(R.read(literal.root, target), opaque);
    assert(fs.existsSync(pack + '.publishing'), 'failed append keeps quarantine');
    fs.rmSync(literal.root, { recursive: true });
    // Both real decoders independently reopen the optional store in a NEW
    // process and compare every ORIGINAL encoded byte directly to a new source.
    if (typeof zlib.createZstdCompress === 'function') {
      const durable = new E.Store(root + '/late-durable', { ...options, receipts: 'literal-gzip-v1', ingester: 'memory', ingestionMemoryBytes: 384 * 1048576 });
      const b = Buffer.from('new complete literal survives late directory fsync failure');
      const sync = fs.fsyncSync;
      try {
        fs.fsyncSync = fd => { if (fs.readlinkSync('/proc/self/fd/' + fd) === durable.root) throw Error('late head durability error'); return sync(fd); };
        await assert.rejects(durable.ingest(async () => Readable.from([b]), pin(b), { group: 'late', provenance: { unknown: -0 } }), /late head durability/);
      } finally { fs.fsyncSync = sync; }
      const recipe = durable.root + '/objects/' + pin(b).sha256 + '/complete.json';
      assert(fs.existsSync(path.dirname(recipe) + '/payload.zst'));
      assert(R.has(durable.root, recipe)); assert(fs.existsSync(R.file(durable.root) + '.publishing'));
      for (const decoder of ['cli', 'memory']) {
        const cold = E.Store.open(durable.root, { ...options, decoder, decoderMemoryBytes: 200 * 1048576 });
        await C.compare(cold, recipe, () => Readable.from([b]));
      }
      assert(!fs.existsSync(durable.root + '/work/active'));
    }
    if (typeof zlib.createZstdCompress === 'function') {
      const store = new E.Store(root + '/producer', { ...options, receipts: 'literal-gzip-v1',
        ingester: 'memory', ingestionMemoryBytes: 384 * 1048576 });
      assert.throws(() => R.createProducer(store), /memory/);
      const producer = R.createProducer(store, { maxObjects: 2, maxRawBytes: 65536, memoryBytes: 1048576 });
      const base = Buffer.from('permanent producer dictionary '.repeat(100));
      const baseObject = await producer.ingest(() => Readable.from([base]), pin(base), { group: 'producer', provenance: { base: true } });
      assert(!baseObject.pendingReceipt); assert(R.has(store.root, baseObject.recipeFile));
      const objects = [];
      for (let i = 0; i < 3; i++) {
        const bytes = Buffer.concat([base, Buffer.from('literal target ' + i)]);
        const object = await producer.ingest(() => Readable.from([bytes]), pin(bytes), { group: 'producer', provenance: { unknown: [i, null] } });
        assert(object.pendingReceipt && object.receipt.proof.byteCompared);
        objects.push({ object, bytes });
        if (i < 2) {
          assert(!R.has(store.root, object.recipeFile), 'pending is never a completed recipe');
          assert.throws(() => store.recipe(object.recipeFile), /absent/);
        }
      }
      const completed = producer.finish();
      assert(completed.pass && completed.durable); assert.equal(completed.objects, 4);
      assert.equal(completed.deferredObjects, 3); assert.equal(completed.committedObjects, 3); assert.equal(completed.batches, 2);
      assert(completed.peakRawBytes <= 65536); assert.throws(() => producer.finish(), /closed/);
      for (const decoder of ['cli', 'memory']) {
        const cold = E.Store.open(store.root, { ...options, decoder, decoderMemoryBytes: 200 * 1048576 });
        for (const { object, bytes } of objects) {
          assert.deepEqual(cold.recipe(object.recipeFile), object.receipt);
          const proof = await C.compare(cold, object.recipeFile, () => Readable.from([bytes]));
          assert(proof.everyByteCompared && proof.sourceClose.closesJoined);
        }
        let opened = 0, joined = 0;
        const batch = await C.compareMany(cold, objects.map(({ object, bytes }) => ({ recipeFile: object.recipeFile,
          source: () => { opened++; return Readable.from([bytes]); } })), async (row, proof) => {
          assert(proof.everyByteCompared && proof.sourceClose.closesJoined);
          assert(decoder === 'memory' ? proof.close.closesJoined : proof.close.actualAwaitedClose);
          if (decoder === 'memory') assert(proof.close.dictionaryClose.closesJoined);
          if (decoder === 'cli') {
            assert(proof.close.dictionaryBefore.closesJoined && proof.close.dictionaryAfter.closesJoined);
          }
          joined++;
        });
        assert.equal(opened, 3); assert.equal(joined, 3); assert.equal(batch.objects, 3);
        assert.equal(batch.dictionaries, decoder === 'cli' ? 1 : 0);
        assert(batch.dictionaryCloses.every(close => close.actualAwaitedClose));
      }
      const corruptCold = E.Store.open(store.root, { ...options, decoder: 'cli' });
      let completedBeforeCorruption = 0;
      await assert.rejects(C.compareMany(corruptCold, objects.slice(0, 2).map(({ object, bytes }) => ({
        recipeFile: object.recipeFile, source: () => Readable.from([bytes])
      })), async () => {
        completedBeforeCorruption++;
        const work = store.root + '/work/active/base.raw', data = fs.readFileSync(work);
        data[0] ^= 1; fs.writeFileSync(work, data);
      }), /identity/);
      assert.equal(completedBeforeCorruption, 1, 'a successful prior dictionary validation is never reused');
      assert(!fs.existsSync(store.root + '/work/active'));
      const interrupted = new E.Store(root + '/producer-interrupted', { ...options, receipts: 'literal-gzip-v1',
        ingester: 'memory', ingestionMemoryBytes: 384 * 1048576 });
      const unfinished = R.createProducer(interrupted, { maxObjects: 2, maxRawBytes: 65536, memoryBytes: 1048576 });
      const object = await unfinished.ingest(() => Readable.from([base]), pin(base), { provenance: { pending: true } });
      const realSync = fs.fsyncSync;
      try {
        fs.fsyncSync = fd => { if (fs.readlinkSync('/proc/self/fd/' + fd) === R.file(interrupted.root)) throw Error('producer durable commit failure'); return realSync(fd); };
        assert.throws(() => unfinished.finish(), /durable commit failure/);
      } finally { fs.fsyncSync = realSync; }
      assert.throws(() => unfinished.finish(), /closed/);
      assert(!R.has(interrupted.root, object.recipeFile));
      assert(fs.existsSync(path.dirname(object.recipeFile) + '/payload.zst'), 'failed batch preserves proved pending payload');
      assert(!fs.existsSync(interrupted.root + '/work/active'));
      fs.rmSync(store.root, { recursive: true }); fs.rmSync(interrupted.root, { recursive: true });
    }
    const packed = new E.Store(root + '/packed', { ...options, receipts: 'literal-gzip-v1',
      ...(typeof zlib.createZstdCompress === 'function' ? { ingester: 'memory', ingestionMemoryBytes: 384 * 1048576 } : {}) });
    const raw = Buffer.from(' {"all":"' + 'opaque original '.repeat(4000) + '","future":{"v":-0}}\r\n');
    const changed = Buffer.from(raw); changed[10] ^= 1;
    const wrapped = zlib.gzipSync(changed); wrapped[4] = 123; // Original gzip wrapper retained literally.
    const fixtures = [raw, changed, wrapped];
    const coldRows = [];
    for (let i = 0; i < fixtures.length; i++) {
      const b = fixtures[i], object = await packed.ingest(async () => Readable.from([b]), pin(b),
        { group: i < 2 ? 'paired' : undefined, provenance: { opaqueUnknown: { original: 'entire value' } } });
      assert(!fs.existsSync(object.recipeFile));
      const original = root + '/original-' + i; fs.writeFileSync(original, b);
      coldRows.push({ recipeFile: object.recipeFile, original });
    }
    for (const decoder of ['cli', ...(typeof zlib.createZstdDecompress === 'function' ? ['memory'] : [])]) {
      const script = `const fs=require('fs'),assert=require('assert/strict'),E=require(${JSON.stringify(require.resolve('../tools/evidence-exact-store.cjs'))}),C=require(${JSON.stringify(require.resolve('../tools/evidence-exact-consumer.cjs'))});(async()=>{const s=E.Store.open(${JSON.stringify(packed.root)},${JSON.stringify({ ...options, decoder, decoderMemoryBytes: 200 * 1048576 })});let count=0;for(const row of ${JSON.stringify(coldRows)}){const p=await C.compare(s,row.recipeFile,()=>fs.createReadStream(row.original));assert(p.everyByteCompared);assert(p.sourceClose.closesJoined);assert(p.close.actualAwaitedClose||p.close.closesJoined);count++;}console.log(JSON.stringify({decoder:${JSON.stringify(decoder)},count,pass:true}));})().catch(e=>{console.error(e);process.exitCode=1;});`;
      const child = require('node:child_process').spawnSync(process.execPath, [...process.execArgv, '-e', script], { encoding: 'utf8', timeout: 15000 });
      assert.equal(child.status, 0, child.stderr); assert.equal(child.signal, null);
      assert.equal(JSON.parse(child.stdout).count, fixtures.length);
    }
    // An explicit physical dictionary quota replaces only the upfront planning
    // reservation. The real batched writer still refuses BEFORE each syscall.
    const quotaOptions = { ...options, decoder: 'cli', writeBatchBytes: E.HWM, dictionaryPhysicalCap: 512 * 1024 };
    const quotaCold = E.Store.open(packed.root, quotaOptions);
    assert.equal(quotaCold.baseReservation(quotaCold.recipe(coldRows[1].recipeFile)), 512 * 1024);
    await C.compare(quotaCold, coldRows[1].recipeFile, () => fs.createReadStream(coldRows[1].original));
    const deniedCold = E.Store.open(packed.root, { ...quotaOptions, dictionaryPhysicalCap: 4096 });
    await assert.rejects(C.compare(deniedCold, coldRows[1].recipeFile, () => fs.createReadStream(coldRows[1].original)), /physical file allocation cap/);
    assert(!fs.existsSync(packed.root + '/work/active'));
    assert.throws(() => E.Store.open(packed.root, { ...quotaOptions, writeBatchBytes: undefined }), /physical dictionary quota/);
    // End-of-data is insufficient: delayed source destruction and its error
    // must join before comparison succeeds, even when EVERY byte matched.
    const cold = E.Store.open(packed.root, { ...options, timeoutMs: 2000 });
    let late;
    await assert.rejects(C.compare(cold, coldRows[0].recipeFile, () => {
      late = new Readable({ autoDestroy: false, read() { this.push(raw); this.push(null); },
        destroy(e, cb) { setTimeout(() => cb(Error('independent source late error')), 25); } }); return late;
    }), /late error/);
    assert(late.closed); assert(!fs.existsSync(packed.root + '/work/active'));
    const slow = E.Store.open(packed.root, { ...options, timeoutMs: 80 });
    let held, failure;
    try { await C.compare(slow, coldRows[0].recipeFile, () => {
      held = new Readable({ autoDestroy: false, read() { this.push(raw); this.push(null); },
        destroy(e, cb) { setTimeout(() => cb(e), 180); } }); return held;
    }); } catch (e) { failure = e; }
    assert(failure?.pendingCleanup); assert(failure.scopeCustody.quarantined);
    assert(fs.existsSync(packed.root + '/work/active'));
    await slow.pendingCleanup; assert(held.closed);
    assert(!fs.existsSync(packed.root + '/work/active'));
    for (const decoder of ['cli', ...(typeof zlib.createZstdDecompress === 'function' ? ['memory'] : [])]) {
      const lateOpen = E.Store.open(packed.root, { ...options, decoder, decoderMemoryBytes: 200 * 1048576, timeoutMs: 20 });
      assert.equal(lateOpen.options.ingester, undefined, 'cold opening bound must not depend on ingester');
      let opened, failure;
      try { await C.compare(lateOpen, coldRows[0].recipeFile, () => new Promise(resolve => setTimeout(() => {
        opened = new Readable({ read() { this.push(raw); this.push(null); }, destroy(e, cb) { setTimeout(() => cb(e), 25); } }); resolve(opened);
      }, 70))); } catch (e) { failure = e; }
      assert.match(failure?.message || '', /source open deadline/); assert.equal(opened, undefined);
      assert(failure.scopeCustody.quarantined); assert(fs.existsSync(packed.root + '/work/active'));
      await lateOpen.pendingCleanup; assert(opened.closed); assert(!fs.existsSync(packed.root + '/work/active'));
      const never = E.Store.open(packed.root, { ...options, decoder, decoderMemoryBytes: 200 * 1048576, timeoutMs: 20 });
      let uncreated;
      try { await C.compare(never, coldRows[0].recipeFile, () => new Promise(() => {})); } catch (e) { uncreated = e; }
      assert.match(uncreated?.message || '', /source open deadline/); assert(uncreated.scopeCustody.quarantined);
      assert(fs.existsSync(packed.root + '/work/active')); assert(!fs.existsSync(uncreated.scopeCustody.receipt.replace(/\.json$/, '.joined.json')));
      // This fixture never creates a stream or external resource. Preserve its
      // pending quarantine receipt while releasing ONLY the synthetic sentinel.
      fs.rmdirSync(packed.root + '/work/active');
    }
    fs.rmSync(packed.root, { recursive: true });
    }
    {
      const reused = root + '/inode-generation'; fs.mkdirSync(reused);
      fs.writeFileSync(reused + '/old', Buffer.alloc(4096)); fs.writeFileSync(reused + '/new', Buffer.alloc(8192));
      const stat = fs.lstatSync, first = stat(reused + '/old'), second = stat(reused + '/new');
      try {
        fs.lstatSync = (file, ...args) => { const s = stat(file, ...args); if (file === reused + '/new') { s.ino = first.ino; s.birthtimeMs = first.birthtimeMs + 1; } return s; };
        assert.equal(E.allocated(reused), stat(reused).blocks * 512 + (first.blocks + second.blocks) * 512,
          'a reused inode number is a NEW allocation when its birth generation differs');
      } finally { fs.lstatSync = stat; }
      fs.rmSync(reused, { recursive: true });
    }
    // An atomic receipt publication can invalidate a name already returned by
    // readdir. Restart the whole inode census; never omit the vanished entry.
    const race = root + '/allocation-race'; fs.mkdirSync(race);
    fs.writeFileSync(race + '/stable', Buffer.alloc(4096));
    fs.linkSync(race + '/stable', race + '/alias');
    fs.writeFileSync(race + '/receipt.json', Buffer.alloc(4096));
    fs.writeFileSync(race + '/receipt.tmp', Buffer.alloc(8192));
    const lstat = fs.lstatSync; let renamed = false;
    try {
      fs.lstatSync = (file, ...args) => {
        if (file === race + '/receipt.tmp' && !renamed) {
          renamed = true; fs.renameSync(file, race + '/receipt.json');
        }
        return lstat(file, ...args);
      };
      assert.equal(E.allocated(race), lstat(race).blocks * 512 +
        lstat(race + '/stable').blocks * 512 + lstat(race + '/receipt.json').blocks * 512);
      assert(renamed);
      let attempts = 0;
      fs.lstatSync = file => { attempts++; throw Object.assign(Error('continuous publication'), { code: 'ENOENT' }); };
      assert.throws(() => E.allocated(race), /continuous publication/);
      assert.equal(attempts, 8, 'persistent uncertainty must fail closed after bounded retries');
      attempts = 0;
      fs.lstatSync = file => { attempts++; throw Object.assign(Error('access denied'), { code: 'EACCES' }); };
      assert.throws(() => E.allocated(race), /access denied/); assert.equal(attempts, 1);
    } finally { fs.lstatSync = lstat; }
    fs.rmSync(race, { recursive: true });
    // Requested scopes enter only at exact path components. Each scope keeps
    // its own inode set, including links across unrelated and nested scopes.
    const topology = root + '/topology'; fs.mkdirSync(topology);
    for (const dir of ['a', 'ab', 'a/nested', 'a/nested/deep', 'other']) fs.mkdirSync(topology + '/' + dir);
    fs.writeFileSync(topology + '/a/shared', Buffer.alloc(4096));
    for (const file of ['a/nested/link', 'a/nested/deep/link', 'other/link'])
      fs.linkSync(topology + '/a/shared', topology + '/' + file);
    fs.writeFileSync(topology + '/ab/collision', Buffer.alloc(8192));
    fs.symlinkSync(topology + '/ab', topology + '/a/no-follow');
    fs.symlinkSync(topology + '/missing', topology + '/other/dangling');
    const fifo = require('node:child_process').spawnSync('mkfifo', [topology + '/a/pipe'], { timeout: 2000 });
    assert.equal(fifo.status, 0); assert.equal(fifo.signal, null);
    const scopePaths = ['a', 'a/nested', 'a/nested/deep', 'ab', 'other'].map(p => topology + '/' + p);
    const req = scopes => ({ scopes, totalCap: options.totalCap, reserveBytes: 0, additional: 0, minimumFreeBytes: 1500000000 });
    const expected = scopePaths.map(p => E.allocated(p));
    const statPaths = new Map(), floorPaths = new Map(), statfs = fs.statfsSync;
    try {
      fs.lstatSync = (file, ...args) => { statPaths.set(file, (statPaths.get(file) || 0) + 1); return lstat(file, ...args); };
      fs.statfsSync = (file, ...args) => { floorPaths.set(file, (floorPaths.get(file) || 0) + 1); return statfs(file, ...args); };
      const requirements = [...scopePaths.map(p => req([p])), req([scopePaths[0], scopePaths[0], scopePaths[3], scopePaths[4]])];
      for (let operation = 0; operation < 2; operation++) {
        statPaths.clear(); floorPaths.clear();
        const rows = E.checkAllocations(requirements);
        assert.deepEqual(rows.slice(0, scopePaths.length).map(r => r.used), expected);
        assert.equal(rows.at(-1).used, expected[0] + expected[3] + expected[4], 'unrelated roots add conservatively, shared inodes included');
        assert([...statPaths.values()].every(n => n === 1));
        assert.deepEqual([...floorPaths.values()], scopePaths.map(() => 1), 'each operation takes fresh actual filesystem stats');
        assert(!statPaths.has(topology + '/a/no-follow/collision'), 'never follow symlinks');
      }
      // Optional physical union accounts for closed read-only aliases exactly
      // once; a new scope can explicitly leave old retained inodes charged to
      // their existing owner. Default additive behavior above stays unchanged.
      const sharedBlocks = lstat(topology + '/a/shared').blocks * 512;
      const union = E.checkAllocations([{ ...req([scopePaths[0], scopePaths[4]]), uniqueInodes: true },
        { ...req([scopePaths[4]]), alreadyChargedRoots: [scopePaths[0]] }]);
      assert.equal(union[0].used, expected[0] + expected[4] - sharedBlocks);
      assert.equal(union[1].used, expected[4] - sharedBlocks);
      assert.throws(() => E.checkAllocations([{ ...req([scopePaths[0]]), alreadyChargedRoots: [scopePaths[1]] }]), /physical allocation/);
      assert.throws(() => E.checkAllocations([req([scopePaths[0], topology + '/a/no-follow/collision'])]), /unvisited allocation scope/);
      assert.throws(() => E.checkAllocations([{ ...req([scopePaths[0]]), totalCap: expected[0] - 1 }]), /TOTAL allocated cap/);
      fs.statfsSync = file => ({ ...statfs(file), bavail: 0 });
      assert.throws(() => E.checkAllocations([req([scopePaths[0]])]), /owner disk floor/);
      fs.statfsSync = statfs;
      // Publication after readdir invalidates one entry; every membership and
      // inode set must restart, including already-visited nested hardlinks.
      fs.writeFileSync(topology + '/a/receipt.json', Buffer.alloc(4096));
      fs.writeFileSync(topology + '/a/receipt.tmp', Buffer.alloc(8192));
      let renamed = false, firstRootVisits = 0, insidePhysicalRename = false;
      fs.lstatSync = (file, ...args) => {
        if (file === scopePaths[0] && !insidePhysicalRename) firstRootVisits++;
        if (file === topology + '/a/receipt.tmp' && !renamed) { renamed = true; insidePhysicalRename = true; try { fs.renameSync(file, topology + '/a/receipt.json'); } finally { insidePhysicalRename = false; } }
        return lstat(file, ...args);
      };
      const rows = E.checkAllocations(scopePaths.map(p => req([p])));
      assert(renamed); assert.equal(firstRootVisits, 2);
      fs.lstatSync = lstat;
      assert.deepEqual(rows.map(r => r.used), scopePaths.map(p => E.allocated(p)));
      let attempts = 0;
      fs.lstatSync = () => { attempts++; throw Object.assign(Error('continuous publication'), { code: 'ENOENT' }); };
      assert.throws(() => E.checkAllocations([req([scopePaths[0]])]), /continuous publication/);
      assert.equal(attempts, 8);
      attempts = 0;
      fs.lstatSync = () => { attempts++; throw Object.assign(Error('access denied'), { code: 'EACCES' }); };
      assert.throws(() => E.checkAllocations([req([scopePaths[0]])]), /access denied/); assert.equal(attempts, 1);
    } finally { fs.lstatSync = lstat; fs.statfsSync = statfs; fs.rmSync(topology, { recursive: true }); }
    const store = new E.Store(root + '/store', options);
    // Same fixed bytes and real whole-scope checks, with only disk write
    // granularity changed. Count checks rather than asserting noisy wall time.
    const { pipeline } = require('node:stream/promises');
    // Physical allocation includes extent-tree metadata. Nine separately
    // placed extents can need a metadata block beyond rounded data bytes.
    const failedBytes = 1298891, failedData = Math.ceil(failedBytes / 4096) * 4096;
    assert.equal(failedData, 1302528);
    assert(1306624 > failedData);
    assert(E.ext4AllocationBound(failedBytes) >= 1306624);
    for (const invalid of [-1, NaN, Infinity, 1.5, E.MAX + 1, Number.MAX_SAFE_INTEGER])
      assert.throws(() => E.ext4AllocationBound(invalid), /bounded ext4/);
    // An adversarial tree has one nonempty node per extent at every level,
    // even with no packing. Count those blocks independently of the helper.
    for (const length of [0, 1, 4095, 4096, 4097, 1298891, E.MAX]) {
      let remaining = length, data = 0, tree = 0;
      while (remaining > 0) { data++; for (let depth = 1; depth <= 5; depth++) tree++; remaining -= 4096; }
      assert(E.ext4AllocationBound(length) >= (data + tree) * 4096);
      assert.equal(E.ext4AllocationBound(length) % 4096, 0);
    }
    // Real whole-scope inode blocks, not st_size, govern admission. Simulate
    // a fragmented peer whose encoded bytes fit but whose metadata does not.
    const physicalPeer = root + '/physical-peer'; fs.writeFileSync(physicalPeer, Buffer.alloc(4096));
    const actualUsed = E.allocated(root), physicalStat = fs.lstatSync;
    const physicalStore = E.Store.open(store.root, { ...options, totalCap: actualUsed + options.reserveBytes + 4096 });
    fs.lstatSync = (file, ...args) => {
      const st = physicalStat(file, ...args);
      if (file === physicalPeer) st.blocks += 16;
      return st;
    };
    try { assert.throws(() => physicalStore.check(), /TOTAL allocated cap/); }
    finally { fs.lstatSync = physicalStat; fs.unlinkSync(physicalPeer); }
    const batchBytes = 1048576;
    const batched = E.Store.open(store.root, { ...options, writeBatchBytes: batchBytes });
    for (const invalid of [0, -1, Infinity, E.HWM + 1, batchBytes + E.HWM]) {
      assert.throws(() => E.Store.open(store.root, { ...options, writeBatchBytes: invalid }), /bounded write batch/);
    }
    const fixed = Buffer.alloc(batchBytes + 17, 0x93);
    const chunks = Array.from({ length: Math.ceil(fixed.length / E.HWM) }, (_, i) => fixed.subarray(i * E.HWM, (i + 1) * E.HWM));
    const counts = [];
    for (const [name, s] of [['ordinary', store], ['batched', batched]]) {
      const check = s.check; let calls = 0;
      s.check = function(n) { calls++; return check.call(this, n); };
      const file = root + '/' + name;
      try {
        await pipeline(Readable.from(chunks), ...s.writer(file, pin(fixed)));
        assert.deepEqual(fs.readFileSync(file), fixed);
        counts.push(calls);
      } finally { s.check = check; fs.rmSync(file, { force: true }); }
    }
    assert.deepEqual(counts, [17, 3], 'one real scope walk per physical write plus exclusive open');
    // Buffered data grants no allocation lease. A peer can grow the scope
    // after buffering starts; the fresh cap/floor check must reject the flush.
    for (const kind of ['cap', 'floor']) {
      const guarded = E.Store.open(store.root, { ...options, writeBatchBytes: batchBytes });
      const file = root + '/refused-' + kind, peer = root + '/peer-growth';
      async function* input() {
        yield fixed.subarray(0, E.HWM);
        fs.writeFileSync(peer, Buffer.alloc(E.HWM));
        if (kind === 'cap') guarded.options.totalCap = E.allocated(root) + options.reserveBytes + 4096;
        else guarded.options.minimumFreeBytes = Number.MAX_SAFE_INTEGER;
        yield fixed.subarray(E.HWM);
      }
      const stages = guarded.writer(file, pin(fixed));
      await new Promise((resolve, reject) => { stages.at(-1).once('open', resolve); stages.at(-1).once('error', reject); });
      await assert.rejects(pipeline(Readable.from(input()), ...stages), kind === 'cap' ? /TOTAL/ : /owner disk floor/);
      assert.equal(fs.statSync(file).size, 0, 'refusal precedes physical write');
      fs.unlinkSync(file); fs.unlinkSync(peer);
    }
    // Empty and oversized upstream chunks, tail flush and identity failure.
    for (const bytes of [Buffer.alloc(0), Buffer.alloc(2 * batchBytes + 3, 0xa5)]) {
      const file = root + '/batch-boundary';
      await pipeline(Readable.from([bytes.subarray(0, 13), bytes.subarray(13)]), ...batched.writer(file, pin(bytes)));
      assert.deepEqual(fs.readFileSync(file), bytes); fs.unlinkSync(file);
    }
    const badBatch = root + '/bad-batch';
    await assert.rejects(pipeline(Readable.from([fixed.subarray(0, 31)]), ...batched.writer(badBatch, pin(fixed))), /identity/);
    assert.equal(fs.statSync(badBatch).size, 0); fs.unlinkSync(badBatch);
    // A kernel short write retries through the guard, rather than spending a
    // stale reservation. Tighten the cap between the first write and retry.
    const partial = E.Store.open(store.root, { ...options, writeBatchBytes: batchBytes });
    const partialFile = root + '/short-write', originalWrite = fs.write;
    const partialBytes = fixed.subarray(0, E.HWM); let physicalWrites = 0;
    fs.write = (fd, b, offset, length, position, cb) => {
      physicalWrites++;
      return originalWrite(fd, b, offset, Math.min(4096, length), position, (error, written, buffer) => {
        if (!error) partial.options.totalCap = E.allocated(root) + options.reserveBytes + 4096;
        cb(error, written, buffer);
      });
    };
    try {
      await assert.rejects(pipeline(Readable.from([partialBytes]), ...partial.writer(partialFile, pin(partialBytes))), /TOTAL/);
    } finally { fs.write = originalWrite; }
    assert.equal(physicalWrites, 1, 'a newly inadmissible retry never reaches physical IO');
    assert.deepEqual(fs.readFileSync(partialFile), partialBytes.subarray(0, 4096)); fs.unlinkSync(partialFile);
    // Exercise the file sink's vector-write adapter with a real corked write.
    const vectorFile = root + '/vector-write', vectorStages = batched.writer(vectorFile), vector = vectorStages.at(-1);
    const originalWritev = fs.writev; let vectorBytes = 0;
    fs.writev = (fd, buffers, position, cb) => {
      vectorBytes += buffers.reduce((n, b) => n + b.length, 0);
      return originalWritev(fd, buffers, position, cb);
    };
    try {
      await new Promise((resolve, reject) => { vector.once('open', resolve); vector.once('error', reject); });
      vector.cork(); vector.write(fixed.subarray(0, 13)); vector.write(fixed.subarray(13, 31)); vector.end();
      await require('node:stream/promises').finished(vector);
      assert.equal(vectorBytes, 31); assert.deepEqual(fs.readFileSync(vectorFile), fixed.subarray(0, 31));
    } finally { fs.writev = originalWritev; for (const stream of vectorStages) stream.destroy(); fs.rmSync(vectorFile, { force: true }); }
    // Compose Store + outer custody at the final physical IO call. Compare
    // identical writes with identical retained trees: only duplicate walks
    // differ. No admitted census survives an async boundary or kernel retry.
    const retained = root + '/retained'; fs.mkdirSync(retained);
    fs.writeFileSync(retained + '/old', Buffer.alloc(4096));
    fs.linkSync(retained + '/old', root + '/outside-alias');
    const rootUsed = E.allocated(root), nestedUsed = E.allocated(retained), censusStat = fs.lstatSync;
    const pathsSeen = new Map();
    fs.lstatSync = (file, ...args) => { pathsSeen.set(file, (pathsSeen.get(file) || 0) + 1); return censusStat(file, ...args); };
    try {
      const baseReq = { totalCap: options.totalCap, reserveBytes: 0, additional: 0, minimumFreeBytes: 1500000000 };
      const rows = E.checkAllocations([{ ...baseReq, scopeRoot: root }, { ...baseReq, scopeRoot: retained }]);
      assert.deepEqual(rows.map(r => r.used), [rootUsed, nestedUsed]);
      assert([...pathsSeen.values()].every(n => n === 1), 'nested requirements share one walk, with independent hardlink accounting');
    } finally { fs.lstatSync = censusStat; fs.unlinkSync(root + '/outside-alias'); }
    const composedFile = root + '/composed', composedRows = [];
    const outer = { scopes: [root, retained], totalCap: options.totalCap,
      reserveBytes: options.reserveBytes, minimumFreeBytes: options.minimumFreeBytes, additional: 0 };
    const rawOpen = fs.open, rawWrite = fs.write, rawWritev = fs.writev;
    for (const compose of [false, true]) {
      let walks = 0, actualWrites = 0, admissions = 0;
      const stat = fs.lstatSync;
      fs.lstatSync = (file, ...args) => { if (file === root || file === retained) walks++; return stat(file, ...args); };
      const admit = (requirement, work) => {
        admissions++;
        E.checkAllocations([{ ...outer, additional: requirement?.additional || E.ext4AllocationBound(E.HWM + 4095) }, ...(requirement ? [requirement] : [])]);
        return work();
      };
      fs.open = (file, ...args) => admit(null, () => rawOpen(file, ...args));
      fs.write = (...args) => admit(null, () => { actualWrites++; return rawWrite(...args); });
      fs.writev = (...args) => admit(null, () => { actualWrites++; return rawWritev(...args); });
      if (compose) {
        fs.open[E.WRITE_ADMISSION] = (r, ...args) => admit(r, () => rawOpen(...args));
        fs.write[E.WRITE_ADMISSION] = (r, ...args) => admit(r, () => { actualWrites++; return rawWrite(...args); });
        fs.writev[E.WRITE_ADMISSION] = (r, ...args) => admit(r, () => { actualWrites++; return rawWritev(...args); });
      }
      try {
        await pipeline(Readable.from(chunks), ...batched.writer(composedFile, pin(fixed)));
        assert.deepEqual(fs.readFileSync(composedFile), fixed);
        composedRows.push({ walks, actualWrites, admissions });
      } finally { fs.lstatSync = stat; fs.open = rawOpen; fs.write = rawWrite; fs.writev = rawWritev; fs.rmSync(composedFile, { force: true }); }
    }
    assert.equal(composedRows[0].actualWrites, composedRows[1].actualWrites);
    assert.equal(composedRows[0].admissions, composedRows[1].admissions);
    assert(composedRows[1].walks < composedRows[0].walks, 'same physical IO, fewer allocation walks');
    for (const failure of ['old-metadata', 'new-data', 'floor', 'short-write']) {
      const s = E.Store.open(store.root, { ...options, writeBatchBytes: batchBytes });
      const req = { ...outer, additional: E.ext4AllocationBound(E.HWM) + 6 * 4096 }, stat = fs.lstatSync, floor = fs.statfsSync;
      let physical = 0, checks = 0;
      fs.write = (...args) => rawWrite(...args);
      fs.write[E.WRITE_ADMISSION] = (requirement, fd, b, offset, length, position, cb) => {
        checks++;
        E.checkAllocations([req, requirement]);
        physical++;
        return rawWrite(fd, b, offset, failure === 'short-write' ? 4096 : length, position, (e, n, data) => {
          if (failure === 'short-write') req.totalCap = E.allocated(root) + E.allocated(retained) + req.reserveBytes;
          cb(e, n, data);
        });
      };
      const stages = s.writer(composedFile, pin(fixed.subarray(0, E.HWM)));
      try {
        await new Promise((resolve, reject) => { stages.at(-1).once('open', resolve); stages.at(-1).once('error', reject); });
        // The output is already open; simulate asynchronous retained growth.
        await new Promise(resolve => setImmediate(resolve));
        if (failure === 'old-metadata') {
          req.totalCap = E.allocated(root) + E.allocated(retained) + req.reserveBytes + 4096;
          fs.lstatSync = (file, ...args) => { const st = stat(file, ...args); if (file === retained + '/old') st.blocks += 8192; return st; };
        } else if (failure === 'new-data') {
          req.totalCap = E.allocated(root) + E.allocated(retained) + req.reserveBytes;
          fs.writeFileSync(root + '/new-growth', Buffer.alloc(4096));
        } else if (failure === 'floor') {
          fs.statfsSync = (...args) => ({ ...floor(...args), bavail: 0 });
        }
        await assert.rejects(pipeline(Readable.from([fixed.subarray(0, E.HWM)]), ...stages), failure === 'floor' ? /owner disk floor/ : /TOTAL allocated cap/);
        assert.equal(physical, failure === 'short-write' ? 1 : 0);
        assert.equal(fs.statSync(composedFile).size, failure === 'short-write' ? 4096 : 0);
        assert.equal(checks, failure === 'short-write' ? 2 : 1, 'every retry gets a fresh final guard');
      } finally {
        fs.lstatSync = stat; fs.statfsSync = floor; fs.write = rawWrite;
        fs.rmSync(composedFile, { force: true }); fs.rmSync(root + '/new-growth', { force: true });
      }
    }
    fs.rmSync(retained, { recursive: true });
    const quotaFile = root + '/physical-file-quota';
    const quotaFD = fs.openSync(quotaFile, 'wx'), fstat = fs.fstatSync;
    try {
      fs.writeSync(quotaFD, Buffer.alloc(4096));
      const cap = fstat(quotaFD).blocks * 512 + E.ext4AllocationBound(4096) + 6 * 4096;
      assert.equal(E.checkFileAllocation(quotaFD, 4096, cap).cap, cap);
      fs.fstatSync = (...args) => { const st = fstat(...args); st.blocks += 8; return st; };
      assert.throws(() => E.checkFileAllocation(quotaFD, 4096, cap), /physical file allocation cap/);
      fs.fstatSync = fstat;
      assert.throws(() => E.checkFileAllocation(quotaFD, 4096, Infinity), /finite physical file cap/);
      assert.throws(() => E.checkFileAllocation(quotaFD, -1, cap), /bounded ext4/);
    } finally { fs.fstatSync = fstat; fs.closeSync(quotaFD); fs.unlinkSync(quotaFile); }
    for (const invalid of [[], [{}], [{ ...outer, additional: -1 }], [{ ...outer, scopes: ['relative'] }]])
      assert.throws(() => E.checkAllocations(invalid), /allocation requirement/);
    // Whitespace, duplicate JSON keys, negative zero and unknown fields survive.
    const base = Buffer.from(' {"duplicate":1,"duplicate":2,"negative":-0,"all":"' + 'literal unknown data '.repeat(40000) + '"}\n');
    const target = Buffer.concat([Buffer.from('\n '), base, Buffer.from('\t')]);
    const open = b => async () => Readable.from([b.subarray(0, 13), b.subarray(13)]);
    const b = await store.ingest(open(base), pin(base), { group: 'json', provenance: { authored: true } });
    const t = await store.ingest(open(target), pin(target), { group: 'json', provenance: { authored: true } });
    const r = store.recipe(t.recipeFile); assert(r.base); assert(r.payload.bytes < target.length / 30);
    assert(!fs.existsSync(root + '/store/work/active'));
    const compared = await C.compare(store, t.recipeFile, Readable.from([target.subarray(0, 17), target.subarray(17)]));
    assert(compared.everyByteCompared && E.equal(compared, pin(target)) && compared.close.actualAwaitedClose);
    await assert.rejects(C.compare(store, t.recipeFile, Readable.from([target.subarray(0, target.length - 1)])), /comparison/);
    assert(!fs.existsSync(root + '/store/work/active'));
    if (typeof zlib.createZstdDecompress === 'function') {
      const historicalManifest = fs.readFileSync(root + '/store/store.json');
      const memoryOptions = { ...options, decoder: 'memory', decoderMemoryBytes: 200 * 1048576 };
      const memory = E.Store.open(root + '/store', memoryOptions);
      const writeStream = fs.createWriteStream;
      fs.createWriteStream = (file, ...args) => {
        assert(!String(file).endsWith('/base.raw'), 'memory review must never materialize a base');
        return writeStream(file, ...args);
      };
      try {
        const result = await C.compare(memory, t.recipeFile, Readable.from([target]));
        assert(result.everyByteCompared && result.close.pipelineJoined && result.close.decoderClosed && result.close.inputClosed && result.close.readableEOF);
        assert.equal(result.close.dictionaryBytes, base.length);
        assert.equal(memory.baseReservation(r), 0);
        assert.equal(store.baseReservation(r), E.ext4AllocationBound(base.length), 'CLI dictionary reserves physical metadata');
        assert.equal(result.close.reservedBytes, 128 * 1048576 + 16 * E.HWM + 2 * base.length);
        const newPath = root + '/memory-recovered';
        assert((await memory.recover(t.recipeFile, newPath)).actualNewPath);
        assert.deepEqual(fs.readFileSync(newPath), target); fs.unlinkSync(newPath);
        await assert.rejects(C.consume(memory, t.recipeFile, () => { throw Error('memory consumer interrupted'); }), /memory consumer interrupted/);
        await assert.rejects(C.compare(memory, t.recipeFile, Readable.from([target.subarray(1)])), /comparison/);
        const lowMemory = E.Store.open(root + '/store', { ...memoryOptions, decoderMemoryBytes: 1 });
        await assert.rejects(C.consume(lowMemory, t.recipeFile), /decoder memory budget/);
        const cap = memory.options.totalCap;
        memory.options.totalCap = E.allocated(root) + memory.options.reserveBytes + 1;
        await assert.rejects(C.consume(memory, t.recipeFile), /TOTAL/);
        memory.options.totalCap = cap;
        const minimum = memory.options.minimumFreeBytes;
        memory.options.minimumFreeBytes = Number.MAX_SAFE_INTEGER;
        await assert.rejects(C.consume(memory, t.recipeFile), /owner disk floor/);
        memory.options.minimumFreeBytes = minimum;
        // A held sink is aborted and all streams are joined on the finite deadline.
        const timed = E.Store.open(root + '/store', { ...memoryOptions, timeoutMs: 20 });
        await assert.rejects(C.consume(timed, t.recipeFile, () => new Promise(() => {})), /abort/i);
        assert(!fs.existsSync(root + '/store/work/active'));
      } finally { fs.createWriteStream = writeStream; }
      assert.deepEqual(fs.readFileSync(root + '/store/store.json'), historicalManifest);
      assert.throws(() => E.Store.open(root + '/store', { ...memoryOptions, decoderMemoryBytes: Infinity }), /bounded Node/);
      assert.throws(() => E.Store.open(root + '/store', { ...memoryOptions, decoder: 'unknown' }), /decoder/);
    }
    if (typeof zlib.createZstdCompress === 'function') {
      const opts = { ...options, ingester: 'memory', ingestionMemoryBytes: 384 * 1048576, writeBatchBytes: batchBytes };
      const bounded = new E.Store(root + '/ingestion', opts);
      const write = fs.createWriteStream;
      let writes = 0;
      fs.createWriteStream = (file, ...args) => {
        if (String(file).startsWith(bounded.root)) {
          assert(!String(file).endsWith('/base.raw'), 'ingestion and independent proof must avoid raw disk dictionaries'); writes++;
        }
        return write(file, ...args);
      };
      let mb, mt, mg;
      const nativeColdFixtures = [];
      const gzipBytes = zlib.gzipSync(target, { level: 6 });
      try {
        mb = await bounded.ingest(open(base), pin(base), { group: 'memory', provenance: { opaque: true } });
        let sourceOpens = 0;
        mt = await bounded.ingest(async () => { sourceOpens++; return Readable.from([target]); }, pin(target), { group: 'memory', provenance: { unknown: ['literal', -0] } });
        assert.equal(sourceOpens, 2, 'independent proof MUST reopen the original source');
        const recipe = bounded.recipe(mt.recipeFile);
        assert.equal(recipe.format, 'literal-zstd-dictionary-v2');
        assert.equal(recipe.base.id, pin(base).sha256);
        assert(recipe.close.pipelineJoined && recipe.proof.recoveryClose.pipelineJoined && recipe.proof.sourceClose.pipelineJoined);
        assert(recipe.dictionaryClose.pipelineJoined && recipe.proof.dictionaryClose.pipelineJoined);
        assert.equal(recipe.close.code, undefined); assert.equal(recipe.close.stdoutEOF, undefined);
        assert(recipe.close.streams.every(s => s.closed && !s.errored));
        assert(recipe.payload.bytes < target.length / 30);
        assert.equal(recipe.compression.dictionaryBytes, base.length);
        assert.equal(recipe.compression.writeBatchBytes, batchBytes);
        assert.equal(recipe.compression.reservedBytes, 2 * base.length + 256 * 1048576 + 16 * E.HWM + 2 * E.MAX + 8 * batchBytes);
        mg = await bounded.ingest(open(gzipBytes), pin(gzipBytes), { group: 'memory', gzip: true, provenance: { native: true } });
        assert(bounded.recipe(mg.recipeFile).prepassClose.pipelineJoined);
        const noncanonicalGzip = Buffer.from(gzipBytes); noncanonicalGzip[4] = 1;
        await assert.rejects(bounded.ingest(open(noncanonicalGzip), pin(noncanonicalGzip), { group: 'memory', gzip: true, provenance: {} }), e => {
          assert(e instanceof AggregateError);
          assert.equal(e.proofJoins[2].error, 'literal byte comparison failed');
          assert(e.proofJoins.every(j => j.joined));
          assert(e.proofJoins.slice(0, 2).every(j => j.close.pipelineJoined && j.close.closesJoined));
          return true;
        });
        assert(!fs.existsSync(bounded.root + '/objects/' + pin(noncanonicalGzip).sha256));
        assert((await bounded.ingest(open(target), pin(target), { provenance: {} })).duplicate);
        await assert.rejects(bounded.ingest(open(target.subarray(1)), pin(target), { provenance: {} }), /identity/);
        const fail = Buffer.from('new source must be reopened'); let calls = 0;
        await assert.rejects(bounded.ingest(async () => Readable.from([++calls === 1 ? fail : Buffer.alloc(fail.length)]), pin(fail), { provenance: {} }), e => {
          assert.match(e.message, /identity|comparison/);
          assert.equal(e.proofJoins.length, 3); assert(e.proofJoins.every(j => j.joined)); return true;
        });
        assert(!fs.existsSync(bounded.root + '/objects/' + pin(fail).sha256));
        const bad = Buffer.from('source error'); let input;
        await assert.rejects(bounded.ingest(async () => (input = new Readable({ read() { this.destroy(Error('source failed')); } })), pin(bad), { provenance: {} }), /source failed/);
        assert(input.closed); assert(!fs.existsSync(bounded.root + '/work/active'));
        const low = E.Store.open(bounded.root, { ...opts, ingestionMemoryBytes: 1 });
        await assert.rejects(low.ingest(open(target), pin(target), { provenance: {} }), /ingestion memory budget/);
        const newBytes = Buffer.from('new budget control');
        await assert.rejects(low.ingest(open(newBytes), pin(newBytes), { provenance: {} }), /ingestion memory budget/);
        assert(!fs.existsSync(bounded.root + '/objects/' + pin(newBytes).sha256));
        const cap = bounded.options.totalCap;
        bounded.options.totalCap = E.allocated(root) + opts.reserveBytes + 1;
        await assert.rejects(bounded.ingest(open(newBytes), pin(newBytes), { provenance: {} }), /TOTAL/);
        bounded.options.totalCap = cap;
        const floor = bounded.options.minimumFreeBytes; bounded.options.minimumFreeBytes = Number.MAX_SAFE_INTEGER;
        await assert.rejects(bounded.ingest(open(newBytes), pin(newBytes), { provenance: {} }), /owner disk floor/);
        bounded.options.minimumFreeBytes = floor;
        // finished() may resolve before an asynchronous _destroy callback when
        // autoDestroy is false. Publication/return must await actual close.
        const delayedBytes = Buffer.from('delayed async destroy original');
        let delayedSourceCloses = 0, delayedSinkCloses = 0;
        fs.createWriteStream = (file, ...args) => {
          const sink = write(file, { ...args[0], autoDestroy: false });
          const destroy = sink._destroy;
          sink._destroy = function(error, cb) { setTimeout(() => destroy.call(this, error, cb), 30); };
          sink.once('close', () => { delayedSinkCloses++; }); return sink;
        };
        const delayed = await bounded.ingest(async () => {
          let sent = false;
          const stream = new Readable({ autoDestroy: false, read() { if (!sent) { sent = true; this.push(delayedBytes); this.push(null); } },
            destroy(error, cb) { setTimeout(() => cb(error), 30); } });
          stream.once('close', () => { delayedSourceCloses++; }); return stream;
        }, pin(delayedBytes), { provenance: {} });
        fs.createWriteStream = write;
        assert.equal(delayedSourceCloses, 2); assert.equal(delayedSinkCloses, 1);
        assert(bounded.recipe(delayed.recipeFile).close.closesJoined);
        let delayedFailureClosed = false;
        await assert.rejects(bounded.ingest(async () => {
          const stream = new Readable({ autoDestroy: false, read() { this.destroy(Error('delayed source failure')); },
            destroy(error, cb) { setTimeout(() => cb(error), 30); } });
          stream.once('close', () => { delayedFailureClosed = true; }); return stream;
        }, pin(Buffer.from('delayed failure fixture')), { provenance: {} }), e => {
          assert.match(e.message, /delayed source failure/); assert(delayedFailureClosed);
          assert(e.streamClose.pipelineJoined && e.streamClose.closesJoined);
          assert(e.streamClose.streams.every(s => s.closed)); return true;
        });
        const timedBytes = Buffer.from('separate permanently quarantined deadline fixture');
        const timed = E.Store.open(bounded.root, { ...opts, timeoutMs: 20 }); let held, timedFailure;
        await assert.rejects(timed.ingest(async () => (held = new Readable({ read() {} })), pin(timedBytes), { provenance: {} }), e => {
          assert(e.streamClose.deadlineExpired && e.streamClose.aborted); timedFailure = e;
          if (!e.streamClose.pipelineJoined || !e.streamClose.closesJoined) assert(e.pendingCleanup && e.scopeCustody.quarantined);
          return true;
        });
        if (timedFailure.pendingCleanup) {
          await timed.pendingCleanup;
          assert(fs.existsSync(bounded.root + '/objects/' + pin(timedBytes).sha256), 'retain failed object after actual join');
          assert(!fs.existsSync(bounded.root + '/objects/' + pin(timedBytes).sha256 + '/complete.json'));
        }
        assert(held.closed); assert(!fs.existsSync(bounded.root + '/work/active'));
        fs.createWriteStream = (file, ...args) => String(file).endsWith('/payload.zst') ?
          new (require('node:stream').Writable)({ write(b, enc, cb) { cb(Error('actual sink abort')); } }) : write(file, ...args);
        await assert.rejects(bounded.ingest(open(newBytes), pin(newBytes), { provenance: {} }), e => {
          assert.match(e.message, /actual sink abort/); assert(e.streamClose.pipelineJoined);
          assert(e.streamClose.streams.every(s => s.closed)); return true;
        });
        fs.createWriteStream = write;
        const save = bounded.save; let partialPublicationWritten = false;
        bounded.save = function(file, value) {
          if (file.endsWith('/complete.json')) {
            fs.writeFileSync(file, '{\"format\":', { flag: 'wx' });
            partialPublicationWritten = fs.statSync(file).size > 0; throw Error('publication failure');
          }
          return save.call(this, file, value);
        };
        await assert.rejects(bounded.ingest(open(newBytes), pin(newBytes), { provenance: {} }), /publication failure/);
        bounded.save = save; assert(partialPublicationWritten);
        assert(!fs.existsSync(bounded.root + '/objects/' + pin(newBytes).sha256));
        await bounded.ingest(open(newBytes), pin(newBytes), { provenance: {} });
        // Strong dictionary capability control: incompressible bytes referenced
        // from the donor, so independent compression cannot satisfy the test.
        const nativeBase = Buffer.concat(Array.from({ length: 1024 }, (_, i) => crypto.createHash('sha256').update('dictionary-control-' + i).digest()));
        const nativeTarget = nativeBase.subarray(4096, 20480);
        await bounded.ingest(open(nativeBase), pin(nativeBase), { group: 'random', provenance: { native: true } });
        const native = await bounded.ingest(open(nativeTarget), pin(nativeTarget), { group: 'random', provenance: { native: true } });
        const nr = bounded.recipe(native.recipeFile), np = path.dirname(native.recipeFile) + '/payload.zst';
        assert(nr.payload.bytes < 128, 'compressor must really use the dictionary');
        const nativeGzip = zlib.gzipSync(nativeTarget, { level: 6 });
        const nativeGzipObject = await bounded.ingest(open(nativeGzip), pin(nativeGzip), { group: 'random', gzip: true, provenance: { native: true } });
        assert(E.equal(bounded.recipe(nativeGzipObject.recipeFile).raw, pin(nativeTarget)));
        nativeColdFixtures.push([native, nativeTarget], [nativeGzipObject, nativeGzip]);
        // The size census uses the SAME maintained input meters/gunzip/codec
        // method as ingestion. A counting sink must still produce exact data.
        const dictionary = await bounded.memoryBase(nr.base), counted = [];
        const countedResult = await bounded.compressMemory(open(nativeGzip), pin(nativeGzip), pin(nativeTarget), dictionary, true,
          () => [new (require('node:stream').Writable)({ write(b,e,cb) { counted.push(Buffer.from(b)); cb(); } })]);
        assert(countedResult.close.pipelineJoined && countedResult.close.closesJoined);
        assert(E.equal(countedResult.raw, pin(nativeTarget)));
        const countedPayload = Buffer.concat(counted);
        assert(countedPayload.length < 128);
        assert.deepEqual(zlib.zstdDecompressSync(countedPayload, { dictionary }), nativeTarget);
        const discard = () => new (require('node:stream').Writable)({ write(b,e,cb) { cb(); } });
        await assert.rejects(bounded.memoryDecode(np, nr.raw, undefined, [discard()]));
        await assert.rejects(bounded.memoryDecode(np, nr.raw, Buffer.alloc(nativeBase.length), [discard()]), /identity|corrupt/i);
        const saveGroup = bounded.save, partialBytes = Buffer.from('durable object before a failed group publication');
        bounded.save = function(file, value) { if (file.endsWith('/partial.group.json')) throw Error('group publication failure'); return saveGroup.call(this, file, value); };
        await assert.rejects(bounded.ingest(open(partialBytes), pin(partialBytes), { group: 'partial', provenance: {} }), /group publication failure/);
        bounded.save = saveGroup;
        const partialRecipe = bounded.root + '/objects/' + pin(partialBytes).sha256 + '/complete.json';
        assert(bounded.recipe(partialRecipe).proof.byteCompared);
        assert((await bounded.ingest(open(partialBytes), pin(partialBytes), { provenance: {} })).duplicate);
        const manifest = fs.readFileSync(mt.recipeFile), forged = JSON.parse(manifest);
        forged.close = { code: 0, signal: null, actualAwaitedClose: true, stdoutEOF: true, stderrEOF: true };
        fs.chmodSync(mt.recipeFile, 0o600); fs.writeFileSync(mt.recipeFile, JSON.stringify(forged));
        assert.throws(() => bounded.recipe(mt.recipeFile), /incomplete/); fs.writeFileSync(mt.recipeFile, manifest);
      } finally { fs.createWriteStream = write; }
      // A deadline is a finite failure, never permission to unlink files held
      // by unjoined stages. Reopened stores must keep the SAME active custody.
      for (const kind of ['source', 'sink', 'late-open']) {
        const slow = new E.Store(root + '/quarantine-' + kind, { ...opts, timeoutMs: 40 });
        const bytes = Buffer.from('quarantine original ' + kind), failedArea = slow.root + '/objects/' + pin(bytes).sha256;
        let actualSourceClosed = false, actualSinkClosed = false, lateResolved = false, error;
        const write = fs.createWriteStream;
        const makeSource = () => {
          let sent = false;
          const stream = new Readable({ autoDestroy: false,
            read() { if (!sent) { sent = true; this.push(bytes); this.push(null); } },
            destroy(error, cb) { setTimeout(() => cb(error), kind === 'sink' ? 0 : 250); } });
          stream.once('close', () => { actualSourceClosed = true; }); return stream;
        };
        if (kind === 'sink') fs.createWriteStream = (file, ...args) => {
          if (!String(file).endsWith('/payload.zst')) return write(file, ...args);
          const sink = write(file, { ...args[0], autoDestroy: false }), destroy = sink._destroy;
          sink._destroy = function(error, cb) { setTimeout(() => destroy.call(this, error, cb), 250); };
          sink.once('close', () => { actualSinkClosed = true; }); return sink;
        };
        const openSlow = kind === 'late-open' ? async () => new Promise(resolve => setTimeout(() => {
          lateResolved = true; resolve(makeSource());
        }, 80)) : async () => makeSource();
        try { await slow.ingest(openSlow, pin(bytes), { provenance: {} }); assert.fail('deadline must fail'); }
        catch (e) { error = e; }
        finally { fs.createWriteStream = write; }
        assert.match(error.message, /deadline|abort/i); assert(error.scopeCustody.quarantined);
        assert(slow.pendingCleanup && error.pendingCleanup);
        assert(fs.existsSync(slow.root + '/work/active')); assert(fs.existsSync(failedArea));
        assert(!fs.existsSync(failedArea + '/complete.json'));
        if (kind === 'late-open') assert(!lateResolved);
        else {
          assert(error.streamClose.absoluteDeadlineExpired && !error.streamClose.closesJoined);
          assert(error.streamClose.streams.some(s => !s.closed));
          assert.equal(kind === 'sink' ? actualSinkClosed : actualSourceClosed, false);
        }
        const partial = kind === 'late-open' ? null : await E.hash(failedArea + '/payload.zst');
        const partialInode = partial ? fs.statSync(failedArea + '/payload.zst').ino : null;
        const frozenReceipt = fs.readFileSync(error.scopeCustody.receipt);
        const reopened = E.Store.open(slow.root, opts); let accidentallyOpened = false;
        await assert.rejects(reopened.ingest(async () => { accidentallyOpened = true; return Readable.from([bytes]); }, pin(bytes), { provenance: {} }), /EEXIST/);
        assert(!accidentallyOpened);
        // Bound the control itself; the implementation's original deadline is
        // unchanged. The actual delayed close must precede custody release.
        let timer;
        try { await Promise.race([slow.pendingCleanup, new Promise((resolve,reject) => { timer = setTimeout(() => reject(Error('control late close deadline')), 2000); })]); }
        finally { clearTimeout(timer); }
        assert(actualSourceClosed); if (kind === 'sink') assert(actualSinkClosed);
        assert(!fs.existsSync(slow.root + '/work/active'));
        assert.deepEqual(fs.readFileSync(error.scopeCustody.receipt), frozenReceipt, 'failed receipt is immutable');
        const joined = JSON.parse(fs.readFileSync(error.scopeCustody.receipt.replace(/\.json$/, '.joined.json')));
        assert.equal(joined.state, 'joined');
        if (kind === 'late-open') assert(joined.actualClose.streamClosed && joined.actualClose.lateSourceResolved);
        else assert(joined.actualClose.pipelineJoined && joined.actualClose.closesJoined && joined.actualClose.streams.every(s => s.closed));
        if (partial) { assert(E.equal(await E.hash(failedArea + '/payload.zst'), partial)); assert.equal(fs.statSync(failedArea + '/payload.zst').ino, partialInode); }
        assert(!fs.existsSync(failedArea + '/complete.json'), 'late closure never promotes a failed object');
        const nextBytes = Buffer.from('after actual close ' + kind);
        assert((await reopened.ingest(open(nextBytes), pin(nextBytes), { provenance: {} })).byteCompared);
      }
      assert(writes > 0);
      // Cold CLI recovery independently proves interoperability of NEW Node
      // payloads. Only this legacy reference may materialize its raw dictionary.
      const cold = E.Store.open(bounded.root, { ...options, decoder: 'cli' });
      const batchMemory = E.Store.open(bounded.root, { ...options, decoder: 'memory', decoderMemoryBytes: 200 * 1048576, writeBatchBytes: batchBytes });
      assert.equal(batchMemory.memoryReservation(bounded.recipe(mt.recipeFile)), 128 * 1048576 + 16 * E.HWM + 2 * base.length + 8 * batchBytes);
      const unbatchedBudget = batchMemory.memoryReservation(bounded.recipe(mt.recipeFile)) - 8 * batchBytes;
      const shortBatchBudget = E.Store.open(bounded.root, { ...batchMemory.options, decoderMemoryBytes: unbatchedBudget });
      await assert.rejects(C.consume(shortBatchBudget, mt.recipeFile), /decoder memory budget/);
      for (const [object, bytes] of [[mb, base], [mt, target], [mg, gzipBytes], ...nativeColdFixtures]) {
        const dest = root + '/cold-node-payload';
        const receipt = await cold.recover(object.recipeFile, dest);
        assert(receipt.close.actualAwaitedClose); assert.deepEqual(fs.readFileSync(dest), bytes); fs.unlinkSync(dest);
        const nodeCold = E.Store.open(bounded.root, { ...options, decoder: 'memory', decoderMemoryBytes: 200 * 1048576 });
        assert((await C.compare(nodeCold, object.recipeFile, Readable.from([bytes]))).everyByteCompared);
      }
      // Missing, wrong, and corrupt permanent dictionary metadata/payloads.
      const groupFile = bounded.root + '/bases/memory.group.json', groupBytes = fs.readFileSync(groupFile);
      const baseMeta = bounded.root + '/bases/' + pin(base).sha256 + '.json', metaBytes = fs.readFileSync(baseMeta);
      fs.unlinkSync(baseMeta);
      await assert.rejects(bounded.ingest(open(Buffer.concat([target, Buffer.from('missing')])), pin(Buffer.concat([target, Buffer.from('missing')])), { group: 'memory', provenance: {} }), /ENOENT/);
      fs.writeFileSync(baseMeta, metaBytes);
      fs.chmodSync(groupFile, 0o600); fs.writeFileSync(groupFile, JSON.stringify({ id: pin(target).sha256, raw: pin(base) }));
      await assert.rejects(bounded.ingest(open(newBytesForDictionary()), pin(newBytesForDictionary()), { group: 'memory', provenance: {} }), /ENOENT|wrong base/);
      fs.writeFileSync(groupFile, groupBytes);
      const basePayload = path.dirname(mb.recipeFile) + '/payload.zst', savedBase = fs.readFileSync(basePayload);
      fs.chmodSync(basePayload, 0o600); fs.writeFileSync(basePayload, Buffer.from('corrupt dictionary'));
      await assert.rejects(bounded.ingest(open(newBytesForDictionary()), pin(newBytesForDictionary()), { group: 'memory', provenance: {} }), /base corruption/);
      fs.writeFileSync(basePayload, savedBase);
      await cold.verify(mt.recipeFile);
      assert.throws(() => E.Store.open(bounded.root, { ...opts, ingester: 'bogus' }), /ingester/);
      assert.throws(() => E.Store.open(bounded.root, { ...opts, ingestionMemoryBytes: Infinity }), /bounded Node/);
      function newBytesForDictionary() { return Buffer.from('dictionary failure control'); }
    }
    const out = await store.recover(t.recipeFile, root + '/output'); assert.deepEqual(fs.readFileSync(out.path), target);
    assert(out.close.actualAwaitedClose && out.close.stdoutEOF && out.close.stderrEOF);
    fs.unlinkSync(out.path);
    await store.verify(b.recipeFile);
    const reopen = E.Store.open(root + '/store'); await reopen.verify(t.recipeFile);
    const storedBudget = fs.readFileSync(root + '/store/store.json');
    const recovery = E.Store.open(root + '/store', { ...options, reserveBytes: 2 * options.reserveBytes });
    await recovery.verify(t.recipeFile);
    assert.deepEqual(fs.readFileSync(root + '/store/store.json'), storedBudget);
    assert.throws(() => E.Store.open(root + '/store', { ...options, minimumFreeBytes: 1499999999 }), /floor/);
    const streamed = await C.read(reopen, t.recipeFile);
    assert.deepEqual(streamed.data, target);
    assert(E.equal(streamed, pin(target)) && streamed.close.actualAwaitedClose && streamed.close.stdoutEOF && streamed.close.stderrEOF);
    assert(!fs.existsSync(root + '/store/work/active'));
    const inventory = [{ path: 'opaque.json', kind: 'file', ...pin(target) }, { path: 'never-open', kind: 'fifo', mode: 0o10600, bytes: 0 }];
    const recovered = await C.verifyRows(reopen, inventory, { 'opaque.json': t }, Recovery);
    assert.deepEqual(recovered.files[0], { ...inventory[0], recovered: pin(target) });
    assert.deepEqual(recovered.metadata, [inventory[1]]);
    assert.deepEqual(recovered.metadataPin, Recovery.pin(Buffer.from(JSON.stringify([inventory[1]]))));
    await assert.rejects(C.verifyRows(reopen, [{ ...inventory[0], sha256: '0'.repeat(64) }], { 'opaque.json': t }, Recovery), /identity/);
    await assert.rejects(C.consume(reopen, t.recipeFile, () => { throw Error('consumer interrupted'); }), /consumer interrupted/);
    assert(!fs.existsSync(root + '/store/work/active'));
    const binary = crypto.randomBytes(512 * 1024), gz = zlib.gzipSync(binary, { level: 6 });
    const g = await store.ingest(open(gz), pin(gz), { group: 'native', gzip: true, provenance: { authored: true } });
    const gz2 = zlib.gzipSync(Buffer.concat([Buffer.from('native-prefix'), binary]), { level: 6 });
    const g2 = await store.ingest(open(gz2), pin(gz2), { group: 'native', gzip: true, provenance: { authored: true } });
    await store.recover(g2.recipeFile, root + '/native'); assert.deepEqual(fs.readFileSync(root + '/native'), gz2); fs.unlinkSync(root + '/native');
    if (typeof zlib.createZstdDecompress === 'function') {
      const memory = E.Store.open(root + '/store', { ...options, decoder: 'memory', decoderMemoryBytes: 200 * 1048576 });
      assert.deepEqual((await C.read(memory, g2.recipeFile)).data, gz2);
      await C.compare(memory, g2.recipeFile, Readable.from([gz2]));
    }
    // A failed native first pass must not strand an ambiguous object. A fresh
    // attempt reopens the complete source and proves its exact original bytes.
    const retry = zlib.gzipSync(Buffer.concat([Buffer.from('retry-native'), binary]), { level: 6 });
    await assert.rejects(store.ingest(open(retry.subarray(0, retry.length - 1)), pin(retry), { group: 'native', gzip: true, provenance: {} }), /identity/);
    const retried = await store.ingest(open(retry), pin(retry), { group: 'native', gzip: true, provenance: {} });
    assert.deepEqual((await C.read(store, retried.recipeFile)).data, retry);
    const metadataBytes = Buffer.from('durable before metadata fault'), save = store.save.bind(store);
    store.save = (file, value) => { if (file.endsWith('/metadata-fault.group.json')) throw Error('metadata fault'); return save(file, value); };
    await assert.rejects(store.ingest(open(metadataBytes), pin(metadataBytes), { group: 'metadata-fault', provenance: {} }), /metadata fault/);
    store.save = save;
    const durableRecipe = root + '/store/objects/' + pin(metadataBytes).sha256 + '/complete.json';
    assert.deepEqual((await C.read(store, durableRecipe)).data, metadataBytes);
    assert((await store.ingest(open(metadataBytes), pin(metadataBytes), { group: 'metadata-fault', provenance: {} })).duplicate);
    // Identity and size are checked on the actual incoming stream.
    await assert.rejects(store.ingest(open(Buffer.from('bad')), pin(Buffer.from('other')), { provenance: {} }), /identity/);
    await assert.rejects(store.ingest(open(Buffer.alloc(10)), pin(Buffer.alloc(1)), { provenance: {} }), /overflow/);
    const bomb = zlib.gzipSync(Buffer.alloc(E.MAX + 1), { level: 6 });
    await assert.rejects(store.ingest(open(bomb), pin(bomb), { gzip: true, provenance: {} }), /overflow/);
    const header = Buffer.from(gz); header[4] = 123;
    await assert.rejects(store.ingest(open(header), pin(header), { gzip: true, provenance: {} }), /identity|comparison/);
    // Existing output and peer bytes remain untouched.
    fs.writeFileSync(root + '/keep', 'peer');
    await assert.rejects(store.recover(t.recipeFile, root + '/keep'), /exclusive/);
    assert.equal(fs.readFileSync(root + '/keep', 'utf8'), 'peer');
    const basePath = root + '/store/bases/' + r.base.id + '.json', baseBytes = fs.readFileSync(basePath);
    fs.chmodSync(basePath, 0o600); fs.writeFileSync(basePath, JSON.stringify({ object: '0'.repeat(64), raw: r.base.raw }));
    if (typeof zlib.createZstdDecompress === 'function') await assert.rejects(C.consume(E.Store.open(root + '/store', { ...options, decoder: 'memory', decoderMemoryBytes: 200 * 1048576 }), t.recipeFile), /wrong base/);
    await assert.rejects(store.verify(t.recipeFile), /wrong base/); fs.writeFileSync(basePath, baseBytes);
    const payload = path.dirname(t.recipeFile) + '/payload.zst', saved = fs.readFileSync(payload);
    fs.chmodSync(payload, 0o600);
    fs.writeFileSync(payload, saved.subarray(0, saved.length - 1));
    if (typeof zlib.createZstdDecompress === 'function') await assert.rejects(C.consume(E.Store.open(root + '/store', { ...options, decoder: 'memory', decoderMemoryBytes: 200 * 1048576 }), t.recipeFile), /corruption/);
    await assert.rejects(store.verify(t.recipeFile), /corruption/); fs.writeFileSync(payload, saved);
    const manifestBytes = fs.readFileSync(t.recipeFile), wrong = JSON.parse(manifestBytes); wrong.raw.sha256 = '0'.repeat(64);
    fs.chmodSync(t.recipeFile, 0o600); fs.writeFileSync(t.recipeFile, JSON.stringify(wrong));
    await assert.rejects(store.verify(t.recipeFile), /identity/); fs.writeFileSync(t.recipeFile, manifestBytes);
    // Correctly repinned truncation reaches the actual decoder and fails there.
    const cut = saved.subarray(0, saved.length - 1), truncated = JSON.parse(manifestBytes); truncated.payload = pin(cut);
    fs.writeFileSync(payload, cut); fs.writeFileSync(t.recipeFile, JSON.stringify(truncated));
    if (typeof zlib.createZstdDecompress === 'function') {
      const memory = E.Store.open(root + '/store', { ...options, decoder: 'memory', decoderMemoryBytes: 200 * 1048576 });
      await assert.rejects(C.consume(memory, t.recipeFile));
      await assert.rejects(memory.recover(t.recipeFile, root + '/partial-memory'));
      assert(!fs.existsSync(root + '/partial-memory'));
      assert(!fs.existsSync(root + '/store/work/active'));
    }
    await assert.rejects(store.verify(t.recipeFile)); fs.writeFileSync(payload, saved); fs.writeFileSync(t.recipeFile, manifestBytes);
    const before = store.check(), originalCap = store.options.totalCap; store.options.totalCap = before.used + store.options.reserveBytes + 1;
    await assert.rejects(store.recover(t.recipeFile, root + '/overflow'), /TOTAL/); assert(!fs.existsSync(root + '/overflow'));
    store.options.totalCap = originalCap;
    // An actual interrupted producer is held behind a finite handshake. No
    // completed object/base can be published; interrupted work refuses reuse.
    const childRoot = root + '/child'; fs.mkdirSync(childRoot);
    const script = `const fs=require('fs'),{Readable}=require('stream'),E=require(${JSON.stringify(require.resolve('../tools/evidence-exact-store.cjs'))});const s=new E.Store(${JSON.stringify(childRoot + '/store')},${JSON.stringify({ ...options, scopeRoot: childRoot, ...(typeof zlib.createZstdCompress === 'function' ? { ingester: 'memory', ingestionMemoryBytes: 384 * 1048576 } : {}) })});s.ingest(async()=>Readable.from((async function*(){fs.writeFileSync(${JSON.stringify(childRoot + '/ready')},'ready');await new Promise(r=>setTimeout(r,20000));yield Buffer.from('x')})()),${JSON.stringify(pin(Buffer.from('x')))},{group:'held',provenance:{}}).catch(()=>process.exitCode=1);`;
    const child = spawn(process.execPath, [...process.execArgv, '-e', script], { stdio: 'ignore' });
    const joined = new Promise(resolve => child.once('close', (code, signal) => resolve({ code, signal })));
    const deadline = Date.now() + 10000;
    while (!fs.existsSync(childRoot + '/ready') && Date.now() < deadline) await new Promise(r => setTimeout(r, 10));
    assert(fs.existsSync(childRoot + '/ready')); child.kill('SIGKILL'); assert.equal((await joined).signal, 'SIGKILL');
    const interrupted = E.Store.open(childRoot + '/store');
    assert(fs.existsSync(childRoot + '/store/work/active'));
    await assert.rejects(interrupted.ingest(open(Buffer.from('x')), pin(Buffer.from('x')), { provenance: {} }), /EEXIST/);
    assert(!fs.existsSync(childRoot + '/store/bases/held.group.json'));
    assert(!fs.existsSync(childRoot + '/store/objects/' + pin(Buffer.from('x')).sha256 + '/complete.json'));
    await reopen.verify(t.recipeFile); await reopen.verify(g.recipeFile);
    console.log('PASS literal raw JSON/native exact storage, permanent bases, byte proof, recovery, identity/corruption/truncation/interruption/overflow negatives');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
    for (const [operation, adapter] of enclosing) if (adapter) operation[E.WRITE_ADMISSION] = adapter;
  }
}
main().catch(e => {
  console.error(e);
  const cause = e.actual instanceof Error ? e.actual : e;
  console.error(JSON.stringify({ error: cause.message, streamClose: cause.streamClose || null,
    proofJoins: cause.proofJoins || null, scopeCustody: cause.scopeCustody || null }));
  process.exitCode = 1;
});
