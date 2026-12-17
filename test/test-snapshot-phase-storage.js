'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const store = require('../tools/snapshot-phase-storage.cjs');

async function main() {
  if (spawnSync('zstd', ['--version']).error) {
    console.log('SKIP: zstd not installed'); process.exitCode = 77; return;
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'snapshot-phase-storage-'));
  const file = n => path.join(dir, n);
  const options = { maxOutputBytes: 4 << 20, minimumFreeBytes: 1500000000, timeoutMs: 10000 };
  const absent = n => assert.equal(fs.existsSync(file(n)), false, n + ': no partial output');
  try {
    // Opaque binary, including distinct META/UUID-like data, FP payloads,
    // zeros, nonzero tails and unrelated header bytes. No canonicalization.
    const base = Buffer.alloc(2 << 20);
    for (let i = 0; i < base.length; i++) base[i] = (i * 17 + (i >>> 8)) & 255;
    const source = Buffer.from(base);
    source.write('META distinct physical identity', 17);
    source.writeBigUInt64LE(0x7ff0000000000001n, 4097);
    source.fill(0xA7, source.length - 123);
    fs.writeFileSync(file('base'), base);
    fs.writeFileSync(file('source'), source);
    const m = await store.archive(file('source'), file('base'), file('delta'), options);
    assert(m.patch.bytes < source.length / 8);
    assert.deepEqual(fs.readFileSync(file('source')), source, 'archive retains original');
    assert.deepEqual(fs.readFileSync(file('base')), base, 'base unchanged');
    assert(m.encode.stdoutEOF && m.encode.stderrEOF && m.decode.stdoutEOF && m.decode.stderrEOF);
    const receipt = await store.restore(m, file('recovered'), options);
    assert.equal(receipt.code, 0);
    assert.deepEqual(fs.readFileSync(file('recovered')), source, 'actual new-file exact recovery');
    const pieces = [source.subarray(0, 3), Buffer.alloc(0), source.subarray(3, 1048577), source.subarray(1048577)];
    const inbound = await store.archiveChunks(pieces, file('base'), file('inbound'), options);
    assert.deepEqual(store.readBuffer(inbound), source, 'streamed pieces recover complete opaque source without a full input file');
    assert(inbound.encode.stdoutEOF && inbound.encode.stderrEOF && inbound.decode.stdoutEOF && inbound.decode.stderrEOF);
    assert.throws(() => store.readBuffer({ ...inbound, original: { ...inbound.original, sha256: '0'.repeat(64) } }), /complete decoded bytes/);
    assert.throws(() => store.readBuffer({ ...inbound, original: { ...inbound.original, bytes: 1 } }), /decoder failed|complete decoded bytes/);
    await assert.rejects(store.archiveChunks(pieces, file('base'), file('inbound-cap'), { ...options, maxOutputBytes: 1 }), /cap exceeded/);
    absent('inbound-cap');
    await assert.rejects(store.archiveChunks(pieces, file('base'), file('inbound-floor'), { ...options, minimumFreeBytes: Number.MAX_SAFE_INTEGER }), /free disk/);
    absent('inbound-floor');
    await assert.rejects(store.archiveChunks(pieces, file('base'), file('inbound'), options), /EEXIST/);
    assert.deepEqual(store.readBuffer(inbound), source, 'failed overwrite preserves sealed recovery');
    await assert.rejects(store.restore(m, file('recovered'), options), /EEXIST/);
    assert.deepEqual(fs.readFileSync(file('recovered')), source);
    await assert.rejects(store.archive(file('source'), file('base'), file('delta'), options), /EEXIST/);
    await assert.rejects(store.archive(file('source'), file('base'), file('cap'), { ...options, maxOutputBytes: 1 }), /cap exceeded/);
    absent('cap');
    await assert.rejects(store.archive(file('source'), file('base'), file('floor'), { ...options, minimumFreeBytes: Number.MAX_SAFE_INTEGER }), /free disk/);
    absent('floor');
    await assert.rejects(store.restore(m, file('small'), { ...options, maxOutputBytes: 4096 }), /cap exceeded/);
    absent('small');
    const wrong = { ...m, original: { ...m.original, sha256: '0'.repeat(64) } };
    await assert.rejects(store.restore(wrong, file('wrong'), options), /restored bytes differ/);
    absent('wrong');
    fs.writeFileSync(file('base'), Buffer.from('drift'));
    assert.throws(() => store.readBuffer(inbound), /input drift/);
    await assert.rejects(store.restore(m, file('drift'), options), /input drift/);
    absent('drift');
    fs.writeFileSync(file('base'), base);
    const packed = fs.readFileSync(file('delta'));
    packed[packed.length - 1] ^= 1;
    fs.writeFileSync(file('delta'), packed);
    await assert.rejects(store.restore(m, file('corrupt'), options), /input drift/);
    absent('corrupt');
    fs.symlinkSync(file('base'), file('alias'));
    assert.throws(() => store.identity(file('alias')), /ELOOP/);
    console.log('PASS snapshot phase storage: exact new-file recovery, closed EOF, caps/floor/drift/corruption/overwrite controls');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
