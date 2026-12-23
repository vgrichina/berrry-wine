'use strict';
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const assert = require('node:assert/strict');
const os = require('node:os');
const root = path.resolve(__dirname, '..');
const dir = process.argv[2] === 'receiver' ? process.argv[5] : null;
let fixtureRoot;
const native = require(root + '/tools/native-supervise.cjs');
const proc = require(root + '/tools/native-proc.cjs');
const observe = require(root + '/docs/perf/recipes/cave_story_en/supervisor-sender-20261222/receiver.cjs');
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

if (process.argv[2] === 'leaf') {
  const out = process.argv[3];
  process.on('SIGTERM', () => {
    write(out + '/leaf-term.json', {pid: process.pid, received: 'SIGTERM'});
    process.exit(0);
  });
  process.on('SIGINT', () => process.exit(2));
  write(out + '/leaf-ready.json', {pid: process.pid, token: proc.token(process.pid)});
  setTimeout(() => process.exit(8), 8000); // independent finite authored lifetime
} else if (process.argv[2] === 'receiver') {
  const [out, mode] = process.argv.slice(3);
  let audit, childClosed;
  const before = Object.fromEntries(['SIGTERM', 'SIGINT'].map(s => [s, process.listeners(s)]));
  const now = Date.now() / 1000;
  native.supervise(out + '/native', [process.execPath, __filename, 'leaf', out], {
    deadline: now + (mode === 'deadline' ? 1 : 5), cleanup_deadline: now + 7,
    grace: 0.5, pollMs: 20, stdio: ['ignore', 'pipe', 'pipe'],
    signalAudit: out + '/outgoing.jsonl',
    onChild(child) {
      child.stdout.resume(); child.stderr.resume();
      childClosed = new Promise(resolve => child.once('close', (code, signal) => resolve({
        code, signal, stdoutEOF: child.stdout.readableEnded, stderrEOF: child.stderr.readableEnded,
      })));
      assert(process.listenerCount('SIGTERM') > before.SIGTERM.length);
      assert(process.listenerCount('SIGINT') > before.SIGINT.length);
      fs.readdirSync('/proc/self/fd');
      const beforeFDs = fs.readdirSync('/proc/self/fd').length;
      audit = observe({file: mode === 'unwritable' ? out : out + '/incoming.jsonl',
        binary: mode === 'missing' ? out + '/absent.node' : dir + '/receiver-audit.node'});
      write(out + '/audit-install.json', {...audit.summary, beforeFDs,
        duringFDs: fs.readdirSync('/proc/self/fd').length});
      if (audit.summary.status !== 'READY') throw Error('receiver attribution unavailable: ' + audit.summary.reason);
    },
  }).then(async receipt => {
    const closed = await childClosed;
    audit.close(); audit.close();
    const afterListeners = Object.fromEntries(['SIGTERM', 'SIGINT'].map(s => [s, process.listeners(s)]));
    assert.deepEqual(afterListeners, before);
    write(out + '/joined.json', {receipt, closed, audit: audit.summary,
      afterFDs: fs.readdirSync('/proc/self/fd').length, listenersRestored: true});
  }).catch(async error => {
    const closed = await childClosed;
    audit?.close();
    write(out + '/joined.json', {receipt: error.receipt, closed, audit: audit?.summary, error: error.message});
    process.exitCode = error.receipt?.leaked === false ? 0 : 1;
  });
  if (mode === 'local-event') {
    (async () => {
      const until = Date.now() + 3000;
      while (!fs.existsSync(out + '/leaf-ready.json') && Date.now() < until) await pause(10);
      assert(fs.existsSync(out + '/leaf-ready.json'));
      // The same Node callback can run without an incoming OS signal. Do not
      // turn this callback into a fabricated SA_SIGINFO sender observation.
      process.emit('SIGTERM', 'SIGTERM');
    })().catch(error => { console.error(error); process.exitCode = 1; });
  }
} else {
  (async () => {
    if (process.platform !== 'linux') { console.log('SKIP Linux SA_SIGINFO'); return; }
    fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cave-receiver-'));
    // Explicit host-only provisioning before launching any fixture.
    require(root + '/tools/launcher-signal-audit.cjs').build(fixtureRoot + '/receiver-audit.node');
    const results = [];
    for (const mode of ['term', 'int', 'deadline', 'missing', 'unwritable', 'writefailure', 'local-event']) {
      const out = fixtureRoot + '/fixture-' + mode;
      fs.mkdirSync(out); // spent scope: never overwrite or reuse
      const child = cp.spawn(process.execPath, [__filename, 'receiver', out, mode, fixtureRoot], {stdio: ['ignore', 'pipe', 'pipe']});
      const sender = {pid: process.pid, uid: process.getuid(), token: proc.token(process.pid), bootId: proc.bootId()};
      let stderr = '';
      child.stdout.resume(); child.stderr.on('data', b => { stderr += b; });
      const closed = new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('close', (code, signal) => resolve({code, signal,
          stdoutEOF: child.stdout.readableEnded, stderrEOF: child.stderr.readableEnded}));
      });
      const watchdog = setTimeout(() => child.kill('SIGKILL'), 10000);
      try {
        if (['term', 'int', 'writefailure'].includes(mode)) {
          const until = Date.now() + 3000;
          while ((!fs.existsSync(out + '/leaf-ready.json') || !fs.existsSync(out + '/audit-install.json')) && Date.now() < until) await pause(10);
          assert(fs.existsSync(out + '/leaf-ready.json'), 'finite leaf readiness');
          assert.equal(JSON.parse(fs.readFileSync(out + '/audit-install.json')).status, 'READY');
          if (mode === 'writefailure') {
            fs.renameSync(out + '/incoming.jsonl', out + '/before-failure.jsonl');
            fs.mkdirSync(out + '/incoming.jsonl');
          }
          const signal = mode === 'int' ? 'SIGINT' : 'SIGTERM';
          write(out + '/known-send.json', {sender, receiverPID: child.pid, signal, at: new Date().toISOString()});
          assert.equal(child.kill(signal), true);
        }
        const outer = await closed;
        assert.deepEqual(outer, {code: 0, signal: null, stdoutEOF: true, stderrEOF: true}, stderr);
        const joined = JSON.parse(fs.readFileSync(out + '/joined.json'));
        const r = joined.receipt;
        assert.equal(r.leaked, false);
        for (const pid of [r.receiver.pid, ...r.tracked]) {
          assert.equal(proc.alive(pid), false, 'no owned survivor ' + pid);
          assert.equal(fs.existsSync('/proc/' + pid), false, 'owned process reaped ' + pid);
        }
        assert.equal(joined.closed.stdoutEOF, true); assert.equal(joined.closed.stderrEOF, true);
        // A provisioning failure can cancel before or after the small leaf
        // installs its handler. Both actual dispositions must join cleanly.
        if (['missing', 'unwritable'].includes(mode)) {
          assert((joined.closed.code === null && joined.closed.signal === 'SIGTERM') ||
            (joined.closed.code === 0 && joined.closed.signal === null));
        } else assert.deepEqual(joined.closed, {code: 0, signal: null, stdoutEOF: true, stderrEOF: true});
        assert.equal(joined.audit.disposed, true);
        if (['missing', 'unwritable', 'writefailure'].includes(mode)) {
          assert.equal(joined.audit.status, 'UNKNOWN');
          assert(joined.audit.reason);
          assert.equal(joined.audit.fsynced, mode === 'missing');
        } else {
          assert.equal(joined.audit.status, 'READY'); assert.equal(joined.audit.fsynced, true);
          assert.equal(joined.listenersRestored, true);
        }
        if (['term', 'int'].includes(mode)) {
          assert.equal(r.terminationCause.source, 'incoming-signal');
          const rows = fs.readFileSync(out + '/incoming.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
          const signals = rows.filter(row => row.event === 'signal');
          assert.equal(signals.length, 1);
          const row = signals[0];
          assert.equal(row.senderPID, sender.pid); assert.equal(row.senderUID, sender.uid);
          assert.equal(row.receiverPID, r.receiver.pid); assert.equal(row.receiverStartTicks, r.receiver.startToken);
          assert.equal(row.signalNumber, mode === 'term' ? 15 : 2); assert.equal(row.signalCode, 0);
          assert.equal(row.status, 'OBSERVED');
          assert.equal(JSON.parse(fs.readFileSync(out + '/leaf-term.json')).received, 'SIGTERM');
          assert.equal(r.events.find(e => e.kind === 'incoming-signal').siginfo, null, 'native receipt remains honest');
        } else if (mode === 'deadline') {
          assert.equal(r.terminationCause.source, 'runtime-deadline');
          assert.equal(joined.audit.records, 0);
          assert.equal(JSON.parse(fs.readFileSync(out + '/leaf-term.json')).received, 'SIGTERM');
        } else if (mode === 'local-event') {
          assert.equal(r.terminationCause.source, 'incoming-signal');
          assert.equal(joined.audit.records, 0, 'JS emit supplies no OS sender evidence');
          assert.equal(r.events.find(e => e.kind === 'incoming-signal').siginfo, null);
        } else if (mode !== 'writefailure') {
          assert.equal(r.terminationCause.source, 'child-observer'); assert(joined.error);
        } else assert.equal(r.terminationCause.source, 'incoming-signal');
        results.push({mode, pass: true, sender: ['term', 'int'].includes(mode) ? sender : null,
          receiver: r.receiver, cause: r.terminationCause, audit: joined.audit, noOwnedSurvivors: true, outer});
        console.log(JSON.stringify(results.at(-1)));
      } finally { clearTimeout(watchdog); }
    }
    console.log('PASS ' + results.length + ' host-only native receiver integration cases');
  })().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
    if (fixtureRoot) fs.rmSync(fixtureRoot, {recursive: true, force: true});
  });
}
