'use strict';
// Authored controls of production imports -> WorkerLink -> broker -> service.
// No Worker, WASM instance, browser, game or real MIDI output is started.
const assert = require('node:assert/strict');
const RPC = require('../lib/guest-rpc');
const {WorkerLink, GuestThreadHost} = require('../lib/guest-thread-host');
const Regions = require('../lib/region-map.generated');
const memory = {buffer: new SharedArrayBuffer(Math.max(
  RPC.RPC_BASE + RPC.RPC_STRIDE * RPC.RPC_MAX_SLOTS,
  Regions.BASE.WRITER_SESSION + 65536))};
const sigs = {
  midi_stream_service: {params: ['i32'], results: []},
  other: {params: ['i32'], results: ['i32']},
  get_ticks: {params: [], results: ['i32']},
};
const tests = [], test = (name, run) => tests.push({name, run});
function fixture(service, options = {}) {
  const errors = [], wire = [];
  const broker = RPC.createMainBroker(memory, {midi_stream_service: service, other: n => n + 1}, sigs,
    {onError: (name, error) => errors.push({name, error}),
      typedTiming: options.enabled === false ? false : {capacity: options.capacity || 64}});
  const link = new WorkerLink({slot: options.slot || 2, memory, broker,
    typedTiming: options.enabled === false ? false : {capacity: options.capacity || 64}});
  // Same buffer/capacity descriptor and reconstruction used by Worker init.
  const workerRecorder = link.typedTiming ? RPC.createTimingRecorder({
    buffer: link.typedTiming.worker.buffer, capacity: link.typedTiming.worker.capacity}) : null;
  const remote = RPC.createWorkerImports(memory, sigs, msg => {
    wire.push(msg);
    options.mutate?.(msg);
    link._onMessage(msg);
  }, {slot: link.slot, timing: workerRecorder, endpointIdentity: link.endpointIdentity});
  return {link, remote, host: remote.imports.host, broker, errors, wire, workerRecorder};
}
const services = link => link.timingSnapshot().host.records.filter(r => r.kind.startsWith('service-'));
function pair(records, terminal = 'service-return') {
  assert.equal(records.length, 2);
  assert.deepEqual(records.map(r => r.kind), ['service-enter', terminal]);
  assert(records[0].id > 0);
  assert.equal(records[0].id, records[0].sequence);
  assert.equal(records[1].id, records[0].id);
  for (const key of ['detail', 'slot', 'endpointIdentity', 'reportedWaitId', 'waitCorrelation'])
    assert.equal(records[0][key], records[1][key], key);
  assert.equal(records[0].waitCorrelation, 'uncorrelated');
  assert(records[1].atMs >= records[0].atMs);
}
test('success brackets actual synchronous import before RPC response', () => {
  let f, calls = 0;
  f = fixture(now => {
    calls++; assert.equal(now, 123);
    const r = services(f.link);
    assert.equal(r.at(-1).kind, 'service-enter');
    assert.equal(RPC.views(memory, f.link.slot).i32[RPC.SLOT.STATUS], RPC.STATUS_REQ);
    return 17; // The generated void Worker import still returns undefined.
  });
  assert.equal(f.host.midi_stream_service(123), undefined);
  const r = services(f.link); pair(r);
  assert.equal(calls, 1); assert.equal(f.errors.length, 0);
  assert.equal(r[0].detail, f.broker.names.indexOf('midi_stream_service'));
  assert.equal(r[0].slot, f.link.slot);
  assert.equal(r[0].endpointIdentity, f.link.endpointIdentity);
  assert.equal(r[0].reportedWaitId, f.wire[0].timingId);
  assert.equal(f.broker.stats().served, 1);
  assert.equal(RPC.views(memory, f.link.slot).i32[RPC.SLOT.RESULT], 17);
  const waits = f.link.timingSnapshot().worker.records;
  assert(waits.some(w => w.kind === 'wait-enter' && w.id === r[0].reportedWaitId));
  assert(waits.some(w => w.kind === 'wait-return' && w.id === r[0].reportedWaitId));
  assert.equal(f.host.other(4), 5);
  assert.equal(services(f.link).length, 2, 'other imports get no service markers');
});
test('throw preserves original observer error and Worker failure', () => {
  const error = new Error('authored MIDI failure');
  const f = fixture(() => { throw error; });
  for (let i = 0; i < 2; i++)
    assert.throws(() => f.host.midi_stream_service(123), /host import midi_stream_service threw/);
  const r = services(f.link);
  pair(r.slice(0, 2), 'service-error'); pair(r.slice(2), 'service-error');
  assert.notEqual(r[0].id, r[2].id);
  assert(f.errors.every(e => e.error === error)); assert.equal(f.errors.length, 2);
  assert.equal(RPC.views(memory, f.link.slot).i32[RPC.SLOT.STATUS], RPC.STATUS_IDLE);
});
test('disabled route adds no diagnostic clock reads, recorder/context or wire metadata', () => {
  let calls = 0;
  const f = fixture(() => { calls++; }, {enabled: false});
  const serve = f.broker.serveRpc.bind(f.broker);
  f.broker.serveRpc = (...args) => { assert.equal(args[4], undefined); return serve(...args); };
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  const sab = globalThis.SharedArrayBuffer;
  let reads = 0, origins = 0, ordinaryReads;
  Object.defineProperty(globalThis, 'performance', {configurable: true, value: {
    now() { return ++reads; },
    get timeOrigin() { origins++; throw Error('disabled diagnostic origin read'); },
  }});
  globalThis.SharedArrayBuffer = class { constructor() { throw Error('disabled timing allocation'); } };
  try {
    // Ordinary RPC wait statistics also read now(). Compare with the same
    // number of ordinary imports; only diagnostic timestamps use timeOrigin.
    f.host.other(0); f.host.other(0);
    ordinaryReads = reads; reads = 0; f.wire.length = 0;
    f.host.midi_stream_service(123); f.host.midi_stream_service(123);
  } finally {
    globalThis.SharedArrayBuffer = sab;
    Object.defineProperty(globalThis, 'performance', descriptor);
  }
  assert(ordinaryReads > 0, 'ordinary wait timing remains enabled');
  assert.equal(reads, ordinaryReads, 'disabled MIDI diagnostics add no clock reads');
  assert.equal(origins, 0, 'disabled diagnostics never request a timestamp origin');
  assert.equal(calls, 2); assert.equal(f.link.typedTiming, null);
  assert.equal(f.wire.length, 2);
  assert(f.wire.every(m => !Object.hasOwn(m, 'timingId') && !Object.hasOwn(m, 'timingEndpoint')));
  assert.equal(f.link.timingSnapshot().enabled, false);
});
test('endpoint/slot and successive request identities remain distinct', () => {
  const a = fixture(() => {}, {slot: 3}), b = fixture(() => {}, {slot: 4});
  a.host.midi_stream_service(9); a.host.midi_stream_service(9); b.host.midi_stream_service(9);
  const ar = services(a.link), br = services(b.link);
  pair(ar.slice(0, 2)); pair(ar.slice(2)); pair(br);
  assert.notEqual(ar[0].id, ar[2].id);
  assert.notEqual(ar[0].reportedWaitId, ar[2].reportedWaitId);
  assert.equal(ar[0].reportedWaitId, br[0].reportedWaitId, 'per-endpoint wait counters can coincide');
  assert.notEqual(ar[0].endpointIdentity, br[0].endpointIdentity);
  assert.notEqual(ar[0].slot, br[0].slot);
});
test('echoed, absent, malformed and repeated metadata never authenticate a join', () => {
  for (const value of [undefined, -1, 0, 1.5, 0x80000000, 57]) {
    const f = fixture(() => {}, {mutate(msg) { msg.timingId = value; msg.timingEndpoint = 987654; }});
    f.host.midi_stream_service(0); f.host.midi_stream_service(0);
    const r = services(f.link); pair(r.slice(0, 2)); pair(r.slice(2));
    assert.equal(r[0].endpointIdentity, f.link.endpointIdentity, 'ignore endpoint echo');
    assert.equal(r[0].reportedWaitId, value === 57 ? 57 : null);
    assert.notEqual(r[0].id, r[2].id, 'host pairing survives repeated reported wait ID');
  }
});
test('nested reentrant services retain each invocation identity', () => {
  let f, nested = false;
  f = fixture(() => {
    if (nested) return;
    nested = true;
    const v = RPC.views(memory, 5).i32;
    v[RPC.SLOT.FN] = f.broker.names.indexOf('midi_stream_service');
    v[RPC.SLOT.ARGC] = 1; v[RPC.SLOT.ARGS] = 4;
    Atomics.store(v, RPC.SLOT.STATUS, RPC.STATUS_REQ);
    f.link._onMessage({t: 'rpc', slot: 5, timingId: 1});
  });
  f.host.midi_stream_service(3);
  const r = services(f.link);
  assert.deepEqual(r.map(x => x.kind), ['service-enter', 'service-enter', 'service-return', 'service-return']);
  pair([r[0], r[3]]); pair([r[1], r[2]]);
  assert.notEqual(r[0].id, r[1].id); assert.equal(r[1].slot, 5); assert.equal(r[0].slot, 2);
});
test('bounded overflow leaves an explicitly incomplete pair', () => {
  const f = fixture(() => {}, {capacity: 2});
  f.host.midi_stream_service(1); f.host.midi_stream_service(2);
  const snapshot = f.link.timingSnapshot().host;
  assert.equal(snapshot.records.length, 2); assert.equal(snapshot.dropped, 4);
  pair(snapshot.records);
  const one = fixture(() => {}, {capacity: 1}); one.host.midi_stream_service(1);
  const s = one.link.timingSnapshot().host;
  assert.equal(s.records.length, 1); assert.equal(s.records[0].kind, 'service-return');
  assert.equal(s.dropped, 2); assert(!s.records.some(r => r.kind === 'service-enter'));
});
test('a lost entry cannot turn a terminal marker into a complete service pair', () => {
  const f = fixture(() => {});
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  let reads = 0, ticks = 0;
  Object.defineProperty(globalThis, 'performance', {configurable: true, value: {
    get timeOrigin() {
      // Worker enter/post, host receive, then the actual service entry.
      // Ordinary wait statistics read now(), not the diagnostic origin.
      if (++reads === 4) throw Error('lost entry');
      return 1000;
    },
    now() { return ++ticks; },
  }});
  try { f.host.midi_stream_service(1); }
  finally { Object.defineProperty(globalThis, 'performance', descriptor); }
  const s = f.link.timingSnapshot().host, r = services(f.link);
  assert.equal(s.errors, 1); assert.equal(r.length, 1);
  assert.equal(r[0].kind, 'service-return'); assert.equal(r[0].id, 0, 'no fabricated entry ID');
});
test('recorder failures and sequence exhaustion do not change MIDI behavior', () => {
  let calls = 0;
  const f = fixture(() => { calls++; });
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  let ticks = 0;
  Object.defineProperty(globalThis, 'performance', {configurable: true, value: {
    now() { return ++ticks; },
    get timeOrigin() { throw Error('authored diagnostic clock failure'); },
  }});
  try { assert.equal(f.host.midi_stream_service(1), undefined); }
  finally { Object.defineProperty(globalThis, 'performance', descriptor); }
  assert.equal(calls, 1); assert.equal(f.link.timingSnapshot().host.errors, 3);
  assert.equal(services(f.link).length, 0);
  const ring = f.link.typedTiming.host, words = new Int32Array(ring.buffer);
  Atomics.store(words, 0, 0x7ffffffe);
  assert.equal(f.host.midi_stream_service(1), undefined);
  const s = ring.snapshot();
  assert.equal(calls, 2); assert.equal(s.sequence, 0x7ffffffe); assert.equal(s.errors, 6);
  assert(s.unavailable > 0); assert(s.dropped > 0);
});
test('clock stores and reads preserve values without refreshing ordinary replies', () => {
  const f = fixture(() => { /* ordinary service does not publish */ });
  f.workerRecorder.scope = 42;
  f.broker.publish({tickMs: 123});
  assert.equal(f.host.get_ticks(), 123);
  f.host.midi_stream_service(123);
  assert.equal(f.host.get_ticks(), 123);
  f.broker.publish({inputPending: 2});
  assert.equal(f.link.timingSnapshot().publications.records.length, 1);
  f.broker.publish({tickMs: 123}); // Equal values are distinct stores, not read identities.
  f.broker.publish({tickMs: 0xffffffff});
  assert.equal(f.host.get_ticks(), -1, 'retain signed i32 result');
  assert.equal(f.remote.advanceGuestTime(16), 15);
  assert.equal(f.host.get_ticks(), 15);
  const s = f.link.timingSnapshot(), p = s.publications.records;
  assert.deepEqual(p.map(r => r.tickMs), [123, 123, -1, 15]);
  assert.deepEqual(p.map(r => r.source), ['publish', 'publish', 'publish', 'explicit-advance']);
  assert(p.slice(0, 3).every(r => r.endpointIdentity === null && r.slot === 0));
  assert.equal(p[3].endpointIdentity, f.link.endpointIdentity);
  assert.equal(p[3].slot, f.link.slot);
  const reads = s.worker.records.filter(r => r.kind === 'clock-read');
  assert.deepEqual(reads.map(r => r.tickMs), [123, 123, -1, 15]);
  for (const r of [...reads, ...p]) {
    assert.equal(r.publicationCorrelation, 'uncorrelated');
    assert(Number.isFinite(r.atMs));
  }
  assert(reads.every(r => r.endpointIdentity === f.link.endpointIdentity && r.slot === f.link.slot));
  assert(reads.every(r => r.sliceSeq === 42), 'existing slice scope survives shared-buffer wiring');
  assert.equal(f.wire.length, 2, 'only existing service and advance messages');
  const count = p.length;
  assert.equal(f.broker.serveClockAdvance(f.link.slot, 99), false);
  assert.equal(f.broker.clockTimingSnapshot().records.length, count, 'idle slot is not a store');
});
test('read budget is lifetime bounded, observable and takes no suppressed timestamps', () => {
  const f = fixture(() => {}, {capacity: 2});
  f.broker.publish({tickMs: 77});
  let clocks = 0, tickLoads = 0;
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  const load = Atomics.load;
  Object.defineProperty(globalThis, 'performance', {configurable: true,
    value: {timeOrigin: 1000, now() { clocks++; return clocks; }}});
  Atomics.load = (view, index) => {
    if (view.buffer === memory.buffer && index === RPC.SLOT.TICK) tickLoads++;
    return load(view, index);
  };
  try { for (let n = 0; n < 100; n++) assert.equal(f.host.get_ticks(), 77); }
  finally { Atomics.load = load; Object.defineProperty(globalThis, 'performance', descriptor); }
  assert.equal(tickLoads, 100, 'exactly the existing load per get_ticks');
  assert.equal(clocks, 2);
  let s = f.link.timingSnapshot().worker;
  assert.deepEqual(s.clockReads, {policy: 'first-capacity-per-endpoint', limit: 2,
    observed: 100, attempted: 2, suppressed: 98, saturated: false});
  assert.equal(s.records.length, 2);
  f.host.other(9); // Existing waits can overwrite both read observations.
  s = f.link.timingSnapshot().worker;
  assert.equal(s.records.filter(r => r.kind === 'clock-read').length, 0);
  assert(s.dropped > 0);
  f.host.get_ticks();
  assert.equal(f.link.timingSnapshot().worker.clockReads.attempted, 2, 'no replenishment');
  for (let i = 0; i < 10; i++) f.broker.publish({tickMs: i});
  const p = f.broker.clockTimingSnapshot();
  assert.equal(p.records.length, 2); assert.equal(p.dropped, 9);
  assert.deepEqual(p.records.map(r => r.tickMs), [8, 9]);
  const words = new Int32Array(f.link.typedTiming.worker.buffer);
  Atomics.store(words, 2, 0x7ffffffe);
  f.host.get_ticks();
  assert.equal(f.link.timingSnapshot().worker.clockReads.saturated, true);
  assert.equal(Atomics.load(words, 2), 0x7ffffffe);
});
test('disabled clock path adds no timing allocation or diagnostic timestamp reads', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  const sab = globalThis.SharedArrayBuffer;
  let reads = 0, origins = 0, ordinaryReads;
  Object.defineProperty(globalThis, 'performance', {configurable: true, value: {
    now() { return ++reads; },
    get timeOrigin() { origins++; throw Error('disabled diagnostic origin'); },
  }});
  globalThis.SharedArrayBuffer = class { constructor() { throw Error('disabled allocation'); } };
  try {
    const f = fixture(() => {}, {enabled: false});
    f.host.other(0); ordinaryReads = reads; reads = 0; f.wire.length = 0;
    f.broker.publish({tickMs: 100}); assert.equal(f.host.get_ticks(), 100);
    assert.equal(f.remote.advanceGuestTime(16), 116);
    assert.equal(f.host.get_ticks(), 116);
    assert.equal(f.broker.clockTimingSnapshot().enabled, false);
    assert.equal(f.wire.length, 1); assert(!Object.hasOwn(f.wire[0], 'timingId'));
  } finally {
    globalThis.SharedArrayBuffer = sab;
    Object.defineProperty(globalThis, 'performance', descriptor);
  }
  assert(ordinaryReads > 0, 'ordinary wait timing remains enabled');
  assert.equal(reads, ordinaryReads, 'clock publication/reads add no diagnostic clock work');
  assert.equal(origins, 0, 'disabled clock diagnostics never request a timestamp origin');
});
test('diagnostic clock failures consume budget without changing stored/read ticks', () => {
  const f = fixture(() => {}, {capacity: 1});
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  Object.defineProperty(globalThis, 'performance', {configurable: true, value: {
    timeOrigin: 0, now() { throw Error('authored clock failure'); },
  }});
  try { f.broker.publish({tickMs: 44}); assert.equal(f.host.get_ticks(), 44); }
  finally { Object.defineProperty(globalThis, 'performance', descriptor); }
  assert.equal(f.host.get_ticks(), 44);
  const s = f.link.timingSnapshot();
  assert.equal(s.publications.errors, 1); assert.equal(s.worker.errors, 1);
  assert.equal(s.worker.clockReads.attempted, 1); assert.equal(s.worker.clockReads.suppressed, 1);
  assert.equal(s.worker.records.length, 0);
});
test('owner retirement fences publication observations and fresh owners get fresh rings', async () => {
  RPC.configureTiming({enabled: true, capacity: 4});
  let owner, next;
  try {
    owner = new GuestThreadHost({memory, sigs, hostImports: {},
      localMainExports: () => ({}), clockIntervalMs: 0, tickMs: () => 90});
    await owner.start();
    const old = owner.broker;
    assert.equal(old.clockTimingSnapshot().records[0].tickMs, 90, 'startup store is covered');
    await owner.stop();
    const retired = old.clockTimingSnapshot();
    assert.equal(retired.retired, true);
    old.publish({tickMs: 91}); // Stale caller cannot add records to a retired owner.
    assert.deepEqual(old.clockTimingSnapshot(), retired);
    await assert.rejects(owner.start(), /stopped/);
    next = new GuestThreadHost({memory, sigs, hostImports: {},
      localMainExports: () => ({}), clockIntervalMs: 0, tickMs: () => 7});
    await next.start();
    assert.equal(next.broker.clockTimingSnapshot().records[0].tickMs, 7);
    assert.equal(next.broker.clockTimingSnapshot().sequence, 1);
    const a = fixture(() => {}), b = fixture(() => {});
    a.host.get_ticks(); b.host.get_ticks();
    assert.notEqual(a.link.endpointIdentity, b.link.endpointIdentity);
    assert.equal(a.link.timingSnapshot().worker.clockReads.attempted, 1);
    assert.equal(b.link.timingSnapshot().worker.clockReads.attempted, 1);
  } finally {
    RPC.configureTiming(null);
    if (owner) await owner.stop();
    if (next) await next.stop();
  }
});
(async () => {
  for (const {name, run} of tests) { await run(); console.log('PASS ' + name); }
  console.log(`PASS ${tests.length} typed service/clock timing groups (authored boundaries only)`);
})().catch(error => { console.error(error); process.exitCode = 1; });
