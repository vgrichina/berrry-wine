'use strict';

// Process-free: injected child events and synthetic PNGs exercise the maintained
// gameplay assertions, not a game, retained run, or emulator.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { PNG } = require('pngjs');
const { prepareOutput, runGameplay } = require('./test-dungeon-keeper-gameplay.js');

function image(kind, orange = 0, cameraChange = true) {
  const png = new PNG({ width: 640, height: 480 });
  for (let p = 0; p < 640 * 480; p++) {
    let rgb = [0, 0, 0];
    if (kind === 'menu' || kind === 'hover') rgb = p < 10000 ? [240, 240, 240] : [120, 20, 20];
    if (kind === 'hover' && p < 2000) rgb = [20, 140, 20];
    if ((kind === 'dungeon' || kind === 'tutorial') && p < 220000) {
      rgb = [40 + p % 16 * 8, 20 + (Math.floor(p / 16) % 16) * 8, 100];
      if (kind === 'tutorial' && cameraChange && orange > 3000 && p < 50000) rgb = [20, 30, 140];
    }
    const x = p % 640, y = Math.floor(p / 640);
    if (y >= 350 && x >= 140 && (y - 350) * 500 + x - 140 < orange) rgb = [200, 100, 20];
    png.data.set([...rgb, 255], p * 4);
  }
  return PNG.sync.write(png);
}

function injectedChild({ orange, cameraChange = true, exitCode = 0, signal = null, quitError = false, onExit }) {
  const child = new EventEmitter();
  child.pid = 424242; // synthetic identity, never a real process assertion
  child.stdout = new EventEmitter();
  child.stderr = new EventEmitter();
  let batch = 100; // Deliberately nonzero; the ledger must use replies, not sums.
  let menuProbes = 0, dungeonProbes = 0, quitCalls = 0, closed = false;
  let resolveClosed;
  const exited = new Promise(resolve => { resolveClosed = resolve; });
  const sent = [];
  const images = { black: image('black'), menu: image('menu'), hover: image('hover'),
    dungeon: image('dungeon'), tutorial: image('tutorial', orange, cameraChange) };
  const session = {
    child, exited, output: () => 'synthetic healthy child output',
    async send(command) {
      sent.push({ command: structuredClone(command), batch });
      child.stdout.emit('data', Buffer.from(`synthetic request ${sent.length}\n`));
      if (command.action === 'step') { batch += command.n; return { batch, ran: command.n, steps: command.n, frozen: true }; }
      if (command.action === 'eval') return { x: 172, y: 116 };
      if (command.action === 'png') {
        const name = path.basename(command.path, '.png');
        const kind = name === 'menu-probe' ? (++menuProbes === 1 ? 'black' : 'menu') :
          name === 'new-game-hover' ? 'hover' : name === 'dungeon-probe' ?
            (++dungeonProbes === 1 ? 'black' : 'dungeon') : 'tutorial';
        fs.writeFileSync(command.path, images[kind]);
        return { batch, frozen: true, path: command.path, bytes: images[kind].length };
      }
      return { queued: true, batch };
    },
    async quit() {
      quitCalls++;
      child.emit('exit', exitCode, signal);
      onExit();
      // Intentionally return before drain/close: the runner must join exited
      // even when an injected quit implementation only acknowledged the request.
      if (quitError) throw Error('synthetic quit reply failure');
      return exitCode;
    },
  };
  return { session, sent,
    reap() {
      child.stdout.emit('data', Buffer.from('final stdout after exit\n'));
      child.stderr.emit('data', Buffer.from('final stderr after exit\n'));
      child.stdout.emit('end');
      child.stderr.emit('end');
      closed = true;
      child.emit('close', exitCode, signal);
      resolveClosed(exitCode);
    },
    get closed() { return closed; }, get quitCalls() { return quitCalls; } };
}

