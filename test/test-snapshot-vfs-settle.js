#!/usr/bin/env node
// tl;dr: hermetic lazy-VFS host work in flight at a save point is finished by
// the vfs part's settle() (before quiesce) and saved as its result, never
// refused:
//   - a parked MapViewOfFile provider fill (legacy allocation and shared
//     section paths) -> the settled operation, its view and the section
//     handle table are data; the restored guest's identical retry returns
//     the same address and the view unmaps;
//   - a lazy chunk fetch in flight -> awaited, then saved as residency;
//   - a read parked / resumed on a closed handle -> saved naming the
//     tombstone; the restored IO_WAIT service drops it, as the live one does;
//   - an RTF open parked on a whole-file materialize -> settled, saved, and
//     the restored retry opens the file.
// Each case saves on one VirtualFS + host and restores over a fresh boot of
// the same mounts (guest memory copied, as the memory part does).
//   node test/test-snapshot-vfs-settle.js
'use strict';
const assert = require('assert');
const bp = require('../lib/byte-provider');
const { VirtualFS, createFilesystemImports } = require('../lib/filesystem');
const { createSnapshotRegistry } = require('../lib/snapshot/registry');
const { registerVfsPart } = require('../lib/snapshot/vfs-part');
const { g2w } = require('../lib/region-map.generated');

const CHUNK = 4096;
const SIZE = CHUNK * 20;
const bytes = Uint8Array.from({ length: SIZE }, (_, i) => (i * 13 + (i >> 9)) & 0xff);
const rtf = new TextEncoder().encode('{\\rtf1 hello}');
const IMAGE = 0x400000;

function boot({ shared }) {
  const vfs = new VirtualFS();
  vfs.ensureParentDirs('c:\\game\\data.bin');
  const remote = (data, name) => ({ size: data.length, name, readRange: (o, l) => Promise.resolve(data.slice(o, o + l)), close() {} });
  const cache = bp.cached(remote(bytes, 'data.bin'), { chunkSize: CHUNK, maxChunks: 8, prefetch: 0 });
  vfs.setProviderFile('c:\\game\\data.bin', { provider: cache });
  vfs.setProviderFile('c:\\game\\readme.rtf', { provider: bp.cached(remote(rtf, 'readme.rtf'), { chunkSize: CHUNK, prefetch: 0 }) });
  const memory = new WebAssembly.Memory({ initial: 64 });
  let next = 0x410000;
  const exports = { get_image_base: () => IMAGE,
    guest_map_alloc: n => { const a = next; next += (n + 0xfff) & ~0xfff; return a; }, guest_map_free: () => {} };
  if (shared) Object.assign(exports, {
    guest_section_reserve: n => exports.guest_map_alloc(n), guest_section_commit: () => 1, guest_section_free: () => {} });
  const host = createFilesystemImports({ vfs, getMemory: () => memory.buffer, exports });
  const reg = createSnapshotRegistry();
  registerVfsPart(reg, vfs);
  reg.boot();
  return { vfs, cache, host, memory, reg };
}
const u32 = (m, a) => new DataView(m.buffer).getUint32(a, true);
const roundTrip = async (A, opts) => {
  await A.reg.settle({ batch: 1 });
  assert.strictEqual(A.reg.quiesce({ batch: 1 }), null, 'settled state is savable');
  const chunks = A.reg.save({ batch: 1 });
  const B = boot(opts);
  new Uint8Array(B.memory.buffer).set(new Uint8Array(A.memory.buffer));
  await B.reg.restore(chunks, { batch: 1 });
  assert.deepStrictEqual(B.reg.digests({ batch: 1 }), A.reg.digests({ batch: 1 }), 'digests survive the round trip');
  return B;
};

