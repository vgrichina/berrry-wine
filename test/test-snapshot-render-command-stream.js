'use strict';
// test-snapshot-render-command-stream.js -- a guest Worker's render-Worker
// command stream and its synchronous Flip observation are saveable (browser
// stage D, driven with in-process fakes).
//
//   tl;dr
//   Encoder (lib/d3d-command-stream.js), both shapes a guest Worker builds:
//     A  shared render Worker: explicitFence + strictReady + a workerFactory
//        port (replies arrive through port.onmessage);
//     B  a plain Encoder with a Worker of its own.
//   snapshotSettle() waits for a late readiness, submits queued records,
//   waits for every batch to replay (no guest fence counted, no legacy-fence
//   posted), and a failed Worker throws a snapshot invariant.
//   snapshotState/snapshotWorker -> a fresh Encoder's snapshotAdopt holds the
//   same producer position, control words and Worker globals.
//   SynchronousFlipProducer.snapshotState() / fromSnapshot() round-trip the
//   journal, retained sources, counters and page leases.
const assert = require('node:assert/strict');
const { Encoder, CTRL } = require('../lib/d3d-command-stream');
const { SynchronousFlipProducer, SurfaceVersionJournal } = require('../lib/render-worker');

// A render Worker port: answers like lib/d3d-render-worker.js, asynchronously.
function fakePort({ readyAfterMs = 0, fail = false, replayMs = 5 } = {}) {
  const port = { onmessage: null, onerror: null, posted: [], state: null, control: null };
  const later = (ms, fn) => setTimeout(fn, ms);
  port.postMessage = m => {
    port.posted.push(m.t);
    if (m.t === 'init') {
      port.control = new Int32Array(m.control);
      port.state = { globals: { __wrg_heap: 4096, __wrg_seen: 0 }, verticesGuest: 0x5000, initializedImage: 0x400000 };
      later(readyAfterMs, () => {
        Atomics.store(port.control, fail ? CTRL.ERROR : CTRL.READY, 1);
        Atomics.notify(port.control, CTRL.READY);
      });
    } else if (m.t === 'batch') {
      later(replayMs, () => {
        port.state.globals.__wrg_seen += m.commands;
        Atomics.add(port.control, CTRL.BATCHES, 1);
        Atomics.store(port.control, CTRL.COMPLETED, m.seq);
        Atomics.notify(port.control, CTRL.COMPLETED);
      });
    } else if (m.t === 'snapshotSave' || m.t === 'snapshotAdopt') {
      later(1, () => {
        let snap = null;
        if (m.t === 'snapshotSave') snap = JSON.parse(JSON.stringify(port.state));
        else port.state = JSON.parse(JSON.stringify(m.snap));
        port.onmessage({ data: { t: 'snapshot-reply', id: m.id, snap } });
      });
    } else if (m.t !== 'legacy-close') throw new Error('fake port: unexpected ' + m.t);
  };
  port.terminate = () => {};
  return port;
}
const memory = { buffer: new SharedArrayBuffer(65536) };
const newEncoder = (shape, port) => new Encoder({ memory, module: null, sigs: {},
  explicitFence: shape === 'A', strictReady: shape === 'A', workerFactory: () => port,
  getImageBase: () => 0x400000 });
const queue = (e, commands) => { const item = e.buffers[e.current]; item.used = 64 * commands; item.commands = commands; };

