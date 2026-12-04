'use strict';
// Production Drakan callers, finite authored Node fixtures only. No game or Wine.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const cp = require('node:child_process');
const np = require('../tools/native-proc.cjs');
const api = require('../tools/drakan-menu-custody.cjs');
const now = () => Date.now() / 1000, sleep = ms => new Promise(r => setTimeout(r, ms));
const [mode, run, variant] = process.argv.slice(2);
const read = (dir, name) => JSON.parse(fs.readFileSync(path.join(dir, name + '.json')));
const save = (dir, name, value) => fs.writeFileSync(path.join(dir, name + '.json'), JSON.stringify(value));
if (mode === 'descendant') {
  console.log('inherited stdout'); console.error('inherited stderr');
  process.send({pid: process.pid, token: np.token(process.pid)});
  setTimeout(() => process.exit(0), 2400);
} else if (mode === 'leader') {
  const p = cp.spawn(process.execPath, [__filename, 'descendant'], {stdio: ['ignore', 'inherit', 'inherit', 'ipc']});
  p.once('message', info => { save(run, 'identity', info); process.exit(0); });
  setTimeout(() => process.exit(91), 3200);
} else if (mode === 'case') {
  scenario().catch(e => { console.error(e); process.exitCode = 1; });
} else main().catch(e => { console.error(e); process.exitCode = 1; });

