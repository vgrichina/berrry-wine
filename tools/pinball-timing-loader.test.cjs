'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {create, sha} = require('./pinball-queue-adapter.cjs');
const {candidate, originalConsumerSha256, prepareTiming, loadTiming} = require('./pinball-timing-loader.cjs');

// Accept an in-memory historical recovery for run-local tests. The standalone
// tracked suite reads only checked-in source, never retained run directories.
async function exercise(material, guard = () => {}) {
  const {root, sources, pins, timingBytes} = material;
  const entry = path.join(root, 'test/run.js');
  let acquisitions = 0, releases = 0, reads = 0;
  function fixture() {
    const prepared = prepareTiming({root, sources, pins, timingBytes});
    const roles = {guest: prepared.selectedFiles,
      native: [prepared.helper], authority: [prepared.helper], client: [prepared.helper]};
    const options = {own: {}, historical: {}, roles, guard: () => guard(0),
      reconstruct: () => prepared,
      read() {reads++; throw Error('LIVE_SOURCE_READ_FORBIDDEN');}};
    // The production withAdmission implementation, with a finite fake
    // acquisition. No global emulator slots and no subprocesses are involved.
    const queueOptions = {memoryMiB: 512, runtimeSeconds: 2, queueSeconds: 1,
      diskGuard: () => guard(0), acquire() {
        acquisitions++;
        return {slots: [], fds: [], release() {releases++;}};
      }};
    return {prepared, roles, options, queueOptions};
  }
  assert.equal(sha(timingBytes), candidate.sha256);
  assert.equal(candidate.historicalObservedSha256, null);
  for (const bad of [undefined, Buffer.from('drift')])
    assert.throws(() => prepareTiming({...material, timingBytes: bad}), /TIMING_CANDIDATE_DRIFT/);
  const missing = new Map(sources); missing.delete(entry);
  assert.throws(() => prepareTiming({...material, sources: missing}), /CONSUMER_DRIFT/);
  const changed = new Map(sources); changed.set(entry, Buffer.from('drift'));
  assert.throws(() => prepareTiming({...material, sources: changed}), /CONSUMER_DRIFT/);
  const inactive = Buffer.from('module.exports = {};');
  assert.throws(() => prepareTiming({...material, sources: new Map([[entry, inactive]]),
    pins: {[entry]: sha(inactive)}}), /TIMING_CONSUMER_EDGE_MISSING/);
  const duplicate = Buffer.concat([sources.get(entry), Buffer.from("\nconst {serviceMainTimingWait} = require('./main-timing-waits');\n")]);
  assert.throws(() => prepareTiming({...material, sources: new Map([[entry, duplicate]]),
    pins: {[entry]: sha(duplicate)}}), /TIMING_CONSUMER_EDGE_MISSING/);
  const helper = path.join(root, candidate.file);
  const existing = new Map(sources); existing.set(helper, Buffer.from('drift'));
  assert.throws(() => prepareTiming({...material, sources: existing}), /TIMING_EXISTING_DRIFT/);
  assert.throws(() => prepareTiming({...material, pins: {...pins, [helper]: 'bad'}}), /TIMING_PIN_CONFLICT/);
  const collision = new Map(sources); collision.set(path.join(root, 'test/.pinball-timing-consumer.cjs'), Buffer.from('x'));
  assert.throws(() => prepareTiming({...material, sources: collision}), /TIMING_CONSUMER_COLLISION/);

  const f = fixture(), adapter = create(f.options);
  assert.equal(f.prepared.selection.entrySha256, pins[entry]);
  assert.equal(f.prepared.selection.originalDeclarationAuthenticated, pins[entry] === originalConsumerSha256);
  assert.equal(f.prepared.selection.historicalHelperIdentity, 'unknown');
  assert.equal(f.prepared.selection.fullRunnerImported, false);
  // Poison the caller-owned buffers at acquisition. Preparation must already
  // have retained private authenticated bytes across the production queue.
  const acquire = f.queueOptions.acquire;
  f.queueOptions.acquire = () => {
    for (const b of f.prepared.sources.values()) b.fill(0);
    return acquire();
  };
  const previous = require.cache[f.prepared.helper];
  require.cache[f.prepared.helper] = {exports: {serviceMainTimingWait() {throw Error('CACHE_FALLBACK');}}};
  let saved, loaded;
  try {
    assert.equal(await adapter.run({queueOptions: f.queueOptions, async consume(context) {
      saved = context;
      const copy = context.bytes('guest');
      assert.equal(sha(copy.get(f.prepared.helper)), candidate.sha256);
      copy.get(f.prepared.helper).fill(0);
      loaded = loadTiming(context, f.prepared).serviceMainTimingWait;
      // Real imported helper executes against a stopped-owner fixture. No
      // emulator, guest input or clock timing measurement is implied.
      async function wait(reason, deadline, step, serviceClock = false) {
        let clears = 0, ownerReads = 0;
        const owner = {
          async read(names) {
            ownerReads++; assert.deepEqual(names,
              ['get_yield_reason', 'get_vblank_deadline_ms', 'get_spin_deadline_ms']);
            return {get_yield_reason: reason, get_vblank_deadline_ms: deadline,
              get_spin_deadline_ms: deadline};
          },
          async call(name) {assert.equal(name, 'clear_yield'); clears++;},
        };
        const tickState = {pausedMs: 7, lastTick: 100};
        const vblank = {waits: 0, guestMsAdded: 0};
        const spin = {clockWaits: 0, peekWaits: 0, guestMsAdded: 0};
        const traces = [];
        const handled = await loaded(owner, {batchClock: {
          getTickMsPerBatch: () => step, batchTicks: () => 100},
        tickState, vblank, spin, serviceClock, trace: s => traces.push(s)});
        assert.equal(ownerReads, 1);
        return {handled, clears, tickState, vblank, spin, traces};
      }
      const vblank = await wait(13, 110, 10);
      assert.equal(vblank.handled, true); assert.equal(vblank.clears, 1);
      assert.equal(vblank.tickState.pausedMs, 18);
      assert.deepEqual(vblank.vblank, {waits: 1, guestMsAdded: 11});
      assert.match(vblank.traces[0], /vblank_wait.*charged=11ms/);
      const frozen = await wait(14, 110, 0);
      assert.equal(frozen.spin.clockWaits, 1); assert.equal(frozen.spin.guestMsAdded, 11);
      const ticking = await wait(14, 110, 10);
      assert.equal(ticking.clears, 1); assert.equal(ticking.tickState.pausedMs, 7);
      const peek = await wait(15, 0, 10, true);
      assert.equal(peek.handled, true); assert.equal(peek.spin.peekWaits, 1);
      assert.equal(peek.tickState.pausedMs, 7); assert.equal(peek.clears, 1);
      for (const [reason, clock] of [[0, false], [8, false], [13, true], [14, true]]) {
        const idle = await wait(reason, 110, 10, clock);
        assert.equal(idle.handled, false); assert.equal(idle.clears, 0);
        assert.equal(idle.tickState.pausedMs, 7); assert.equal(idle.traces.length, 0);
        assert.deepEqual(idle.vblank, {waits: 0, guestMsAdded: 0});
        assert.deepEqual(idle.spin, {clockWaits: 0, peekWaits: 0, guestMsAdded: 0});
      }
      const expired = await wait(13, 90, 10);
      assert.equal(expired.handled, true); assert.equal(expired.clears, 1);
      assert.equal(expired.vblank.guestMsAdded, 0);
      return 'selected-consumer-imported';
    }}), 'selected-consumer-imported');
  } finally {
    if (previous) require.cache[f.prepared.helper] = previous;
    else delete require.cache[f.prepared.helper];
  }
  assert.equal(adapter.state(), 'closed');
  assert.throws(() => loadTiming(saved, f.prepared), /SESSION_CLOSED/);
  assert.throws(() => saved.bytes('guest'), /SESSION_CLOSED/);
  for (const defect of ['missing', 'drifted', 'unselected']) {
    const f = fixture();
    if (defect === 'missing') f.prepared.sources.delete(f.prepared.helper);
    if (defect === 'drifted') f.prepared.sources.get(f.prepared.helper).fill(0);
    if (defect === 'unselected') f.roles.guest = [f.prepared.consumer];
    const tested = create(f.options), before = acquisitions;
    await assert.rejects(tested.run({queueOptions: f.queueOptions,
      consume: context => loadTiming(context, f.prepared)}),
    defect === 'unselected' ? /UNPREPARED_IMPORT/ : /RECOVERY_DRIFT/);
    assert.equal(acquisitions - before, defect === 'unselected' ? 1 : 0);
    assert.equal(tested.state(), 'failed');
  }
  assert.equal(acquisitions, releases);
  assert.equal(reads, 0);
  return {status: 'pass', acquisitions, releases, liveReads: reads,
    consumerSha256: pins[entry],
    originalDeclarationAuthenticated: f.prepared.selection.originalDeclarationAuthenticated,
    historicalHelperIdentity: 'unknown', originalRouteQualified: false,
    realSelectedDeclaration: true, helperBehavior: true, retainedAcrossAdmission: true,
    children: 0, globalSlots: 0, fullRunnerImported: false};
}

if (require.main === module) {
  const root = path.resolve(__dirname, '..'), entry = path.join(root, 'test/run.js');
  const bytes = fs.readFileSync(entry);
  exercise({root, sources: new Map([[entry, bytes]]), pins: {[entry]: sha(bytes)},
    timingBytes: fs.readFileSync(path.join(root, candidate.file))})
    .then(result => console.log(JSON.stringify(result)))
    .catch(error => {console.error(error); process.exitCode = 1;});
}
module.exports = {exercise};
