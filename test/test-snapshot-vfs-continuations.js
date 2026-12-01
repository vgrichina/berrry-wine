#!/usr/bin/env node
// tl;dr: the vfs snapshot part saves host continuations as data instead of
// refusing: a parked lazy read (IO_WAIT request), a resumable read's
// progress, lazy chunk-cache residency and a directory change watch. Save on
// one VirtualFS, restore over a fresh boot of the same mounts, and check:
// digests equal, the parked request names the restored handle and provider,
// the cache holds the same chunks in the same LRU order, the watch is armed
// with the host's callbacks, and the identical retried read returns the
// file's bytes after the restored host fills it. Refusals that stay: a fetch
// in flight, a parked read whose handle was closed.
//   node test/test-snapshot-vfs-continuations.js
'use strict';
const assert = require('assert');
const bp = require('../lib/byte-provider');
const { VirtualFS } = require('../lib/filesystem');
const { createSnapshotRegistry } = require('../lib/snapshot/registry');
const { registerVfsPart } = require('../lib/snapshot/vfs-part');

const CHUNK = 4096;
const bytes = Uint8Array.from({ length: CHUNK * 6 }, (_, i) => (i * 7 + (i >> 12)) & 0xff);
const signals = [];
function boot() {
  const vfs = new VirtualFS();
  vfs.changeNotificationCallbacks = { signal: h => signals.push(h), reset: () => true, close: () => true };
  vfs.ensureParentDirs('c:\\game\\data.bin');
  // Async-only, like a range fetch: a miss parks instead of reading through.
  const remote = { size: bytes.length, name: 'data.bin', readRange: (o, l) => Promise.resolve(bytes.slice(o, o + l)), close() {} };
  const cache = bp.cached(remote, { chunkSize: CHUNK, maxChunks: 4, prefetch: 0 });
  vfs.setProviderFile('c:\\game\\data.bin', { provider: cache });
  const reg = createSnapshotRegistry();
  registerVfsPart(reg, vfs);
  reg.boot();
  return { vfs, cache, reg };
}

const read = (vfs, h, len) => { const buf = new Uint8Array(len); return { r: vfs.readFile(h, buf, len), buf }; };

(async () => {
  const A = boot();
  const h = A.vfs.createFile('c:\\game\\data.bin', 0x80000000, 3);
  assert.ok(h, 'opened');
  assert.ok(A.vfs.registerChangeNotification(0x7001, 'c:\\game', false, 0x1, A.vfs.changeNotificationCallbacks));
  // Make chunks 0 and 3 resident (0 touched last), then park on chunk 2.
  await A.cache.fill(3 * CHUNK, 16); await A.cache.fill(0, 16);
  assert.ok(read(A.vfs, h, 16).r.ok, 'chunk 0 resident');
  A.vfs.setFilePointer ? A.vfs.setFilePointer(h, 2 * CHUNK + 5, 0) : (A.vfs.handles.get(h).pos = 2 * CHUNK + 5);
  const p = read(A.vfs, h, 100).r;
  assert.ok(p.pending, 'chunk 2 misses and parks');
  const io = A.vfs.getIoState(1);
  io.pendingRead = p.pending;
  io._readProgress = { fileRecord: A.vfs.handles.get(h), bufGA: 0x401000, nToRead: 100, startPos: 2 * CHUNK + 5, moved: 0, bytesRead: 0 };
  assert.strictEqual(A.reg.quiesce({ batch: 1 }), null, 'parked read, progress and watch are savable');
  assert.match(A.reg.live({ batch: 1 }).join(), /lazy read parked .*data\.bin@8197\+100.*resumable read 0\/100.*1 directory change/);

  const chunks = A.reg.save({ batch: 1 });
  const B = boot();
  B.vfs.createFile('c:\\game\\data.bin', 0x80000000, 3); // boot-time state the restore replaces
  await B.reg.restore(chunks, { batch: 1 });
  assert.deepStrictEqual(B.reg.digests({ batch: 1 }), A.reg.digests({ batch: 1 }), 'part digests survive the round trip');

  const bio = B.vfs.getIoState(1);
  const rh = B.vfs.handles.get(h);
  assert.ok(rh && bio.pendingRead.fileRecord === rh, 'parked request names the restored handle');
  assert.strictEqual(bio.pendingRead.provider, B.cache, 'and the restored provider');
  assert.strictEqual(bio._readProgress.fileRecord, rh);
  assert.deepStrictEqual([...B.cache._chunks.keys()], [...A.cache._chunks.keys()], 'same resident chunks, same LRU order');
  assert.deepStrictEqual(B.cache._chunks.get(0), A.cache._chunks.get(0), 'chunk bytes re-read from the provider');
  const w = B.vfs.changeNotifications.get(0x7001);
  assert.ok(w && w.armed && w.directory === 'c:\\game', 'watch restored armed');
  w.signal(0x7001);
  assert.deepStrictEqual(signals, [0x7001], 'with the host callbacks');

  // The restored host services the IO_WAIT: fill, then the identical retry.
  await B.cache.fill(bio.pendingRead.offset, bio.pendingRead.length);
  bio.pendingRead = null;
  const again = read(B.vfs, h, 100);
  assert.ok(again.r.ok && again.r.bytesRead === 100, 'retried read completes');
  assert.deepStrictEqual(again.buf, bytes.subarray(2 * CHUNK + 5, 2 * CHUNK + 105));

  // Still refused.
  const C = boot();
  const hc = C.vfs.createFile('c:\\game\\data.bin', 0x80000000, 3);
  const pc = read(C.vfs, hc, 8).r;
  C.vfs.getIoState(1).pendingRead = pc.pending;
  C.vfs.closeHandle ? C.vfs.closeHandle(hc) : C.vfs.handles.delete(hc);
  C.vfs.getIoState(1).pendingRead = pc.pending; // a close normally clears it; a stale one must refuse
  assert.match(C.reg.quiesce({ batch: 1 }) || '', /parked on a closed handle/);
  C.vfs.getIoState(1).pendingRead = null;
  const fill = C.cache.fill(5 * CHUNK, 8);
  if (C.cache._inflight.size) assert.match(C.reg.quiesce({ batch: 1 }) || '', /chunk fetch is in flight/);
  await fill;
  assert.strictEqual(C.reg.quiesce({ batch: 1 }), null);
  console.log('PASS test-snapshot-vfs-continuations');
})().catch(e => { console.error(e); process.exit(1); });
