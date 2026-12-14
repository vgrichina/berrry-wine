'use strict';
// Authored guest named-event caller fixture retirement; no games or PE input.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const wt = require('node:worker_threads');
const fixture = path.join(__dirname, 'test-named-event-caller-independent.js');
function token(pid) {
  try { const s = fs.readFileSync(`/proc/${pid}/stat`, 'utf8'); return s.slice(s.lastIndexOf(')') + 2).split(/\s+/)[19]; }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}
function revertedFixture(source) {
  const changes = [
    ["  (async () => {\n  let failure;\n", ''],
    ["  } catch (error) { failure = error; throw error; }\n  finally {\n    try { await c.shutdown(); }\n    catch (error) {\n      if (!failure) throw error;\n      console.error('Actor cleanup failed:', error);\n    }\n  }\n  })().catch(error => { console.error(error); process.exitCode = 1; });\n", "  } finally { c.shutdown(); }\n"],
    ["  let failure;\n  const failed = error => {\n    if (!failure) failure = error;\n    else console.error('Fixture cleanup failed:', error);\n  };\n  run().catch(failed).finally(async () => {\n    try { await c.shutdown(); }\n    catch (error) { failed(error); }\n    finally {\n      try { await a.close(); }\n      catch (error) { failed(error); }\n    }\n  }).then(() => {\n    if (failure) throw failure;\n    console.log('PASS', mode);\n  }).catch(error => { console.error(error); process.exitCode = 1; });", "  run().then(() => console.log('PASS', mode)).catch(e => { console.error(e); process.exitCode = 1; })\n    .finally(async () => { c.shutdown(); await a.close(); });"],
  ];
  for (const [from, to] of changes) {
    assert.equal(source.split(from).length, 2, 'unique exact owned cleanup hunk');
    source = source.replace(from, to);
  }
  return source;
}
function observe() {
  const file = process.env.CALLER_RETIRE_LOG;
  const emit = (kind, fields = {}) => fs.appendFileSync(file, JSON.stringify({pid: process.pid, tid: wt.threadId, kind, ...fields}) + '\n');
  emit('isolate', {start: token(process.pid)});
  process.on('exit', code => emit('terminal', {code}));
  let serial = 0;
  const Original = wt.Worker;
  wt.Worker = class extends Original {
    constructor(file, options) {
      super(file, options);
      const id = ++serial;
      const role = options?.workerData?.role || 'actor';
      emit('worker-created', {id, role, workerTid: this.threadId});
      this.once('exit', code => emit('worker-exit', {id, role, code}));
      const terminate = this.terminate;
      this.terminate = (...args) => {
        emit('terminate-call', {id, role});
        const actual = terminate.apply(this, args);
        const joined = actual;
        return joined.then(value => { emit('terminate-settled', {id, role}); return value; }, error => {
          emit('terminate-rejected', {id, role}); throw error;
        });
      };
    }
  };
  const fork = cp.fork;
  cp.fork = function(file, args, options) {
    const child = fork(file, args, {...options, stdio: ['ignore', 'pipe', 'pipe', 'ipc']});
    const start = token(child.pid);
    emit('child-created', {child: child.pid, start});
    for (const [stream, output] of [['stdout', process.stdout], ['stderr', process.stderr]]) {
      child[stream].on('data', b => output.write(b));
      child[stream].once('end', () => emit('child-eof', {child: child.pid, stream}));
    }
    child.once('exit', (code, signal) => emit('child-exit', {child: child.pid, code, signal}));
    child.once('close', (code, signal) => emit('child-close', {child: child.pid, code, signal}));
    return child;
  };
  // Observe actual authority-close order, without replacing provider behavior.
  const provider = require(process.env.PROVIDER || '../lib/named-event-authority.js');
  const close = provider.NamedEventAuthority.prototype.close;
  provider.NamedEventAuthority.prototype.close = function(...args) {
    emit('authority-close');
    return close.apply(this, args).then(value => { emit('authority-closed'); return value; });
  };
  if (process.env.CALLER_RETIRE_REVERT) {
    const Module = require('node:module');
    const ordinary = Module._extensions['.js'];
    Module._extensions['.js'] = function(m, file) {
      if (file !== fixture) return ordinary(m, file);
      const source = fs.readFileSync(file, 'utf8');
      m._compile(revertedFixture(source), file);
    };
  }
  if (process.env.CALLER_RETIRE_CLEANUP_FAILURE) {
    const shutdown = provider.NamedEventClient.prototype.shutdown;
    provider.NamedEventClient.prototype.shutdown = async function(...args) {
      await shutdown.apply(this, args);
      throw new Error('authored cleanup failure after actual join');
    };
  }
}
if (process.env.CALLER_RETIRE_LOG) observe();