async function exercise(root, name, options, expectedFailure) {
  const directory = path.join(root, name);
  const output = prepareOutput({ diagnosticsDir: directory });
  let notifyExit;
  const atExit = new Promise(resolve => { notifyExit = resolve; });
  const fake = injectedChild({ ...options, onExit() {
    assert(!fs.existsSync(path.join(directory, 'closure.json')), 'exit alone must not publish closure');
    notifyExit();
  } });
  let failure;
  let settled = false;
  const execution = runGameplay({ ...output, startSession(args, config) {
      assert(args.includes('--frozen'));
      assert(args.includes('--tick-ms-per-batch=100'));
      assert(args.includes('--no-build'));
      assert.equal(config.idPrefix, 'dk-game-');
      return fake.session;
    } }).catch(error => { failure = error; }).finally(() => { settled = true; });
  await atExit;
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(settled, false, 'quit/exit must not settle runner before close');
  assert(!fs.existsSync(path.join(directory, 'closure.json')));
  fake.reap();
  await execution;
  assert.equal(fake.quitCalls, 1);
  assert(fake.closed, 'runner must await child close (synthetic reaping)');
  if (expectedFailure) {
    assert.equal(failure.name, 'AssertionError');
    assert.match(failure.message, expectedFailure);
  } else assert.equal(failure, undefined);
  assert.match(fs.readFileSync(path.join(directory, 'stdout.log'), 'utf8'), /final stdout after exit\n$/);
  assert.equal(fs.readFileSync(path.join(directory, 'stderr.log'), 'utf8'), 'final stderr after exit\n');
  const closure = JSON.parse(fs.readFileSync(path.join(directory, 'closure.json')));
  assert.deepEqual(closure.exit, { code: Object.hasOwn(options, 'exitCode') ? options.exitCode : 0,
    signal: options.signal ?? null });
  assert.deepEqual(closure.close, closure.exit);
  assert.equal(closure.stdoutEnded, true);
  assert.equal(closure.stderrEnded, true);
  assert.equal(closure.failure?.message, failure?.message);
  assert.equal(closure.cleanupError, options.quitError ? 'synthetic quit reply failure' : null);
  const ledger = fs.readFileSync(path.join(directory, 'ledger.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
  assert.deepEqual(ledger.map(e => e.sequence), ledger.map((_, i) => i + 1));
  const requests = ledger.filter(e => e.kind === 'request');
  assert.deepEqual(requests.map(e => e.command), fake.sent.map(e => e.command));
  const replies = ledger.filter(e => e.kind === 'reply');
  assert.equal(replies.length, requests.length);
  for (let i = 0; i < fake.sent.length; i++) {
    const { command, batch } = fake.sent[i];
    assert.equal(replies[i].request, requests[i].request);
    assert.equal(replies[i].observedBatch, command.action === 'eval' ? null :
      command.action === 'step' ? batch + command.n : batch);
  }
  const captures = ledger.filter(e => e.kind === 'capture');
  assert.deepEqual(captures.filter(e => e.name === 'menu-probe').map(e => e.lastObservedBatch), [130, 140]);
  assert.deepEqual(captures.filter(e => e.name === 'dungeon-probe').map(e => e.lastObservedBatch), [180, 190]);
  assert.equal(captures.at(-1).stats.bottomOrange, options.orange);
  const down = requests.find(e => e.command === 'di-keydown:39');
  assert.equal(replies.find(e => e.request === down.request).observedBatch, 190);
  const up = requests.find(e => e.command === 'di-keyup:39');
  assert.equal(replies.find(e => e.request === up.request).observedBatch, 198);
  assert(ledger.some(e => e.kind === (options.quitError ? 'quit-error' : 'quit-complete')));
  return closure;
}

(async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dk-diagnostics-'));
  try {
    await exercise(root, 'tutorial-failure', { orange: 262 }, /the live level did not expose its tutorial UI/);
    await exercise(root, 'success', { orange: 6000 });
    await exercise(root, 'camera-failure', { orange: 6000, cameraChange: false }, /the dungeon did not advance into the tutorial/);
    await exercise(root, 'cleanup-failure', { orange: 262, quitError: true }, /the live level did not expose its tutorial UI/);
    await exercise(root, 'signal-close', { orange: 262, exitCode: null, signal: 'SIGTERM' }, /the live level did not expose its tutorial UI/);
    await exercise(root, 'nonzero-exit', { orange: 6000, exitCode: 7 }, /7/);
    const existing = path.join(root, 'existing');
    fs.mkdirSync(existing);
    fs.writeFileSync(path.join(existing, 'capture.png'), 'keep existing bytes');
    const file = path.join(root, 'file');
    fs.writeFileSync(file, 'keep file');
    const link = path.join(root, 'link');
    fs.symlinkSync(existing, link);
    for (const destination of ['', ' ', null, false, existing, file, link, path.join(root, 'missing-parent', 'child')]) {
      assert.throws(() => prepareOutput({ diagnosticsDir: destination }));
    }
    assert.deepEqual(fs.readdirSync(existing), ['capture.png']);
    assert.equal(fs.readFileSync(path.join(existing, 'capture.png'), 'utf8'), 'keep existing bytes');
    assert.equal(fs.readFileSync(file, 'utf8'), 'keep file');
    assert(fs.lstatSync(link).isSymbolicLink());
    console.log('PASS Dungeon Keeper diagnostics: original tutorial failure, success, cleanup failure, signal/nonzero close, exact batch ledger, pipe drain, existing-output protection (process-free)');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
})().catch(error => { console.error(error); process.exitCode = 1; });
