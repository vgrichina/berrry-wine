'use strict';
// Authored process fixtures only: exercise the real run + watchdog + drain path.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const cp = require('node:child_process'), assert = require('node:assert/strict');
const c = require('../tools/native-supervisor-common.cjs');
const groups = require('../tools/native-supervisor-group-custody.cjs');
const supervisor = path.resolve(__dirname, '../tools/forsaken-supervisor.cjs');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const guard = () => { const s = fs.statfsSync('/home'); assert(s.bavail * s.bsize >= 6000000000, '6GB free disk required'); };

if (process.argv[2] === 'descendant') {
  process.on('SIGTERM', () => {});
  process.stdout.write('descendant stdout ready\n');
  process.stderr.write('descendant stderr ready\n');
  process.send({ pid: process.pid, startToken: c.token(process.pid) });
  setTimeout(() => process.exit(90), 12000); // independent fixture lifetime
} else if (process.argv[2] === 'leader') {
  const child = cp.spawn(process.execPath, [__filename, 'descendant'], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'] });
  child.once('message', info => {
    guard(); fs.writeFileSync(path.join(process.argv[3], 'ready.json'), JSON.stringify(info), { flag: 'wx' });
  });
  setTimeout(() => process.exit(91), 12000);
} else {
  main().catch(e => { console.error(e); process.exitCode = 1; });
}

async function until(predicate, ms, label) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (predicate()) return; await sleep(20); }
  throw Error('bounded wait failed: ' + label);
}
function killIdentity(info) {
  if (!info) return;
  try { if (c.token(info.pid) === info.startToken) process.kill(info.pid, 'SIGKILL'); }
  catch (e) { if (!['ENOENT', 'ESRCH'].includes(e.code)) throw e; }
}
function running(info) {
  try {
    if (c.token(info.pid) !== info.startToken) return false;
    return fs.readFileSync(`/proc/${info.pid}/stat`, 'utf8').split(') ').pop().split(' ')[0] !== 'Z';
  } catch (e) { if (['ENOENT', 'ESRCH'].includes(e.code)) return false; throw e; }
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
  const spawn = args => {
    const child = cp.spawn(process.execPath, args, { detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const item = { child, stdout: '', stderr: '', waited: null };
    child.stdout.on('data', b => item.stdout += b); child.stderr.on('data', b => item.stderr += b);
    item.waited = new Promise(resolve => child.once('close', (code, signal) => resolve({ code, signal })));
    children.push(item); return item;
  };
  // Finite independent cleanup also runs if an assertion fails mid-route.
  const cleanup = () => {
    for (const out of outputs) for (const name of ['ready', 'native-pid', 'watchdog-armed']) {
      const file = path.join(out, name + '.json');
      if (fs.existsSync(file)) killIdentity(c.readJSON(file));
    }
    for (const info of identities) killIdentity(info);
    for (const { child } of children) if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
  };
  const timer = setTimeout(cleanup, 24000);
  try {
    const sibling = spawn(['-e', 'setTimeout(()=>{},24000)']);
    await new Promise(resolve => sibling.child.once('spawn', resolve));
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
    await until(() => fs.existsSync(file('ready')), 2500, 'descendant handler and both inherited pipes ready');
    const descendant = c.readJSON(file('ready')), leader = c.readJSON(file('native-pid'));
    identities.push(descendant, leader);
    const watchdog = c.readJSON(file('watchdog-armed'));
    identities.push(watchdog);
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
  } finally {
    clearTimeout(timer); cleanup();
    await Promise.all(children.map(x => x.waited));
    fs.rmSync(root, { recursive: true, force: true });
  }
}
