#!/usr/bin/env node
'use strict';
// Cross-process COM in a snapshot (docs/snapshot.md "Process trees"),
// without an emulator:
//   1. lib/com-ids.js: random until a snapshot asks for its state, then a
//      counter stream that a restore repositions exactly;
//   2. the desktop authority's COM tables (lib/com-owned-channel.js +
//      com-owned-activation.js): two sessions, a committed export with a
//      proxy lease, a queued remote call, a queued remote QueryInterface, a
//      class registration and a waiting activation, saved as JSON, restored
//      into a fresh authority, which then carries the protocol on -- the
//      server takes the same tickets, completes them, the client polls the
//      replies -- and draws the same new identities as the original;
//   3. lib/com-interface-runtime.js: an owner's exports, proxy/channel rows
//      (shared links kept shared), leases, registrations and a completed
//      result round-trip through JSON; a restore never registers its owner
//      again; an open guest frame, an operation being serviced and a native
//      automation object are reasons;
//   4. lib/snapshot/com-part.js: in a process tree a COM wait steps the
//      children; without children (or released) it sleeps as before.
const assert = require('node:assert/strict');
const ids = require('../lib/com-ids');
const { OwnedComAuthority } = require('../lib/com-owned-channel');
const { ComInterfaceRuntime } = require('../lib/com-interface-runtime');
const { registerComPart } = require('../lib/snapshot/com-part');
const { createSnapshotRegistry } = require('../lib/snapshot/registry');

const PIN = 'a'.repeat(64), PIN2 = 'b'.repeat(64);
const json = v => JSON.parse(JSON.stringify(v));

// ---- 1. identity stream ----
{
  const a = ids.hex(16), b = ids.hex(16);
  assert.match(a, /^[0-9a-f]{32}$/); assert.notEqual(a, b);
  const st = ids.state();
  const seq = [ids.hex(16), ids.hex(8), ids.hex(40)];
  assert.equal(seq[2].length, 80);
  ids.restore(st);
  assert.deepEqual([ids.hex(16), ids.hex(8), ids.hex(40)], seq, 'a restored stream repeats its identities');
  assert.throws(() => ids.restore({ seed: 1 }), /bad state/);
  console.log('ok 1 identity stream');
}

