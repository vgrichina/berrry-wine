'use strict';
// Authored process fixtures only: exercise the real run + watchdog + drain path.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const cp = require('node:child_process'), assert = require('node:assert/strict');
const c = require('../tools/native-supervisor-common.cjs');
const groups = require('../tools/native-supervisor-group-custody.cjs');
const supervisor = path.resolve(__dirname, '../tools/forsaken-supervisor.cjs');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const FLOOR = 1500000000, HEADROOM = 16 * 1024 * 1024;
// Whole-route bound: 20 Node processes including this parent, three control
// children, sibling, three (supervisor/watchdog/leader/descendant) groups and
// ordinary supervisor/watchdog/command. Each gets <=256KiB file writes,
// <=64 filesystem creations (4KiB each), and <=64KiB per output pipe.
// 20 * (256+256+128)KiB = 12.5MiB; 16MiB also covers directories/rounding.
// This reserves the FULL remaining bound at every sample, never credits deletes.
function resourceDecision(free) {
  assert(Number.isSafeInteger(free) && free >= FLOOR + HEADROOM,
    'fixture disk resource admission requires 1.5GB floor plus 16MiB output headroom');
}
let resources = null;
function guard() {
  const rows = ['/home', os.tmpdir()].map(file => {
    const s = fs.statfsSync(file);
    resourceDecision(s.bavail * s.bsize);
    return { file, bsize: s.bsize, bavail: s.bavail, blocks: s.blocks, free: s.bavail * s.bsize };
  });
  resources?.observe(rows);
  return rows;
}
// Fixture-only preload follows the real supervisor and watchdog through their
// ordinary spawn path. Production code and its global disk policy stay intact.
function installResourceBounds() {
  if (resources) return resources;
  let samples = 0, first = null, last = null, minimum = null;
  let fileBytes = 0, creations = 0, stdoutBytes = 0, stderrBytes = 0;
  resources = { observe(rows) {
    samples++; first ??= rows; last = rows;
    if (!minimum || rows.some(r => r.free < Math.min(...minimum.map(x => x.free)))) minimum = rows;
  }, summary() { return { pid: process.pid, samples, first, last, minimum, fileBytes, creations,
    stdoutBytes, stderrBytes, floor: FLOOR, headroom: HEADROOM }; } };
  guard(); // before any hook can create a child, directory, file or output
  const charge = bytes => { guard(); fileBytes += bytes; assert(fileBytes <= 256 * 1024, 'bounded fixture file output'); };
  const creation = () => { guard(); assert(++creations <= 64, 'bounded fixture filesystem creations'); };
  for (const name of ['mkdirSync', 'mkdtempSync']) {
    const original = fs[name]; fs[name] = function(...args) { creation(); return original.apply(this, args); };
  }
  const open = fs.openSync;
  fs.openSync = function(file, flags, ...args) {
    assert.equal(typeof flags, 'string', 'fixture uses explicit string open flags');
    if (/[wa+]/.test(flags)) creation();
    return open.call(this, file, flags, ...args);
  };
  for (const name of ['writeFileSync', 'writeSync']) {
    const original = fs[name];
    fs[name] = function(file, data, ...args) {
      // Conservative: count the whole input, even for an offset/length write;
      // Node versions that delegate writeFileSync to writeSync count it twice.
      charge(typeof data === 'string' ? Buffer.byteLength(data) : data.byteLength);
      return original.call(this, file, data, ...args);
    };
  }
  for (const name of ['renameSync', 'linkSync']) {
    const original = fs[name]; fs[name] = function(...args) { creation(); return original.apply(this, args); };
  }
  for (const name of ['spawn', 'spawnSync']) {
    const original = cp[name]; cp[name] = function(...args) {
      guard();
      // Requiring the actual entry file as a preload would cache it before
      // Node executes main. Fixture children install at their own entry instead.
      if (args[1]?.includes(__filename)) {
        const options = args[2] || {}, env = { ...(options.env || process.env) };
        env.NODE_OPTIONS = (env.NODE_OPTIONS || '').replace('--require=' + JSON.stringify(__filename), '').trim();
        args[2] = { ...options, env };
      }
      return original.apply(this, args);
    };
  }
  for (const name of ['stdout', 'stderr']) {
    const stream = process[name], write = stream.write;
    stream.write = function(data, ...args) {
      guard();
      const bytes = typeof data === 'string' ? Buffer.byteLength(data) : data.byteLength;
      if (name === 'stdout') stdoutBytes += bytes; else stderrBytes += bytes;
      assert((name === 'stdout' ? stdoutBytes : stderrBytes) <= 64 * 1024, 'bounded fixture ' + name);
      return write.call(this, data, ...args);
    };
  }
  return resources;
}
module.exports = { resourceDecision, guard };
if (require.main === module || process.env.NATIVE_LEADER_BOUNDED_5756 === '1') {
  guard();
  process.env.NATIVE_LEADER_BOUNDED_5756 = '1';
  const preload = '--require=' + JSON.stringify(__filename);
  if (!(process.env.NODE_OPTIONS || '').includes(preload))
    process.env.NODE_OPTIONS = ((process.env.NODE_OPTIONS || '') + ' ' + preload).trim();
  installResourceBounds();
}

