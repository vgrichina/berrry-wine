'use strict';
// Issue #43 lifecycle item 5: per-process RPC slots are reused once a guest
// thread is fully retired, and each reuse is generation-tagged.
//
//   broker   the real createMainBroker over a real shared Memory: an async
//            import answer still in flight for a retired slot's old Worker is
//            dropped, never written into the new occupant's block.
//   host     the real GuestThreadHost (spawnThread/dropThread) with inert
//            WorkerLinks: more lifetime spawns than RPC_MAX_SLOTS succeed, a
//            slot whose Worker is still retiring (or failed to retire) is not
//            handed out, and live slots are never duplicated.
const assert = require('node:assert/strict');
const RPC = require('../lib/guest-rpc');
const {GuestThreadHost} = require('../lib/guest-thread-host');

function deferred() { let resolve, reject; const promise = new Promise((y, n) => { resolve = y; reject = n; }); return {promise, resolve, reject}; }

async function brokerGenerations() {
  const memory = new WebAssembly.Memory({initial: 8192, maximum: 8192, shared: true});
  const slow = deferred();
  const sigs = {fast: {params: [], results: ['i32']}, slow: {params: [], results: ['i32']}};
  const broker = RPC.createMainBroker(memory, {fast: () => 5, slow: () => slow.promise}, sigs, {typedTiming: false});
  const names = Object.keys(sigs).sort();
  const slot = 3, v = RPC.views(memory, slot).i32;
  const request = name => {
    v[RPC.SLOT.FN] = names.indexOf(name); v[RPC.SLOT.ARGC] = 0;
    Atomics.store(v, RPC.SLOT.STATUS, RPC.STATUS_REQ);
    assert.equal(broker.serveRpc(slot), true);
  };
  request('slow');
  assert.equal(broker.awaitingHost(slot), true, 'old occupant parked on an async import');
  assert.equal(broker.slotGeneration(slot), 0);
  assert.equal(broker.retireSlot(slot), 1);
  assert.equal(Atomics.load(v, RPC.SLOT.STATUS), RPC.STATUS_IDLE);
  assert.equal(broker.awaitingHost(slot), false, 'retirement forgets the old pending answer');
  request('fast');
  assert.equal(Atomics.load(v, RPC.SLOT.STATUS), RPC.STATUS_RESP);
  assert.equal(v[RPC.SLOT.RESULT], 5);
  slow.resolve(99);
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(v[RPC.SLOT.RESULT], 5, 'stale answer dropped');
  assert.equal(Atomics.load(v, RPC.SLOT.STATUS), RPC.STATUS_RESP, 'stale answer did not touch STATUS');
  assert.throws(() => broker.retireSlot(0), /cannot be retired/);
  console.log('PASS broker drops a stale answer after retireSlot');
}

function hostFixture() {
  const host = new GuestThreadHost({hostImports: {}, clockIntervalMs: 0, localMainExports: () => ({})});
  const retired = [];
  host.broker = {retireSlot: slot => { retired.push(slot); }, failPublications() {}};
  host.log = () => {};
  const links = [];
  host._newLink = slot => {
    const link = {slot, d3dimLazySync: host.d3dimLazySync, stopGate: null,
      start: async () => {}, initGuestThread: async () => ({eip: 0, esp: 0, stackBase: 0, stackMapped: 0, stackTop: 0}),
      stop() {
        return Promise.resolve(link.stopGate).then(() => { link._retirementComplete = true; });
      }};
    links.push(link);
    return link;
  };
  return {host, retired, links};
}

async function hostReuse() {
  const {host, retired} = hostFixture();
  const max = RPC.RPC_MAX_SLOTS;
  const seen = new Set();
  for (let i = 0; i < max * 2 + 7; i++) {
    const link = await host.spawnThread({tid: 1000 + i});
    assert(link.slot > 0 && link.slot < max, `slot ${link.slot} in range`);
    seen.add(link.slot);
    await host.dropThread(link);
  }
  assert.equal(seen.size, 1, 'one thread at a time reuses one slot');
  assert.equal(retired.length, max * 2 + 7, 'every reuse bumped the broker generation');

  // Concurrent live threads get distinct slots; a retiring one is withheld.
  const a = await host.spawnThread({tid: 1}), b = await host.spawnThread({tid: 2});
  assert.notEqual(a.slot, b.slot);
  const gate = deferred();
  a.stopGate = gate.promise;
  const dropping = host.dropThread(a);
  const c = await host.spawnThread({tid: 3});
  assert.notEqual(c.slot, a.slot, 'a retiring Worker keeps its slot');
  assert.notEqual(c.slot, b.slot);
  gate.resolve();
  await dropping;
  const d = await host.spawnThread({tid: 4});
  assert.equal(d.slot, a.slot, 'reused once retirement completed');

  // A failed retirement keeps the slot owned.
  const e = await host.spawnThread({tid: 5});
  e.stop = () => Promise.reject(new Error('terminate failed'));
  await assert.rejects(host.dropThread(e), /terminate failed/);
  const f = await host.spawnThread({tid: 6});
  assert.notEqual(f.slot, e.slot, 'unretired slot is never handed out');
  console.log(`PASS ${max * 2 + 7} sequential spawns over ${max - 1} slots; retiring/failed slots withheld`);
}

async function exhaustion() {
  const {host} = hostFixture();
  const live = [];
  for (let i = 1; i < RPC.RPC_MAX_SLOTS; i++) live.push(await host.spawnThread({tid: i}));
  await assert.rejects(host.spawnThread({tid: 9999}), /out of RPC slots/);
  await host.dropThread(live.pop());
  const again = await host.spawnThread({tid: 10000});
  assert(again.slot > 0);
  console.log('PASS live-thread cap still fails fast, and frees on retirement');
}

(async () => {
  await brokerGenerations();
  await hostReuse();
  await exhaustion();
})().catch(error => { console.error(error); process.exitCode = 1; });
