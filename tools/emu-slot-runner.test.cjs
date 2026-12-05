#!/usr/bin/env node
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const {weightFor, trySlots, admitted} = require('./emu-slot-runner.cjs');
const proc = require('./native-proc.cjs');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

if (process.argv[2] === 'worker') {
  const opts = JSON.parse(process.argv[3]);
  let abortTimer;
  if (opts.abortAfterMs) {
    const controller = new AbortController(); opts.signal = controller.signal;
    abortTimer = setTimeout(() => controller.abort(), opts.abortAfterMs);
  }
  admitted(opts).then(result => {
    clearTimeout(abortTimer);
    fs.writeFileSync(path.join(opts.run, 'done.json'), JSON.stringify(result));
    process.exitCode = result.exit;
  }).catch(e => { console.error(e); process.exitCode = 1; });
} else (async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-slot-test-'));
  const locks = [1, 2, 3].map(n => path.join(root, `slot-${n}.lock`));
  const children = [], held = [];
  const events = path.join(root, 'events.jsonl');
  fs.writeFileSync(events, '');
  const waitFor = async (predicate, label) => {
    const until = Date.now() + 12000;
    while (!predicate()) { assert(Date.now() < until, 'timeout: ' + label); await sleep(20); }
  };
  const fake = `const fs=require('node:fs'),cp=require('node:child_process');
    const [events,id,weight,gate,desc]=process.argv.slice(1);
    const log=kind=>fs.appendFileSync(events,JSON.stringify({kind,id,weight:+weight,pid:process.pid})+'\\n');
    log('start');
    if(desc==='yes') { const c=cp.spawn(process.execPath,['-e','setInterval(()=>{},1000)'],{stdio:'inherit'});
      fs.writeFileSync(gate+'.desc',String(c.pid)); c.unref(); }
    const t=setInterval(()=>{if(fs.existsSync(gate)){clearInterval(t);log('end');}},20);`;
  const rows = () => fs.readFileSync(events, 'utf8').trim().split('\n').filter(Boolean).map(s => JSON.parse(s));
  function start(id, memoryMiB, extra = {}) {
    const run = path.join(root, id); fs.mkdirSync(run);
    const gate = path.join(run, 'gate');
    const opts = {run, locks, memoryMiB, queueSeconds: 8, runtimeSeconds: 10, pollMs: 20,
      command: [process.execPath, '-e', fake, events, id, String(weightFor(memoryMiB)), gate, 'no'], ...extra};
    const child = cp.spawn(process.execPath, [__filename, 'worker', JSON.stringify(opts)], {stdio: ['ignore', 'pipe', 'pipe']});
    let output = '';
    child.stdout.on('data', b => { output += b; }); child.stderr.on('data', b => { output += b; });
    const closed = new Promise(resolve => child.on('close', (code, signal) => resolve({code, signal, output})));
    children.push({child, closed});
    return {child, gate, run, closed,
      started: () => rows().some(r => r.id === id && r.kind === 'start'),
      finish: () => fs.writeFileSync(gate, ''),
      result: () => JSON.parse(fs.readFileSync(path.join(run, 'done.json'), 'utf8'))};
  }
  function hold(indices) {
    const fds = indices.map(n => fs.openSync(locks[n - 1], 'a'));
    for (const fd of fds) assert.equal(cp.spawnSync('flock', ['-n', '3'], {stdio: ['ignore', 'ignore', 'inherit', fd]}).status, 0);
    const handle = {release() {for (const fd of fds.splice(0)) fs.closeSync(fd);}};
    held.push(handle); return handle;
  }
  async function done(worker, code = 0) {
    const closed = await worker.closed;
    assert.equal(closed.code, code, closed.output);
    const result = worker.result();
    if (result.receipt) {
      assert.equal(result.receipt.leaked, false);
      for (const pid of result.receipt.tracked) assert(!proc.alive(pid), `tracked PID ${pid} still alive`);
    }
    return result;
  }
  function allFree() {const h = trySlots(2, locks); assert(h, 'two locks leaked');
    const one = trySlots(1, locks); assert(one, 'third lock leaked'); one.release(); h.release();}
  const watchdog = setTimeout(() => {for (const {child} of children) child.kill('SIGTERM');}, 45000);
  try {
    assert.equal(weightFor(512), 1); assert.equal(weightFor(512.01), 2);
    for (const bad of [0, NaN, Infinity, -1]) assert.throws(() => weightFor(bad));
    // Historical all-slot one-shot fails; the new waiter starts only after release.
    const all = hold([1, 2]), last = hold([3]);
    assert.equal(trySlots(1, locks), null, 'old immediate admission control');
    const waiting = start('all-busy', 512);
    await sleep(250); assert(!waiting.started(), 'premature child under full occupancy');
    last.release(); await waitFor(waiting.started, 'progress after one slot frees');
    waiting.finish(); assert.deepEqual((await done(waiting)).slots, [3]); all.release(); allFree();
    console.log('PASS old one-shot refusal / new bounded wait progress');

    // Historical fixed-slot failure despite usable capacity. Real flock wait,
    // shortened to 0.1s because the failure is slot selection, not elapsed time.
    const third = hold([3]);
    assert.equal(cp.spawnSync('flock', ['-w', '0.1', '-E', '75', locks[2], 'true']).status, 75);
    const pair = start('pair12', 513);
    await waitFor(pair.started, 'pair 1+2 while 3 occupied');
    pair.finish(); assert.deepEqual((await done(pair)).slots, [1, 2]); third.release();
    // Exercise every possible pair, including nonadjacent 1+3.
    for (const [occupied, expected] of [[2, [1, 3]], [1, [2, 3]]]) {
      const busy = hold([occupied]); const w = start('pair-' + occupied, 1024);
      await waitFor(w.started, 'all pair combinations'); w.finish();
      assert.deepEqual((await done(w)).slots, expected); busy.release();
    }
    console.log('PASS old fixed-slot refusal / new any-combination admission');

    // Two-slot waiters may not retain the lone free slot between probes.
    const two = hold([2, 3]); const heavy = start('heavy-wait', 1024);
    await sleep(200); assert(!heavy.started());
    const light = start('light-progress', 512);
    await waitFor(light.started, 'light passes a waiting heavy request');
    assert(!heavy.started()); two.release();
    await waitFor(heavy.started, 'heavy progresses when two slots free');
    light.finish(); heavy.finish(); await done(light); await done(heavy); allFree();

    const concurrent = [start('mix-a', 1024), start('mix-b', 512), start('mix-c', 1024), start('mix-d', 512)];
    const remaining = new Set(concurrent);
    while (remaining.size) {
      await waitFor(() => [...remaining].some(w => w.started()), 'mixed concurrent progress');
      for (const w of remaining) if (w.started()) {w.finish(); remaining.delete(w);}
    }
    for (const w of concurrent) await done(w);
    let active = 0, maximum = 0;
    for (const row of rows()) {active += (row.kind === 'start' ? 1 : -1) * row.weight;
      maximum = Math.max(maximum, active); assert(active >= 0 && active <= 3, 'weighted capacity exceeded');}
    assert.equal(active, 0); assert.equal(maximum, 3); allFree();
    console.log('PASS maxweight3, no partial allocations, eventual concurrent progress');

    const blocked = hold([1, 2, 3]);
    const timeout = start('queue-timeout', 1024, {queueSeconds: 0.25});
    assert.equal((await done(timeout, 75)).status, 'queue-timeout'); assert(!timeout.started());
    const cancel = start('queue-cancel', 512);
    await sleep(200); cancel.child.kill('SIGTERM');
    assert.equal((await done(cancel, 130)).status, 'cancelled'); assert(!cancel.started());
    const abort = start('queue-abort', 1024, {abortAfterMs: 200});
    assert.equal((await done(abort, 130)).status, 'cancelled'); assert(!abort.started());
    blocked.release(); allFree();

    const running = start('active-cancel', 1024);
    await waitFor(running.started, 'active cancellation'); running.child.kill('SIGTERM');
    await done(running, 143); allFree();
    const activeAbort = start('active-abort', 512, {abortAfterMs: 600});
    await done(activeAbort, 143); assert(activeAbort.started()); allFree();
    const deadline = start('runtime-timeout', 512, {runtimeSeconds: 0.3});
    assert.equal((await done(deadline, 143)).receipt.terminated, 'deadline'); allFree();

    const descRun = path.join(root, 'descendant');
    const descendant = start('descendant', 512, {command: [process.execPath, '-e', fake,
      events, 'descendant', '1', path.join(descRun, 'gate'), 'yes']});
    await waitFor(() => fs.existsSync(descendant.gate + '.desc'), 'descendant spawned');
    const descendantPid = Number(fs.readFileSync(descendant.gate + '.desc', 'utf8'));
    await sleep(150); descendant.finish(); await done(descendant);
    assert(!proc.alive(descendantPid), 'descendant leaked'); allFree();
    const fail = start('exit7', 512, {command: [process.execPath, '-e', 'process.exit(7)']});
    await done(fail, 7); allFree();
    console.log('PASS queue timeout/cancel without child, active cancel/runtime deadline, descendant cleanup, exit propagation, no leaks');
  } finally {
    clearTimeout(watchdog);
    for (const h of held) h.release();
    for (const {child} of children) if (child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
    await Promise.all(children.map(c => c.closed));
    fs.rmSync(root, {recursive: true, force: true});
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