if (require.main !== module) {
  // Test-only resource decisions can be tested without creating any fixture.
} else if (process.argv[2] === 'descendant') {
  process.on('SIGTERM', () => {});
  process.stdout.write('descendant stdout ready\n');
  process.stderr.write('descendant stderr ready\n');
  process.send({ pid: process.pid, startToken: c.token(process.pid) });
  setTimeout(() => process.exit(90), 12000); // independent fixture lifetime
} else if (process.argv[2] === 'leader') {
  const child = cp.spawn(process.execPath, [__filename, 'descendant'], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
  child.once('message', info => {
    publishReady(process.argv[3], info);
  });
  setTimeout(() => process.exit(91), 12000);
} else {
  (async () => {
    try {
      await fixtureControls();
      if (process.argv[2] !== '--fixtures-only') await main();
    } finally { console.log(JSON.stringify({ case: 'fixture-resource-samples', ...resources.summary() })); }
  })().catch(e => { console.error(e); process.exitCode = 1; });
}

function identity(info) {
  assert(info && Number.isSafeInteger(info.pid) && info.pid > 0 &&
    typeof info.startToken === 'string' && /^[0-9]+$/.test(info.startToken) && info.startToken !== '0',
  'positive PID and nonzero /proc start token required');
  return info;
}
function publishReady(out, info) {
  guard(); c.save(out, 'ready.json', identity(info));
}
function readIdentity(file) {
  try { return identity(c.readJSON(file)); }
  catch (cause) { throw new Error('identity publication: ' + file, { cause }); }
}
function readyIdentities(out, identities) {
  const found = {};
  for (const name of ['ready', 'native-pid', 'watchdog-armed']) {
    const file = path.join(out, name + '.json');
    if (!fs.existsSync(file)) return null;
    found[name] = readIdentity(file);
    if (!identities.some(info => info.pid === found[name].pid && info.startToken === found[name].startToken))
      identities.push(found[name]);
  }
  return found;
}
function cleanupOwned({ outputs, identities, children }, errors) {
  const attempt = (label, action) => {
    try { action(); } catch (cause) { errors.push(new Error('cleanup: ' + label, { cause })); }
  };
  // A bad/missing publication must never skip cached identities or ChildProcess
  // handles. No PID inference and no numeric process-group signals here.
  for (const out of outputs) for (const name of ['ready', 'native-pid', 'watchdog-armed']) {
    const file = path.join(out, name + '.json');
    attempt(file, () => {
      let info;
      try { info = c.readJSON(file); } catch (e) { if (e.code === 'ENOENT') return; throw e; }
      identity(info);
      identities.push(info);
      killIdentity(info);
    });
  }
  for (const info of identities) attempt('cached identity', () => killIdentity(info));
  for (const { child } of children) attempt('direct child ' + child.pid, () => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  });
}
function reportFailure(primary, errors) {
  if (primary) {
    if (errors.length) primary.cleanupErrors = errors;
    throw primary; // preserve the first assertion, including its original stack
  }
  if (errors.length) throw new AggregateError(errors, 'fixture cleanup failed');
}

