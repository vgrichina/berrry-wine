'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const z = require('node:zlib');
const F = require('../lib/snapshot/format');
const D = require('../lib/snapshot/page-delta');
const P = require('../lib/snapshot/phase-storage');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-page-delta-'));
const options = base => ({ base, maxOutputBytes: 1 << 20, minimumFreeBytes: 1500000000 });
function memory(entries) {
  const head = Buffer.alloc(24); head.writeUInt32LE(128); head.writeUInt32LE(entries.length, 4);
  for (const [page] of entries) head[8 + (page >> 3)] |= 1 << (page & 7);
  return Buffer.concat([head, ...entries.map(([, value]) => Buffer.alloc(4096, value))]);
}
function save(file, changed, compress) {
  F.writeSnapshot(file, [
    { tag: 'META', data: Buffer.from(JSON.stringify({ batch: changed ? 20 : 10, original: true })), compress },
    { tag: 'MEMM', data: memory(changed ? [[1, 21], [2, 31], [7, 42]] : [[1, 21], [3, 32], [7, 41]]), compress },
    { tag: 'GLOB', data: Buffer.from(changed ? '[[3,4]]' : '[[1,2]]'), compress },
    { tag: 'HOST', id: 'unaltered', data: Buffer.alloc(65536, 76), compress },
  ]);
}
async function main() { try {
  for (const codec of [0, 1, 2]) {
    const base = dir + '/base' + codec, target = dir + '/target' + codec, output = dir + '/delta' + codec;
    const native = z.zstdCompressSync;
    try { if (codec === 2) z.zstdCompressSync = undefined; save(base, false, codec !== 0); save(target, true, codec !== 0); }
    finally { z.zstdCompressSync = native; }
    const result = await D.write(output, target, options(base)); assert.equal(result.changedPages, 2);
    const manifest = JSON.parse(fs.readFileSync(output)), original = fs.readFileSync(target);
    assert(D.read(manifest).equals(original), 'EVERY original encoded byte, codec' + codec);
    assert.deepEqual(F.readSnapshot(output), F.readSnapshot(target));
    const same = dir + '/null' + codec;
    assert.equal((await D.write(same, base, options(base))).changedPages, 0);
    assert(D.raw(same).equals(fs.readFileSync(base)), 'exact-byte null retains the original capsule');
    assert(manifest.parts.find(p => p.key === 'HOST/unaltered').base, 'unchanged encoded span references original dictionary');
    const corrupt = mutate => { const m = structuredClone(manifest); mutate(m); assert.throws(() => D.read(m)); };
    corrupt(m => m.original.sha256 = '0'.repeat(64));
    corrupt(m => m.parts.find(p => p.memory).memory.storedSHA256 = '0'.repeat(64));
    corrupt(m => m.parts.find(p => p.memory).memory.overrides.push(m.parts.find(p => p.memory).memory.overrides[0]));
    corrupt(m => m.parts.find(p => p.memory).memory.overrides.shift());
    corrupt(m => m.parts.find(p => p.memory).memory.overrides[0].page = 128);
    corrupt(m => m.parts.find(p => p.memory).memory.rawSHA256 = '0'.repeat(64));
    corrupt(m => m.parts.find(p => p.memory).memory.headerLength = 1);
    corrupt(m => m.payloadRawBytes--);
    corrupt(m => m.payload.sha256 = '0'.repeat(64));
    corrupt(m => m.base.sha256 = '0'.repeat(64));
    await assert.rejects(() => D.write(dir + '/cap' + codec, target, { ...options(base), maxOutputBytes: 1 }), /cap/);
    assert(!fs.existsSync(dir + '/cap' + codec + '.payload.gz'));
    await assert.rejects(() => D.write(dir + '/floor' + codec, target, { ...options(base), minimumFreeBytes: Number.MAX_SAFE_INTEGER }), /floor/);
    assert(!fs.existsSync(dir + '/floor' + codec + '.payload.gz'));
    await assert.rejects(() => D.write(dir + '/chain' + codec, target, options(output)), /raw version1/);
    const link = dir + '/link' + codec; fs.symlinkSync(base, link);
    try { await assert.rejects(() => D.write(dir + '/symlink' + codec, target, options(link))); }
    finally { fs.unlinkSync(link); }
    const shared = D.makePayloadSpans(manifest, same + '.payload.gz', { maxOutputBytes: 1 << 20, maximumRawBytes: 1 << 20 });
    assert(D.read(shared).equals(original));
    assert.throws(() => D.makePayloadSpans(manifest, same + '.payload.gz', { maxOutputBytes: 1, maximumRawBytes: 1 << 20 }), /cap/);
    const badSpans = mutate => { const m = structuredClone(shared); mutate(m.payloadSpans); assert.throws(() => D.read(m)); };
    badSpans(s => s.base.sha256 = '0'.repeat(64));
    badSpans(s => s.baseRawSHA256 = '0'.repeat(64));
    badSpans(s => s.baseRawBytes++);
    badSpans(s => s.changes[0].offset = manifest.payloadRawBytes);
    badSpans(s => s.changes.push(s.changes[0]));
    badSpans(s => s.changes[0].data += '!');
    badSpans(s => s.changes.pop());
    const published = output + '.published'; await D.write(published, target, options(base));
    const publicationOptions = { ...options(base), maximumRawBytes: 1 << 20 };
    const publicationOriginal = fs.readFileSync(published);
    assert.throws(() => D.compactPayload(published, same + '.payload.gz', { ...publicationOptions, minimumFreeBytes: Number.MAX_SAFE_INTEGER }), /floor/);
    assert(fs.readFileSync(published).equals(publicationOriginal));
    assert(fs.existsSync(published + '.payload.gz'));
    const publication = D.compactPayload(published, same + '.payload.gz', publicationOptions);
    assert(publication.retiredBytes > 0);
    assert(!fs.existsSync(published + '.payload.gz'));
    assert(D.raw(published).equals(original));
    assert(fs.existsSync(publication.recipeFile), 'durable recovery receipt precedes retirement');
    // Closed phases can retain an exact patch of their gzip payload instead
    // of another almost identical full payload. Recovery changes no WSNP byte.
    manifest.payloadRecovery = await P.archive(manifest.payload.path, same + '.payload.gz',
      output + '.payload.patch.zst', { maxOutputBytes: 1 << 20, minimumFreeBytes: 1500000000, timeoutMs: 10000 });
    assert(D.read(manifest).equals(original));
    fs.writeFileSync(output, JSON.stringify(manifest) + '\n');
    fs.unlinkSync(manifest.payload.path);
    assert(D.read(shared).equals(original), 'cold shared spans retain exact original gzip/WSNP bytes');
    assert(D.raw(output).equals(original), 'cold recovery after raw payload retirement');
    assert.deepEqual(F.readSnapshot(output), F.readSnapshot(target));
    const badRecovery = mutate => { const m = structuredClone(manifest); mutate(m); assert.throws(() => D.read(m)); };
    badRecovery(m => m.payloadRecovery.original.path += '.other');
    badRecovery(m => m.payloadRecovery.original.bytes++);
    badRecovery(m => m.payloadRecovery.original.sha256 = '0'.repeat(64));
    badRecovery(m => m.payloadRecovery.patch.sha256 = '0'.repeat(64));
    badRecovery(m => m.payloadRecovery.base.sha256 = '0'.repeat(64));
  }
  console.log('PASS page-delta storage: codecs0/1/2 exact encoded bytes, virtual-page insertion/deletion/change, ordinary parser, all-state recovery, drift/tamper/override/cap/floor/chain/symlink negatives');
} finally { fs.rmSync(dir, { recursive: true, force: true }); } }
main().catch(e => { console.error(e); process.exitCode = 1; });
