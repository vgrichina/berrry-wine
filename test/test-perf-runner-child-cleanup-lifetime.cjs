#!/usr/bin/env node
'use strict';
// CPU-light process-lifetime regression. No engines, game data or network.
const assert = require('node:assert/strict');
const cp = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');

if (!process.argv.includes('--driver')) {
  // Independent finite watchdog: the driver may block in spawnSync. Its tiny
  // authored children also terminate independently after at most 800ms.
  const driver = cp.spawn(process.execPath, [__filename, '--driver'], { stdio: 'inherit' });
  const watchdog = setTimeout(() => {
    console.error('FAIL independent 8s watchdog');
    driver.kill('SIGKILL');
  }, 8000);
  driver.once('error', error => { clearTimeout(watchdog); throw error; });
  driver.once('exit', (code, signal) => {
    clearTimeout(watchdog);
    process.exitCode = signal ? 1 : code;
  });
} else {
  const filename = path.resolve(__dirname, '../tools/perf-warp-runner.cjs');
  const source = fs.readFileSync(filename, 'utf8');
  const realRequire = createRequire(filename);
  const job = { wasm: '/authored/unused.wasm', log: '/authored/unused.warp',
    engine: 'd8', executable: '/authored/unused-engine', expected: {} };
  let checks = 0, failures = 0;
  function test(name, fn) {
    try { fn(); checks++; console.log('PASS ' + name); }
    catch (error) { failures++; console.error('FAIL ' + name + ': ' + error.message); }
  }
  function load(spawn, killCode = 'EPERM') {
    const calls = [], directories = [];
    const fakeProcess = { env: process.env, platform: 'linux', kill(pid, signal) {
      // Controlled API fixture only: never forward a numeric ID to the OS.
      calls.push({ pid, signal });
      throw Object.assign(new Error('cleanup fixture ' + killCode), { code: killCode });
    } };
    const module = { exports: {} };
    const fakeFs = { ...fs, mkdtempSync(prefix) {
      const dir = fs.mkdtempSync(prefix); directories.push(dir); return dir;
    } };
    const require = name => name === 'node:child_process' ? { ...cp, spawnSync: spawn }
      : name === 'node:fs' ? fakeFs : realRequire(name);
    vm.runInThisContext('(function(require,module,exports,__filename,__dirname,process){' +
      source.replace(/^#![^\n]*\n/, '') + '\n})', { filename })(require, module, module.exports,
      filename, path.dirname(filename), fakeProcess);
    return { run() {
      try { return module.exports.runReplay(job); }
      finally {
        assert.ok(directories.length > 0);
        assert.ok(directories.every(dir => !fs.existsSync(dir)), 'temporary receipt directories retired');
      }
    }, calls };
  }

  for (const killCode of ['EPERM', 'EINVAL', 'ESRCH']) {
    for (const [label, child, message] of [
      ['exit', { status: 7, signal: null }, 'replay failed: 7; authored stderr'],
      ['timeout', { status: null, signal: 'SIGTERM', error: new Error('authored ETIMEDOUT') },
        'replay failed: authored ETIMEDOUT; authored stderr'],
      ['buffer', { status: null, signal: 'SIGTERM', error: new Error('authored ENOBUFS') },
        'replay failed: authored ENOBUFS; authored stderr'],
      ['signal', { status: null, signal: 'SIGTERM' }, 'replay failed: null; authored stderr'],
    ]) test(label + ' preserves primary error without stale group signal (' + killCode + ')', () => {
      const fixture = load(() => ({ pid: 424242, stdout: '', stderr: 'authored stderr', ...child }), killCode);
      let error;
      try { fixture.run(); } catch (caught) { error = caught; }
      assert.equal(error?.message, message);
      assert.deepEqual(fixture.calls, []);
    });
  }
  test('spawn failure without PID retains original error', () => {
    const fixture = load(() => ({ pid: 0, status: null, signal: null, stdout: '', stderr: '',
      error: new Error('authored ENOENT') }));
    assert.throws(() => fixture.run(), /replay failed: authored ENOENT;/);
    assert.deepEqual(fixture.calls, []);
  });

  for (const mode of ['exit', 'timeout', 'buffer']) test('actual Node ' + mode + ' is reaped before cleanup', () => {
    let returned;
    const fixture = load((_executable, _args, options) => {
      // Replace only execution at the process boundary: no production timeout
      // seam, no replay CLI, and no engine. All children have a finite lifetime.
      const script = mode === 'exit' ? 'process.stderr.write("authored stderr"); process.exit(7)'
        : mode === 'timeout' ? 'setTimeout(() => process.exit(91), 800)'
          : 'process.stdout.write("x".repeat(65536)); setTimeout(() => process.exit(92), 800)';
      returned = cp.spawnSync(process.execPath, ['-e', script], { ...options,
        timeout: mode === 'timeout' ? 100 : 2000,
        maxBuffer: mode === 'buffer' ? 1024 : options.maxBuffer });
      assert.ok(returned.pid > 0);
      if (process.platform === 'linux') {
        assert.equal(fs.existsSync('/proc/' + returned.pid), false, 'leader already reaped');
      }
      return returned;
    });
    let error;
    try { fixture.run(); } catch (caught) { error = caught; }
    console.log('LIFECYCLE ' + JSON.stringify({ mode, pid: returned.pid, status: returned.status,
      signal: returned.signal, error: returned.error?.code, reaped: process.platform === 'linux',
      postReturnSignals: fixture.calls.length }));
    assert.match(error?.message || '', /^replay failed:/);
    assert.equal(returned.status, mode === 'exit' ? 7 : null);
    if (mode !== 'exit') assert.equal(returned.error.code, mode === 'timeout' ? 'ETIMEDOUT' : 'ENOBUFS');
    assert.deepEqual(fixture.calls, []);
  });

  test('successful retained output and receipt verification unchanged', () => {
    const counts = { xcalls: 3, icalls: 0, mem: 0, memBytes: 0, insts: 1 };
    job.expected = { firstMark: 2, lastMark: 5, runCalls: 3, hash: [1, 2], counts };
    const result = { ok: true, hashMode: 'full', hash: { ok: true, recorded: [1, 2], replayed: [1, 2] },
      settings: [], flushed: false, looseMismatches: {}, firstMark: 2, lastMark: 5, runCalls: 3, marks: 4, counts };
    const nested = { engine: 'd8', executable: job.executable, status: 0, signal: null, error: null,
      stdout: 'WARP-RESULT ' + JSON.stringify(result) + '\n', stderr: 'CPURUN 123 456 0\n' };
    const stdout = JSON.stringify({ engine: 'd8', engineArgs: '', rep: 0,
      ...realRequire('./wasm-replay.js').shellResult(nested, 'd8') });
    const fixture = load((_executable, args) => {
      const receipt = args.find(arg => arg.startsWith('--process-receipt=')).split('=')[1];
      fs.writeFileSync(receipt, JSON.stringify(nested));
      return { pid: 424242, status: 0, signal: null, stdout, stderr: 'outer stderr' };
    });
    const got = fixture.run();
    assert.equal(typeof got?.then, 'undefined', 'caller contract remains synchronous');
    assert.equal(got.retained.stdout, stdout);
    assert.equal(got.retained.stderr, 'outer stderr');
    assert.equal(JSON.stringify(got.retained.nested), JSON.stringify(nested));
    assert.equal(got.observation.engineTermination.status, 'verified');
    assert.deepEqual(fixture.calls, []);
  });
  test('invalid success receipt remains rejected and temporary directory retired', () => {
    const fixture = load((_executable, args) => {
      fs.writeFileSync(args.find(arg => arg.startsWith('--process-receipt=')).split('=')[1], '{}');
      return { pid: 424242, status: 0, signal: null, stdout: '{}', stderr: '' };
    });
    assert.throws(() => fixture.run());
    assert.deepEqual(fixture.calls, []);
  });
  console.log(JSON.stringify({ passed: checks, failed: failures, engines: 0, osSignalsFromCleanup: 0 }));
  if (failures) process.exitCode = 1;
}