function gaps(rows) {
  const missing = [];
  for (const r of rows.filter(r => r.kind === 'worker-created')) {
    const own = rows.filter(v => v.pid === r.pid && v.tid === r.tid);
    for (const kind of ['worker-exit', ...(r.role === 'actor' ? [] : ['terminate-settled'])]) {
      if (!own.some(v => v.id === r.id && v.kind === kind)) missing.push({...r, missing: kind});
    }
  }
  return missing;
}
async function childRun(out, name, args, env = {}) {
  const log = path.join(out, name + '.jsonl');
  const child = cp.spawn(process.execPath, ['-r', __filename, ...args], {
    env: {...process.env, NODE_OPTIONS: [process.env.NODE_OPTIONS || '', '-r', __filename].join(' '), CALLER_RETIRE_LOG: log, ...env}, stdio: ['ignore', 'pipe', 'pipe'],
  });
  const identity = {pid: child.pid, start: token(child.pid)};
  let stdout = '', stderr = '', exit;
  child.stdout.on('data', b => stdout += b);
  child.stderr.on('data', b => stderr += b);
  child.once('exit', (code, signal) => { exit = {code, signal}; });
  const timer = setTimeout(() => child.kill('SIGTERM'), 12000);
  const kill = setTimeout(() => child.kill('SIGKILL'), 14000);
  const closed = await new Promise((resolve, reject) => {
    child.once('error', reject); child.once('close', (code, signal) => resolve({code, signal}));
  }).finally(() => { clearTimeout(timer); clearTimeout(kill); });
  fs.writeFileSync(path.join(out, name + '.stdout'), stdout);
  fs.writeFileSync(path.join(out, name + '.stderr'), stderr);
  const rows = fs.readFileSync(log, 'utf8').trim().split('\n').map(s => JSON.parse(s));
  const result = {name, identity, exit, closed, bothEOF: child.stdout.readableEnded && child.stderr.readableEnded,
    identityRetired: token(identity.pid) !== identity.start, gaps: gaps(rows)};
  fs.writeFileSync(path.join(out, name + '.summary.json'), JSON.stringify(result, null, 2));
  assert.deepEqual(exit, closed); assert.equal(result.bothEOF, true); assert.equal(result.identityRetired, true);
  return {...result, rows, stdout, stderr};
}
function joined(r) {
  assert.deepEqual(r.gaps, [], JSON.stringify(r.gaps));
  for (const row of r.rows.filter(v => ['worker-exit', 'terminate-settled', 'authority-closed'].includes(v.kind))) {
    const terminal = r.rows.findIndex(v => v.pid === row.pid && v.tid === row.tid && v.kind === 'terminal');
    assert(terminal > r.rows.indexOf(row), 'actual join precedes owning isolate terminal');
  }
  for (const row of r.rows.filter(v => v.kind === 'child-created')) {
    const child = r.rows.filter(v => v.child === row.child);
    assert(child.some(v => v.kind === 'child-exit'));
    assert(child.some(v => v.kind === 'child-close'));
    for (const stream of ['stdout', 'stderr']) assert(child.some(v => v.kind === 'child-eof' && v.stream === stream));
    assert.notEqual(token(row.child), row.start);
  }
  for (const row of r.rows.filter(v => v.kind === 'authority-close')) {
    const own = r.rows.filter(v => v.pid === row.pid && v.tid === row.tid);
    const before = r.rows.indexOf(row);
    for (const client of own.filter(v => v.kind === 'worker-created' && v.role === 'client')) {
      assert(r.rows.findIndex(v => v.pid === row.pid && v.tid === row.tid && v.id === client.id && v.kind === 'terminate-settled') < before,
        'client joined before authority close');
    }
    assert(own.some(v => v.kind === 'authority-closed'));
  }
}
async function main() {
  if (process.platform !== 'linux') { console.log('SKIP Linux procfs observer'); return; }
  const external = process.env.EVIDENCE_DIR;
  const out = external || fs.mkdtempSync(path.join(os.tmpdir(), 'caller-retirement-5824-'));
  fs.mkdirSync(out, {recursive: true});
  try {
    if (process.argv[2] === '--baseline') {
      const r = await childRun(out, 'baseline', [fixture, 'suite'], {EVIDENCE_DIR: path.join(out, 'suite')});
      assert.equal(r.closed.code, 0); assert(r.gaps.length, 'actual authored baseline must expose missing join');
      console.log('PASS baseline actual missing joins', JSON.stringify(r.gaps)); return;
    }
    const r = await childRun(out, 'seven', [fixture, 'suite'], {EVIDENCE_DIR: path.join(out, 'suite')});
    assert.equal(r.closed.code, 0, r.stderr); joined(r);
    assert.equal((r.stdout.match(/^PASS (transport|malformed|qualification|reject-late-entry|ack-tick|ack-domain|ack-missing) [01]$/gm) || []).length, 7);
    const late = path.join(out, 'suite', 'late-entry.js');
    for (const [name, provider, failure, expected] of [
      ['cleanup-only', null, true, 1], ['primary-and-cleanup', late, true, 1],

    ]) {
      const control = await childRun(out, name, [fixture, 'transport'], {
        ...(provider ? {PROVIDER: provider} : {}),
        ...(failure ? {CALLER_RETIRE_CLEANUP_FAILURE: '1'} : {}),
      });
      assert.equal(control.closed.code, expected, control.stderr); joined(control);
      if (provider) assert.match(control.stderr, /domain lookup belongs to caller budget/);
      if (failure) assert.match(control.stderr, /authored cleanup failure after actual join/);
      assert.doesNotMatch(control.stderr, /UnhandledPromiseRejection/);
    }
    for (const [name, provider, failure] of [['worker-success', null, false], ['worker-primary', late, false], ['worker-primary-cleanup', late, true]]) {
      const control = await childRun(out, name, ['-e', `require(${JSON.stringify(__filename)}).workerActor().catch(e=>{console.error(e);process.exitCode=1;})`], {
        ...(provider ? {PROVIDER: provider, CALLER_ACTOR_EXPECTED: '1'} : {}),
        ...(failure ? {CALLER_RETIRE_CLEANUP_FAILURE: '1'} : {}),
      });
      assert.equal(control.closed.code, 0, control.stderr); joined(control);
      assert(control.rows.some(v => v.kind === 'worker-exit' && v.role === 'actor' && v.code === (provider ? 1 : 0)));
      if (provider) assert.match(control.stderr, /domain lookup belongs to caller budget/);
      assert.doesNotMatch(control.stderr, /UnhandledPromiseRejection/);
    }
    // Same fixture/observer; loader reverts exactly the owned actor/run cleanup hunks in
    // both parent and recursively loaded actors, leaving all assertions intact.
    const negative = await childRun(out, 'reverted', [fixture, 'transport'], {
      PROVIDER: late, CALLER_RETIRE_REVERT: '1',
    });
    assert.equal(negative.closed.code, 1, negative.stderr);
    assert.match(negative.stderr, /domain lookup belongs to caller budget/);
    assert(negative.gaps.some(v => v.role === 'client' && v.missing === 'terminate-settled'));
    console.log('PASS seven cases, primary/cleanup failures, actual Worker actor exits, exact cleanup-hunk reversion');
  } finally { if (!external) fs.rmSync(out, {recursive: true, force: true}); }
}
module.exports = {childRun, gaps, joined, workerActor, revertedFixture};
async function workerActor() {
  const {NamedEventAuthority} = require(process.env.PROVIDER || '../lib/named-event-authority.js');
  const a = new NamedEventAuthority();
  try {
    const w = new wt.Worker(fixture, {workerData: {independentActor: true, endpoint: a.endpoint}});
    const code = await new Promise((resolve, reject) => { w.once('exit', resolve); w.once('error', reject); });
    assert.equal(code, Number(process.env.CALLER_ACTOR_EXPECTED || 0));
  } finally { await a.close(); }
}
if (require.main === module) (process.argv[2] === '--worker-actor' ? workerActor() : main()).catch(e => { console.error(e); process.exitCode = 1; });