// ---- 2. authority ----
const owner = (thread, generation = '7') => ({ thread, generation, source: PIN, module: PIN2 });
const CLSID = '5a17c0de00004000800000000000c0de', IID = '0000000000000000c000000000000046';
function scene() {
  const auth = new OwnedComAuthority();
  const server = auth.connect('session-1'), client = auth.connect('session-2');
  auth.registerOwner(server, owner(1)); auth.registerOwner(client, owner(1));
  const ref = auth.prepareExport(server, owner(1), IID, 0, 'f'.repeat(32));
  auth.commitExport(server, owner(1), ref);
  const lease = auth.consume(client, owner(1), ref);
  const call = auth.submit(client, owner(1), ref, lease.token, { method: 3, representation: 0x10, flags: 0, bytes: Uint8Array.from([1, 2, 3]) });
  const query = auth.queryInterface(client, owner(1), ref, lease.token, '0100000000000000c000000000000046');
  const reg = auth.activation.publish(server, owner(1), CLSID, 4, 1, 0x40000001);
  const job = auth.activation.begin(client, owner(1), { clsid: 'aa'.repeat(16), iid: IID, context: 4, kind: 'create', command: 'c:\\x.exe -Embedding' });
  return { auth, server, client, ref, lease, call, query, reg, job };
}
{
  const s = scene();
  const saved = json(s.auth.snapshotState());
  const fresh = new OwnedComAuthority();
  fresh.connect('session-1'); fresh.connect('session-2');   // the namespace restore connects them first
  fresh.restoreState(json(saved));
  const strip = v => JSON.parse(JSON.stringify(v, (k, x) => k === 'left' ? undefined : x));
  ids.restore(saved.ids);
  assert.deepEqual(strip(fresh.snapshotState()), strip(saved), 'restore -> save is the identity');
  // The restored authority carries the protocol on.
  const srv = fresh.sessions.get('session-1'), cli = fresh.sessions.get('session-2');
  assert.equal(srv.oxid, s.server.oxid);
  assert.throws(() => fresh.registerOwner(srv, owner(1)), /EALREADY/, 'restored owners are registered');
  const t1 = fresh.take(srv, owner(1));
  assert.equal(t1.ticket, s.call); assert.deepEqual([...t1.bytes], [1, 2, 3]);
  fresh.complete(srv, owner(1), t1.ticket, { hresult: 0, status: 0, bytes: Uint8Array.from([9]) });
  const reply = fresh.poll(cli, owner(1), s.call);
  assert.deepEqual([...reply.bytes], [9]);
  const t2 = fresh.take(srv, owner(1));
  assert.equal(t2.ticket, s.query); assert.equal(t2.kind, 'queryInterface');
  fresh.complete(srv, owner(1), t2.ticket, { hresult: 0x80004002, status: 0, bytes: new Uint8Array(), reference: null });
  assert.equal(fresh.poll(cli, owner(1), s.query).hresult, 0x80004002);
  fresh.releaseProxy(cli, owner(1), s.ref, s.lease.token);
  const retire = fresh.take(srv, owner(1));
  assert.equal(retire.kind, 'retire', 'the last lease retires the export on the server');
  // Activation: the class is still published; the job is still waiting.
  assert.equal(fresh.activation.classFor(CLSID, 4, cli).id, s.reg);
  assert.equal(fresh.activation.jobs.get(s.job.ticket).state, 'waiting');
  assert.ok(fresh.activation.jobs.get(s.job.ticket).deadline > performance.now());
  // The same new identities as the original authority from the same point.
  ids.restore(saved.ids);
  const a = s.auth.prepareExport(s.server, owner(1), IID, 0, 'e'.repeat(32));
  ids.restore(saved.ids);
  const b = fresh.prepareExport(srv, owner(1), IID, 0, 'e'.repeat(32));
  assert.deepEqual(b, a, 'identities drawn after a restore match the run that continued');
  console.log('ok 2 authority');
}
{
  // A row naming a session that has since gone comes back dead, not live.
  const s = scene();
  s.auth.retireOwner(s.client, s.client.owners.get(1));
  const saved = json(s.auth.snapshotState());
  const fresh = new OwnedComAuthority(); fresh.connect('session-1'); fresh.connect('session-2');
  fresh.restoreState(saved);
  assert.equal(fresh.exports.size, s.auth.exports.size);
  assert.equal(fresh.requests.size, s.auth.requests.size);
  console.log('ok 2b retired owner');
}

