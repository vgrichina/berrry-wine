'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {create, sha} = require('./pinball-queue-adapter.cjs');
const {candidate, originalConsumerSha256, prepareTiming, loadTiming, runTimingChild, childProgram, supervisorProgram} = require('./pinball-timing-loader.cjs');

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

async function exerciseChildren(material, directory, guard = () => {}) {
  const observations = [];
  function absent(pid) {
    assert(Number.isSafeInteger(pid) && pid > 1);
    assert.equal(fs.existsSync('/proc/' + pid), false);
    assert.throws(() => process.kill(pid, 0), e => e.code === 'ESRCH');
    return {pid, procAbsent: true, killZero: 'ESRCH'};
  }
  async function check(name, options = {}, expected) {
    const prepared = prepareTiming(material);
    const roles = Object.fromEntries(['guest', 'native', 'authority', 'client'].map(role => [role, prepared.selectedFiles]));
    let released = 0;
    const adapter = create({own: {}, historical: {}, roles, reconstruct: () => prepared,
      guard: () => guard(0), read() {throw Error('LIVE_SOURCE_READ_FORBIDDEN');}});
    let result, failure;
    try {
      result = await adapter.run({queueOptions: {memoryMiB: 512, runtimeSeconds: 2, queueSeconds: 1,
        diskGuard: () => guard(0), acquire() {
          for (const bytes of prepared.sources.values()) bytes.fill(0);
          return {slots: [], fds: [], release() {released++;}};
        }},
      consume: context => runTimingChild(context, prepared, {run: path.join(directory, name), guard, ...options})});
    } catch (e) {failure = e;}
    if (expected) {assert(failure); assert.match(failure.message, expected);}
    else {assert.ifError(failure); assert.equal(result.consumed.entrySha256, prepared.pins[prepared.entry]);}
    assert.equal(released, 1);
    const observation = failure?.observation || result.observation;
    assert.equal(observation.closed, true); assert.equal(observation.stdoutEOF, true); assert.equal(observation.stderrEOF, true);
    if (observation.receipt) assert.equal(observation.targetClose.pid, observation.receipt.pid);
    const pids = new Set([observation.supervisorPid, ...(observation.receipt?.tracked || [])]);
    const absence = [...pids].map(absent);
    observations.push({name, observation, absence, error: failure?.message ?? null,
      consumed: result?.consumed ?? null});
    return result;
  }
  const waits = [
    [13,110,10,false], [14,110,0,false], [14,110,10,false], [15,0,10,true],
    [0,110,10,false], [8,110,10,false], [13,110,10,true], [14,110,10,true], [13,90,10,false],
  ].map(([reason,deadline,step,serviceClock]) => ({reason,deadline,step,serviceClock}));
  const result = await check('selected', {waits});
  assert.equal(result.consumed.pid, result.observation.receipt.pid);
  assert.equal(result.consumed.historicalHelperObservedSha256, null);
  assert.equal(result.consumed.selection.originalDeclarationAuthenticated,
    material.pins[path.join(material.root, 'test/run.js')] === originalConsumerSha256);
  const r = result.consumed.results;
  assert.deepEqual(r.map(x => x.handled), [true,true,true,true,false,false,false,false,true]);
  assert.deepEqual(r.map(x => x.clears), [1,1,1,1,0,0,0,0,1]);
  assert.deepEqual(r.map(x => x.reads), Array(9).fill(1));
  assert.equal(r[0].tickState.pausedMs, 18); assert.equal(r[0].vblank.guestMsAdded, 11);
  assert.equal(r[1].spin.guestMsAdded, 11); assert.equal(r[2].spin.guestMsAdded, 0);
  assert.equal(r[3].spin.peekWaits, 1); assert.equal(r[8].vblank.guestMsAdded, 0);
  for (const defect of ['missing', 'corrupt']) {
    await check(defect, {setup(child) {
      const end = child.stdin.end.bind(child.stdin);
      child.stdin.end = body => end(defect === 'missing' ? Buffer.alloc(0) : Buffer.from('corrupt'));
    }}, /CHILD_FAILED .*TRANSFER_DIGEST/s);
  }
  // Cancellation after a real supervisor launch, while the target is waiting
  // for stdin EOF. Use finite delayed cancellation so native handlers exist.
  const controller = new AbortController();
  await check('cancelled', {signal: controller.signal, setup(child) {
    child.stdin.end = () => {};
    child.stderr.once('data', () => controller.abort());
  }}, /CHILD_CANCELLED/);
  const cancelled = observations.at(-1).observation.receipt;
  assert(cancelled && cancelled.tracked.length > 0);
  assert.equal(cancelled.terminationCause.source, 'incoming-signal');
  await check('setup-failed', {setup() {throw Error('AUTHORED_SETUP_FAILURE');}}, /AUTHORED_SETUP_FAILURE/);
  // A pre-aborted scope allocates no child and no receipt directory.
  const stopped = new AbortController(); stopped.abort();
  const prepared = prepareTiming(material);
  await assert.rejects(runTimingChild({bytes() {throw Error('should not access bytes');}}, prepared,
    {run: path.join(directory, 'pre-aborted'), guard, signal: stopped.signal}), /CHILD_CANCELLED_BEFORE_SETUP/);
  assert.equal(fs.existsSync(path.join(directory, 'pre-aborted')), false);

  // Authenticate inside the child even when transport framing has a valid
  // outer digest. These are fresh authored corruptions, never historical runs.
  const cp = require('node:child_process');
  for (const defect of ['missing-helper', 'corrupt-helper', 'corrupt-selected', 'corrupt-runner']) {
    const p = prepareTiming(material);
    const records = p.selectedFiles.map(file => ({file, sha256: p.pins[file], base64: p.sources.get(file).toString('base64')}));
    if (defect === 'missing-helper') records.splice(records.findIndex(r => r.file === p.helper), 1);
    else {
      const file = defect === 'corrupt-helper' ? p.helper : defect === 'corrupt-selected' ? p.consumer : p.entry;
      const r = records.find(r => r.file === file), bad = Buffer.from('module.exports = {};');
      r.base64 = bad.toString('base64');
      // Helper and selected pins are recomputed by the child. Runner bytes
      // retain their admitted pin, so the record hash itself must reject them.
      if (defect !== 'corrupt-runner') r.sha256 = sha(bad);
    }
    const body = Buffer.from(JSON.stringify({root: material.root, records}));
    guard(32768);
    const now = Date.now() / 1000, run = path.join(directory, defect);
    const child = cp.spawn(process.execPath, ['-e', supervisorProgram, path.join(__dirname, 'native-supervise.cjs'), run,
      String(now + 3), String(now + 5), childProgram(sha(body), [])],
      {stdio: ['pipe', 'pipe', 'pipe'], env: {...process.env, NODE_OPTIONS: '', NODE_PATH: ''}});
    let stdoutEOF = false, stderrEOF = false, stderr = '';
    const closed = new Promise((resolve, reject) => {
      child.once('error', reject); child.stdout.resume();
      child.stdout.on('end', () => {stdoutEOF = true;});
      child.stderr.on('end', () => {stderrEOF = true;});
      child.stderr.on('data', b => {stderr += b;});
      child.stdin.on('error', e => {if (e.code !== 'EPIPE') reject(e);});
      child.once('close', code => resolve(code));
    });
    child.stdin.end(body);
    assert.equal(await closed, 1);
    assert.match(stderr, { 'missing-helper': /TRANSFER_RECORDS/, 'corrupt-helper': /TIMING_CANDIDATE_DRIFT/,
      'corrupt-selected': /TRANSFER_SELECTION_DRIFT/, 'corrupt-runner': /TRANSFER_SOURCE_DRIFT/ }[defect]);
    const {command, wrapped, ...receipt} = JSON.parse(fs.readFileSync(path.join(run, 'receipt.json')));
    assert.equal(receipt.leaked, false); assert(stdoutEOF && stderrEOF);
    const targetClose = JSON.parse(stderr.split('\n').find(line => line.startsWith('TIMING_TARGET_CLOSE ')).slice('TIMING_TARGET_CLOSE '.length));
    assert.equal(targetClose.pid, receipt.pid);
    observations.push({name: defect, closed: true, stdoutEOF, stderrEOF,
      targetClose, receipt, absence: [child.pid, ...receipt.tracked].map(absent)});
  }
  return {status: 'pass', observations, gameBoots: 0, globalSlots: 0,
    fullRunnerImported: false, historicalHelperObservedSha256: null};
}

if (require.main === module) {
  const root = path.resolve(__dirname, '..'), entry = path.join(root, 'test/run.js');
  const bytes = fs.readFileSync(entry);
  const material = {root, sources: new Map([[entry, bytes]]), pins: {[entry]: sha(bytes)},
    timingBytes: fs.readFileSync(path.join(root, candidate.file))};
  const os = require('node:os');
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pinball-timing-child-'));
  exercise(material).then(async parent => ({parent, child: await exerciseChildren(material, directory)}))
    .then(result => console.log(JSON.stringify(result)))
    .catch(error => {console.error(error); process.exitCode = 1;})
    .finally(() => fs.rmSync(directory, {recursive: true, force: true}));
}
module.exports = {exercise, exerciseChildren};
