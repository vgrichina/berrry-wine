'use strict';
// test-snapshot-io-fill.js -- a cooperative thread's in-flight lazy-read fill
// (t.ioFill) settles at a save point instead of refusing it.
//
//   tl;dr
//   A real cooperative ThreadManager runs one slice of a thread parked on a
//   provider-backed ReadFile (yield 12) whose fill lands 60 ms later by wall
//   clock. Then:
//   - quiesce before settle names the fill (the old "slice in flight");
//   - registry.settle() waits for it: quiesce is null, ioFillDone is set and
//     the VFS no longer holds the pending read;
//   - the 'threads' part saves and restores into a fresh manager, and the
//     restored thread's next slice takes the ioFillDone branch (clear_yield,
//     so its ReadFile re-runs on the cache hit) without starting a new fill.
const assert = require('node:assert/strict');
const { ThreadManager } = require('../lib/thread-manager');
const { VirtualFS } = require('../lib/filesystem');
const { createSnapshotRegistry } = require('../lib/snapshot/registry');

function makeManager(vfs) {
  const memory = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
  const mainInstance = { exports: { get_sync_table: () => 0, get_num_thunks: () => 1283,
    sync_thunk_state: () => {}, get_bp_addr: () => 0, get_watch_addr: () => 0 } };
  const tm = new ThreadManager({}, memory, mainInstance, () => ({ host: {} }), { getVfs: () => vfs });
  tm._log = () => {};
  return tm;
}

// Stops runSlice at the first thing it does after the yield-12 branch.
class SliceEnd extends Error {}
const parkedInstance = log => {
  let yieldReason = 12;
  return { exports: {
    get_yield_reason: () => yieldReason,
    clear_yield: () => { log.push('clear_yield'); yieldReason = 0; },
    get_eip: () => { throw new SliceEnd(); },
  } };
};

(async () => {
  const vfs = new VirtualFS();
  let fills = 0;
  vfs.setProviderFile('c:\\lazy.bin', { provider: { size: 8, tryRead: () => null,
    fill: () => new Promise(resolve => setTimeout(() => { fills++; resolve(); }, 60)) } });
  const h = vfs.createFile('c:\\lazy.bin', 0x80000000, 3);
  vfs.getIoState(2).pendingRead = vfs.readFile(h, new Uint8Array(8), 8, 2).pending;

  const tm = makeManager(vfs);
  const log = [];
  tm.threads.set(0xe1000, { tid: 1, handle: 0xe1000, state: 'active', waitPolls: 0, _dllAttachNotified: true,
    instance: parkedInstance(log) });
  tm.runSlice(2000);
  const t = tm.threads.get(0xe1000);
  assert.ok(t.ioFill, 'the slice started the fill');
  assert.equal(fills, 0, 'the fill has not landed yet');

  const reg = createSnapshotRegistry();
  tm.registerSnapshot(reg);
  assert.throws(() => reg.quiesce(), /snapshot invariant: thread 1 read fill still in flight/);
  await reg.settle();
  assert.equal(fills, 1, 'settle waited for the fill');
  assert.equal(t.ioFill, null);
  assert.equal(t.ioFillDone, true);
  assert.equal(vfs.getPendingRead(2), null, 'the VFS holds no pending read');
  assert.equal(reg.quiesce(), null, 'no refusal after settle');
  const chunks = reg.save();

  const tm2 = makeManager(vfs);
  const log2 = [];
  tm2._snapshotInstances = new Map([[1, parkedInstance(log2)]]);
  const reg2 = createSnapshotRegistry();
  tm2.registerSnapshot(reg2);
  await reg2.restore(chunks);
  const t2 = tm2.threads.get(0xe1000);
  assert.ok(t2 && t2.instance, 'thread record restored and its instance attached');
  assert.equal(t2.ioFillDone, true);
  assert.equal(reg2.digests().threads, reg.digests().threads, 'threads digest round-trips');
  try { tm2.runSlice(2000); } catch (e) { if (!(e instanceof SliceEnd)) throw e; }
  assert.deepEqual(log2, ['clear_yield'], 'the restored slice consumed ioFillDone');
  assert.equal(t2.ioFillDone, false);
  assert.equal(t2.ioFill || null, null, 'no second fill was started');
  assert.equal(fills, 1);
  console.log('PASS cooperative read fill settles at a save point and its completion round-trips');
})().catch(e => { console.error(e); process.exit(1); });