async function shape(name) {
  const portA = fakePort({ readyAfterMs: 30 });
  const a = newEncoder(name, portA);
  queue(a, 3);
  assert.equal(a.snapshotIdle(), false);
  await a.snapshotSettle();
  assert.equal(a.snapshotIdle(), true, `${name}: settled`);
  assert.equal(Atomics.load(a.control, CTRL.COMPLETED), a.lastSubmitted);
  assert.equal(a.stats.fences, 0, `${name}: the settle counts no guest fence`);
  assert.ok(!portA.posted.includes('legacy-fence'), `${name}: no explicit fence posted`);
  assert.equal(portA.state.globals.__wrg_seen, 3, `${name}: the queued records replayed`);
  // A second batch in flight at the next save point is waited for.
  queue(a, 2); a._submit('Idle');
  await a.snapshotSettle();
  assert.equal(portA.state.globals.__wrg_seen, 5);
  const producer = a.snapshotState(), worker = await a.snapshotWorker();
  assert.deepEqual(worker, portA.state);

  const portB = fakePort();
  const b = newEncoder(name, portB);
  await b.snapshotAdopt(JSON.parse(JSON.stringify(producer)), worker);
  assert.deepEqual(portB.state, worker, `${name}: the fresh Worker holds the saved globals`);
  assert.deepEqual(b.snapshotState(), producer, `${name}: same producer position, control words and counters`);
  assert.equal(b.snapshotIdle(), true);
  // It goes on: a new batch takes the next sequence number.
  queue(b, 1);
  await b.snapshotSettle();
  assert.equal(b.lastSubmitted, producer.lastSubmitted + 1);

  // A failed Worker is a fault, never a save point.
  const c = newEncoder(name, fakePort({ readyAfterMs: 5, fail: true }));
  await assert.rejects(c.snapshotSettle(), /snapshot invariant: the render Worker failed/);
}

function flipProducer() {
  const journal = new SurfaceVersionJournal(new SharedArrayBuffer(2 * 65536), new SharedArrayBuffer(4 * (16 + 2 * 1024 * 1024)));
  const opts = { memory: { buffer: new SharedArrayBuffer(65536) }, getExports: () => ({}), getHandoff: () => null };
  const p = new SynchronousFlipProducer({ ...opts, journal, owner: { scope: 'page-1', endpointId: 7 }, generation: 3, maxRecords: 2 });
  journal.finish(0, { sourceVersion: 1, front: 0x1234 });
  new Uint8Array(journal.retainedBuffer, 16, 4).set([9, 8, 7, 6]);
  journal.leases.push([0x2000, 64]);
  p.count = 1; p.lastSerial = 11;
  const s = p.snapshotState();
  assert.deepEqual(JSON.parse(JSON.stringify({ ...s, journal: null, retained: null })),
    { generation: 3, count: 1, active: true, maxRecords: 2, lastSerial: 11, owner: { scope: 'page-1', endpointId: 7 },
      leases: [[0x2000, 64]], journal: null, retained: null });
  // Into fresh buffers of the saved size.
  const q = SynchronousFlipProducer.fromSnapshot(s, opts);
  assert.deepEqual([q.generation, q.count, q.active, q.maxRecords, q.lastSerial], [3, 1, true, 2, 11]);
  assert.deepEqual(q.owner, p.owner);
  assert.deepEqual(q.journal.records(), p.journal.records());
  assert.deepEqual(Array.from(new Uint8Array(q.journal.retainedBuffer, 16, 4)), [9, 8, 7, 6]);
  assert.deepEqual(q.journal.leases, [[0x2000, 64]]);
  assert.deepEqual(q.snapshotState(), s, 'save(load(S)) == S');
  // Into given buffers (the page's shared storage), which must fit.
  const jb = new SharedArrayBuffer(2 * 65536);
  const r = SynchronousFlipProducer.fromSnapshot(s, { ...opts, journalBuffer: jb });
  assert.equal(r.journal.buffer, jb);
  assert.throws(() => SynchronousFlipProducer.fromSnapshot(s, { ...opts, journalBuffer: new SharedArrayBuffer(65536) }), /journal buffer is 65536 bytes, saved 131072/);
  // A rotation is paired inside one Flip: pending at a save point is a bug.
  p.pending = { front: 1 };
  assert.throws(() => p.snapshotState(), /snapshot invariant: a synchronous Flip rotation is pending/);
}

(async () => {
  await shape('A');
  await shape('B');
  flipProducer();
  console.log('test-snapshot-render-command-stream: ok');
})().catch(error => { console.error(error); process.exit(1); });
