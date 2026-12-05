'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

if (process.argv[2] === '--child') {
  const mode = process.argv[3];
  let count = 0, held = false;
  const hard = setTimeout(() => process.exit(4), 5000);
  function close() {
    clearTimeout(hard);
    process.stderr.write(JSON.stringify({ count, held }) + '\n');
    process.stdin.destroy();
  }
  process.on('SIGTERM', () => {
    if (mode === 'late') setTimeout(close, 250);
    else if (mode !== 'ignore-term') close();
  });
  require('readline').createInterface({ input: process.stdin }).on('line', line => {
    const q = JSON.parse(line); count++;
    if (q.cmd === 'keydown:65') held = true;
    if (q.cmd === 'keyup:65') held = false;
    if (mode === 'eof') { close(); return; }
    if (mode === 'timeout' || mode === 'ignore-term') return;
    const ok = mode !== 'negative' && !(mode === 'quit-error' && q.action === 'quit');
    const bytes = Buffer.from('[ctl] ' + JSON.stringify({ id: q.id, ok,
      value: { batch: count, label: 'é', held }, error: 'injected negative ACK' }) + '\n');
    function emit() {
      let i = 0;
      function part() {
        if (i < bytes.length) { process.stdout.write(bytes.subarray(i, ++i)); setImmediate(part); }
        else if (q.action === 'quit' && ok) close();
      }
      part();
    }
    if (mode === 'late') setTimeout(emit, 200); else emit();
  });
} else {
  const { openHomeworldController } = require('./homeworld-controller.cjs');
  const { createQueue } = require('./homeworld-command-queue.cjs');
  const { startControlSession } = require('../test/control-session.js');
  const { spawn } = require('child_process');
  const { EventEmitter } = require('events');
  const tick = () => new Promise(resolve => setImmediate(resolve));
  const frame = (id, cmd = { action: 'step', n: 1 }) => Buffer.from(JSON.stringify({ id, cmd }) + '\n');

  async function main() {
    const root = fs.mkdtempSync('/tmp/homeworld-controller-test-');
    const controllers = [], children = [], cases = [], observations = [];
    function track(child) {
      children.push(child);
      const observation = { pid: child.pid, close: null, stdoutEOF: false, stderrEOF: false };
      observations.push(observation);
      child.stdout.once('end', () => { observation.stdoutEOF = true; });
      child.stderr.once('end', () => { observation.stderrEOF = true; });
      child.once('close', (code, signal) => { observation.close = { code, signal }; });
      return child;
    }
    let serial = 0;
    async function open(mode = 'normal', extra = {}) {
      const directory = path.join(root, String(++serial));
      const events = [];
      let created, terminal;
      const { create: factory, ...overrides } = extra;
      const c = await openHomeworldController({ directory,
        prepare: async () => { events.push('prepare'); return { args: [__filename, '--child', mode] }; },
        admit: async () => { events.push('admit'); },
        verify: async () => {
          events.push('verify');
          assert(fs.existsSync(path.join(directory, 'queue', 'commands.jsonl')));
          assert(fs.existsSync(path.join(directory, 'wire')));
        },
        guard: () => {}, timeoutMs: 1000, lifetimeMs: 6000, killGraceMs: 400,
        terminal: v => { terminal = v; },
        create(args, options) {
          events.push('create');
          created = factory ? factory(args, options) : startControlSession(args, options);
          if (!factory) track(created.child);
          return created;
        }, ...overrides,
      });
      controllers.push(c);
      assert.deepEqual(events, ['prepare', 'admit', 'create', 'verify']);
      return { c, created, directory, terminal: () => terminal };
    }
    try {
      let admission = 0, creation = 0;
      await assert.rejects(openHomeworldController({ directory: path.join(root, 'prep-failure'),
        prepare() { throw Error('preparation failed'); }, admit() { admission++; },
        verify() {}, guard() {}, create() { creation++; },
      }), /preparation failed/);
      assert.equal(admission, 0); assert.equal(creation, 0);
      cases.push('preparation failure prevents admission and creation');

      const f = await open();
      assert.strictEqual(f.c.onOpened(f.created), f.c.onOpened(f.created));
      assert.equal(f.c.attachCount(), 1);
      assert.equal((await f.c.command('down', { cmd: 'keydown:65' })).held, true);
      assert.equal((await f.c.command('up', { cmd: 'keyup:65' })).held, false);
      assert.equal((await f.c.command('step', { action: 'step', n: 1 })).label, 'é');
      assert(fs.existsSync(path.join(f.directory, 'queue', 'reply-step.json')));
      assert(fs.readdirSync(path.join(f.directory, 'wire')).length > 0);
      assert(!fs.existsSync(path.join(f.directory, 'wire', 'reply-step.json')));
      await f.c.finish();
      assert.equal(f.c.state().controllerExit, 0);
      assert.equal(f.terminal().stdoutEOF, true); assert.equal(f.terminal().stderrEOF, true);
      await assert.rejects(f.c.command('after', { cmd: 'keydown:65' }));
      cases.push('actual split UTF8 ACKs, production input, distinct channels, attach once, explicit quit/EOF/close');

      const allocations = [];
      const strict = await open('normal', { guard(bytes) {
        assert(Number.isSafeInteger(bytes) && bytes >= 0, 'explicit nonnegative admission byte count');
        allocations.push(bytes);
      } });
      await strict.c.command('strict-step', { action: 'step', n: 1 });
      assert(fs.existsSync(path.join(strict.directory, 'queue', 'reply-strict-step.json')));
      await strict.c.finish();
      assert.equal(strict.c.state().controllerExit, 0);
      assert(allocations.includes(0), 'nonallocating setup, queue and rename boundaries checked');
      assert(allocations.some(n => n > 0), 'allocation sizes still checked');
      cases.push('strict sized admission guard accepts setup, queue, output, reply and quit boundaries');

      let refusedSession, refusedTerminal, refusalVerify = 0;
      const refusal = Error('strict zero-byte admission refused');
      await assert.rejects(open('normal', {
        guard(bytes) {
          assert(Number.isSafeInteger(bytes) && bytes >= 0);
          if (bytes === 0) throw refusal;
        },
        create(args, options) { refusedSession = startControlSession(args, options); track(refusedSession.child); return refusedSession; },
        verify() { refusalVerify++; },
        terminal(value) { refusedTerminal = value; },
      }), error => error === refusal);
      assert.equal(refusalVerify, 0);
      assert(refusedTerminal.close); assert(refusedTerminal.stdoutEOF); assert(refusedTerminal.stderrEOF);
      assert(!refusedSession.output().includes('[ctl]'), 'no dispatch after admission refusal');
      cases.push('strict zero-byte refusal remains fatal before verification and closes actual child with both EOFs');

      for (const mode of ['timeout', 'late', 'eof', 'negative', 'ignore-term']) {
        const f = await open(mode, { timeoutMs: mode === 'eof' ? 1000 : 120 });
        const a = f.c.command('a', { cmd: 'keydown:65' });
        const b = f.c.command('b', { cmd: 'keyup:65' });
        const settled = await Promise.allSettled([a, b]);
        assert(settled.every(x => x.status === 'rejected'), mode);
        await assert.rejects(f.c.finish());
        await f.c.closed;
        assert(f.c.state().failure);
        assert.equal(f.c.state().lastAcknowledgedId, null);
        assert.equal(f.c.state().pending.status, 'UNKNOWN');
        assert.equal(f.c.state().controllerExit, 1);
        assert(f.c.observed.close); assert(f.c.observed.stdoutEOF); assert(f.c.observed.stderrEOF);
        assert(!fs.existsSync(path.join(f.directory, 'queue', 'reply-a.json')));
        await assert.rejects(f.c.command('later', { action: 'step', n: 1 }));
        if (mode === 'late') assert(f.created.output().includes('[ctl]'), 'late ACK actually observed');
        if (mode !== 'ignore-term') {
          assert(f.created.output().includes('"count":1,"held":true'), 'no later keyup sent');
        } else assert.equal(f.c.observed.close.signal, 'SIGKILL');
        cases.push(mode + ': sticky failure, later commands/late success suppressed, actual close and both EOF');
      }
      const quit = await open('quit-error');
      await quit.c.command('held', { cmd: 'keydown:65' });
      await assert.rejects(quit.c.finish(), /negative ACK/);
      assert(quit.terminal().close); assert(quit.terminal().stdoutEOF); assert(quit.terminal().stderrEOF);
      assert.equal(quit.c.state().controllerExit, 1);
      cases.push('quit failure still independently observes close and both EOF; no guest keyup inferred');

      let verificationChild;
      await assert.rejects(open('normal', {
        create(args, options) { verificationChild = startControlSession(args, options); track(verificationChild.child); return verificationChild; },
        verify() { throw Error('read-only verification failed'); },
      }), /verification failed/);
      assert(verificationChild.child.exitCode !== null || verificationChild.child.signalCode !== null);
      cases.push('verification failure after attachment closes actual child before returning');

      const pausedDirectory = path.join(root, 'paused');
      let pausedSession;
      const paused = await openHomeworldController({ directory: pausedDirectory,
        prepare: () => ({ args: [__filename, '--child', 'normal'] }), admit() {}, guard() {},
        create(args, options) {
          pausedSession = startControlSession(args, options); track(pausedSession.child); return pausedSession;
        },
        async verify() {
          // Simulate an external queue producer while verification is pending.
          fs.appendFileSync(path.join(pausedDirectory, 'queue', 'commands.jsonl'), frame('external'));
          await new Promise(resolve => setTimeout(resolve, 100));
          assert(!pausedSession.output().includes('[ctl]'), 'no dispatch before verification');
        }, timeoutMs: 1000, lifetimeMs: 6000, killGraceMs: 400,
      });
      controllers.push(paused);
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => { clearInterval(poll); reject(Error('external queue reply missing')); }, 1500);
        const poll = setInterval(() => {
          if (fs.existsSync(path.join(pausedDirectory, 'queue', 'reply-external.json'))) {
            clearTimeout(timer); clearInterval(poll); resolve();
          }
        }, 10);
      });
      await paused.finish();
      cases.push('file queue admitted before verify, dispatch only after read-only verification');

      // Real child pipes are independently observed by track(). A facade drops
      // one end notification only for the controller, exposing close != EOF.
      for (const missing of ['stdout', 'stderr']) {
        const f = await open('normal', {
          create(args, options) {
            const s = startControlSession(args, options), child = track(s.child);
            const facade = new EventEmitter();
            facade.pid = child.pid; facade.kill = child.kill.bind(child);
            for (const name of ['stdout', 'stderr']) {
              facade[name] = new EventEmitter();
              for (const event of ['data', 'error', 'end']) {
                if (name !== missing || event !== 'end') child[name].on(event, (...v) => facade[name].emit(event, ...v));
              }
            }
            child.on('error', e => facade.emit('error', e));
            child.on('close', (...v) => facade.emit('close', ...v));
            return { ...s, child: facade };
          },
        });
        await assert.rejects(f.c.finish(), /without observed stdout\/stderr EOF/);
        assert.equal(f.c.observed[missing + 'EOF'], false);
        assert.equal(f.c.state().guestEOF, false);
        assert.equal(f.c.state().controllerExit, 1);
        assert(f.c.observed.close);
        cases.push('actual child close without controller ' + missing + ' EOF stays failed');
      }

      // Minimal session intentionally has no pre-existing child error handler.
      // The setup guard throws after creation; an asynchronous child fault must
      // still be handled while open() waits for actual close and drained pipes.
      let setupChild, setupFaultHandled = false, setupTerminal, guardCalls = 0;
      await assert.rejects(openHomeworldController({ directory: path.join(root, 'setup-error'),
        prepare: () => ({}), admit() {}, verify() {}, killGraceMs: 400,
        create() {
          setupChild = track(spawn(process.execPath, [__filename, '--child', 'normal'], { stdio: ['pipe', 'pipe', 'pipe'] }));
          setupChild.stdout.resume(); setupChild.stderr.resume();
          return { child: setupChild, send() { throw Error('unexpected dispatch'); } };
        },
        guard() {
          if (++guardCalls !== 2) return;
          assert(setupChild.listenerCount('error') > 0, 'child error handler precedes throwing setup');
          process.nextTick(() => { setupFaultHandled = setupChild.emit('error', Error('injected asynchronous child fault')); });
          throw Error('injected setup failure');
        },
        terminal(value) { setupTerminal = value; },
      }), /injected setup failure/);
      assert(setupFaultHandled); assert(setupTerminal.close);
      assert(setupTerminal.stdoutEOF); assert(setupTerminal.stderrEOF);
      cases.push('throwing setup owns asynchronous child error and awaits actual close/both EOF');

      // Queue contract tests exercise the maintained implementation directly.
      for (const [name, bytes, limits] of [
        ['invalid UTF8', Buffer.from([255, 10]), {}],
        ['duplicate', Buffer.concat([frame('a'), frame('a')]), {}],
        ['count', Buffer.concat([frame('a'), frame('b')]), { maxCommands: 1 }],
        ['bytes', frame('a'), { maxBytes: 2 }],
        ['line', Buffer.from('x'.repeat(65)), { maxLineBytes: 64 }],
        ['wrong input', frame('a', { cmd: 'keydown:65', action: 'input' }), {}],
      ]) {
        let sends = 0, stops = 0;
        const q = createQueue({ send() { sends++; }, publish() {}, stop() { stops++; }, ...limits });
        q.feed(bytes); assert(q.state().failure, name); assert.equal(sends, 0); assert.equal(stops, 1);
        q.feed(frame('later')); assert.equal(sends, 0); cases.push(name + ' bounded queue refusal');
      }
      let settle, published = 0, clock = 0;
      const q = createQueue({ now: () => clock, timeoutMs: 100,
        send: () => new Promise(resolve => { settle = resolve; }), publish() { published++; } });
      q.feed(frame('a')); clock = 101; settle({ batch: 9 }); await tick();
      assert(q.state().failure); assert.equal(published, 0);
      cases.push('absolute deadline suppresses ACK before timeout callback');

      let guardedAck, guardedClock = 0, crossDeadline = false, guardedSends = 0, guardedPublished = 0, guardedStops = 0;
      const guarded = createQueue({ now: () => guardedClock, timeoutMs: 100,
        guard() { if (crossDeadline) guardedClock = 100; },
        send() { guardedSends++; return new Promise(resolve => { guardedAck = resolve; }); },
        publish() { guardedPublished++; }, stop() { guardedStops++; },
      });
      guarded.feed(Buffer.concat([frame('first'), frame('second')]));
      guardedClock = 99; crossDeadline = true; guardedAck({ batch: 7 }); await tick();
      assert.match(guarded.state().failure, /ACK timeout/);
      assert.equal(guarded.state().pending.status, 'UNKNOWN');
      assert.equal(guarded.state().lastAcknowledgedId, null);
      assert.equal(guardedPublished, 0); assert.equal(guardedSends, 1); assert.equal(guardedStops, 1);
      guarded.feed(frame('later')); assert.equal(guardedSends, 1);
      cases.push('guard crossing absolute ACK deadline suppresses publication and subsequent dispatch');

      let ack;
      const publication = createQueue({ send: () => new Promise(resolve => { ack = resolve; }),
        publish() { throw Error('reply publication failed'); } });
      publication.feed(frame('ack')); ack({ batch: 200 }); await tick();
      assert.equal(publication.state().lastAcknowledgedBatch, 200);
      assert.equal(publication.state().pending.status, 'ACKNOWLEDGED');
      assert(publication.state().failure);
      cases.push('publication failure retains ACK evidence and terminal failure');
    } finally {
      for (const c of controllers) if (!c.observed.close) await c.abort();
      for (const child of children) {
        if (child.exitCode === null && child.signalCode === null) {
          child.kill('SIGKILL');
        }
        if (!observations.find(o => o.pid === child.pid).close) await new Promise(resolve => child.once('close', resolve));
      }
      fs.rmSync(root, { recursive: true, force: true });
      for (const child of children) assert.throws(() => process.kill(child.pid, 0), e => e.code === 'ESRCH');
      for (const observation of observations) {
        assert(observation.close); assert(observation.stdoutEOF); assert(observation.stderrEOF);
        observation.pidAbsent = true;
      }
      if (process.env.HOMEWORLD_TEST_CLEANUP) fs.writeFileSync(process.env.HOMEWORLD_TEST_CLEANUP, JSON.stringify(observations, null, 2));
    }
    const result = { passed: cases.length, cases, actualChildren: children.length,
      pids: children.map(c => c.pid), observations, allPidsAbsent: true, actualGuestRun: false };
    if (process.env.HOMEWORLD_TEST_REPORT) fs.writeFileSync(process.env.HOMEWORLD_TEST_REPORT, JSON.stringify(result, null, 2));
    console.log(JSON.stringify(result));
  }
  main().catch(e => { console.error(e); process.exitCode = 1; });
}
