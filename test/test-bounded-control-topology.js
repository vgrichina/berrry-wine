'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
const zlib = require('node:zlib');
const {setTimeout: delay} = require('node:timers/promises');
const {runJoined} = require('../tools/bounded-control-driver.cjs');
const {runQueuedControlled, createQueueClient} = require('../tools/bounded-control-queue.cjs');
const {exitStatus} = require('../tools/native-supervise.cjs');
const proc = require('../tools/native-proc.cjs');
const native = path.resolve(__dirname, '../tools/native-supervise.cjs');
const mode = process.argv[2], configFile = process.argv[3];

function register(directory) {
  fs.appendFileSync(path.join(directory, 'pids.jsonl'), JSON.stringify({pid: process.pid, token: proc.token(process.pid)}) + '\n');
}
async function until(check, ms = 5000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { const result = check(); if (result) return result; await delay(10); }
  throw Error('fixture wait deadline');
}
function json(file) { return JSON.parse(fs.readFileSync(file, 'utf8')); }
async function main() {
  if (mode === '--writer') {
    register(configFile);
    process.on('SIGTERM', () => {});
    process.stdout.write('inherited writer ready\n');
    fs.writeFileSync(path.join(configFile, 'writer-ready'), 'ready');
    setInterval(() => {}, 1000);
    return;
  }
  if (mode === '--guest') {
    register(configFile);
    if (process.argv[4] === 'inherited') {
      cp.spawn(process.execPath, [__filename, '--writer', configFile], {stdio: ['ignore', 1, 2]});
      await until(() => fs.existsSync(path.join(configFile, 'writer-ready')));
    }
    const lines = require('node:readline').createInterface({input: process.stdin});
    if (process.argv[4] === 'late-zero') process.on('SIGTERM', () => { lines.close(); process.stdin.destroy(); });
    lines.on('line', line => {
      const request = JSON.parse(line);
      fs.appendFileSync(path.join(configFile, 'accepted.jsonl'), JSON.stringify(request) + '\n');
      if (request.action === 'pending') return;
      process.stdout.write('[ctl] ' + JSON.stringify({id: request.id, ok: true,
        value: request.action === 'quit' ? {quitting: true} : {pong: true}}) + '\n');
      if (request.action === 'quit') { lines.close(); process.stdin.destroy(); }
    });
    return;
  }
  if (mode === '--legacy-queue') {
    register(configFile);
    await delay(700);
    // Historical queue admission checked only the inner report, not outer
    // failure. This process was launched before cancellation, not contacted
    // through a failed scope by the test harness.
    if (!fs.existsSync(path.join(configFile, 'inner-report.json')))
      fs.writeFileSync(path.join(configFile, 'queued.json'), JSON.stringify({action: 'after-outer-failure'}));
    return;
  }
  if (mode === '--legacy-route') {
    register(configFile);
    const report = await require('../tools/bounded-control-driver.cjs').runControlled({
      args: [__filename, '--guest', configFile], directory: path.join(configFile, 'guest-output'),
      timeoutMs: 4000, ackTimeoutMs: 1000, graceMs: 50
    }, async ({send, signal}) => {
      await send({action: 'ping'});
      cp.spawn(process.execPath, [__filename, '--legacy-queue', configFile], {stdio: ['ignore', 1, 2]});
      fs.writeFileSync(path.join(configFile, 'ready'), 'ready');
      while (!fs.existsSync(path.join(configFile, 'queued.json'))) await delay(10, undefined, {signal});
      await send(json(path.join(configFile, 'queued.json')));
      fs.writeFileSync(path.join(configFile, 'accepted'), String(Date.now()));
      await delay(3000, undefined, {signal});
    });
    fs.writeFileSync(path.join(configFile, 'inner-report.json'), JSON.stringify(report));
    process.exitCode = report.pass ? 0 : 1;
    return;
  }
  if (mode === '--controller') {
    const config = json(configFile);
    register(config.fixture);
    const abort = new AbortController();
    const timer = setInterval(() => {
      if (fs.existsSync(path.join(config.fixture, 'abort'))) abort.abort();
    }, 10);
    try { const report = await runQueuedControlled({...config, signal: abort.signal}); process.exitCode = report.pass ? 0 : 1; }
    finally { clearInterval(timer); }
    return;
  }
  if (mode === '--parent') {
    const config = json(configFile); register(config.fixture);
    const child = cp.spawn(process.execPath, [__filename, '--controller', configFile], {stdio: 'inherit'});
    const timer = setInterval(() => {
      if (fs.existsSync(path.join(config.fixture, 'lose-parent'))) process.exit(0);
    }, 10);
    child.on('exit', code => { clearInterval(timer); process.exitCode = code; });
    return;
  }
  if (mode === '--root') {
    const config = json(configFile); register(config.fixture);
    const child = cp.spawn(process.execPath, [__filename, '--parent', configFile], {stdio: 'inherit'});
    // Keep an actual ancestor alive while the controller loses its immediate
    // parent. The existing native owner still discovers and cleans this tree.
    child.on('exit', async () => {
      const report = await until(() => fs.existsSync(path.join(config.queueDirectory, 'report.json')) && json(path.join(config.queueDirectory, 'report.json')));
      process.exitCode = report.pass ? 0 : 1;
    });
    return;
  }

  const retained = process.argv.find(a => a.startsWith('--retain='))?.slice(9);
  const directory = retained ? path.resolve(retained) : fs.mkdtempSync(path.join(os.tmpdir(), 'bounded-topology-'));
  if (retained) fs.mkdirSync(directory, {recursive: false});
  const owned = [], results = [];
  try {
    for (const kind of ['normal', 'outer-term', 'driver-term', 'abort', 'client-abort', 'late-zero', 'parent-loss', 'inherited-writer']) {
      const fixture = path.join(directory, kind); fs.mkdirSync(fixture);
      const queueDirectory = path.join(fixture, 'queue');
      const config = {fixture, queueDirectory, args: [__filename, '--guest', fixture,
        kind === 'inherited-writer' ? 'inherited' : kind === 'late-zero' ? 'late-zero' : 'ordinary'],
      directory: path.join(fixture, 'output'), timeoutMs: 6000, ackTimeoutMs: 1000,
      graceMs: 100, maxLogBytes: 65536, maxReplyBytes: 8192};
      const file = path.join(fixture, 'config.json'); fs.writeFileSync(file, JSON.stringify(config));
      const epoch = Date.now() / 1000, receiptDirectory = path.join(fixture, 'native');
      const launch = ['-F', '-n', path.join(fixture, 'stage.lock'), process.execPath, native,
        receiptDirectory, String(epoch + 8), String(epoch + 11), '--grace=0.15',
        '--disk-path=/home', '--disk-min-free=8000000000', '--disk-poll-ms=250', '--',
        process.execPath, __filename, kind === 'parent-loss' ? '--root' : '--controller', file];
      const child = cp.spawn('flock', launch, {stdio: ['ignore', 'pipe', 'pipe']}); owned.push(child);
      let output = '';
      for (const stream of [child.stdout, child.stderr]) stream.on('data', data => {
        output += data; if (output.length > 65536) child.kill('SIGTERM');
      });
      const closed = new Promise(resolve => child.on('close', (code, signal) => resolve({code, signal})));
      await until(() => fs.existsSync(path.join(queueDirectory, 'ready.json')));
      const clientAbort = new AbortController();
      const client = createQueueClient(queueDirectory, {timeoutMs: 2000, pollMs: 10, signal: clientAbort.signal});
      assert.deepEqual(await client.send({action: 'ping'}), {pong: true});
      // Let the real native owner's process-table poll observe every writer.
      await delay(250);
      if (kind === 'normal') await client.finish();
      else if (kind === 'outer-term') child.kill('SIGTERM');
      else if (kind === 'driver-term') process.kill(json(path.join(queueDirectory, 'ready.json')).pid, 'SIGTERM');
      else if (kind === 'client-abort') {
        clientAbort.abort();
        await assert.rejects(createQueueClient(queueDirectory).send({action: 'after-failure'}), /queue cancelled/);
      }
      else fs.writeFileSync(path.join(fixture, kind === 'parent-loss' ? 'lose-parent' : 'abort'), 'now');
      const terminal = await until(() => fs.existsSync(path.join(queueDirectory, 'closed.json')) && json(path.join(queueDirectory, 'closed.json')), 1000);
      const refusedAt = Date.now();
      await assert.rejects(client.send({action: 'after-failure'}), /queue closed|finish submitted|client cancelled/);
      await assert.rejects(createQueueClient(queueDirectory).send({action: 'after-failure'}), /queue closed/);
      assert(Date.now() - refusedAt < 200, 'input refusal must not wait for cleanup');
      const close = await closed;
      const receipt = json(path.join(receiptDirectory, 'receipt.json'));
      const report = json(path.join(queueDirectory, 'report.json'));
      assert.equal(receipt.leaked, false, output);
      assert.equal(report.pass, kind === 'normal', JSON.stringify(report));
      assert.equal(close.code === 0, kind === 'normal', output);
      assert.equal(exitStatus(receipt) === 0, kind === 'normal', JSON.stringify(receipt));
      const pids = fs.readFileSync(path.join(fixture, 'pids.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
      for (const pid of new Set([...receipt.tracked, ...pids.map(p => p.pid)])) {
        assert(!proc.alive(pid), 'owned process still alive: ' + pid);
        // On this host the reaper must also remove the PID, not merely leave Z.
        await until(() => !proc.exists(pid));
      }
      assert.equal(cp.spawnSync('flock', ['-n', path.join(fixture, 'stage.lock'), 'true']).status, 0);
      const accepted = fs.readFileSync(path.join(fixture, 'accepted.jsonl'), 'utf8');
      assert(!accepted.includes('after-failure'));
      if (kind === 'normal') assert(accepted.includes('quit'));
      else { assert(!accepted.includes('quit')); assert(terminal.error); }
      if (kind === 'outer-term') {
        assert(receipt.events.some(e => e.kind === 'incoming-signal' && e.signal === 'SIGTERM' && e.siginfo === null));
        assert(report.events.some(e => e.event === 'incoming-signal' && e.sender === null));
      }
      if (kind === 'parent-loss') assert.match(report.error, /parent cancellation/);
      if (kind === 'late-zero') assert.equal(report.close.code, 0, 'later zero exit cannot erase cancellation');
      if (kind === 'inherited-writer') assert(report.pipes.some(p => !p.eof && !p.gzipFinished && !p.fsynced));
      else assert(report.pipes.every(p => p.eof && p.gzipFinished && p.fsynced));
      for (const pipe of report.pipes.filter(p => p.gzipFinished))
        zlib.gunzipSync(fs.readFileSync(path.join(config.directory, pipe.name + '.gz')));
      results.push({kind, pass: report.pass, close, pipes: report.pipes, nativeSignal: receipt.signal,
        nativeTermination: receipt.terminated, ownedProcesses: 0, lockReleased: true});
    }
    // Reproduce the unsupported caller boundary, under an independent finite
    // owner supplied by the test invocation. A pre-scheduled inner command
    // can still run after outer runJoined has already failed; no stale request
    // is sent by this test after cancellation.
    const legacy = path.join(directory, 'legacy'); fs.mkdirSync(legacy);
    const ac = new AbortController(), epoch = Date.now() / 1000;
    const inner = path.join(legacy, 'native');
    const joined = runJoined({command: 'flock', args: ['-n', path.join(legacy, 'lock'), process.execPath,
      native, inner, String(epoch + 1.5), String(epoch + 3), '--grace=0.1', '--', process.execPath, __filename, '--legacy-route', legacy],
    directory: path.join(legacy, 'outer'), timeoutMs: 4000, graceMs: 50, signal: ac.signal});
    await until(() => fs.existsSync(path.join(legacy, 'ready'))); ac.abort();
    const failed = await joined; const failedAt = Date.now();
    assert(!failed.pass); assert.equal(failed.close.signal, 'SIGTERM');
    assert(failed.pipes.every(p => !p.eof && !p.gzipFinished && !p.fsynced));
    await until(() => fs.existsSync(path.join(legacy, 'accepted')));
    assert(Number(fs.readFileSync(path.join(legacy, 'accepted'))) > failedAt);
    await until(() => fs.existsSync(path.join(inner, 'receipt.json')));
    const legacyReceipt = json(path.join(inner, 'receipt.json'));
    assert.equal(legacyReceipt.leaked, false);
    const legacyPids = fs.readFileSync(path.join(legacy, 'pids.jsonl'), 'utf8').trim().split('\n').map(JSON.parse);
    for (const pid of new Set([...legacyReceipt.tracked, legacyReceipt.receiver.pid, ...legacyPids.map(p => p.pid)]))
      await until(() => !proc.exists(pid));
    assert.equal(cp.spawnSync('flock', ['-n', path.join(legacy, 'lock'), 'true']).status, 0);
    console.log(JSON.stringify({cases: results, legacy: {outerFailed: true, inheritedEOF: false,
      prescheduledInputAfterFailure: true, ownedProcesses: 0}, topology: 'flock -F -> native-supervise -> queued driver -> guest -> inherited writer'}));
  } finally {
    await Promise.all(owned.map(child => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      const closed = new Promise(resolve => child.once('close', resolve));
      child.kill('SIGTERM'); return closed;
    }));
    if (!retained) fs.rmSync(directory, {recursive: true, force: true});
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
