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
const Recovery = require('../tools/benchmark-command-recovery.cjs');
const pin = b => ({ bytes: b.length, sha256: crypto.createHash('sha256').update(b).digest('hex') });
async function main() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'evidence-exact-'));
  const options = { scopeRoot: root, totalCap: 24 * 1048576, reserveBytes: 65536, minimumFreeBytes: 1500000000, timeoutMs: 10000 };
  try {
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
    const store = new E.Store(root + '/store', options);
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
        assert.equal(store.baseReservation(r), base.length, 'legacy reservation unchanged');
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
    const script = `const fs=require('fs'),{Readable}=require('stream'),E=require(${JSON.stringify(require.resolve('../tools/evidence-exact-store.cjs'))});const s=new E.Store(${JSON.stringify(childRoot + '/store')},${JSON.stringify({ ...options, scopeRoot: childRoot })});s.ingest(async()=>Readable.from((async function*(){fs.writeFileSync(${JSON.stringify(childRoot + '/ready')},'ready');await new Promise(r=>setTimeout(r,20000));yield Buffer.from('x')})()),${JSON.stringify(pin(Buffer.from('x')))},{group:'held',provenance:{}}).catch(()=>process.exitCode=1);`;
    const child = spawn(process.execPath, ['-e', script], { stdio: 'ignore' });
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
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
