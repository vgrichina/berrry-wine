'use strict';
// Independently authored finite Node fixture; no emulator or retained-run input.
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const cp = require('node:child_process');
const {test} = require('node:test');
if (process.argv[2] === 'fixture') {
  fs.writeFileSync(process.argv[3], 'spawned', {flag: 'wx'});
  process.stdout.write('distinct stdout\n'); process.stderr.write('distinct stderr\n');
  setTimeout(() => process.exit(7), process.argv[4] === 'hold' ? 1800 : 80);
} else {
  const legacy = process.env.PREFLIGHT_5768_LEGACY === '1';
  const launch = legacy ? async config => {
    // Exact historical ordering: create child, then lazily open stream logs.
    const child = cp.spawn(config.command[0], config.command.slice(1), {stdio: ['ignore', 'pipe', 'pipe']});
    const closed = new Promise(resolve => child.once('close', resolve));
    child.stdout.resume(); child.stderr.resume();
    let error;
    try { require('../tools/native-command-log.cjs').createLogs(config.directory).append('outer', 'collision'); }
    catch (e) { error = e; }
    await closed;
    if (error) throw error;
  } : (...args) => require('../tools/native-owned-command.cjs').runOwnedCommand(...args);
  function setup(t) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'owned-command-5768-'));
    t.after(() => fs.rmSync(directory, {recursive: true, force: true}));
    return {directory, command: [process.execPath, __filename, 'fixture', path.join(directory, 'sentinel')],
      outputs: {stdout: 'stdout.log', stderr: 'stderr.log', receipt: 'terminal.json', sourcePins: 'source-pins.json', caller: 'outer.gz'},
      sources: [__filename], options: {level: 'pgid', grace: 0.05, pollMs: 10,
        deadline: Date.now() / 1000 + 2.5, cleanup_deadline: Date.now() / 1000 + 3.5}};
  }
  function noHandles(directory) {
    for (const fd of fs.readdirSync('/proc/self/fd')) {
      let target; try { target = fs.readlinkSync('/proc/self/fd/' + fd); } catch { continue; }
      assert(!target.startsWith(directory + '/'), 'owned descriptor still open: ' + target);
    }
  }
  test('all output roles are admitted before actual spawn; collisions preserve inode/bytes and close partial reservations', async t => {
    for (const role of ['caller', 'stdout', 'stderr', 'receipt', 'sourcePins']) {
      const c = setup(t), file = path.join(c.directory, c.outputs[role]);
      fs.writeFileSync(file, 'original collision bytes'); const before = fs.statSync(file);
      const spawn = cp.spawn; let actualSpawns = 0, failure;
      cp.spawn = (...args) => { actualSpawns++; return spawn(...args); };
      try { failure = await launch(c).then(() => assert.fail('collision must fail'), e => e); }
      finally { cp.spawn = spawn; }
      assert.equal(fs.existsSync(path.join(c.directory, 'sentinel')), false, 'spawned sentinel must be absent');
      assert.equal(actualSpawns, 0, 'no child may be created for a failed reservation');
      assert.match(failure.message, /exist|collision/i);
      assert.equal(fs.readFileSync(file, 'utf8'), 'original collision bytes');
      assert.equal(fs.statSync(file).ino, before.ino); noHandles(c.directory);
      if (!legacy) assert(fs.existsSync(path.join(c.directory, '.native-owned-command.claim')), 'failed reservation spends scope');
      if (!legacy && role === 'caller') {
        for (const partial of ['stdout.log', 'stderr.log', 'terminal.json', 'source-pins.json'])
          assert.equal(fs.statSync(path.join(c.directory, partial)).size, 0, 'partial reservation retained closed');
      }
      if (!legacy) await assert.rejects(launch(c), /exist|spent/i);
    }
  });
  if (!legacy) {
    test('duplicate normalized roles and conservative symlink policy refuse before child', async t => {
      for (const mode of ['duplicate', 'normalized', 'symlink', 'parent', 'native', 'native-symlink']) {
        const c = setup(t);
        if (mode === 'duplicate') c.outputs.stderr = c.outputs.stdout;
        if (mode === 'normalized') c.outputs.stderr = './stdout.log';
        if (mode === 'symlink') fs.symlinkSync('stdout.log', path.join(c.directory, 'stderr.log'));
        if (mode === 'parent') { const alias = c.directory + '-alias'; fs.symlinkSync(c.directory, alias); t.after(() => fs.unlinkSync(alias)); c.directory = alias; }
        if (mode === 'native') fs.mkdirSync(path.join(c.directory, 'native'));
        if (mode === 'native-symlink') fs.symlinkSync('unprobed-target', path.join(c.directory, 'native'));
        await assert.rejects(launch(c), /duplicate|basename|symlink|canonical|exist/i);
        assert(!fs.existsSync(path.join(c.directory, 'sentinel'))); noHandles(fs.realpathSync(c.directory));
      }
    });
    test('real nonzero child has PID/start, exit+close, both EOF, durable distinct logs and separate pins/receipt', async t => {
      const c = setup(t), r = await launch(c);
      assert.equal(r.native.exit, 7); assert.equal(r.native.leaked, false);
      assert(r.native.pid > 0 && r.native.targetScope.rootStartToken);
      assert.deepEqual(r.join, {exit: 7, signal: null, closed: true, stdoutEOF: true, stderrEOF: true});
      assert(r.logsSynced); assert.equal(r.failure, null); noHandles(c.directory);
      assert.equal(fs.readFileSync(path.join(c.directory, c.outputs.stdout), 'utf8'), 'distinct stdout\n');
      assert.equal(fs.readFileSync(path.join(c.directory, c.outputs.stderr), 'utf8'), 'distinct stderr\n');
      assert.deepEqual(JSON.parse(fs.readFileSync(path.join(c.directory, c.outputs.receipt))), r);
      assert(!fs.existsSync('/proc/' + r.native.pid), 'actual finite PID reaped');
      assert.equal(JSON.parse(fs.readFileSync(path.join(c.directory, c.outputs.sourcePins))).sources[0].sha256.length, 64);
      console.log('actual normal join ' + JSON.stringify(r));
    });
    test('missing binary and synchronous invalid spawn args close descriptors and spend scope', async t => {
      for (const mode of ['missing', 'invalid']) {
        const c = setup(t); c.command[0] = mode === 'missing' ? path.join(c.directory, 'missing-executable') : 'bad\0command';
        const e = await launch(c).then(() => assert.fail('failure required'), e => e);
        assert(e.receipt.failure); assert.equal(e.receipt.native?.pid ?? null, null);
        assert(!fs.existsSync(path.join(c.directory, 'sentinel'))); noHandles(c.directory);
        await assert.rejects(launch(c), /exist|spent/i);
        console.log('actual spawn failure ' + JSON.stringify(e.receipt));
      }
    });
    test('late output failure stops only owned finite child, preserves first error, and actually joins both EOF; primary deadline and cancellation still apply', async t => {
      // This sibling is independently finite and must exit naturally with 19.
      const sibling = cp.spawn(process.execPath, ['-e', 'setTimeout(()=>process.exit(19),2200)'], {stdio: ['ignore', 'pipe', 'pipe']});
      sibling.stdout.resume(); sibling.stderr.resume();
      const siblingJoin = new Promise(resolve => sibling.once('close', (exit, signal) => resolve({exit, signal})));
      for (const mode of ['write', 'deadline', 'cancel']) {
        const c = setup(t); c.command.push('hold');
        if (mode === 'deadline') c.options.deadline = Date.now() / 1000 + 0.3;
        const abort = new AbortController(); c.signal = abort.signal;
        let writes = 0;
        const seam = mode === 'write' ? {write(fd, bytes) {
          if (++writes === 2) throw Object.assign(Error('FIRST late output failure'), {code: 'EIO'});
          return fs.writeSync(fd, bytes);
        }} : {};
        const pending = launch(c, seam);
        if (mode === 'cancel') setTimeout(() => abort.abort(), 150);
        const r = await pending.then(r => r, e => e.receipt);
        assert(r.native.pid > 0 && r.native.targetScope.rootStartToken);
        assert.equal(r.native.leaked, false); assert(r.join.closed && r.join.stdoutEOF && r.join.stderrEOF);
        assert(r.native.signal); assert(r.logsSynced); noHandles(c.directory);
        assert(!fs.existsSync('/proc/' + r.native.pid), 'actual stopped finite PID reaped');
        if (mode === 'write') {
          assert.equal(writes, 2); assert(fs.existsSync(path.join(c.directory, 'sentinel')));
          assert.match(r.failure.message, /^FIRST/); assert.equal(r.failure.code, 'EIO');
          assert.equal(r.native.terminated, 'output failure');
          const bytes = fs.statSync(path.join(c.directory, 'stdout.log')).size + fs.statSync(path.join(c.directory, 'stderr.log')).size;
          assert(bytes > 0, 'one real output write precedes the late failure');
        }
        if (mode === 'deadline') assert.equal(r.native.terminated, 'deadline');
        if (mode === 'cancel') assert.equal(r.native.terminated, 'caller cancellation');
        assert.equal(sibling.signalCode, null, 'unrelated finite sibling must not be signalled');
        console.log('actual ' + mode + ' join ' + JSON.stringify(r));
      }
      assert.deepEqual(await siblingJoin, {exit: 19, signal: null});
      assert(sibling.stdout.readableEnded && sibling.stderr.readableEnded);
      console.log('actual sibling join ' + JSON.stringify({pid: sibling.pid, exit: sibling.exitCode,
        signal: sibling.signalCode, stdoutEOF: sibling.stdout.readableEnded, stderrEOF: sibling.stderr.readableEnded}));
    });
  }
}