// ---- 3. runtime ----
function runtime(desktopCalls) {
  const exports = { get_current_thread_id: () => 1, com_owner_epoch: () => 1n, com_owner_root: () => 7n };
  const memory = new ArrayBuffer(65536);
  return new ComInterfaceRuntime({ getExports: () => exports, getMemory: () => memory,
    desktop: { call: r => { desktopCalls.push(r); return true; } }, modulePin: PIN2, sourcePin: PIN,
    serviceYield: async () => false });
}
{
  const calls = [];
  const live = runtime(calls);
  assert.deepEqual(live.snapshotState(), { state: null });
  const api = { CreateProcessA: 0x7500100 };
  const r = live.initialize(api, owner(1));
  assert.equal(calls.length, 0, 'a saved owner is not registered again');
  const ref = { oxid: '1'.repeat(16), oid: '2'.repeat(16), ipid: '3'.repeat(32), iid: IID, publicRefs: 1 };
  const key = { identity: 'f'.repeat(32), exports: 1 };
  r.m.objects.set(0x500000, key); r.m.exports.set(ref.ipid, { reference: ref, canonical: 0x500000, stub: 0, objectKey: key });
  const channel = { address: 0x510000, vtable: 0x520000, kind: 'channel', refs: 1, reference: ref, lease: { token: 't'.repeat(32), reference: ref },
    buffers: new Map([[0x530000, { message: 0x540000, size: 8 }]]), server: false };
  const root = { address: 0x550000, vtable: 0x560000, kind: 'unknown', refs: 2, identity: ref.oxid + ':' + ref.oid,
    interfaces: new Map([['0100000000000000c000000000000046', { address: 0x570000, proxy: 0x580000, channel }]]),
    leases: [{ token: 'u'.repeat(32), reference: ref }], retiring: false };
  r.proxy.objects.set(root.address, root); r.proxy.objects.set(channel.address, channel);
  r.proxy.identities.set(root.identity, root); r.proxy.tables = { unknown: 0x560000, channel: 0x520000 };
  r.localServer.registrations.set(0x40000001, { cookie: 0x40000001, id: 'r'.repeat(32), object: 0x590000, revoked: false });
  r.localServer.serial = 1;
  live.pending.set('1:4096', { operation: 17, frame: 4096, thread: 1, stamp: '1:1:7', complete: true, result: 0 });
  const saved = json(live.snapshotState());
  assert.ok(saved.state && saved.state.owner);

  const calls2 = [], back = runtime(calls2);
  back.restoreState(saved.state);
  assert.equal(calls2.length, 0);
  assert.deepEqual(json(back.snapshotState()), saved, 'restore -> save is the identity');
  const b = back.runtime;
  const root2 = b.proxy.identities.get(root.identity);
  assert.equal(b.proxy.objects.get(root.address), root2, 'identity and object tables share the root');
  assert.equal(root2.interfaces.get('0100000000000000c000000000000046').channel, b.proxy.objects.get(channel.address),
    'an interface keeps its channel object');
  assert.equal(b.m.exports.get(ref.ipid).objectKey, b.m.objects.get(0x500000), 'an export shares its object key');
  assert.deepEqual(b.transport.owner, owner(1));
  assert.equal(back.result(4096, 1), 0, 'a completed result is still consumable');
  assert.throws(() => back.restoreState(saved.state), /already live/);

  // Reasons.
  r.c.frames.push({});
  assert.match(live.snapshotState().reason, /guest callback frame/); r.c.frames.pop();
  r.automation.objects.set(1, {});
  assert.match(live.snapshotState().reason, /automation/); r.automation.objects.delete(1);
  live.pending.set('1:8192', { operation: 20, frame: 8192, thread: 1, stamp: '1:1:7', complete: false });
  assert.match(live.snapshotState().reason, /being serviced/);
  live.pending.get('1:8192').activation = {};
  assert.match(live.snapshotState().reason, /activation is parked/);

  // An idle runtime saved without an owner (an older save) initializes anew.
  const calls3 = [], idle = runtime(calls3);
  idle.restoreState({ api });
  assert.equal(calls3.length, 1); assert.equal(calls3[0].command, 'register');
  console.log('ok 3 runtime');
}

// ---- 4. lockstep turn ----
(async () => {
  let steps = 0, children = true, released = false;
  const tree = { hasChildren: () => children, step: async () => { steps++; }, get released() { return released; } };
  const rt = runtime([]);
  registerComPart(createSnapshotRegistry(), rt, { tree });
  const r = rt.initialize({}, owner(1));
  await r.m.turn(); await r.m.turn();
  assert.equal(steps, 2, 'a COM wait steps the children');
  children = false; await r.m.turn();
  released = true; children = true; await r.m.turn();
  assert.equal(steps, 2, 'no children / released: a timed wait');
  const plain = runtime([]).initialize({}, owner(1));
  assert.equal(typeof plain.m.turn, 'function');
  console.log('ok 4 lockstep turn');
  console.log('test-snapshot-com: all ok');
})().catch(e => { console.error(e); process.exit(1); });
