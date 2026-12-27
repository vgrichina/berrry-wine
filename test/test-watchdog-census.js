'use strict';

const a = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {PF_FORKNOEXEC, PF_MEMALLOC_NOFS, collectProcesses, writeObservation, checkWatchdog} = require('../tools/watchdog-census.cjs');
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
const observation = (...processes) => ({version: 1, at: 'synthetic control', errors: [], processIDs: processes.map(x => x.pid), processes});
const single = () => observation(row());
const fork = () => observation(row(), inherited());
const transition = () => observation(row(), execed());
let passed = 0;
async function test(name, fn) { await fn(); passed++; console.log(`PASS ${name}`); }
function setup(samples, overrides = {}) {
  const recorded = [], events = [];
  let time = 0, index = 0;
  const options = {expected, deadline: 100, maxWaitMs: 50, maxObservations: 4, intervalMs: 1,
    now: () => time, monotonic: () => time, wait: async ms => { events.push('wait'); time += ms; },
    collect: async () => { events.push('collect'); return copy(samples[Math.min(index++, samples.length - 1)]); },
    record: async (raw, i) => { a.equal(i, recorded.length); recorded.push(copy(raw)); events.push('record'); },
    guard: () => { a.equal(events.at(-1), 'record', 'raw must precede guard/assertions'); events.push('guard'); }, ...overrides};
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
  // Authored bracketed procfs reads model Linux memalloc_nofs_save/restore,
  // without reading retained run evidence or creating a live process.
  function bracket(before, after) {
    return {...before, statAfter: after.stat, statusAfter: after.status,
      cmdlineAfter: after.cmdline, cwdAfter: after.cwd};
  }
  for (const [direction, from, to] of [['set', 0x400100, 0x440100], ['restore', 0x440100, 0x400100]]) {
    await test(`unrelated filesystem NOFS scope ${direction} preserves full raw flags`, async () => {
      a.equal(PF_MEMALLOC_NOFS, 0x40000);
      const unrelated = flags => row({pid: 200, start: '2000', args: ['tar', '-cf', '-'], flags});
      const sample = observation(row(), bracket(unrelated(from), unrelated(to)));
      const c = setup([sample]);
      a.equal((await checkWatchdog(c.options)).watchdogCount, 1);
      a.deepEqual(c.recorded, [sample]);
      a.notEqual(c.recorded[0].processes[1].stat, c.recorded[0].processes[1].statAfter);
    });
    await test(`registered watchdog NOFS scope ${direction} retains exact identity`, async () => {
      const sample = observation(bracket(row({flags: from}), row({flags: to})));
      const c = setup([sample]);
      a.equal((await checkWatchdog(c.options)).watchdogCount, 1);
      a.deepEqual(c.recorded, [sample]);
    });
  }
  await test('NOFS scope change on inherited child still needs witnessed exec', async () => {
    const sample = observation(row(), bracket(inherited(), inherited({flags: PF_FORKNOEXEC | PF_MEMALLOC_NOFS})));
    const c = setup([sample, transition()]);
    a.equal((await checkWatchdog(c.options)).transitions.length, 1);
    a.deepEqual(c.recorded, [sample, transition()]);
  });
  for (const [label, change, error] of [
    ['fork bit', {flags: PF_FORKNOEXEC | PF_MEMALLOC_NOFS}, /collection: flags/],
    ['other flag', {flags: PF_MEMALLOC_NOFS | 0x80000}, /collection: flags/],
    ['start', {flags: PF_MEMALLOC_NOFS, start: '2000'}, /collection: start/],
    ['parent', {flags: PF_MEMALLOC_NOFS, parent: 99}, /collection: parent/],
    ['UID', {flags: PF_MEMALLOC_NOFS, uid: 1001}, /UID changed/],
    ['argv', {flags: PF_MEMALLOC_NOFS, args: ['other']}, /argv changed/],
    ['CWD', {flags: PF_MEMALLOC_NOFS, cwd: '/elsewhere'}, /CWD changed/],
  ]) await test(`NOFS plus ${label} change still refuses with raw`, () =>
    refuses([observation(bracket(row(), row(change)))], error));
  await test('NOFS cannot hide clearing inherited fork bit during bracketed read', () =>
    refuses([observation(row(), bracket(inherited(), inherited({flags: PF_MEMALLOC_NOFS})))], /collection: flags/));
  await test('NOFS cannot excuse an already execed duplicate', () =>
    refuses([observation(row(), bracket(inherited({flags: 0}), inherited({flags: PF_MEMALLOC_NOFS})))], /genuine duplicate/));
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