async function scenario() {
  const at = now(), cleanupDeadline = at + (variant === 'delayed-eof' ? 3.5 : 1.4);
  let child, result, originalWrite, originalSync;
  try {
    if (variant.startsWith('owner-') || variant.startsWith('ready-')) {
      const supervisor = require('../tools/native-supervise.cjs'), originalSupervise = supervisor.supervise;
      const originalSpawn = cp.spawn;
      const good = {actualWait: true, stdoutEOF: true, stderrEOF: true, drainErrors: []};
      const receipt = {exit: 0, signal: null, leaked: false};
      const ready = variant.startsWith('ready-');
      if (!ready) {
        if (variant !== 'owner-missing') save(run, 'native-wait', variant === 'owner-incomplete' ? {...good, stdoutEOF: false} : good);
        if (variant === 'owner-malformed') fs.writeFileSync(path.join(run, 'native-wait.json'), '{');
        // Missing/malformed receipt cases still let the real watchdog stop promptly.
        if (variant === 'owner-missing' || variant === 'owner-watchdog') save(run, 'watchdog-armed', {});
      }
      let calls = 0;
      supervisor.supervise = async () => {
        calls++;
        if (variant === 'owner-missing') return receipt;
        if (variant === 'owner-error') throw Object.assign(Error('authored supervisor failure'), {receipt});
        return receipt;
      };
      if (ready || variant === 'owner-missing' || variant === 'owner-watchdog') cp.spawn = () => {
        child = originalSpawn(process.execPath, variant === 'owner-watchdog' ? [__filename, 'leader', run] :
          ['-e', variant === 'ready-exit' || variant === 'owner-missing' ?
            'process.exit(0)' : 'setTimeout(()=>process.exit(0),2400)'], {stdio: ['ignore', 'pipe', 'pipe']});
        return child;
      };
      save(run, 'durable-config', {fds: [], deadline: at + .7, cleanupDeadline});
      try { await api.main('owner', run); }
      finally { supervisor.supervise = originalSupervise; cp.spawn = originalSpawn; }
      const owner = read(run, 'owner-complete');
      const success = variant === 'owner-normal';
      assert.equal(process.exitCode, success ? 0 : 1); process.exitCode = 0;
      assert.equal(owner.outcome, success ? 'complete' : 'incomplete');
      assert.equal(owner.retainedActualWaits, success || variant === 'owner-error');
      assert.equal(calls, ready ? 0 : 1);
      if (!ready) assert.deepEqual(owner.receipt, receipt);
      if (ready) assert.match(owner.error, /watchdog setup incomplete/);
      if (variant === 'ready-stall' || variant === 'owner-watchdog') {
        assert.equal(read(run, 'watchdog-wait').outcome, 'incomplete');
        assert(now() - at < 1.9);
      }
      console.log(JSON.stringify({variant, elapsed: now() - at, owner}));
      return;
    }
    if (variant === 'native' || variant === 'native-normal' || variant === 'native-nonzero' || variant === 'native-spawn-error') {
      result = await api.runNative(run, {command: variant === 'native-normal' || variant === 'native-nonzero' ?
        [process.execPath, '-e', 'console.log("normal stdout");console.error("normal stderr");process.exitCode=' + (variant === 'native-nonzero' ? 7 : 0)] :
        variant === 'native-spawn-error' ? [path.join(run, 'absent-command')] : [process.execPath, __filename, 'leader', run],
      fds: [], deadline: at + .7, cleanupDeadline});
      assert.equal(process.exitCode, variant === 'native-normal' || variant === 'native-nonzero' ? 0 : 1); process.exitCode = 0;
    } else {
      child = cp.spawn(process.execPath, variant === 'normal' || variant === 'write-error' || variant === 'sync-error' ?
        ['-e', 'console.log("normal stdout");console.error("normal stderr")'] :
        variant === 'stream-error' ? ['-e', 'setTimeout(()=>process.exit(0),2400)'] : [__filename, 'leader', run],
      {stdio: ['ignore', 'pipe', 'pipe']});
      if (variant === 'write-error') { originalWrite = fs.writeSync; fs.writeSync = () => { throw Error('authored write failure'); }; }
      if (variant === 'sync-error') { originalSync = fs.fsyncSync; fs.fsyncSync = () => { throw Error('authored sync failure'); }; }
      const wait = api.retain(child, run, variant === 'watchdog' ? 'watchdog' : 'native', cleanupDeadline);
      // Restrict injected filesystem errors to the output descriptors; receipt publication must work.
      if (originalWrite || originalSync) {
        const common = require('../tools/native-supervisor-common.cjs'), originalSave = common.save;
        common.save = (...args) => {
          if (originalWrite) fs.writeSync = originalWrite;
          if (originalSync) fs.fsyncSync = originalSync;
          return originalSave(...args);
        };
        try { result = await wait; } finally { common.save = originalSave; }
      } else {
        if (variant === 'stream-error') setTimeout(() => child.stdout.destroy(Error('authored read failure')), 50);
        result = await wait;
      }
    }
    const complete = ['normal', 'native-normal', 'native-nonzero', 'delayed-eof'].includes(variant);
    assert.equal(result.outcome, complete ? 'complete' : 'incomplete');
    assert.equal(result.processTree, 'unknown');
    for (const fd of fs.readdirSync('/proc/self/fd')) {
      let target;
      try { target = fs.readlinkSync('/proc/self/fd/' + fd); }
      catch (e) { if (e.code === 'ENOENT') continue; throw e; }
      assert(!target.startsWith(run + '/') || !/\.(stdout|stderr)\.log$/.test(target), 'retention log fd closed');
    }
    if (complete) {
      assert(result.actualWait && result.stdoutEOF && result.stderrEOF);
      assert.deepEqual(result.drainErrors, []); assert.equal(result.exit, variant === 'native-nonzero' ? 7 : 0);
    } else if (['native', 'watchdog', 'hard'].includes(variant)) {
      assert.equal(result.actualWait, false); assert.equal(result.exit, null);
      assert.equal(result.stdoutEOF, false); assert.equal(result.stderrEOF, false);
      assert.equal(result.error, 'output cleanup deadline');
      if (child) assert(child.stdout.destroyed && child.stderr.destroyed, 'owned read pipes closed at deadline');
      assert(now() - at < 1.9, 'production wait bounded before finite inherited EOF');
      const info = read(run, 'identity');
      assert(np.alive(info.pid) && np.token(info.pid) === info.token, 'orphan still finite and alive at return');
      assert.match(fs.readFileSync(path.join(run, (variant === 'watchdog' ? 'watchdog' : 'native') + '.stdout.log'), 'utf8'), /inherited stdout/);
    } else assert(result.drainErrors.length > 0);
    console.log(JSON.stringify({variant, elapsed: now() - at, result}));
  } finally {
    if (originalWrite) fs.writeSync = originalWrite;
    if (originalSync) fs.fsyncSync = originalSync;
    if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    const directEnd = now() + 1;
    while (child?.pid && child.exitCode === null && child.signalCode === null && now() < directEnd) await sleep(10);
    if (child?.pid) assert(child.exitCode !== null || child.signalCode !== null, 'direct fixture reaped');
    const end = now() + 4, file = path.join(run, 'identity.json');
    while (now() < end && fs.existsSync(file)) {
      const info = read(run, 'identity');
      if (!np.alive(info.pid) || np.token(info.pid) !== info.token) break;
      await sleep(20);
    }
    if (fs.existsSync(file)) {
      const info = read(run, 'identity');
      if (np.alive(info.pid) && np.token(info.pid) === info.token) process.kill(info.pid, 'SIGKILL');
      assert(!np.alive(info.pid) || np.token(info.pid) !== info.token, 'finite descendant retired');
    }
    if (result) assert.deepEqual(read(run, variant === 'watchdog' ? 'watchdog-wait' : 'native-wait'), result, 'late close preserves terminal receipt');
  }
}
async function main() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'drakan-pipe-deadline-'));
  try {
    for (const variant of ['normal', 'delayed-eof', 'hard', 'native', 'native-normal', 'native-nonzero', 'native-spawn-error',
      'watchdog', 'stream-error', 'write-error', 'sync-error', 'owner-normal', 'owner-incomplete',
      'owner-missing', 'owner-malformed', 'owner-error', 'owner-watchdog', 'ready-exit', 'ready-stall']) {
      const dir = path.join(root, variant); fs.mkdirSync(dir);
      const p = cp.spawn(process.execPath, [__filename, 'case', dir, variant], {stdio: ['ignore', 'pipe', 'pipe']});
      let stdout = '', stderr = '', expired = false;
      p.stdout.on('data', b => stdout += b); p.stderr.on('data', b => stderr += b);
      const timer = setTimeout(() => { expired = true; p.kill('SIGKILL'); p.stdout.destroy(); p.stderr.destroy(); }, 6500);
      const status = await new Promise((resolve, reject) => {
        p.once('error', reject); p.once('close', (exit, signal) => resolve({exit, signal}));
      }).finally(() => clearTimeout(timer));
      assert(!expired, 'independent fixture watchdog: ' + variant);
      assert.deepEqual(status, {exit: 0, signal: null}, variant + '\n' + stderr + stdout);
      process.stdout.write(stdout);
    }
    console.log('PASS Drakan inherited-pipe deadline: 19 finite production caller/retention/owner/readiness cases');
  } finally { fs.rmSync(root, {recursive: true, force: true}); }
}