async function mappingCase(shared) {
  const label = shared ? 'shared section' : 'legacy allocation';
  const A = boot({ shared });
  const fh = A.vfs.createFile('c:\\game\\data.bin', 0x80000000, 3);
  const section = A.host.fs_create_file_mapping(fh, 2, 0, 0, 0);
  assert.ok(section, `${label}: section created`);
  const off = 65536;
  assert.strictEqual(A.host.fs_map_view_of_file_result(section, 4, 0, off, 2 * CHUNK, 64, 1), 997, `${label}: parks on the lazy fill`);
  assert.throws(() => A.reg.quiesce({ batch: 1 }), /snapshot invariant: a lazy file mapping fill did not settle/, `${label}: unsettled without settle is an invariant break`);
  const B = await roundTrip(A, { shared });
  // The restored host's IO_WAIT service, then the identical retry.
  const bio = B.vfs.getIoState(1);
  assert.ok(bio.pendingRead && !bio.pendingRead.fileRecord, `${label}: restored guest still parked on the mapping`);
  await B.vfs.fillPendingRead(bio.pendingRead);
  assert.strictEqual(B.host.fs_map_view_of_file_result(section, 4, 0, off, 2 * CHUNK, 64, 1), 0, `${label}: retry completes`);
  const addrB = u32(B.memory, 64);
  assert.strictEqual(A.host.fs_map_view_of_file_result(section, 4, 0, off, 2 * CHUNK, 64, 1), 0);
  assert.strictEqual(addrB, u32(A.memory, 64), `${label}: same view address as the saving run`);
  const w = g2w(addrB, IMAGE);
  assert.deepStrictEqual(new Uint8Array(B.memory.buffer, w, 2 * CHUNK), bytes.subarray(off, off + 2 * CHUNK), `${label}: view bytes`);
  assert.strictEqual(B.host.fs_unmap_view(addrB), 1, `${label}: restored view unmaps`);
  assert.strictEqual(B.host.fs_close_mapping ? B.host.fs_close_mapping(section) : 1, 1);
}

(async () => {
  await mappingCase(false);
  await mappingCase(true);

  // A chunk fetch in flight is awaited, then it is residency.
  {
    const A = boot({});
    const fill = A.cache.fill(7 * CHUNK, 8);
    assert.ok(A.cache._inflight.size, 'fetch in flight');
    assert.throws(() => A.reg.quiesce({ batch: 1 }), /snapshot invariant: a lazy chunk fetch did not settle/);
    const B = await roundTrip(A, {});
    await fill;
    assert.ok(B.cache._chunks.has(7), 'the fetched chunk is resident after restore');
  }

  // A read parked (and resumed) on a closed handle: kept as the stale
  // request it is; the IO_WAIT service drops it in both runs.
  {
    const A = boot({});
    const h = A.vfs.createFile('c:\\game\\data.bin', 0x80000000, 3);
    const p = A.vfs.readFile(h, new Uint8Array(8), 8);
    const rec = A.vfs.handles.get(h);
    A.vfs.closeHandle(h);
    const io = A.vfs.getIoState(1);
    io.pendingRead = p.pending;  // a close clears it; a stale one is still data
    io._readProgress = { fileRecord: rec, bufGA: 0x401000, nToRead: 8, startPos: 0, moved: 0, bytesRead: 0 };
    const B = await roundTrip(A, {});
    const bio = B.vfs.getIoState(1);
    assert.ok(bio.pendingRead.fileRecord.closed && bio._readProgress.fileRecord === bio.pendingRead.fileRecord,
      'both name the restored tombstone');
    assert.strictEqual(await B.vfs.fillPendingRead(bio.pendingRead), false, 'the service finds it stale');
    assert.strictEqual(bio.pendingRead, null, 'and drops it, as the saving run does');
    assert.strictEqual(await A.vfs.fillPendingRead(io.pendingRead), false);
    assert.strictEqual(io.pendingRead, null);
  }

  // An RTF open parked on its whole-file materialize.
  {
    const A = boot({});
    const path = 'c:\\game\\readme.rtf';
    new Uint8Array(A.memory.buffer).set(new TextEncoder().encode(path + '\0'), 0x1000);
    assert.strictEqual(A.host.fs_create_file_result(0x1000, 0x80000000, 3, 0x80, 0, 64, 1), 997, 'RTF open parks');
    const B = await roundTrip(A, {});
    const bio = B.vfs.getIoState(1);
    assert.ok(bio.pendingRead && bio._rtfOpen && bio._rtfOpen.ready, 'settled RTF open restored, still parked');
    await B.vfs.fillPendingRead(bio.pendingRead);
    assert.strictEqual(B.host.fs_create_file_result(0x1000, 0x80000000, 3, 0x80, 0, 64, 1), 0, 'retry opens');
    const hb = u32(B.memory, 64);
    const got = new Uint8Array(rtf.length);
    assert.ok(B.vfs.readFile(hb, got, rtf.length).ok);
    assert.deepStrictEqual(got, rtf);
  }
  console.log('PASS test-snapshot-vfs-settle');
})().catch(e => { console.error(e); process.exit(1); });
