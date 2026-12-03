'use strict';
// Entirely authored offline controls. No engine/replay/game/browser process,
// benchmark, box, download or external connection is launched by this test.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const { spawnSync } = require('node:child_process');
const p = require('../tools/uop-six-arm-producer.cjs');
const b = require('../tools/bench-box.js');
const { COMMIT, consume } = require('../tools/uop-six-arm-results.cjs');
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const clone = v => JSON.parse(JSON.stringify(v));
const root = fs.mkdtempSync(path.join('/tmp', 'wine-uop-producer-'));
const expected = { firstMark: 10, lastMark: 60, runCalls: 50, hash: [123, 456],
  counts: { xcalls: 70, icalls: 20, mem: 5, memBytes: 16, insts: 1 } };
const fullReplay = () => ({ ...clone(expected), ok: true, hashMode: 'full', hash: { ok: true, recorded: [123, 456], replayed: [123, 456] },
  marks: 51, flushed: false, settings: [], looseMismatches: {}, pureMs: 999999, windowMs: 888888 });
const term = () => ({ status: 0, signal: null, error: false, timedOut: false, overflow: false });
const engineBytes = e => Buffer.from('AUTHORED ELF IDENTITY ' + e);
const counterBytes = Buffer.from('AUTHORED WAIT4 COUNTER');
const counterSha256 = hash(counterBytes);
function save(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value));
  return { path: file, sha256: hash(fs.readFileSync(file)) };
}
function fixture() {
  const request = { schemaVersion: 1, synthetic: true, requestedCommit: COMMIT, repeats: 3, transformation: null,
    counterSha256, source: { commit: COMMIT,
      facts: save(path.join(root, 'facts.json'), { authored: true, qualification: 'NOT ESTABLISHED' }),
      receipt: save(path.join(root, 'source.json'), { authored: true, qualification: 'NOT ESTABLISHED' }) },
    environment: save(path.join(root, 'environment.json'), { authored: true, box: null }), engines: {}, originals: {} };
  for (const e of ['v8', 'sm']) request.engines[e] = { tier: 'AUTHORED-' + e,
    identity: { format: 'ELF', realpath: '/native/' + e, sha256: hash(engineBytes(e)), version: 'AUTHORED-' + e,
      flags: e === 'v8' ? ['--snapshot_blob=/native/v8.blob', '--experimental-wasm-return-call'] : [],
      environment: e === 'sm' ? { LD_LIBRARY_PATH: '/native/sm' } : {} },
    nativeReceipt: save(path.join(root, e + '-native.json'), { authored: true, qualification: 'NOT ESTABLISHED' }) };
  for (const w of ['H3walk', 'H2', 'SC', 'BG2']) {
    const app = 'game_' + w.toLowerCase(), dir = path.join(root, app);
    const artifact = name => {
      const file = save(path.join(dir, name), 'AUTHORED NO RUNTIME ' + name);
      return { path: name, sha256: file.sha256 };
    };
    const r = { schemaVersion: 1, kind: 'game-measurement', app, commit: COMMIT, sourcePatch: null,
      batch: { requested: 10, actual: 10, slide: 0 }, input: artifact('input.json'),
      snapshot: artifact('game.wasnap'), wasm: artifact('module.wasm'), replay: artifact('window.warp'),
      work: { startBatch: 10, endBatch: 60, replayCalls: 50, guestMilliseconds: 10000, presentedFrames: 2,
        guestClock: 'virtual', presentSource: 'presentation-events' } };
    const e = { schemaVersion: 1, kind: 'game-capture', synthetic: false, route: 'gameplay', verification: 'reviewed',
      snapshotRestored: true, replayVerified: true, hermetic: true, authoredControl: true, runtimeQualified: false, captureCommand: 'AUTHORED NO PROCESS',
      reviewedBy: 'AUTHORED OFFLINE CONTROL ONLY', app, commit: COMMIT, sourcePatchSha256: null, work: r.work,
      logs: [artifact('capture.log')], replayWindow: expected, replaySegments: [] };
    for (const k of ['input', 'snapshot', 'wasm', 'replay']) e[k + 'Sha256'] = r[k].sha256;
    const evidence = save(path.join(dir, 'capture.json'), e);
    r.evidence = { path: 'capture.json', sha256: evidence.sha256 };
    const recipe = save(path.join(dir, 'recipe.json'), r);
    const identity = { snapshotSha256: r.snapshot.sha256, warpSha256: r.replay.sha256,
      recipeSha256: recipe.sha256, originalModuleSha256: r.wasm.sha256 };
    const work = { presentedFrames: 2, frameMd5: ['1'.repeat(32), '2'.repeat(32)],
      apiCounts: { BitBlt: 20 }, guestStartMs: 300, guestEndMs: 10300, fixedWork: { firstBatch: 10, lastBatch: 60 } };
    const replayExpected = { ...clone(expected), marks: 51, hash: { ok: true, recorded: [88, 99], replayed: [88, 99], spans: 2, getters: ['get_eip'] } };
    request.originals[w] = { recipeDirectory: dir, observations: save(path.join(dir, 'original-observations.json'), { identity, work, replayExpected }) };
    request.moduleSha256 = request.testedModuleSha256 = r.wasm.sha256;
  }
  return request;
}
function custody(identity) {
  return { schemaVersion: 1, source: 'independent-proc-task-children-poll', target: 'engine-process',
    counterPid: 40, enginePid: 41, startToken: '123', observations: 3, descendants: [], leaked: false,
    custodyError: null, identityUnchanged: true, identity, counterSha256 };
}
function guest(plan, job) {
  return { ...clone(plan.originals[job.workload].replayExpected), ok: true, hashMode: 'guest', flushed: true,
    settings: clone(job.settings), looseMismatches: {}, pureMs: 999999, procUserMs: 777777 };
}
let caseNumber = 0;
function receipt(plan, index = 1, change = () => {}) {
  const job = clone(plan.jobs[index - 1]);
  const v = { binding: job, replay: guest(plan, job), stderr: 'CPURUN 100000 900000 0\n', termination: term(),
    custody: custody(plan.request.engines[job.engine].identity) };
  change(v);
  const dir = path.join(root, 'receipts', String(++caseNumber));
  const refs = { stdout: save(path.join(dir, 'stdout'), 'UOP-SIX-ARM-BINDING ' + JSON.stringify(v.binding) + '\nWARP-RESULT ' + JSON.stringify(v.replay) + '\n'),
    stderr: save(path.join(dir, 'stderr'), v.stderr), termination: save(path.join(dir, 'termination.json'), v.termination),
    custody: save(path.join(dir, 'custody.json'), v.custody) };
  v.custody.receiptBinding = { jobSha256: hash(JSON.stringify(job)), stdoutSha256: refs.stdout.sha256,
    stderrSha256: refs.stderr.sha256, terminationSha256: refs.termination.sha256 };
  refs.custody = save(path.join(dir, 'custody.json'), v.custody);
  return refs;
}
async function nativeCommandControl(plan, index) {
  const job = plan.jobs[index - 1], identity = plan.request.engines[job.engine].identity;
  const command = p.transportCommand(job, identity, counterSha256);
  assert(command.startsWith("node -e '") && command.endsWith("'"));
  const code = command.slice(9, -1).replaceAll("'\\''", "'");
  const writes = new Map(), spawns = [];
  const child = new EventEmitter(); child.pid = 40; child.stdout = new EventEmitter(); child.stderr = new EventEmitter();
  const fakeFs = {
    readFileSync(file) {
      if (file === identity.realpath) return engineBytes(job.engine);
      if (file === '/home/user/bench/cpurun') return counterBytes;
      if (file.endsWith('/children')) return file.includes('/40/') ? '41' : '';
      if (file === '/proc/41/stat') return '41 (AUTHORED) ' + [...Array(19).fill('0'), '123'].join(' ');
      if (file.includes('/tools/wasm-replay/')) return '// AUTHORED library placeholder';
      throw Error('unexpected offline filesystem read ' + file);
    },
    realpathSync: file => file === '/proc/41/exe' ? identity.realpath : file,
    readdirSync: file => file.includes('/40/') ? ['40'] : ['41'],
    writeFileSync: (file, value) => writes.set(file, value)
  };
  const fakeCp = { spawn(executable, args, options) {
    spawns.push({ executable, args, options });
    queueMicrotask(() => {
      child.stdout.emit('data', 'UOP-SIX-ARM-BINDING ' + JSON.stringify(job) + '\nWARP-RESULT ' + JSON.stringify(guest(plan, job)) + '\n');
      child.stderr.emit('data', 'CPURUN 100000 900000 0\n');
      child.emit('close', 0, null);
    });
    return child;
  } };
  const result = vm.runInNewContext(code, {
    require: name => ({ fs: fakeFs, child_process: fakeCp, crypto })[name],
    Buffer, process: { env: { AUTHORED_PARENT: 'retained' }, kill() { const e = Error(); e.code = 'ESRCH'; throw e; } },
    setInterval(fn) { fn(); return 1; }, setTimeout() { return 2; }, clearInterval() {}, clearTimeout() {},
    console: { error: message => { throw Error(message); } }
  });
  await result;
  assert.equal(spawns.length, 1);
  assert.equal(spawns[0].executable, '/home/user/bench/cpurun');
  assert.deepEqual(clone(spawns[0].args), [identity.realpath, ...identity.flags, '/home/user/bench/results/uop-' + index + '.js']);
  assert.deepEqual(clone(spawns[0].options.env), { AUTHORED_PARENT: 'retained', ...identity.environment });
  assert.equal(spawns[0].options.detached, true);
  assert(writes.get('/home/user/bench/results/uop-' + index + '.js').includes("hash:'guest'"));
  assert.equal(writes.get('/home/user/bench/results/uop-' + index + '.stderr'), 'CPURUN 100000 900000 0\n');
  assert.equal(JSON.parse(writes.get('/home/user/bench/results/uop-' + index + '.custody.json')).identityUnchanged, true);
  const prefix = '/home/user/bench/results/uop-' + index + '.';
  assert.deepEqual(JSON.parse(writes.get(prefix + 'custody.json')).receiptBinding, {
    jobSha256: hash(JSON.stringify(job)), stdoutSha256: hash(writes.get(prefix + 'stdout')),
    stderrSha256: hash(writes.get(prefix + 'stderr')), terminationSha256: hash(writes.get(prefix + 'termination.json'))
  });
  const refs = {};
  for (const [key, suffix] of Object.entries({ stdout: 'stdout', stderr: 'stderr', termination: 'termination.json', custody: 'custody.json' }))
    refs[key] = save(path.join(root, 'native-' + index, suffix), writes.get(prefix + suffix));
  const observed = await p.observe(plan, index, refs);
  assert.equal(observed.cpu.userMicroseconds, 100000); assert.equal(observed.runtimeQualified, false);
  const otherCpu = save(path.join(root, 'native-' + index, 'other-stderr'), 'CPURUN 700000 900000 0\n');
  await assert.rejects(p.observe(plan, index, { ...refs, stderr: otherCpu }), /native job\/raw receipt binding/);
}
async function run() {
  let passed = 0;
  const test = async (name, fn) => { await fn(); passed++; console.log('PASS ' + name); };
  const request = fixture(), plan = await p.prepare(request);
  await test('144 sealed jobs: exact independent masks, both engines/four workloads, rotating repetitions', () => {
    const masks = { control: 0x26ffdb7, A: 0x66ffdb7, B: 0xa6ffdb7, C: 0x126ffdb7, D: 0x226ffdb7, all: 0x3e6ffdb7 };
    assert.equal(plan.jobs.length, 144); assert.equal(plan.runtimeQualified, false); assert.equal(plan.status, 'unsupported');
    const seen = new Set();
    for (const [i, job] of plan.jobs.entries()) {
      assert.equal(job.runOrder, i + 1);
      assert.equal(job.mask, masks[job.arm]);
      assert.deepEqual(job.settings, [{ name: 'set_uop_opt', value: 0 }, { name: 'set_uop_opt', value: masks[job.arm] }]);
      const key = [job.engine, job.workload, job.arm, job.repeat].join('/');
      assert(!seen.has(key)); seen.add(key);
    }
    assert.equal(plan.jobs[48].arm, 'A'); assert.equal(plan.jobs[96].arm, 'B');
  });
  await test('actual transport sources deliver zero/mask and strict options for every arm on both shells', () => {
    for (const job of plan.jobs.filter(j => j.repeat === 1 && j.workload === 'H3walk')) {
      let opts; const printed = [], reads = [];
      const bytes = file => { reads.push(file); return new Uint8Array(4); };
      vm.runInNewContext(p.transportSource(job), {
        readbuffer: file => bytes(file).buffer, os: { file: { readFile: bytes } },
        WarpLog: { segmentPath: (file, n) => file + '.s' + n },
        WarpReplay: { run(value) { opts = value; value.segment(1); return { authored: true }; } },
        performance: { now: () => 0 }, print: line => printed.push(line)
      });
      assert.equal(opts.hash, 'guest'); assert.deepEqual(clone(opts.set), job.settings); assert.deepEqual(clone(opts.loose), []);
      for (const key of ['crossBuild', 'logWasm']) assert(!Object.hasOwn(opts, key));
      assert(reads.some(file => file.endsWith('/window.warp.s1')));
      assert.deepEqual(JSON.parse(printed[0].slice('UOP-SIX-ARM-BINDING '.length)), job);
    }
  });
  await test('actual shared nativeReplay under bounded process/fs substitutes: both engine argv/env shapes', async () => {
    await nativeCommandControl(plan, 1); await nativeCommandControl(plan, 25);
    assert.throws(() => p.transportCommand(plan.jobs[0], { ...request.engines.v8.identity, flags: [] }, counterSha256), /identity mismatch/);
    assert.throws(() => p.transportCommand(plan.jobs[0], request.engines.v8.identity, '0'.repeat(64)), /identity mismatch/);
  });
  await test('ordinary production default shell and validator remain full/no-settings/no-flush', () => {
    assert.equal(b.validateReplay(fullReplay(), expected).hashMode, 'full');
    for (const engine of ['v8', 'sm']) {
      let opts;
      vm.runInNewContext(b.shellSource({ app: 'authored' }, engine), {
        readbuffer: () => new ArrayBuffer(4), os: { file: { readFile: () => new Uint8Array(4) } },
        WarpReplay: { run: value => { opts = value; return fullReplay(); } }, performance: { now: () => 0 }, print() {}
      });
      assert.equal(opts.hash, 'full'); assert(!Object.hasOwn(opts, 'set'));
    }
    for (const change of [r => r.settings.push({ name: 'set_uop_opt', value: 0 }), r => r.flushed = true,
      r => r.hashMode = 'guest', r => r.counts.xcalls++]) {
      const r = fullReplay(); change(r); assert.throws(() => b.validateReplay(r, expected));
      assert.throws(() => b.acceptSample('WARP-RESULT ' + JSON.stringify(r), 'CPURUN 1 0 0', term(), expected,
        custody(request.engines.v8.identity), request.engines.v8.identity, counterSha256));
    }
    assert.equal(b.acceptSample('WARP-RESULT ' + JSON.stringify(fullReplay()), 'CPURUN 100000 900000 0', term(), expected,
      custody(request.engines.v8.identity), request.engines.v8.identity, counterSha256).cpuMilliseconds, 1000);
  });
  await test('raw CPU stays USER-only with separate SYS; original 2 presentations, not 51 marks or diagnostic timers', async () => {
    const result = await p.observe(plan, 1, receipt(plan));
    assert.equal(result.cpu.userMicroseconds, 100000); assert.equal(result.cpu.systemMicroseconds, 900000);
    assert.equal(result.cpuMilliseconds, 100); assert.equal(result.userMsPerOriginalPresentation, 50);
    assert.equal(result.originalWork.presentedFrames, 2); assert.equal(result.replay.marks, 51);
    assert.equal(result.raw.stderr, 'CPURUN 100000 900000 0\n');
    assert.equal(result.runtimeQualified, false); assert.equal(result.qualification, null); assert.equal(result.actualWork, null);
    assert.equal(result.kind, 'uop-six-arm-unqualified-observation');
    const zeroSys = await p.observe(plan, 1, receipt(plan, 1, v => v.stderr = 'CPURUN 100000 0 0'));
    assert.equal(zeroSys.cpu.systemMicroseconds, 0);
  });
  await test('native custody binds the job and all raw sibling receipts before CPU selection', async () => {
    const first = receipt(plan, 1), donor = receipt(plan, 2, v => {
      v.stderr = 'CPURUN 700000 900000 0\n'; v.termination.authored = 'distinct donor bytes';
    });
    for (const key of ['stdout', 'stderr', 'termination', 'custody'])
      await assert.rejects(p.observe(plan, 1, { ...first, [key]: donor[key] }), /native job\/raw receipt binding/);
    await assert.rejects(p.observe(plan, 1, { ...donor, stdout: first.stdout }), /native job\/raw receipt binding/);
    for (const key of ['jobSha256', 'stdoutSha256', 'stderrSha256', 'terminationSha256']) {
      const refs = receipt(plan), raw = JSON.parse(fs.readFileSync(refs.custody.path));
      delete raw.receiptBinding[key]; refs.custody = save(refs.custody.path, raw);
      await assert.rejects(p.observe(plan, 1, refs), /native job\/raw receipt binding/);
    }
    const refs = receipt(plan), raw = JSON.parse(fs.readFileSync(refs.custody.path));
    delete raw.receiptBinding; refs.custody = save(refs.custody.path, raw);
    await assert.rejects(p.observe(plan, 1, refs), /native job\/raw receipt binding/);
  });
  const bad = [
    ['zero then wrong mask', v => v.replay.settings[1].value++],
    ['missing control zero', v => v.replay.settings.shift()],
    ['reversed settings', v => v.replay.settings.reverse()],
    ['unflushed', v => v.replay.flushed = false],
    ['full hash', v => v.replay.hashMode = 'full'],
    ['missing loose receipt', v => delete v.replay.looseMismatches],
    ['loose crossing', v => v.replay.looseMismatches = { get_eip: 1 }],
    ['wrong strict count', v => v.replay.counts.icalls++],
    ['missing GHASH scope', v => delete v.replay.hash.spans],
    ['wrong GHASH', v => v.replay.hash.replayed[0]++],
    ['wrong endpoint', v => v.replay.lastMark++],
    ['wrong engine binding', v => v.binding.engine = 'sm'],
    ['wrong module binding', v => v.binding.testedModuleSha256 = '0'.repeat(64)],
    ['wrong run order', v => v.binding.runOrder++],
    ['wrong repetition', v => v.binding.repeat++],
    ['wrong snapshot binding', v => v.binding.workloadIdentity.snapshotSha256 = '0'.repeat(64)],
    ['missing CPU', v => v.stderr = ''],
    ['duplicate CPU', v => v.stderr += 'CPURUN 1 1 0'],
    ['zero USER', v => v.stderr = 'CPURUN 0 900000 0'],
    ['negative CPU', v => v.stderr = 'CPURUN -1 0 0'],
    ['unsafe CPU', v => v.stderr = 'CPURUN 9007199254740992 0 0'],
    ['failed counter', v => v.stderr = 'CPURUN 1 1 1'],
    ['failed child', v => v.termination.status = 1],
    ['signalled child', v => v.termination.signal = 'SIGTERM'],
    ['timed out child', v => v.termination.timedOut = true],
    ['missing custody', v => v.custody = {}],
    ['descendant', v => v.custody.descendants = [42]],
    ['changed executable', v => v.custody.identity = { ...v.custody.identity, sha256: '0'.repeat(64) }],
    ['changed counter', v => v.custody.counterSha256 = '0'.repeat(64)],
    ['partial claimed work', v => v.replay.work = { presentedFrames: 2 }],
    ['mismatched frame hash', v => { v.replay.work = clone(plan.originals.H3walk.work); v.replay.work.frameMd5.reverse(); }],
    ['mismatched guest clock', v => { v.replay.work = clone(plan.originals.H3walk.work); v.replay.work.guestEndMs++; }],
    ['mismatched API counts', v => { v.replay.work = clone(plan.originals.H3walk.work); v.replay.work.apiCounts.BitBlt++; }]
  ];
  for (const [name, change] of bad) await test('reject ' + name, () => assert.rejects(p.observe(plan, 1, receipt(plan, 1, change))));
  await test('full success assertions and synthetic toggles cannot create runtime qualification', async () => {
    const refs = receipt(plan, 1, v => {
      v.replay.work = clone(plan.originals.H3walk.work);
      v.replay.qualification = { status: 'passed', source: 'producer', receiptSha256: 'a'.repeat(64),
        guestState: true, snapRestored: true, strictCrossings: true, endReached: true, eof: true, finalGuestHash: true };
    });
    const result = await p.observe(plan, 1, refs);
    assert.equal(result.actualWork, null); assert.equal(result.qualification, null); assert.equal(result.runtimeQualified, false);
    await assert.rejects(p.requireRunnable(plan), /unsupported six-arm runtime qualification/);
    const nonsynthetic = await p.prepare({ ...request, synthetic: false });
    await assert.rejects(p.requireRunnable(nonsynthetic), /unsupported six-arm runtime qualification/);
    assert.equal(nonsynthetic.runtimeQualified, false);
    const consumed = consume(result);
    assert.equal(consumed.status, 'invalid'); assert.deepEqual(consumed.samples, []);
  });
  await test('plan mutation/order/settings and original/twin substitutions fail closed', async () => {
    for (const mutate of [x => x.jobs.reverse(), x => x.jobs[0].settings.reverse(), x => x.jobs[0].engineIdentity.version += '-changed',
      x => x.originals.H3walk.work.presentedFrames++, x => x.request.engines.v8.identity.flags.push('--changed')]) {
      const changed = clone(plan); mutate(changed); await assert.rejects(p.validatePlan(changed), /changed planned/);
    }
    await assert.rejects(p.prepare({ ...request, testedModuleSha256: '0'.repeat(64) }), /transformed-module mismatch/);
    await assert.rejects(p.prepare({ ...request, transformation: { claimed: 'compatible' } }), /unsupported module transformation/);
    for (const name of ['privateStateContract', 'fullStateContract', 'crossBuild', 'loose'])
      await assert.rejects(p.prepare({ ...request, [name]: { status: 'qualified', claimed: true } }), /unsupported request fields\/contract/);
    await assert.rejects(p.prepare({ ...request, source: { ...request.source, facts: null } }), /pin required/);
  });
  await test('changed pinned source facts/receipts and raw child logs fail closed', async () => {
    const original = fs.readFileSync(request.source.facts.path);
    fs.appendFileSync(request.source.facts.path, ' ');
    await assert.rejects(p.validatePlan(plan), /changed planned input/);
    fs.writeFileSync(request.source.facts.path, original);
    const refs = receipt(plan); fs.appendFileSync(refs.stderr.path, ' ');
    await assert.rejects(p.observe(plan, 1, refs), /changed planned input/);
  });
  await test('offline CLI returns unsupported for plan/intake and refuses runtime admission', () => {
    const file = (name, value) => save(path.join(root, name), value).path;
    const tool = path.resolve(__dirname, '../tools/uop-six-arm-producer.cjs');
    const invoke = args => spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', timeout: 10000, maxBuffer: 2 * 1024 * 1024 });
    const planned = invoke(['plan', file('request.json', request)]);
    assert.equal(planned.status, 2, planned.stderr); assert.equal(planned.signal, null); assert(!planned.error);
    const output = JSON.parse(planned.stdout);
    assert.deepEqual(output, plan);
    const planFile = file('plan.json', output);
    const observed = invoke(['observe', planFile, '1', file('receipt-pins.json', receipt(plan))]);
    assert.equal(observed.status, 2, observed.stderr);
    assert.equal(JSON.parse(observed.stdout).runtimeQualified, false);
    const admitted = invoke(['admit', planFile]);
    assert.equal(admitted.status, 1); assert.match(admitted.stderr, /unsupported six-arm runtime qualification/);
    assert.equal(admitted.stdout, '');
  });
  await test('complete original work is mandatory before draft creation', async () => {
    const ref = request.originals.H3walk.observations, original = JSON.parse(fs.readFileSync(ref.path));
    for (const mutate of [x => delete x.work.apiCounts, x => x.work.frameMd5.pop(), x => delete x.work.guestStartMs,
      x => x.work.presentedFrames = 51, x => x.identity.originalModuleSha256 = '0'.repeat(64), x => delete x.replayExpected.hash.getters]) {
      const changed = clone(original); mutate(changed);
      const updated = clone(request); updated.originals.H3walk.observations = save(path.join(root, 'bad-original.json'), changed);
      await assert.rejects(p.prepare(updated));
    }
  });
  console.log('uop-six-arm-producer: ' + passed + ' authored offline control groups PASS; runtime qualification UNSUPPORTED; no runtime/box executed');
}
run().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => fs.rmSync(root, { recursive: true, force: true }));
