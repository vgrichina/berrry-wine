'use strict';
// Real ordinary constructors and physical Node Workers. The child implements
// just the bootstrap protocol; this is a lifetime test, not a game oracle.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {isMainThread, parentPort} = require('node:worker_threads');
if (!isMainThread) {
  parentPort.on('message', m => {
    if (m.t === 'init') parentPort.postMessage({t: 'ready', exports: 0, imports: 0});
    if (m.t === 'initGuestThread') parentPort.postMessage({t: 'threadReady', seq: m.seq});
    if (m.t === 'retireScopedLoaders') parentPort.postMessage({t: 'retired', seq: m.seq,
      retired: true, dllCallbacksRetired: true, endpointIdentity: m.endpointIdentity});
  });
} else {
  const {GuestThreadHost, WorkerLink} = require('../lib/guest-thread-host');
  const RPC = require('../lib/guest-rpc');
  const tests = [];
  const test = (name, fn) => tests.push({name, fn});
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-birth-join-'));
  const failure = path.join(temp, 'failure.js');
  fs.writeFileSync(failure, "throw Error('intentional ordinary Worker birth failure');\n");
  function host(workerUrl = __filename) {
    const pages = Math.ceil((RPC.RPC_BASE + RPC.RPC_STRIDE * RPC.RPC_MAX_SLOTS) / 65536);
    return new GuestThreadHost({memory: new WebAssembly.Memory({initial: pages, maximum: pages, shared: true}),
      sigs: {}, clockIntervalMs: 0, workerUrl, log() {}});
  }
  test('ordinary Host failed physical birth retains exit and separately awaited join', async () => {
    const h = host(failure);
    try {
      let failed;
      try { await h.spawnThread({tid: 7}); } catch (error) { failed = error; }
      assert.match(failed?.message || '', /intentional ordinary Worker birth failure/);
      const link = failed.workerLink;
      assert(link instanceof WorkerLink);
      const life = link.workerLifecycle();
      assert.equal(life.created, true);
      assert.equal(life.exitCode, 1);
      assert.match(life.error, /intentional ordinary Worker birth failure/);
      assert(life.events.includes('error'));
      assert.equal(life.joined, true);
      assert.deepEqual(life.events.slice(-2), ['exit', 'awaited-join']);
      assert.equal(link._retirementComplete, true);
    } finally { await h.stop(); }
  });
  test('ordinary Host missing Worker module is also an actual exited generation', async () => {
    const h = host(path.join(temp, 'absent.js'));
    try {
      let failed;
      try { await h.spawnThread({tid: 8}); } catch (error) { failed = error; }
      assert(failed?.workerLink);
      const life = failed.workerLink.workerLifecycle();
      assert.equal(life.created, true);
      assert.equal(life.exitCode, 1);
      assert.equal(life.joined, true);
    } finally { await h.stop(); }
  });
  test('synchronous constructor failure invents neither Worker exit nor join', async () => {
    const h = host('invalid-unprefixed-worker-path.js');
    try {
      let failed;
      try { await h.spawnThread({tid: 11}); } catch (error) { failed = error; }
      assert(failed?.workerLink);
      const life = failed.workerLink.workerLifecycle();
      assert.equal(life.created, false);
      assert.equal(life.exitCode, null);
      assert.equal(life.joined, false);
      assert.deepEqual(life.events, ['birth', 'birth-failed']);
    } finally { await h.stop(); }
  });
  test('failed init structured clone joins its already created physical owner', async () => {
    const h = host();
    h.sigs = {uncloneable() {}};
    try {
      let failed;
      try { await h.spawnThread({tid: 12}); } catch (error) { failed = error; }
      assert(failed?.workerLink);
      const life = failed.workerLink.workerLifecycle();
      assert.equal(life.created, true);
      assert(Number.isInteger(life.exitCode));
      assert.equal(life.joined, true);
      assert.deepEqual(life.events.slice(-2), ['exit', 'awaited-join']);
    } finally { await h.stop(); }
  });
  test('overlapping ordinary WorkerLink start creates exactly one physical owner', async () => {
    const h = host(), link = h._newLink(1);
    // Keep ownership in the actual Host even if the assertion fails on old code.
    h._startingLinks.add(link);
    const physical = new Set();
    const readiness = new Set();
    try {
      const a = link.start(); physical.add(link.worker);
      a.catch(() => {}); readiness.add(link._readyPromise);
      const b = link.start(); physical.add(link.worker);
      b.catch(() => {}); readiness.add(link._readyPromise);
      assert.equal(a, b, 'one bootstrap promise before any callback can reenter');
      assert.equal(physical.size, 1, 'a repeated start cannot replace a live Worker');
      await Promise.all([a, b]);
    } finally {
      for (const ready of readiness) ready?.reject(Error('test owner cleanup'));
      await h.stop();
      await Promise.all([...physical].map(w => w.terminate()));
    }
  });
  test('observation reentry sees the cached birth before a physical owner exists', async () => {
    const h = host(), link = h._newLink(1);
    h._startingLinks.add(link);
    let nested, births = 0;
    link.writerObservation = {begin() { births++; nested = link.start(); return 1; },
      invalidateVersions() {}, end() {}, invalidate() {}};
    try {
      const started = link.start();
      assert.equal(nested, started);
      await started;
      assert.equal(births, 1);
      assert.deepEqual(link.workerLifecycle().events, ['birth', 'created']);
    } finally { await h.stop(); }
    assert.equal(link.workerLifecycle().joined, true);
  });
  test('broker retirement during birth joins the owner and ignores late ready', async () => {
    const h = host(), link = h._newLink(1);
    h._startingLinks.add(link);
    let stopping, posts = 0, ended = 0;
    link.writerObservation = {begin() { return 1; }, invalidateVersions() {},
      end() { ended++; }, invalidate() {}};
    link.broker = {watchWriter(worker) {
      const post = worker.postMessage.bind(worker);
      worker.postMessage = message => { posts++; return post(message); };
      stopping = link.stop();
    }};
    try {
      await assert.rejects(link.start(), /stopped during registration/);
      await stopping;
      link._onMessage({t: 'ready', exports: 0, imports: 0});
      assert.equal(posts, 0, 'retired birth never posts init');
      assert.equal(ended, 0, 'late readiness cannot certify a retired observation');
      assert.equal(link._readyPromise, null);
      assert.equal(link._retirementComplete, true);
      assert.equal(link.workerLifecycle().joined, true);
      await assert.rejects(link.callExport('get_test'), /retired|stopped/);
      assert.equal(posts, 0, 'late command never reaches the retired owner');
    } finally { await h.stop(); }
  });
  test('retiring generation remains in the ordinary Host observation inventory', async () => {
    const h = host();
    try {
      const link = await h.spawnThread({tid: 9});
      let release;
      const held = new Promise(resolve => { release = resolve; });
      link._renderLegacyChain = held;
      const stopping = h.stop();
      try {
        const state = h.writerObservationState();
        assert(state.links.some(row => row.endpoint === link.endpointIdentity), 'retiring owner must not disappear');
        assert(state.retiring.includes(link.endpointIdentity));
        assert.equal(link.workerLifecycle().joined, false);
      } finally { release(); await stopping; }
      assert.equal(link.workerLifecycle().joined, true);
      assert.equal(h.writerObservationState().links.length, 0);
    } finally { await h.stop(); }
  });
  test('live Host cannot attach observation while a removed generation still retires', async () => {
    const h = host();
    let release, retiring;
    try {
      const link = await h.spawnThread({tid: 10});
      const held = new Promise(resolve => { release = resolve; });
      link._renderLegacyChain = held;
      retiring = h.dropThread(link);
      h.threadLinks.delete(link.slot);
      assert.throws(() => h.setWriterObservation({}), /idle live GuestThreadHost/);
      assert(h.writerObservationState().links.some(row => row.endpoint === link.endpointIdentity));
    } finally { release?.(); await retiring; await h.stop(); }
  });
  test('changed memory generation is rejected before the ordinary init post', async () => {
    const h = host(), link = h._newLink(1);
    h._startingLinks.add(link);
    const sent = [];
    link.broker = {watchWriter(worker) {
      const post = worker.postMessage.bind(worker);
      worker.postMessage = m => { sent.push(m.t); return post(m); };
      link.memory = new WebAssembly.Memory({initial: 1, maximum: 1, shared: true});
    }};
    try {
      await assert.rejects(link.start(), /memory\/module changed during birth/);
      assert.deepEqual(sent, [], 'no newly substituted alias may enter init');
      assert.equal(h.writerObservationState().links[0].birthIdentityChanged, true);
    } finally { await h.stop(); }
    assert.equal(link.workerLifecycle().joined, true);
  });
  test('a substituted live generation cannot attach observation or dispatch work', async () => {
    const h = host();
    const link = h._newLink(1);
    h.threadLinks.set(1, link);
    const original = link.memory;
    try {
      await link.start();
      link.memory = new WebAssembly.Memory({initial: 1, maximum: 1, shared: true});
      assert.equal(h.writerObservationState().links[0].birthIdentityChanged, true);
      assert.throws(() => h.setWriterObservation({}), /idle live GuestThreadHost/);
      await assert.rejects(link.callExport('get_test'), /binding changed after birth/);
      await assert.rejects(h.attachWriterObservationAtBoundary({}, {threads: {threads: new Map()},
        timeoutMs: 20, validateOwner() {}}), /retired\/replaced/);
    } finally {
      // Restore only the test's substituted main-thread reference for cleanup;
      // no failed worker, command or birth is re-executed.
      link.memory = original;
      await h.stop();
    }
  });
  test('failed physical join keeps the ordinary Host owner pinned and observable', async () => {
    const h = host();
    let worker, terminate;
    try {
      const link = await h.spawnThread({tid: 13});
      worker = link.worker;
      terminate = worker.terminate.bind(worker);
      worker.terminate = () => Promise.reject(Error('intentional join transport failure'));
      await assert.rejects(h.stop(), /intentional join transport failure/);
      assert.equal(link.workerLifecycle().exitCode, null);
      assert.equal(link.workerLifecycle().joined, false);
      assert.notEqual(link._retirementComplete, true);
      assert(h.writerObservationState().links.some(row => row.endpoint === link.endpointIdentity));
      assert(h._retirementLinks.has(link));
    } finally {
      // Join the test's live owner during process-stop cleanup. Do not retry
      // its birth or execute another guest command after failed retirement.
      if (worker) worker.terminate = terminate;
      await h.forceRetire();
      await h.stop();
    }
  });
  (async () => {
    const deadline = setTimeout(() => { console.error('FAIL finite test deadline'); process.exit(1); }, 10000);
    let failed = 0;
    try {
      for (const {name, fn} of tests) {
        try { await fn(); console.log('PASS ' + name); }
        catch (error) { failed++; console.error('FAIL ' + name, error); }
      }
    } finally { clearTimeout(deadline); fs.rmSync(temp, {recursive: true, force: true}); }
    process.exitCode = failed ? 1 : 0;
  })();
}
