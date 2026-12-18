'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const F = require('../lib/snapshot/format');
const T = require('../tools/perf-snapshot-retention.cjs');
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-retention-'));
try {
  const moduleFile = path.join(root, 'module.wasm');
  fs.writeFileSync(moduleFile, Buffer.from('0061736d01000000', 'hex'));
  const modulePin = T.identity(moduleFile);
  const options = {source: 'a'.repeat(40), module: modulePin, root,
    totalBytes: 4 << 20, minimumFreeBytes: 1500000000, mode: 'raw'};
  const meta = Buffer.from('{"batch":2025,"savedAt":"literal","trap":"unreachable executed","bits":"8000000000000000"}\n');
  const chunks = [{tag: 'META', data: meta, compress: true},
    {tag: 'MEMM', data: Buffer.alloc(65536, 7), compress: true},
    {tag: 'HOST', id: 'renderer', data: Buffer.from([0, 255, 13, 10]), compress: false}];
  const ordinary = path.join(root, 'ordinary.wasnap'), raw = path.join(root, 'raw.wasnap');
  F.writeSnapshot(ordinary, chunks);
  const receipt = T.save(raw, chunks, options);
  assert(fs.readFileSync(raw).equals(fs.readFileSync(ordinary)));
  assert(T.recover(raw, options).equals(fs.readFileSync(ordinary)));
  assert.equal(receipt.mode, 'raw');
  assert.equal(receipt.bytes, fs.statSync(raw).size);
  const changed = chunks.map(c => ({...c}));
  changed[0] = {...chunks[0], data: Buffer.from(meta.toString().replace('literal', 'other literal'))};
  const expected = path.join(root, 'expected.wasnap'), reference = path.join(root, 'reference.wasnap');
  F.writeSnapshot(expected, changed);
  const ref = T.save(reference, changed, {...options, mode: 'reference', base: raw});
  assert(T.recover(reference, options).equals(fs.readFileSync(expected)));
  assert.equal(ref.logical.sha256, T.identity(expected).sha256);
  for (const [key, value] of Object.entries(ref.produced)) assert.deepEqual(ref[key], value);
  assert.equal(F.readSnapshot(reference).find(c => c.tag === 'META').data.toString(), changed[0].data.toString());
  const existing = path.join(root, 'existing.wasnap');
  assert(T.referenceFile(expected, existing, {...options, mode: 'reference', base: raw}).everyEncodedByteCompared);
  assert(T.recover(existing, options).equals(fs.readFileSync(expected)));
  assert.throws(() => T.recover(existing, {...options, source: 'b'.repeat(40)}), /source\/module identity mismatch/);
  assert.throws(() => T.recover(existing, {...options, module: {...modulePin, sha256: '0'.repeat(64)}}), /source\/module identity mismatch/);
  assert.throws(() => T.save(raw, chunks, options), /fresh output/);
  assert.throws(() => T.save(path.join(root, 'bad-source'), chunks, {...options, source: 'old'}), /source identity/);
  fs.appendFileSync(moduleFile, Buffer.from([0]));
  assert.throws(() => T.save(path.join(root, 'bad-module'), chunks, options), /module identity drift/);
  assert.throws(() => T.recover(existing, options), /module identity drift/);
  fs.writeFileSync(moduleFile, Buffer.from('0061736d01000000', 'hex'));
  const originalBase = fs.readFileSync(raw);
  fs.appendFileSync(raw, Buffer.from([1]));
  assert.throws(() => T.recover(existing, options), /pinned input drift/);
  fs.writeFileSync(raw, originalBase);
  const partial = path.join(root, 'partial.wasnap');
  const before = new Set(fs.readdirSync(root));
  const random = require('node:crypto').randomBytes(262144);
  const limited = {...options, totalBytes: require('../tools/perf-capture-storage.cjs').allocated(root) + 65536 + 16384};
  assert.throws(() => T.save(partial, [{tag: 'META', data: random, compress: false}], limited), /cap|budget/i);
  assert(!fs.existsSync(partial) && !fs.existsSync(partial + '.retention.json'));
  assert.deepEqual(fs.readdirSync(root).filter(n => !before.has(n)), []);
  // A malformed encoded input must not publish a completed output or payload.
  const malformed = path.join(root, 'malformed'); fs.writeFileSync(malformed, 'not a snapshot');
  const badOutput = path.join(root, 'bad-reference');
  assert.throws(() => T.referenceFile(malformed, badOutput, {...options, mode: 'reference', base: raw}), /raw version-1/);
  assert(!fs.existsSync(badOutput) && !fs.existsSync(badOutput + '.payload') && !fs.existsSync(badOutput + '.retention.json'));
  const truncated = path.join(root, 'truncated.wasnap');
  F.writeSnapshot(truncated, [{tag: 'META', data: random, compress: false}]);
  const truncatedBytes = fs.readFileSync(truncated);
  fs.writeFileSync(truncated, truncatedBytes.subarray(0, truncatedBytes.length - 1));
  const streamFailure = path.join(root, 'stream-failure.wasnap');
  const beforeStream = fs.readdirSync(root).sort();
  assert.throws(() => T.referenceFile(truncated, streamFailure, {...options, mode: 'reference', base: raw}), /trailer framing/);
  assert.deepEqual(fs.readdirSync(root).sort(), beforeStream);
  const interrupted = path.join(root, 'interrupted.wasnap');
  function* interruptedChunks() {
    yield {tag: 'META', data: random, compress: false};
    throw Error('actual producer interrupted after first chunk');
  }
  assert.throws(() => T.save(interrupted, interruptedChunks(), options), /producer interrupted/);
  assert.deepEqual(fs.readdirSync(root).sort(), beforeStream);
  function* moduleChangesDuringProduction() {
    yield chunks[0];
    fs.appendFileSync(moduleFile, Buffer.from([1]));
    yield chunks[1];
  }
  assert.throws(() => T.save(interrupted, moduleChangesDuringProduction(), options), /module changed/);
  assert.deepEqual(fs.readdirSync(root).sort(), beforeStream);
  fs.writeFileSync(moduleFile, Buffer.from('0061736d01000000', 'hex'));
  const afterFailure = path.join(root, 'after-failure.wasnap');
  T.save(afterFailure, chunks, options);
  assert(T.recover(afterFailure, options).equals(fs.readFileSync(ordinary)));
  console.log('PASS snapshot retention ordinary/reference exact bytes, literal META, source/module drift, failed/partial cleanup');
} finally { fs.rmSync(root, {recursive: true, force: true}); }
