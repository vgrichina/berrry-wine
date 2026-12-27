'use strict';

const a = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {PF_FORKNOEXEC, PF_MEMALLOC_NOFS, PF_MEMALLOC, collectProcesses, writeObservation, checkWatchdog} = require('../tools/watchdog-census.cjs');
const tiers = require('../tools/test-tiers.js');

// SYNTHETIC procfs control observations, not live watchdogs or a reconstruction
// of the historical SimCity child. No entrypoint is created or executed.
const expected = {pid: 100, start: '1000', uid: 1000, root: '/synthetic/repository', args: ['node', 'ops/work-watchdog.js']};
const copy = x => JSON.parse(JSON.stringify(x));
function row({pid = 100, start = '1000', parent = 90, flags = 0, uid = 1000,
  args = expected.args, cwd = expected.root, state = 'S'} = {}) {
  const fields = Array(22).fill('0');
  fields[0] = state; fields[1] = String(parent); fields[6] = String(flags); fields[19] = start;
  const stat = `${pid} (synthetic ) process) ${fields.join(' ')}\n`;
  const status = `Name:\tsynthetic\nUid:\t${uid}\t${uid}\t${uid}\t${uid}\n`;
  const cmdline = args.length ? args.join('\0') + '\0' : '';
  return {pid, stat, statAfter: stat, status, statusAfter: status, cmdline, cmdlineAfter: cmdline, cwd, cwdAfter: cwd};
}
const inherited = options => row({pid: 101, start: '1001', parent: 100, flags: PF_FORKNOEXEC, ...options});
const execed = options => inherited({flags: 0, args: ['/bin/true'], ...options});
const observation = (...processes) => ({version: 1, at: 'synthetic control', errors: [], processIDs: processes.map(x => x.pid),
  processIDsAfter: processes.map(x => x.pid), processes,
  boundary: {at: 'synthetic boundary', completedAt: 'synthetic enumeration', errors: [], absenceProbes: [],
    processIDs: processes.map(x => x.pid), watchdog: processes.find(x => x.pid === expected.pid)}});
const single = () => observation(row());
const fork = () => observation(row(), inherited());
const transition = () => observation(row(), execed());
const missingFields = ['stat', 'status', 'cmdline', 'cmdlineAfter', 'statusAfter', 'statAfter'];
function race(pid = 200) {
  const raw = {...single(), processIDs: [100, pid],
    processes: [row(), Object.fromEntries([['pid', pid], ...missingFields.map(field => [field, null])])],
    errors: missingFields.map(field => ({pid, field, code: 'ENOENT', message: 'synthetic process disappeared'})),
    absenceProbes: [{pid, present: false, error: {code: 'ENOENT', message: 'synthetic directory absent'}}],
    processIDsAfter: [100]};
  delete raw.boundary; // Historical incomplete samples only permit resampling.
  return raw;
}
function boundary(raw, ids = raw.processIDsAfter || raw.processIDs) {
  raw.boundary = {at: 'fresh synthetic boundary', completedAt: 'fresh synthetic enumeration', errors: [],
    watchdog: row(), processIDs: [...ids], absenceProbes: copy(raw.absenceProbes || [])};
  return raw;
}
let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log(`PASS ${name}`); }
function setup(samples, overrides = {}) {
  const recorded = [], events = [];
  let time = 0, index = 0;
  const options = {expected, deadline: 100, maxWaitMs: 50, maxObservations: 4, intervalMs: 1,
    now: () => time, monotonic: () => time, wait: async ms => { events.push('wait'); time += ms; },
    collect: async () => { events.push('collect'); return copy(samples[Math.min(index++, samples.length - 1)]); },
    record: async (raw, i) => { a.equal(i, recorded.length); recorded.push(copy(raw)); events.push('record'); },
    guard: () => { a(events.lastIndexOf('record') > events.lastIndexOf('collect'), 'raw must precede guard/assertions'); events.push('guard'); }, ...overrides};
  return {options, recorded, events};
}
async function refuses(samples, pattern, overrides) {
  const control = setup(samples, overrides);
  await a.rejects(checkWatchdog(control.options), pattern);
  a(control.recorded.length > 0, 'raw must precede refusal');
  a.deepEqual(control.recorded, samples.slice(0, control.recorded.length).map(copy), 'complete raw retained');
  return control;
}