async function until(predicate, ms, label) {
  const end = Date.now() + ms;
  while (Date.now() < end) { guard(); if (predicate()) return; await sleep(20); }
  throw Error('bounded wait failed: ' + label);
}
function killIdentity(info) {
  identity(info);
  try { if (c.token(info.pid) === info.startToken) process.kill(info.pid, 'SIGKILL'); }
  catch (e) { if (!['ENOENT', 'ESRCH'].includes(e.code)) throw e; }
}
function running(info) {
  try {
    if (c.token(info.pid) !== info.startToken) return false;
    return fs.readFileSync(`/proc/${info.pid}/stat`, 'utf8').split(') ').pop().split(' ')[0] !== 'Z';
  } catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return false; throw e; }
}
function ownedWriteSummary(root) {
  const files = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else {
        const bytes = fs.statSync(file).size;
        assert(bytes <= 256 * 1024, 'bounded owned metadata/log file');
        files.push({ name: path.relative(root, file), bytes });
      }
    }
  }
  walk(root);
  assert(files.length <= 20 * 64);
  assert(files.reduce((sum, f) => sum + f.bytes, 0) <= 20 * 256 * 1024);
  console.log(JSON.stringify({ case: 'owned-write-bound', files }));
}
async function fixtureControls() {
  guard();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'native-publication-controls-'));
  const children = [], identities = [], outputs = [], errors = [];
  const scope = { children, identities, outputs };
  let first = null;
  try {
    const out = path.join(root, 'publication'); fs.mkdirSync(out);
    const info = { pid: process.pid, startToken: c.token(process.pid) };
    // Intercept the exact open boundary, rather than hoping to win a real race.
    // The final pathname must stay invisible while the publisher has no bytes.
    const open = fs.openSync;
    let observed = false;
    fs.openSync = function(file, ...args) {
      const fd = open.call(this, file, ...args);
      try {
        if (String(file).startsWith(path.join(out, 'ready.json'))) {
          observed = true;
          assert.equal(readyIdentities(out, []), null, 'no readable identity at publication open');
          assert(!fs.existsSync(path.join(out, 'ready.json')), 'final name hidden until complete');
        }
      } catch (e) { fs.closeSync(fd); throw e; }
      return fd;
    };
    try { publishReady(out, info); } finally { fs.openSync = open; }
    assert(observed, 'publication open boundary exercised');
    assert.deepEqual(readIdentity(path.join(out, 'ready.json')), info);
    const cached = [];
    assert.equal(readyIdentities(out, cached), null, 'ready alone cannot imply other identities exist');
    assert.deepEqual(cached, [info], 'cache each verified identity before the next missing publication');
    c.save(out, 'native-pid.json', info);
    assert.equal(readyIdentities(out, cached), null, 'watchdog publication also required');
    c.save(out, 'watchdog-armed.json', info);
    assert(readyIdentities(out, cached));
    assert.equal(cached.length, 1, 'repeated polling does not duplicate identity pins');

    const partial = path.join(root, 'partial'), missing = path.join(root, 'missing');
    fs.mkdirSync(partial); fs.mkdirSync(missing);
    fs.writeFileSync(path.join(partial, 'ready.json'), '{');
    fs.writeFileSync(path.join(missing, 'ready.json.pending'), '{');
    assert.throws(() => readyIdentities(partial, []), e => e.cause instanceof SyntaxError && e.message.includes('ready.json'));
    assert.equal(readyIdentities(missing, []), null, 'unpublished partial pending file is not ready');
    for (const bad of [null, {}, { pid: -1, startToken: '1' }, { pid: 0, startToken: '1' },
      { pid: 1, startToken: '' }, { pid: 1, startToken: 1 }, { pid: 1, startToken: '0' }])
      assert.throws(() => killIdentity(bad), /positive PID/, 'invalid identities never reach token lookup/signalling');

    // Three independently finite real children cover each ownership source:
    // a receipt after the bad one, a cached pin, and a ChildProcess handle.
    for (let i = 0; i < 3; i++) {
      const child = cp.spawn(process.execPath, [__filename, 'descendant'], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
      const item = { child, closed: false };
      item.waited = new Promise(resolve => child.once('close', () => { item.closed = true; resolve(); }));
      child.once('error', e => { item.spawnError = e; });
      children.push(item);
      let pin;
      child.once('message', value => { pin = identity(value); });
      await until(() => pin || item.spawnError || item.closed, 2500, 'finite cleanup fixture handshake');
      assert(pin, String(item.spawnError || 'fixture exited before handshake'));
      item.info = pin;
    }
    outputs.push(partial, missing);
    c.save(partial, 'native-pid.json', children[0].info);
    identities.push(children[1].info);
    // A valid but stale pin must preserve this unrelated live process.
    c.save(partial, 'watchdog-armed.json', { ...info, startToken: info.startToken + '0' });
    const signalFailure = Error('authored direct-child kill failure');
    const fake = { child: { pid: 'authored', exitCode: null, signalCode: null, kill: () => { throw signalFailure; } } };
    // Keep the first two handles only for emergency teardown below: this call
    // must retire them through their receipt and cached identity respectively.
    cleanupOwned({ ...scope, children: [fake, children[2]] }, errors);
    await until(() => children.every(item => item.closed), 2500, 'cleanup continues through parse and signal failures');
    assert(children.every(item => !running(item.info)), 'all three real owned children retired');
    assert(running(info), 'stale receipt cannot signal unrelated live process');
    assert.equal(errors.length, 2);
    assert(errors[0].cause instanceof SyntaxError);
    assert.match(errors[0].message, /partial\/ready.json/);
    assert.equal(errors[1].cause, signalFailure);
    const assertion = new assert.AssertionError({ message: 'authored first assertion' });
    assert.throws(() => reportFailure(assertion, errors), e => e === assertion && e.cleanupErrors === errors);
    assert.throws(() => reportFailure(null, errors), e => e instanceof AggregateError && e.errors.length === 2);
    reportFailure(null, []);
    console.log(JSON.stringify({ case: 'deterministic-publication-cleanup', passed: true,
      partialPublicationRejected: true, missingPublicationNotReady: true, firstFailurePreserved: true,
      cleanupErrorsReported: errors.length, ownedChildrenRetired: children.length }));
  } catch (e) { first = e; }
  finally {
    const finalErrors = [];
    // Do not re-read deliberately corrupt fixtures during the control's own
    // teardown. These direct handles exist even when their handshake failed.
    cleanupOwned({ outputs: [], identities: [], children }, finalErrors);
    try { await until(() => children.every(item => item.closed), 14000, 'control fixtures retired'); }
    catch (e) { finalErrors.push(e); }
    try { ownedWriteSummary(root); fs.rmSync(root, { recursive: true, force: true }); } catch (e) { finalErrors.push(e); }
    reportFailure(first, finalErrors);
  }
}
function reusedIdentityControls() {
  // Kernel PID reuse is not forced on the host. Replay only /proc here;
  // the deadline and cancellation cases below use actual processes/signals.
  const rows = new Map(), signals = [];
  let duringScan = null;
  function row(pid, token, pgid = 100, session = 100, state = 'S') {
    const fields = Array(20).fill('0');
    fields[0] = state; fields[2] = pgid; fields[3] = session; fields[19] = token;
    rows.set(pid, `${pid} (authored fixture) ${fields.join(' ')}`);
  }
  const module = { exports: {} };
  require('node:vm').runInNewContext(fs.readFileSync(require.resolve('../tools/native-supervisor-group-custody.cjs'), 'utf8'), {
    module, require: name => name === 'node:fs' ? {
      readdirSync: () => { if (duringScan) { const action = duringScan; duringScan = null; action(); } return [...rows.keys()].map(String); },
      readFileSync: file => {
        const text = rows.get(Number(file.split('/')[2]));
        if (!text) throw Object.assign(Error('gone'), { code: 'ENOENT' });
        return text;
      }
    } : c,
    process: { platform: 'linux', kill: (...args) => signals.push(args) }
  });
  row(100, '10'); row(101, '11');
  const owner = module.exports.create({ pid: 100, startToken: '10' });
  rows.delete(100);
  assert.equal(owner.signal('SIGTERM'), true, 'observed member retains group custody');
  row(101, '99'); // same PID/group/session but a different member identity
  assert.equal(owner.signal('SIGKILL'), false, 'reused member cannot retain custody');
  row(100, '10'); row(101, '11');
  assert.equal(owner.signal('SIGKILL'), false, 'lost custody stays retired');
  const staleLeader = module.exports.create({ pid: 100, startToken: '999' });
  assert.equal(staleLeader.signal('SIGTERM'), false);
  rows.clear(); row(100, '10', 100, 999);
  assert.equal(module.exports.create({ pid: 100, startToken: '10' }).signal('SIGTERM'), false, 'wrong session refuses');
  rows.clear(); row(100, '10'); row(101, '11');
  const raced = module.exports.create({ pid: 100, startToken: '10' });
  rows.delete(100);
  duringScan = () => { row(101, '99'); row(102, '100'); };
  assert.equal(raced.signal('SIGKILL'), false, 'replacement during member enumeration cannot mint custody');
  assert.deepEqual(signals, [[-100, 'SIGTERM']], 'no signal to a reused or unverified group');
  console.log(JSON.stringify({ case: 'synthetic-reuse-controls', passed: true }));
}
async function main() {
  assert.equal(process.platform, 'linux', 'Linux /proc custody regression');
  guard();
  reusedIdentityControls();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'native-supervisor-leader-exit-'));
  const children = [], identities = [], outputs = [];
  const errors = [], scope = { children, identities, outputs };
  let deadlineFailure = null;
  const spawn = args => {
    if (deadlineFailure) throw deadlineFailure;
    const child = cp.spawn(process.execPath, args, { detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const item = { child, stdout: '', stderr: '', waited: null };
    child.stdout.on('data', b => item.stdout += b); child.stderr.on('data', b => item.stderr += b);
    item.waited = new Promise(resolve => child.once('close', (code, signal) => { item.closed = true; resolve({ code, signal }); }));
    child.once('error', cause => { errors.push(new Error('owned child ' + child.pid, { cause })); });
    children.push(item); return item;
  };
  // Finite independent cleanup also runs if an assertion fails mid-route.
  const cleanup = () => cleanupOwned(scope, errors);
  const timer = setTimeout(() => { deadlineFailure = Error('fixture scope exceeded 24 seconds'); cleanup(); }, 24000);
  let primary = null;
  try {
    const sibling = spawn(['-e', 'setTimeout(()=>{},24000)']);
    await new Promise((resolve, reject) => { sibling.child.once('spawn', resolve); sibling.child.once('error', reject); });
    const siblingInfo = { pid: sibling.child.pid, startToken: c.token(sibling.child.pid) };
    identities.push(siblingInfo);
    for (const bad of [{}, { ...siblingInfo, startToken: '0' }, { ...siblingInfo, pid: -siblingInfo.pid }]) {
      assert.equal(groups.create(bad).signal('SIGTERM'), false, 'unknown/mismatched identity refuses');
      assert(running(siblingInfo), 'identity refusal preserves real unrelated group');
    }
    for (const mode of ['deadline', 'cancel-file', 'cancel-signal']) {
    const out = path.join(root, mode); guard(); fs.mkdirSync(out);
    outputs.push(out);
    const recipe = { args: [process.execPath, __filename, 'leader', out], cwd: root, seconds: mode === 'deadline' ? 1.5 : 10 };
    guard(); fs.writeFileSync(path.join(out, 'recipe.json'), JSON.stringify(recipe));
    const owner = spawn([supervisor, 'run', out]);
    const file = name => path.join(out, name + '.json');
    let ready;
    await until(() => ready = readyIdentities(out, identities), 2500, 'all three complete process identities ready');
    const descendant = ready.ready, leader = ready['native-pid'];
    assert(running(descendant));
    if (mode === 'cancel-file') { guard(); fs.writeFileSync(file('cancel-request'), '{}'); }
    if (mode === 'cancel-signal') owner.child.kill('SIGTERM');
    await until(() => !fs.existsSync('/proc/' + leader.pid), 2500, 'direct leader reaped before KILL');
    assert(running(descendant), 'TERM-resistant descendant must still hold pipes after leader reaped');
    assert(!fs.existsSync(file('native-wait')), 'inherited pipes must prevent wait receipt before KILL');
    assert.equal(groups.create(leader).signal('SIGTERM'), false, 'uncaptured stale leader refuses');
    console.log(JSON.stringify({ case: mode, leaderReapedBeforeEscalation: true, descendantStillRunning: true }));
    await until(() => fs.existsSync(file('watchdog-exit')), 4500, 'watchdog escalation completed');
    // This assertion fails on the original production supervisor; cleanup is independent.
    await until(() => !running(descendant), 600, 'TERM-resistant descendant terminated by escalation');
    await until(() => fs.existsSync(file('supervisor-complete')), 1500, 'both drains and child wait receipts');
    assert.deepEqual(await owner.waited, { code: 0, signal: null }, owner.stderr);
    const native = c.readJSON(file('native-wait')), waited = c.readJSON(file('watchdog-wait'));
    const complete = c.readJSON(file('supervisor-complete'));
    assert(native.actualWait && native.stdoutEOF && native.stderrEOF);
    assert.deepEqual(native.drainErrors, []);
    assert(waited.actualWait && waited.stdoutEOF && waited.stderrEOF && waited.exit === 0);
    assert(complete.actualChildWaits && complete.bothEOF);
    assert.match(fs.readFileSync(path.join(out, 'native.stdout.log'), 'utf8'), /descendant stdout ready/);
    assert.match(fs.readFileSync(path.join(out, 'native.stderr.log'), 'utf8'), /descendant stderr ready/);
    assert(running(siblingInfo), 'unrelated sibling survives');
    assert.deepEqual(c.readJSON(file('watchdog-exit')).signals, ['TERM', 'KILL-if-still-owned']);
    if (mode !== 'deadline') assert(fs.existsSync(file('cancellation')) || mode === 'cancel-file');
    console.log(JSON.stringify({ case: mode, descendantTerminated: true, native, waited, complete, siblingPreserved: true }));
    }
    const out = path.join(root, 'ordinary'); guard(); fs.mkdirSync(out); outputs.push(out);
    guard(); fs.writeFileSync(path.join(out, 'recipe.json'), JSON.stringify({
      args: [process.execPath, '-e', 'console.log("ordinary");process.exitCode=7'], cwd: root, seconds: 2
    }));
    const ordinary = spawn([supervisor, 'run', out]);
    await until(() => fs.existsSync(path.join(out, 'supervisor-complete.json')), 2500, 'ordinary completion');
    assert.deepEqual(await ordinary.waited, { code: 0, signal: null });
    assert.equal(c.readJSON(path.join(out, 'native-wait.json')).exit, 7);
    assert.equal(c.readJSON(path.join(out, 'watchdog-exit.json')).reason, 'actual-native-wait');
    assert(c.readJSON(path.join(out, 'supervisor-complete.json')).bothEOF);
    console.log(JSON.stringify({ case: 'ordinary-nonzero', passed: true }));
  } catch (e) { primary = e; }
  finally {
    clearTimeout(timer); cleanup();
    try {
      // Wait for actual close and verified identities, even after an earlier
      // cleanup action failed. Leaders/descendants have independent deadlines.
      await until(() => children.every(x => x.closed) && identities.every(info => !running(info)), 14000, 'owned fixtures retired');
      await Promise.all(children.map(x => x.waited));
    } catch (cause) { errors.push(new Error('cleanup: fixture retirement', { cause })); }
    try { ownedWriteSummary(root); fs.rmSync(root, { recursive: true, force: true }); }
    catch (cause) { errors.push(new Error('cleanup: remove ' + root, { cause })); }
  }
  reportFailure(primary || deadlineFailure, errors);
}