(async () => {
  await test('standalone regression is discovered in normal unit tier', () => {
    a(tiers.discoverTests().includes('test/test-watchdog-census.js'));
    a.equal(tiers.classifyTest('test/test-watchdog-census.js'), 'unit');
  });
  await test('exact registered singleton', async () => {
    const c = setup([single()]); const result = await checkWatchdog(c.options);
    a.equal(result.watchdogCount, 1); a.equal(result.observations, 1); a.equal(result.signalsSent, 0);
    a.deepEqual(result.transitions, []); a.equal(c.recorded.length, 1);
  });
  await test('legacy complete rows without fresh boundary cannot authorize success', () => {
    const sample = single(); delete sample.boundary;
    return refuses([sample], /decision boundary/);
  });
  await test('complete current boundary under all-six-ENOENT churn needs no clean rescan', async () => {
    const sample = boundary(race()), c = setup([sample], {maxObservations: 1});
    const result = await checkWatchdog(c.options);
    a.equal(result.observations, 1); a.deepEqual(result.transitions, []);
    a.deepEqual(result.activeCensus, {status: 'COMPLETE_CURRENT', at: 'fresh synthetic enumeration',
      processIDs: [100], absentPIDs: [200], watchdog: {pid: 100, start: '1000', uid: 1000}});
    a.deepEqual(c.recorded, [sample]); a.deepEqual(c.events, ['collect', 'record', 'guard']);
  });
  await test('new current PID forces reconciliation despite resolved absent rows', async () => {
    const first = boundary(race(), [100, 300]);
    first.processIDsAfter.push(300);
    const second = boundary(race(201), [100, 300]);
    const other = row({pid: 300, start: '3000', args: ['/bin/tool']});
    second.processIDs.push(300); second.processIDsAfter.push(300); second.processes.push(other);
    const c = setup([first, second]); const result = await checkWatchdog(c.options);
    a.equal(result.observations, 2); a.deepEqual(result.activeCensus.processIDs, [100, 300]);
    a.deepEqual(result.activeCensus.absentPIDs, [201]); a.deepEqual(c.recorded, [first, second]);
  });
  await test('NEW genuine duplicate amid continual churn refuses before acceptance', () => {
    const first = boundary(race(), [100, 101]); first.processIDsAfter.push(101);
    const second = boundary(race(201), [100, 101]);
    second.processIDs.push(101); second.processIDsAfter.push(101); second.processes.push(execed({args: expected.args}));
    return refuses([first, second], /watchdog candidate/);
  });
  await test('known inherited candidate amid churn never earns fork credit', () => {
    const sample = boundary(race(), [100, 101]);
    sample.processIDs.push(101); sample.processIDsAfter.push(101); sample.processes.push(inherited());
    return refuses([sample], /watchdog candidate/);
  });
  await test('clean boundary also reconciles NEW currently present PID', async () => {
    const c = setup([boundary(single(), [100, 300]), boundary(observation(row(), row({pid: 300, args: ['tool']})))]);
    a.equal((await checkWatchdog(c.options)).observations, 2);
  });
  await test('registered parent cannot change while reconciling a new boundary PID', () =>
    refuses([boundary(single(), [100, 300]), observation(row({parent: 91}))], /parent changed/));
  await test('known duplicate cannot hide behind an unknown new boundary PID', () =>
    refuses([boundary(observation(row(), execed({args: expected.args})), [100, 101, 300])], /watchdog candidate/));
  await test('tracked identity cannot wait through an incomplete boundary', () =>
    refuses([fork(), boundary(transition(), [100, 101, 300])], /tracking fork/));
  await test('new active PIDs exhaust original count without acceptance', async () => {
    const sample = boundary(race(), [100, 300]), c = setup([sample], {maxObservations: 10});
    await a.rejects(checkWatchdog(c.options), /incomplete process census\/timeout/);
    a.equal(c.recorded.length, 10); a(c.recorded.every(raw => JSON.stringify(raw) === JSON.stringify(sample)));
  });
  for (const [label, change, error] of [
    ['expected PID reuse', r => { r.boundary.watchdog = row({start: '2000'}); }, /start changed/],
    ['expected UID', r => { r.boundary.watchdog = row({uid: 1001}); }, /UID changed/],
    ['expected argv', r => { r.boundary.watchdog = row({args: ['node', 'other']}); }, /argv changed/],
    ['expected root', r => { r.boundary.watchdog = row({cwd: '/other'}); }, /CWD changed/],
    ['expected parent', r => { r.boundary.watchdog = row({parent: 91}); }, /parent changed/],
    ['expected loss', r => { r.boundary.processIDs = []; }, /absent at boundary/],
    ['expected partial', r => { r.boundary.watchdog.statAfter = null; }, /missing stat/],
    ['expected bracket reuse', r => { r.boundary.watchdog.statAfter = row({start: '2000'}).stat; }, /collection: start/],
    ['malformed list', r => { r.boundary.processIDs.push('unknown'); }, /boundary enumeration/],
    ['duplicate list', r => { r.boundary.processIDs.push(100); }, /boundary enumeration/],
    ['unknown list', r => { r.boundary.processIDs = null; }, /boundary enumeration/],
    ['unknown completion time', r => { delete r.boundary.completedAt; }, /boundary timestamps/],
    ['permission', r => { r.boundary.errors.push({field: 'stat', code: 'EACCES'}); }, /error decision boundary/],
    ['I/O', r => { r.boundary.errors.push({field: 'processIDs', code: 'EIO'}); }, /error decision boundary/],
    ['unknown absence', r => { r.boundary.absenceProbes = []; }, /boundary absence probes/],
    ['directory reappearance', r => { r.boundary.absenceProbes[0].present = true; }, /boundary directory absence/],
    ['directory I/O', r => { r.boundary.absenceProbes[0].error.code = 'EIO'; }, /boundary directory absence/],
    ['PID reappears in list', r => { r.boundary.processIDs.push(200); }, /present at boundary/],
    ['partial original', r => { r.processes[1].stat = row({pid: 200}).stat; }, /partial identity/],
    ['original I/O', r => { r.errors[0].code = 'EIO'; }, /non-ENOENT/],
  ]) await test(`complete boundary ${label} refuses with raw`, () => {
    const sample = boundary(race()); change(sample); return refuses([sample], error);
  });
  await test('late fully observed loss requires a new complete scan without promoting the first raw', async () => {
    const sample = boundary(observation(row(), row({pid: 300, args: ['tool']})), [100]);
    const c = setup([sample, single()]);
    const result = await checkWatchdog(c.options);
    a.equal(result.observations, 2); a.deepEqual(c.recorded, [sample, single()]);
    a.deepEqual(result.transitions, []); a.deepEqual(result.activeCensus.absentPIDs, []);
    a.deepEqual(c.events, ['collect', 'record', 'guard', 'wait', 'guard', 'collect', 'record', 'guard']);
  });
  await test('bracketed zombie with empty argv disappearing only at final list also requires fresh scan', async () => {
    const sample = boundary(observation(row(), row({pid: 300, state: 'Z', args: []})), [100]);
    const c = setup([sample, single()]); const result = await checkWatchdog(c.options);
    a.equal(result.observations, 2); a.deepEqual(result.transitions, []);
    a.deepEqual(c.recorded, [sample, single()]);
  });
  await test('late-loss sample cannot authorize success at count one', () => {
    const sample = boundary(observation(row(), row({pid: 300, args: ['tool']})), [100]);
    return refuses([sample], /incomplete process census\/timeout/, {maxObservations: 1});
  });
  await test('persistent late loss exhausts original count with every raw retained', async () => {
    const sample = boundary(observation(row(), row({pid: 300, args: ['tool']})), [100]);
    const c = setup([sample], {maxObservations: 10});
    await a.rejects(checkWatchdog(c.options), /incomplete process census\/timeout/);
    a.equal(c.recorded.length, 10); a(c.recorded.every(r => JSON.stringify(r) === JSON.stringify(sample)));
  });
  for (const [label, change, error] of [
    ['expected loss', r => { r.boundary.processIDs = []; }, /absent at boundary/],
    ['inherited candidate loss', r => { r.processes[1] = inherited({pid: 300}); }, /known watchdog\/tracked/],
    ['genuine duplicate loss', r => { r.processes[1] = execed({pid: 300, args: expected.args}); }, /known watchdog\/tracked/],
    ['other duplicate retained', r => { r.processes.push(execed({args: expected.args})); r.processIDs.push(101);
      r.processIDsAfter.push(101); r.boundary.processIDs.push(101); }, /watchdog candidate/],
    ['bracketed reuse', r => { r.processes[1].statAfter = row({pid: 300, start: '2000'}).stat; }, /collection: start/],
    ['partial row', r => { r.processes[1].cmdlineAfter = null; }, /invalid cmdline/],
    ['boundary I/O', r => { r.boundary.errors.push({field: 'processIDs', code: 'EIO'}); }, /error decision boundary/],
    ['malformed list', r => { r.boundary.processIDs.push(100); }, /boundary enumeration/],
  ]) await test(`late loss with ${label} refuses before another collection`, async () => {
    const sample = boundary(observation(row(), row({pid: 300, args: ['tool']})), [100]); change(sample);
    const c = await refuses([sample, single()], error); a.equal(c.recorded.length, 1);
  });
  await test('tracked late-loss identity never gets reclassified as unrelated exit', () => {
    const sample = boundary(transition(), [100]);
    return refuses([fork(), sample], /known watchdog\/tracked/);
  });
  await test('fresh scan after late loss still refuses a genuine duplicate', () => {
    const sample = boundary(observation(row(), row({pid: 300, args: ['tool']})), [100]);
    return refuses([sample, observation(row(), execed({args: expected.args}))], /genuine duplicate/);
  });
  await test('late loss cannot extend observation time or bypass resampling guard', async () => {
    const sample = boundary(observation(row(), row({pid: 300, args: ['tool']})), [100]);
    await refuses([sample], /incomplete process census\/timeout/, {maxWaitMs: 0});
    let guards = 0;
    const c = setup([sample, single()], {guard: () => { if (++guards === 2) throw Error('resample guard'); }});
    await a.rejects(checkWatchdog(c.options), /resample guard/); a.equal(c.recorded.length, 1);
  });
  function departed(sample, pid) {
    sample.processIDsAfter = sample.processIDsAfter.filter(x => x !== pid);
    sample.boundary.processIDs = sample.boundary.processIDs.filter(x => x !== pid);
    sample.boundary.absenceProbes.push({pid, present: false, error: {code: 'ENOENT', message: 'synthetic directory absent'}});
    return sample;
  }
  await test('late loss cannot hide an invalid absence proof for a different observed row', async () => {
    const sample = departed(boundary(observation(row(), row({pid: 300, args: ['tool']}),
      row({pid: 301, args: ['other-tool']})), [100, 301]), 300);
    sample.boundary.processIDs = [100];
    sample.boundary.absenceProbes[0] = {pid: 300, present: null, error: {code: 'EIO'}};
    const c = await refuses([sample, single()], /boundary directory absence/); a.equal(c.recorded.length, 1);
  });
  await test('fully read unrelated process exit resolves only with fresh directory and both list absences', async () => {
    const sample = departed(boundary(observation(row(), row({pid: 300, args: ['tool']}))), 300), c = setup([sample]);
    const result = await checkWatchdog(c.options);
    a.equal(result.activeCensus.status, 'COMPLETE_CURRENT'); a.deepEqual(result.activeCensus.absentPIDs, [300]);
    a.deepEqual(result.transitions, []); a.deepEqual(c.recorded, [sample]);
  });
  await test('continual all-six-missing churn plus fully-read exit and NEW PID completes after reconciliation', async () => {
    const first = boundary(race());
    for (const pid of [300, 301]) { first.processIDs.push(pid); first.processIDsAfter.push(pid);
      first.processes.push(row({pid, start: String(pid), args: ['tool']})); first.boundary.processIDs.push(pid); }
    departed(first, 300); first.processIDsAfter.push(400); first.boundary.processIDs.push(400);
    const second = boundary(race(301));
    second.processIDs.push(400); second.processIDsAfter.push(400); second.boundary.processIDs.push(400);
    second.processes.push(row({pid: 400, start: '400', args: ['new-tool']}));
    const c = setup([first, second]); const result = await checkWatchdog(c.options);
    a.equal(result.observations, 2); a.equal(result.activeCensus.status, 'COMPLETE_CURRENT');
    a.deepEqual(result.activeCensus.processIDs, [100, 400]); a.deepEqual(result.activeCensus.absentPIDs, [301]);
    a.deepEqual(result.transitions, []); a.deepEqual(c.recorded, [first, second]); a(c.recorded.every(raw => raw.errors.length === 6));
  });
  for (const [label, change, error] of [
    ['unprobed', r => { r.boundary.absenceProbes = []; }, /boundary absence probes/],
    ['directory unknown', r => { r.boundary.absenceProbes[0].present = null; }, /boundary directory absence/],
    ['directory I/O', r => { r.boundary.absenceProbes[0].error.code = 'EIO'; }, /boundary directory absence/],
    ['PID reuse/reappearance', r => { r.boundary.processIDs.push(300); }, /present at boundary/],
    ['reused directory', r => { r.boundary.absenceProbes[0] = {pid: 300, present: true, directory: true}; }, /boundary directory absence/],
    ['partial data', r => { r.processes[1].statAfter = null; }, /missing stat/],
    ['known candidate', r => { r.processes[1] = inherited({pid: 300}); }, /known watchdog\/tracked/],
    ['known genuine duplicate', r => { r.processes[1] = execed({pid: 300, args: expected.args}); }, /known watchdog\/tracked/],
  ]) await test(`fully-read exit with ${label} refuses`, () => {
    const sample = departed(boundary(observation(row(), row({pid: 300, args: ['tool']}))), 300);
    change(sample); return refuses([sample], error);
  });
  await test('tracked fully-read exec identity loss cannot be resolved as unrelated exit', () => {
    const sample = departed(boundary(transition()), 101);
    return refuses([fork(), sample], /known watchdog\/tracked/);
  });
  await test('boundary recorder failure prevents guard and completion', async () => {
    const c = setup([boundary(race())], {record: () => { throw Error('boundary durable EIO'); }});
    await a.rejects(checkWatchdog(c.options), /boundary durable EIO/); a(!c.events.includes('guard'));
  });
  await test('fresh complete boundary cannot extend deadline', () =>
    refuses([boundary(race())], /deadline/, {now: () => 101}));
  await test('recorder cannot alter decision-boundary evidence', async () => {
    const sample = boundary(race(), [100, 300]), c = setup([sample], {maxObservations: 1,
      record: raw => { raw.boundary.processIDs = [100]; }, guard: () => {}});
    await a.rejects(checkWatchdog(c.options), /incomplete process census\/timeout/);
  });
  await test('verified enumeration race requires a new complete raw observation', async () => {
    const c = setup([race(), single()]);
    const result = await checkWatchdog(c.options);
    a.equal(result.observations, 2); a.deepEqual(result.transitions, []);
    a.deepEqual(c.recorded, [race(), single()]);
    a.deepEqual(c.events, ['collect', 'record', 'guard', 'wait', 'guard', 'collect', 'record', 'guard']);
  });
  await test('genuine duplicate after race still refuses', () =>
    refuses([race(), observation(row(), execed({args: expected.args}))], /genuine duplicate/));
  await test('new inherited fork after race still requires later complete exec evidence', async () => {
    const c = setup([race(), fork(), transition()]);
    const result = await checkWatchdog(c.options);
    a.equal(result.observations, 3); a.equal(result.transitions.length, 1);
    a.equal(result.transitions[0].inheritedObservation, 1); a.equal(result.transitions[0].execObservation, 2);
  });
  await test('registered identity missing after race remains refusal', () =>
    refuses([race(), observation()], /missing\/dead/));
  await test('registered identity changes after race remain refusal', () =>
    refuses([race(), observation(row({start: '2000'}))], /start changed/));
  await test('registered parent cannot change after incomplete sample', () =>
    refuses([race(), observation(row({parent: 91}))], /parent changed/));
  for (const [label, change, error] of [
    ['expected loss', r => { r.errors.forEach(x => x.pid = 100); }, /registered identity loss/],
    ['permission error', r => { r.errors[0].code = 'EACCES'; }, /non-ENOENT/],
    ['I/O error', r => { r.errors[0].code = 'EIO'; }, /non-ENOENT/],
    ['partial identity', r => { r.processes[1].stat = row({pid: 200}).stat; }, /partial identity/],
    ['partial errors', r => { r.errors.pop(); }, /partial reads/],
    ['unprobed absence', r => { delete r.absenceProbes; }, /absence probes/],
    ['still present directory', r => { r.absenceProbes[0] = {pid: 200, present: true, directory: true}; }, /directory absence/],
    ['unknown directory probe', r => { r.absenceProbes[0].error.code = 'EACCES'; }, /directory absence/],
    ['still enumerated PID', r => { r.processIDsAfter.push(200); }, /enumeration race/],
    ['no second enumeration', r => { delete r.processIDsAfter; }, /second enumeration/],
    ['expected absent from later list', r => { r.processIDsAfter = []; }, /registered identity loss/],
    ['duplicate missing discovery', r => { r.processIDs.push(200); }, /invalid discovery/],
    ['invalid discovery', r => { r.processIDs.push('invalid'); }, /invalid discovery/],
    ['malformed complete row', r => { r.processes[0].stat = 'invalid'; }, /invalid stat/],
    ['registered owner change', r => { r.processes[0] = row({uid: 1001}); }, /UID changed/],
    ['known duplicate', r => { const x = execed({args: expected.args}); r.processes.push(x); r.processIDs.push(x.pid); r.processIDsAfter.push(x.pid); }, /watchdog candidate/],
    ['unknown new fork', r => { r.processes.push(inherited()); r.processIDs.push(101); r.processIDsAfter.push(101); }, /watchdog candidate/],
  ]) await test(`enumeration race with ${label} refuses without resampling`, async () => {
    const sample = race(); change(sample); const c = await refuses([sample, single()], error); a.equal(c.recorded.length, 1);
  });
  await test('tracked fork loss cannot be reclassified as enumeration race', async () => {
    const sample = race(101); const c = await refuses([fork(), sample, single()], /tracking fork/);
    a.equal(c.recorded.length, 2);
  });
  await test('incomplete sample cannot credit a tracked exec', async () => {
    const sample = race(); sample.processes.push(execed()); sample.processIDs.push(101); sample.processIDsAfter.push(101);
    const c = await refuses([fork(), sample, transition()], /tracking fork/); a.equal(c.recorded.length, 2);
  });
  await test('persistent enumeration races exhaust unchanged observation count', async () => {
    const c = setup([race()], {maxObservations: 3});
    await a.rejects(checkWatchdog(c.options), /incomplete process census\/timeout/);
    a.equal(c.recorded.length, 3); a(c.recorded.every(x => JSON.stringify(x) === JSON.stringify(race())));
  });
  await test('enumeration race cannot extend observation time', () =>
    refuses([race()], /incomplete process census\/timeout/, {maxWaitMs: 0}));
  await test('guard is rechecked before resampling and can refuse', async () => {
    let calls = 0; const c = setup([race(), single()], {guard: () => { if (++calls === 2) throw Error('second guard refusal'); }});
    await a.rejects(checkWatchdog(c.options), /second guard refusal/); a.equal(c.recorded.length, 1);
  });
  await test('resampling guard cannot extend absolute action deadline', async () => {
    let wall = 0, calls = 0; const c = setup([race(), single()], {now: () => wall, guard: () => { if (++calls === 2) wall = 100; }});
    await a.rejects(checkWatchdog(c.options), /deadline/); a.equal(c.recorded.length, 1);
  });
  // Authored bracketed procfs reads model Linux allocation scope save/restore,
  // without reading retained run evidence or creating a live process.
  function bracket(before, after) {
    return {...before, statAfter: after.stat, statusAfter: after.status,
      cmdlineAfter: after.cmdline, cwdAfter: after.cwd};
  }
  // Synthetic exit-preparation reads exercise the actual decoder and checker.
  // PF_POSTCOREDUMP is a one-way transition, never a new permitted flag mask.
  const retiring = (before = {}, after = {}) => bracket(
    row({pid: 200, start: '2000', args: ['node', '/synthetic/watchdog-bridge.cjs', '--child'], state: 'R', flags: 0x400000, ...before}),
    row({pid: 200, start: '2000', args: ['node', '/synthetic/watchdog-bridge.cjs', '--child'], state: 'R', flags: 0x400008, ...before, ...after}));
  const retiringSample = () => observation(row(), retiring());
  for (const [label, next] of [
    ['departed', single()],
    ['stable same identity', observation(row(), row({pid: 200, start: '2000', args: ['node', '/synthetic/watchdog-bridge.cjs', '--child'], flags: 0x400008}))],
    ['fresh different census', observation(row(), row({pid: 300, args: ['other-tool']}))],
  ]) await test(`exit-preparation then ${label} needs NEW complete-current scan`, async () => {
    const first = retiringSample(), c = setup([first, next]);
    const result = await checkWatchdog(c.options);
    a.equal(result.observations, 2); a.deepEqual(result.transitions, []);
    a.deepEqual(result.activeCensus.processIDs, next.boundary.processIDs);
    a.deepEqual(result.activeCensus.absentPIDs, []); a.deepEqual(c.recorded, [first, next]);
    a.deepEqual(c.events, ['collect', 'record', 'guard', 'wait', 'guard', 'collect', 'record', 'guard']);
  });
  await test('untracked collector row without CWD still requires a wholly new scan', async () => {
    const first = retiringSample(); delete first.processes[1].cwd; delete first.processes[1].cwdAfter;
    const c = setup([first, single()]);
    a.equal((await checkWatchdog(c.options)).observations, 2); a.deepEqual(c.recorded, [first, single()]);
  });
  for (const [label, change, error] of [
    ['registered row', r => { r.processes[0] = retiring({pid: 100, start: '1000', args: expected.args}); }, /collection: flags/],
    ['fresh registered boundary', r => { r.boundary.watchdog = retiring({pid: 100, start: '1000', args: expected.args}); }, /collection: flags/],
    ['watchdog-like argv', r => { r.processes[1] = retiring({args: expected.args}); }, /collection: flags/],
    ['inherited flag', r => { r.processes[1] = retiring({flags: 0x400040}, {flags: 0x400048}); }, /collection: flags/],
    ['registered parent', r => { r.processes[1] = retiring({parent: 100}); }, /collection: flags/],
    ['clearing bit', r => { r.processes[1] = retiring({flags: 0x400008}, {flags: 0x400000}); }, /collection: flags/],
    ['extra allocation bit', r => { r.processes[1] = retiring({}, {flags: 0x400008 | PF_MEMALLOC}); }, /collection: flags/],
    ['other flag', r => { r.processes[1] = retiring({}, {flags: 0x400018}); }, /collection: flags/],
    ['start', r => { r.processes[1] = retiring({}, {start: '2001'}); }, /collection: start/],
    ['parent', r => { r.processes[1] = retiring({}, {parent: 91}); }, /collection: parent/],
    ['PID', r => { r.processes[1].statAfter = row({pid: 201}).stat; }, /stat PID/],
    ['UID', r => { r.processes[1] = retiring({}, {uid: 1001}); }, /UID changed/],
    ['argv', r => { r.processes[1] = retiring({}, {args: expected.args}); }, /argv changed/],
    ['CWD', r => { r.processes[1] = retiring({}, {cwd: '/other'}); }, /CWD changed/],
    ['dead state', r => { r.processes[1] = retiring({}, {state: 'Z'}); }, /state changed/],
    ['partial', r => { r.processes[1].statusAfter = null; }, /missing status/],
    ['malformed', r => { r.processes[1].statAfter = 'bad'; }, /stat PID/],
    ['duplicate PID list', r => { r.processIDs.push(200); }, /duplicate process list/],
    ['duplicate row', r => { r.processes.push(copy(r.processes[1])); }, /duplicate process observation/],
    ['missing row', r => { r.processIDs.push(300); }, /incomplete process census/],
    ['I/O', r => { r.errors.push({pid: 200, field: 'status', code: 'EIO'}); }, /collection error/],
    ['boundary I/O', r => { r.boundary.errors.push({field: 'processIDs', code: 'EIO'}); }, /error decision boundary/],
    ['boundary duplicate', r => { r.boundary.processIDs.push(100); }, /boundary enumeration/],
    ['duplicate watchdog elsewhere', r => { const dup = execed({args: expected.args}); r.processes.push(dup);
      r.processIDs.push(101); r.processIDsAfter.push(101); r.boundary.processIDs.push(101); }, /watchdog candidate/],
    ['hostile second row', r => { const bad = bracket(row({pid: 300, args: ['tool']}), row({pid: 300, args: ['changed']}));
      r.processes.push(bad); r.processIDs.push(300); r.processIDsAfter.push(300); r.boundary.processIDs.push(300); }, /argv changed/],
  ]) await test(`exit-preparation with ${label} refuses before another collection`, async () => {
    const first = retiringSample(); change(first);
    const c = await refuses([first, single()], error); a.equal(c.recorded.length, 1);
  });
  await test('tracked execed fork cannot be reclassified as unrelated exit preparation', async () => {
    // Even a changed parent cannot make a tracked PID eligible for resampling.
    const sample = observation(row(), retiring({pid: 101, start: '1001', parent: 90, args: ['/bin/true']}));
    await refuses([fork(), sample], /collection: flags/);
  });
  await test('unrelated transition cannot postpone a previously tracked fork', () => {
    const sample = retiringSample(); sample.processes.push(execed()); sample.processIDs.push(101);
    sample.processIDsAfter.push(101); sample.boundary.processIDs.push(101);
    return refuses([fork(), sample], /tracking fork/);
  });
  await test('unrelated transition cannot carry inherited evidence through incomplete scan', () => {
    const sample = retiringSample(); sample.processes.push(inherited()); sample.processIDs.push(101);
    sample.processIDsAfter.push(101); sample.boundary.processIDs.push(101);
    return refuses([sample], /watchdog candidate/);
  });
  function mixedExit() {
    const sample = boundary(race(201));
    sample.processes.push(retiring()); sample.processIDs.push(200);
    sample.processIDsAfter.push(200); sample.boundary.processIDs.push(200);
    return sample;
  }
  for (const [label, next] of [
    ['departed', single()],
    ['stable same identity', observation(row(), row({pid: 200, start: '2000', flags: 0x400008, args: ['tool']}))],
    ['new ENOENT churn', boundary(race(202))],
  ]) await test(`mixed ENOENT/exit preparation then ${label} needs NEW complete-current scan`, async () => {
    const first = mixedExit(), c = setup([first, next]);
    const result = await checkWatchdog(c.options);
    a.equal(result.observations, 2); a.deepEqual(result.transitions, []);
    a.deepEqual(result.activeCensus.processIDs, next.boundary.processIDs);
    a.deepEqual(result.activeCensus.absentPIDs, next.errors.map(x => x.pid).slice(0, 1));
    a.deepEqual(c.recorded, [first, next]);
    a.deepEqual(c.events, ['collect', 'record', 'guard', 'wait', 'guard', 'collect', 'record', 'guard']);
  });
  for (const [label, change, error] of [
    ['registered row', r => { r.processes[0] = retiring({pid: 100, start: '1000', args: expected.args}); }, /collection: flags/],
    ['boundary registered row', r => { r.boundary.watchdog = retiring({pid: 100, start: '1000', args: expected.args}); }, /collection: flags/],
    ['watchdog-like argv', r => { r.processes[2] = retiring({args: expected.args}); }, /collection: flags/],
    ['inherited flag', r => { r.processes[2] = retiring({flags: 0x400040}, {flags: 0x400048}); }, /collection: flags/],
    ['registered parent', r => { r.processes[2] = retiring({parent: 100}); }, /collection: flags/],
    ['clearing bit', r => { r.processes[2] = retiring({flags: 0x400008}, {flags: 0x400000}); }, /collection: flags/],
    ['extra allocation bit', r => { r.processes[2] = retiring({}, {flags: 0x400008 | PF_MEMALLOC}); }, /collection: flags/],
    ['other flag', r => { r.processes[2] = retiring({}, {flags: 0x400018}); }, /collection: flags/],
    ['start', r => { r.processes[2] = retiring({}, {start: '2001'}); }, /collection: start/],
    ['parent', r => { r.processes[2] = retiring({}, {parent: 91}); }, /collection: parent/],
    ['UID', r => { r.processes[2] = retiring({}, {uid: 1001}); }, /UID changed/],
    ['argv', r => { r.processes[2] = retiring({}, {args: ['changed']}); }, /argv changed/],
    ['CWD', r => { r.processes[2] = retiring({}, {cwd: '/other'}); }, /CWD changed/],
    ['dead state', r => { r.processes[2] = retiring({}, {state: 'Z'}); }, /state changed/],
    ['survivor partial', r => { r.processes[2].statusAfter = null; }, /missing status/],
    ['missing-row partial', r => { r.processes[1].stat = row({pid: 201}).stat; }, /partial identity/],
    ['missing-row I/O', r => { r.errors[0].code = 'EIO'; }, /non-ENOENT/],
    ['missing-row incomplete errors', r => { r.errors.pop(); }, /partial reads/],
    ['absence unknown', r => { r.absenceProbes[0].present = null; }, /no directory absence/],
    ['boundary I/O', r => { r.boundary.errors.push({field: 'processIDs', code: 'EIO'}); }, /error decision boundary/],
    ['boundary absence unknown', r => { r.boundary.absenceProbes[0].present = null; }, /boundary directory absence/],
    ['boundary authentication', r => { r.boundary.watchdog = row({start: '2000'}); }, /start changed/],
    ['duplicate survivor', r => { r.processes.push(copy(r.processes[2])); }, /duplicate process observation/],
    ['known candidate elsewhere', r => { r.processes.push(inherited()); r.processIDs.push(101);
      r.processIDsAfter.push(101); r.boundary.processIDs.push(101); }, /watchdog candidate/],
  ]) await test(`mixed ENOENT/exit preparation ${label} refuses before new collection`, async () => {
    const first = mixedExit(); change(first);
    const c = await refuses([first, single()], error); a.equal(c.recorded.length, 1);
  });
  await test('mixed path never accepts unstable raw or extends original bounds', async () => {
    const first = mixedExit();
    await refuses([first], /incomplete process census\/timeout/, {maxObservations: 1});
    await refuses([first], /incomplete process census\/timeout/, {maxWaitMs: 0});
    await refuses([first], /deadline/, {now: () => 101});
    const c = await refuses(Array(10).fill(first), /incomplete process census\/timeout/, {maxObservations: 10});
    a.equal(c.recorded.length, 10);
  });
  await test('mixed path never carries fork evidence or relaxes subsequent authentication', async () => {
    await refuses([fork(), mixedExit()], /tracking fork/);
    await refuses([mixedExit(), observation(row({start: '2000'}))], /start changed/);
    await refuses([mixedExit(), observation(row(), execed({args: expected.args}))], /genuine duplicate/);
    const c = setup([mixedExit(), fork(), transition()]);
    const result = await checkWatchdog(c.options);
    a.equal(result.observations, 3); a.equal(result.transitions.length, 1);
    a.equal(result.transitions[0].inheritedObservation, 1); a.equal(result.transitions[0].execObservation, 2);
  });
  await test('mixed path preserves awaited durable recording and resampling guards', async () => {
    const c = setup([mixedExit()], {record: () => { throw Error('durable EIO'); }});
    await a.rejects(checkWatchdog(c.options), /durable EIO/); a(!c.events.includes('guard'));
    let guards = 0;
    const guarded = setup([mixedExit(), single()], {guard: () => { if (++guards === 2) throw Error('resample guard'); }});
    await a.rejects(checkWatchdog(guarded.options), /resample guard/); a.equal(guarded.recorded.length, 1);
  });
  await test('persistent exit preparation exhausts unchanged observation count', async () => {
    const first = retiringSample(), c = setup([first], {maxObservations: 10});
    await a.rejects(checkWatchdog(c.options), /incomplete process census\/timeout/);
    a.equal(c.recorded.length, 10); a(c.recorded.every(r => JSON.stringify(r) === JSON.stringify(first)));
  });
  await test('exit preparation cannot accept at count one or extend elapsed/caller bounds', async () => {
    await refuses([retiringSample()], /incomplete process census\/timeout/, {maxObservations: 1});
    await refuses([retiringSample()], /incomplete process census\/timeout/, {maxWaitMs: 0});
    await refuses([retiringSample()], /deadline/, {now: () => 101});
    await refuses([retiringSample()], /deadline/, {monotonic: (() => { let n = 0; return () => n++ ? 51 : 0; })()});
  });
  await test('fresh scan after exit preparation must authenticate and reject genuine duplicate', async () => {
    await refuses([retiringSample(), observation(row({start: '2000'}))], /start changed/);
    await refuses([retiringSample(), observation(row(), execed({args: expected.args}))], /genuine duplicate/);
    const partial = single(); partial.processIDs.push(200);
    await refuses([retiringSample(), partial], /incomplete process census/);
  });
  await test('exit preparation cannot bypass durable write or resampling guard', async () => {
    const c = setup([retiringSample()], {record: () => { throw Error('durable EIO'); }});
    await a.rejects(checkWatchdog(c.options), /durable EIO/); a(!c.events.includes('guard'));
    let guards = 0;
    const guarded = setup([retiringSample(), single()], {guard: () => { if (++guards === 2) throw Error('resample guard'); }});
    await a.rejects(checkWatchdog(guarded.options), /resample guard/); a.equal(guarded.recorded.length, 1);
  });
  a.equal(PF_MEMALLOC_NOFS, 0x40000);
  a.equal(PF_MEMALLOC, 0x800);
  for (const [scope, mask] of [['NOFS', PF_MEMALLOC_NOFS], ['MEMALLOC', PF_MEMALLOC],
    ['NOFS+MEMALLOC', PF_MEMALLOC_NOFS | PF_MEMALLOC]]) {
  for (const [direction, from, to] of [['set', 0x400100, 0x400100 | mask], ['restore', 0x400100 | mask, 0x400100]]) {
    await test(`unrelated ${scope} scope ${direction} preserves full raw flags`, async () => {
      const unrelated = flags => row({pid: 200, start: '2000', args: ['tar', '-cf', '-'], flags});
      const sample = observation(row(), bracket(unrelated(from), unrelated(to)));
      const c = setup([sample]);
      a.equal((await checkWatchdog(c.options)).watchdogCount, 1);
      a.deepEqual(c.recorded, [sample]);
      a.notEqual(c.recorded[0].processes[1].stat, c.recorded[0].processes[1].statAfter);
    });
    await test(`registered watchdog ${scope} scope ${direction} retains exact identity`, async () => {
      const sample = observation(bracket(row({flags: from}), row({flags: to})));
      const c = setup([sample]);
      a.equal((await checkWatchdog(c.options)).watchdogCount, 1);
      a.deepEqual(c.recorded, [sample]);
    });
    await test(`fresh boundary watchdog ${scope} scope ${direction} is decoded`, async () => {
      const sample = single(); sample.boundary.watchdog = bracket(row({flags: from}), row({flags: to}));
      const c = setup([sample]);
      a.equal((await checkWatchdog(c.options)).activeCensus.status, 'COMPLETE_CURRENT');
      a.deepEqual(c.recorded, [sample]);
    });
  }
  const scopedFork = () => observation(row(), bracket(inherited(), inherited({flags: PF_FORKNOEXEC | mask})));
  await test(`${scope} scope change on inherited child still needs witnessed exec`, async () => {
    const sample = scopedFork();
    const c = setup([sample, transition()]);
    a.equal((await checkWatchdog(c.options)).transitions.length, 1);
    a.deepEqual(c.recorded, [sample, transition()]);
  });
  for (const [label, change, error] of [
    ['fork bit', {flags: PF_FORKNOEXEC | mask}, /collection: flags/],
    ['other flag', {flags: mask | 0x80000}, /collection: flags/],
    ['start', {flags: mask, start: '2000'}, /collection: start/],
    ['parent', {flags: mask, parent: 99}, /collection: parent/],
    ['UID', {flags: mask, uid: 1001}, /UID changed/],
    ['argv', {flags: mask, args: ['other']}, /argv changed/],
    ['CWD', {flags: mask, cwd: '/elsewhere'}, /CWD changed/],
    ['dead state', {flags: mask, state: 'Z'}, /state changed/],
  ]) await test(`${scope} plus ${label} change still refuses with raw`, () =>
    refuses([observation(bracket(row(), row(change)))], error));
  await test(`${scope} cannot hide clearing inherited fork bit during bracketed read`, () =>
    refuses([observation(row(), bracket(inherited(), inherited({flags: mask})))], /collection: flags/));
  await test(`${scope} cannot excuse an already execed duplicate`, () =>
    refuses([observation(row(), bracket(inherited({flags: 0}), inherited({flags: mask})))], /genuine duplicate/));
  await test(`${scope} cannot excuse an execed watchdog after inherited observation`, () =>
    refuses([scopedFork(), observation(row(), bracket(inherited({flags: 0}), inherited({flags: mask})))], /execed duplicate/));
  await test(`${scope} cannot resolve a persistent inherited child by count`, async () => {
    const c = setup([scopedFork()], {maxObservations: 3});
    await a.rejects(checkWatchdog(c.options), /unresolved watchdog fork/); a.equal(c.recorded.length, 3);
  });
  await test(`${scope} cannot resolve a persistent inherited child by time`, () =>
    refuses([scopedFork()], /unresolved watchdog fork/, {maxWaitMs: 0}));
  const scopedSingle = () => observation(bracket(row(), row({flags: mask})));
  await test(`${scope} cannot bypass complete-current enumeration`, async () => {
    const sample = scopedSingle(); sample.boundary.processIDs.push(300);
    await refuses([sample], /incomplete process census\/timeout/, {maxObservations: 1});
  });
  await test(`${scope} cannot bypass complete-current fresh authentication`, async () => {
    const sample = scopedSingle(); sample.boundary.watchdog = row({start: '2000', flags: mask});
    await refuses([sample], /watchdog start changed/);
  });
  await test(`${scope} cannot bypass the caller deadline`, () =>
    refuses([scopedSingle()], /deadline/, {now: () => 101}));
  await test(`${scope} cannot bypass elapsed observation time`, () =>
    refuses([scopedSingle()], /deadline/, {monotonic: (() => { let calls = 0; return () => calls++ ? 51 : 0; })()}));
  await test(`${scope} cannot bypass resource guard refusal`, () =>
    refuses([scopedSingle()], /resource guard refusal/, {guard: () => { throw Error('resource guard refusal'); }}));
  await test(`${scope} cannot bypass durable recorder failure`, async () => {
    const c = setup([scopedSingle()], {record: () => { throw Error('durable write EIO'); }});
    await a.rejects(checkWatchdog(c.options), /durable write EIO/); a(!c.events.includes('guard'));
  });
  }
  // Every bit outside the two justified allocation scopes remains strict,
  // including unsigned high bits and PF_FORKNOEXEC, in both directions.
  for (let bit = 0; bit < 32; bit++) {
    const mask = 2 ** bit;
    if (mask === PF_MEMALLOC || mask === PF_MEMALLOC_NOFS) continue;
    for (const direction of ['set', 'clear']) await test(`MEMALLOC cannot hide bit ${bit} ${direction}`, () => {
      const from = direction === 'set' ? 0 : mask, to = direction === 'set' ? mask : 0;
      return refuses([observation(bracket(row({flags: from}), row({flags: to + PF_MEMALLOC})))], /collection: flags/);
    });
  }
  await test('witnessed inherited fork then same-identity exec to tool', async () => {
    const c = setup([fork(), fork(), transition()]);
    const result = await checkWatchdog(c.options);
    a.equal(result.observations, 3); a.deepEqual(result.transitions, [{pid: 101, start: '1001', uid: 1000,
      parent: 100, inheritedObservation: 0, execObservation: 2, args: ['/bin/true']}]);
    a.deepEqual(c.recorded, [fork(), fork(), transition()]);
  });
  await test('genuine unrelated duplicate', () => refuses([observation(row(), execed({parent: 90, args: expected.args}))], /second watchdog/));
  await test('already execed child is a genuine duplicate', () => refuses([observation(row(), execed({args: expected.args}))], /genuine duplicate/));
  await test('inherited child later execs another watchdog', () => refuses([fork(), observation(row(), execed({args: expected.args}))], /execed duplicate/));
  await test('alternate watchdog argv is refused too', () => refuses([fork(), observation(row(), execed({args: ['node', '/synthetic/repository/ops/work-watchdog.js']}))], /execed duplicate/));
  await test('new duplicate during observation remains refusal', () => refuses([fork(), observation(row(), execed(), execed({pid: 102, start: '1002', args: expected.args}))], /genuine duplicate/));
  await test('persistent inherited child exhausts bounded observation count', async () => {
    const c = setup([fork()], {maxObservations: 3});
    await a.rejects(checkWatchdog(c.options), /unresolved watchdog fork/);
    a.equal(c.recorded.length, 3); a.equal(c.events.filter(x => x === 'wait').length, 2);
  });
  await test('persistent inherited child exhausts time bound', () => refuses([fork()], /unresolved watchdog fork/, {maxWaitMs: 0}));
  await test('expired caller deadline cannot accept singleton', () => refuses([single()], /deadline/, {deadline: 0}));
  await test('caller deadline includes collection and recorder time', () => refuses([single()], /deadline/, {now: () => 101}));
  await test('no registered watchdog', () => refuses([observation()], /missing\/dead/));
  await test('wrong watchdog PID', () => refuses([observation(row({pid: 999}))], /missing\/dead/));
  for (const [label, change, error] of [
    ['start', {start: '2000'}, /start changed/], ['UID', {uid: 1001}, /UID changed/],
    ['CWD', {cwd: '/elsewhere'}, /CWD changed/], ['argv', {args: ['node', 'other.js']}, /argv changed/],
    ['dead', {state: 'Z'}, /missing\/dead/], ['not execed', {flags: PF_FORKNOEXEC}, /has not execed/],
  ]) await test(`registered watchdog wrong ${label}`, () => refuses([observation(row(change))], error));
  await test('registered watchdog parent changes while waiting', () => refuses([fork(), observation(row({parent: 91}), execed())], /watchdog parent changed/));
  for (const [label, change, error] of [
    ['PID reuse', {start: '2000'}, /identity changed: start/], ['owner', {uid: 1001}, /identity changed: uid/],
    ['parent', {parent: 99}, /identity changed: parent/], ['CWD', {cwd: '/elsewhere'}, /fork CWD changed/],
    ['dead', {state: 'Z'}, /fork missing\/dead/],
  ]) await test(`fork follow-up ${label}`, () => refuses([fork(), observation(row(), execed(change))], error));
  await test('fork disappears: absence does not prove exec', () => refuses([fork(), single()], /fork missing\/dead/));
  await test('wrong inherited parent', () => refuses([observation(row(), inherited({parent: 90}))], /registered parent/));
  await test('wrong inherited owner', () => refuses([observation(row(), inherited({uid: 1001}))], /fork UID/));
  await test('wrong inherited CWD', () => refuses([observation(row(), inherited({cwd: '/elsewhere'}))], /fork CWD/));
  await test('wrong inherited argv', () => refuses([observation(row(), inherited({args: [...expected.args, '--extra']}))], /not inherited/));
  await test('child cannot predate registered parent', () => refuses([observation(row(), inherited({start: '999'}))], /predates/));
  await test('argv change without exec flag change is not a transition', () => refuses([fork(), observation(row(), inherited({args: ['/bin/true']}))], /argv\/flags changed/));
  await test('empty argv after exec is unknown', () => refuses([fork(), observation(row(), execed({args: []}))], /execed duplicate/));
  await test('historical observations without flags cannot be promoted', () => {
    const raw = fork(); raw.processes[1].stat = raw.processes[1].statAfter = '101 (historical) D 100';
    return refuses([raw], /invalid stat/);
  });
  for (const [label, change, error] of [
    ['PID reuse within collection', r => { r.statAfter = row({start: '9999'}).stat; }, /changed during collection: start/],
    ['UID within collection', r => { r.statusAfter = row({uid: 1001}).status; }, /UID changed/],
    ['parent within collection', r => { r.statAfter = row({parent: 99}).stat; }, /changed during collection: parent/],
    ['flags within collection', r => { r.statAfter = row({flags: 64}).stat; }, /changed during collection: flags/],
    ['argv within collection', r => { r.cmdlineAfter = '/bin/true\0'; }, /argv changed/],
    ['CWD within collection', r => { r.cwdAfter = '/elsewhere'; }, /CWD changed during collection/],
    ['unknown status', r => { r.status = null; }, /missing status/],
    ['mixed UIDs', r => { r.status = r.statusAfter = 'Uid:\t1000\t0\t1000\t1000\n'; }, /mixed/],
    ['unknown flags', r => { r.stat = r.statAfter = r.stat.replace('S 90 0 0 0 0 0', 'S 90 0 0 0 0 unknown'); }, /invalid stat/],
    ['unknown CWD', r => { delete r.cwd; }, /CWD changed/],
  ]) await test(label + ' retains full raw before refusal', () => { const raw = single(); change(raw.processes[0]); return refuses([raw], error); });
  await test('incomplete census', () => { const raw = single(); raw.processIDs.push(999); return refuses([raw], /incomplete/); });
  await test('registered process cannot substitute for missing discovery', () => { const raw = single(); raw.processIDs = []; return refuses([raw], /unlisted/); });
  await test('fork follow-up effective owner changes with real UID unchanged', () => {
    const raw = transition(); raw.processes[1].status = raw.processes[1].statusAfter = 'Uid:\t1000\t0\t1000\t1000\n';
    return refuses([fork(), raw], /fork mixed UIDs/);
  });
  await test('unrelated setuid process is fully observed, not a watchdog', async () => {
    const other = row({pid: 200, args: ['/usr/bin/unrelated']});
    other.status = other.statusAfter = 'Uid:\t1000\t0\t0\t0\n';
    const c = setup([observation(row(), other)]);
    a.equal((await checkWatchdog(c.options)).watchdogCount, 1);
    a.deepEqual(c.recorded[0].processes[1], other);
  });
  await test('unknown observation schema', () => { const raw = single(); raw.version = 2; return refuses([raw], /unknown observation/); });
  await test('collection errors retained before refusal', () => {
    const raw = single(); raw.errors.push({pid: 999, field: 'cmdline', code: 'EACCES', message: 'synthetic denied'});
    return refuses([raw], /collection error/);
  });
  await test('collector throw is persisted before refusal', async () => {
    const c = setup([], {collect: () => { throw Object.assign(new Error('synthetic I/O failure'), {code: 'EIO'}); }});
    await a.rejects(checkWatchdog(c.options), /collection error/);
    a.equal(c.recorded.length, 1); a.equal(c.recorded[0].errors[0].code, 'EIO');
  });
  await test('recorder I/O failure prevents every guard/acceptance', async () => {
    const c = setup([single()], {record: () => { throw new Error('synthetic durable write EIO'); }});
    await a.rejects(checkWatchdog(c.options), /durable write EIO/); a(!c.events.includes('guard'));
  });
  await test('guard rejection preserves raw and stops observation', () => refuses([single()], /resource guard refusal/, {guard: () => { throw new Error('resource guard refusal'); }}));
  await test('collector retains full synthetic reads and late exec child CWD', () => {
    const values = [row(), execed()];
    const io = {readdirSync: () => ['100', '101', 'self'],
      readFileSync: file => { const parts = file.split('/'), r = values.find(x => x.pid === Number(parts.at(-2))); return r[parts.at(-1)]; },
      readlinkSync: () => expected.root};
    const raw = collectProcesses({expected, tracked: [101], proc: '/synthetic-proc', io});
    a.deepEqual(raw.processIDs, [100, 101]); a.deepEqual(raw.errors, []);
    a.equal(raw.processes[1].cwd, expected.root); a.equal(raw.processes[1].stat, values[1].stat);
    a.equal(raw.processes[0].statusAfter, values[0].status);
  });
  await test('collector retains discovery and per-file I/O failures without asserting', () => {
    const fail = () => { throw Object.assign(new Error('synthetic denied'), {code: 'EACCES'}); };
    const raw = collectProcesses({expected, proc: '/synthetic-proc', io: {readdirSync: fail, readFileSync: fail, readlinkSync: fail}});
    a.equal(raw.processIDs, null); a(raw.errors.length >= 7); a.equal(raw.processes[0].stat, null);
  });
  await test('collector preserves original errors plus fresh boundary reads before complete decision', async () => {
    let lists = 0; const source = row();
    const missing = () => { throw Object.assign(Error('synthetic ENOENT'), {code: 'ENOENT'}); };
    const io = {readdirSync: () => ++lists === 1 ? ['100', '200'] : ['100'],
      readFileSync: file => file.split('/').at(-2) === '200' ? missing() : source[file.split('/').at(-1)],
      readlinkSync: () => expected.root, lstatSync: missing};
    const raw = collectProcesses({expected, proc: '/synthetic-proc', io});
    a.equal(raw.errors.length, 6); a.deepEqual(raw.processIDsAfter, [100]);
    a.equal(raw.absenceProbes[0].present, false); a.equal(raw.absenceProbes[0].error.code, 'ENOENT');
    a.equal(lists, 3); a.equal(raw.boundary.watchdog.stat, source.stat);
    const c = setup([raw]); const result = await checkWatchdog(c.options);
    a.equal(result.observations, 1); a.equal(result.activeCensus.status, 'COMPLETE_CURRENT');
    a.deepEqual(c.recorded[0], raw);
  });
  for (const [label, field, code] of [['fresh expected read', 'stat', 'ENOENT'],
    ['fresh permission', 'status', 'EACCES'], ['fresh I/O', 'cmdline', 'EIO'], ['closing list', 'list', 'EIO']]) {
    await test(`collector retains ${label} failure before boundary refusal`, async () => {
      let lists = 0, stats = 0; const source = row();
      const fail = () => { throw Object.assign(Error('synthetic '+code), {code}); };
      const io = {readdirSync: () => { lists++; if (field === 'list' && lists === 3) fail(); return ['100']; },
        readFileSync: file => { const name = file.split('/').at(-1); if (name === 'stat') stats++;
          if (stats >= 3 && field === name) fail(); return source[name]; }, readlinkSync: () => expected.root};
      const sample = collectProcesses({expected, proc: '/synthetic-proc', io});
      a.equal(sample.errors.length, 0); a(sample.boundary.errors.some(error => error.code === code));
      await refuses([sample], /error decision boundary/);
    });
  }
  await test('collector closing enumeration exposes newly present PID, never fabricates its row', async () => {
    let lists = 0; const source = row();
    const io = {readdirSync: () => ++lists === 1 ? ['100'] : ['100', '300'],
      readFileSync: file => source[file.split('/').at(-1)], readlinkSync: () => expected.root};
    const sample = collectProcesses({expected, proc: '/synthetic-proc', io});
    a.deepEqual(sample.processIDs, [100]); a.deepEqual(sample.boundary.processIDs, [100, 300]);
    a.equal(sample.processes.length, 1);
    const c = setup([sample, boundary(observation(row(), row({pid: 300, args: ['tool']})))]);
    a.equal((await checkWatchdog(c.options)).observations, 2);
  });
  await test('durable writer preserves exact raw and never overwrites', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'watchdog-census-control-'));
    try { const file = path.join(dir, 'raw.json'); writeObservation(file, fork());
      a.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), fork());
      a.throws(() => writeObservation(file, single()), {code: 'EEXIST'});
      a.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), fork());
      a.throws(() => writeObservation(path.join(dir, 'missing', 'raw.json'), single()), {code: 'ENOENT'});
    } finally { fs.rmSync(dir, {recursive: true, force: true}); }
  });
  console.log(`PASS watchdog census: ${passed} checks; transition controls are SYNTHETIC, guest allocations=0`);
})().catch(error => { console.error(error); process.exitCode = 1; });
