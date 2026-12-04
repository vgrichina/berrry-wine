'use strict';
// Finite authored Node processes only. Each scenario also has an outer watchdog.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const cp = require('node:child_process');
const np = require('../tools/native-proc.cjs');
const api = require('../tools/blood2-durable-launcher.cjs');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const now = () => Date.now() / 1000;
const [mode, run, variant] = process.argv.slice(2);
if (mode === 'descendant') {
  process.stdout.write('inherited stdout\n'); process.stderr.write('inherited stderr\n');
  process.send({pid: process.pid, token: np.token(process.pid)});
  setTimeout(() => process.exit(0), 2400);
} else if (mode === 'leader') {
  const p = cp.spawn(process.execPath, [__filename, 'descendant'], {stdio: ['ignore', 'inherit', 'inherit', 'ipc']});
  p.once('message', info => { fs.writeFileSync(path.join(run, 'identity.json'), JSON.stringify(info)); process.exit(0); });
  setTimeout(() => process.exit(91), 3200);
} else if (mode === 'scope') {
  const at = now();
  require('../tools/native-supervise.cjs').supervise(path.join(run, 'supervision'),
    [process.execPath, __filename, 'leader', run], {level: 'pgid', stdio: 'inherit', pollMs: 1800,
      deadline: at + 3, cleanup_deadline: at + 3.5, grace: 0.05}).catch(e => { console.error(e); process.exitCode = 1; });
} else if (mode === 'case') {
  scenario(run, variant).catch(e => { console.error(e); process.exitCode = 1; });
} else main().catch(e => { console.error(e); process.exitCode = 1; });

async function scenario(run, variant) {
  const at = now(), deadline = at + (variant === 'delay' ? 3.8 : 1.4);
  let child, result;
  try {
    if (variant === 'owner' || variant === 'owner-error') {
      const cfg = {command: variant === 'owner-error' ? [path.join(run, 'missing-executable')] :
        [process.execPath, '-e', 'console.log("owner stdout");console.error("owner stderr")'],
      fds: [], deadline: at + 0.3, cleanupDeadline: at + 5};
      fs.writeFileSync(path.join(run, 'durable-config.json'), JSON.stringify(cfg));
      child = cp.spawn(process.execPath, [require.resolve('../tools/blood2-durable-launcher.cjs'), 'owner', run],
        {stdio: ['ignore', 'pipe', 'pipe']});
      child.stdout.resume(); child.stderr.resume();
      const status = await new Promise(resolve => child.once('close', (exit, signal) => resolve({exit, signal})));
      assert.deepEqual(status, {exit: variant === 'owner-error' ? 1 : 0, signal: null});
      const owner = JSON.parse(fs.readFileSync(path.join(run, 'owner-complete.json')));
      assert.equal(owner.retainedActualWaits, variant === 'owner');
      assert.equal(owner.outcome, variant === 'owner' ? 'complete' : 'incomplete');
      assert.equal(owner.receipt.leaked, false);
      assert(child.stdout.readableEnded && child.stderr.readableEnded);
    } else if (variant === 'native') {
      const cfg = {command: [process.execPath, __filename, 'leader', run],
        fds: [], deadline: at + 0.3, cleanupDeadline: deadline};
      fs.writeFileSync(path.join(run, 'durable-config.json'), JSON.stringify(cfg));
      result = await api.runNative(run, cfg);
      assert.equal(result.native.outcome, 'incomplete');
      assert.equal(process.exitCode, 1); process.exitCode = 0;
    } else {
      const errorCase = variant === 'spawn-error' || variant === 'stream-error';
      child = cp.spawn(variant === 'spawn-error' ? path.join(run, 'missing-executable') : process.execPath,
        variant === 'normal' ? ['-e', 'console.log("normal stdout");console.error("normal stderr")'] :
          variant === 'stream-error' ? ['-e', 'setTimeout(()=>process.exit(0), 2400)'] :
            [__filename, 'scope', run], {stdio: ['ignore', 'pipe', 'pipe']});
      const retained = api.retain(child, run, 'native', deadline);
      if (variant === 'stream-error') setTimeout(() => child.stdout.destroy(Error('authored read failure')), 50);
      result = await retained;
      if (variant === 'normal' || variant === 'delay') {
        assert.equal(result.outcome, 'complete'); assert.equal(result.actualWait, true);
        assert.equal(result.stdoutEOF, true); assert.equal(result.stderrEOF, true);
      } else {
        assert.equal(result.outcome, 'incomplete'); assert.equal(result.actualWait, false);
        assert.equal(result.stdoutEOF, false); assert.equal(result.stderrEOF, false);
        assert.equal(result.exit, null);
        assert.equal(result.error, errorCase ? variant === 'spawn-error' ? 'child error' : 'output stream error' : 'output cleanup deadline');
        if (errorCase) assert(result.drainErrors.length > 0);
        assert.equal(result.processTree, 'unknown');
      }
      fs.copyFileSync(path.join(run, 'native-wait.json'), path.join(run, 'watchdog-wait.json'));
      const supervisor = {exit: 0, signal: null, leaked: false};
      assert.equal(api.completeOwner(run, supervisor), variant === 'hard' || errorCase ? 1 : 0);
      const owner = JSON.parse(fs.readFileSync(path.join(run, 'owner-complete.json')));
      assert.deepEqual(owner.receipt, supervisor, 'full native receipt retained even when output is incomplete');
    }
    const elapsed = now() - at;
    if (variant === 'hard' || variant === 'native') assert(elapsed < 1.9, 'caller bounded independently of inherited pipes');
    if (variant === 'hard' || variant === 'delay') {
      const receipt = JSON.parse(fs.readFileSync(path.join(run, 'supervision/receipt.json')));
      const info = JSON.parse(fs.readFileSync(path.join(run, 'identity.json')));
      assert.equal(receipt.leaked, false); assert(!receipt.tracked.includes(info.pid), 'original missing discovery finding retained');
      if (variant === 'hard') assert(np.alive(info.pid) && np.token(info.pid) === info.token, 'finite orphan still holds inherited pipes at caller deadline');
      console.log(JSON.stringify({variant, supervisorReceipt: receipt, orphan: info,
        orphanAliveAtCallerReturn: np.alive(info.pid) && np.token(info.pid) === info.token}));
      assert(fs.readFileSync(path.join(run, 'native.stdout.log'), 'utf8').includes('inherited stdout'));
      assert(fs.readFileSync(path.join(run, 'native.stderr.log'), 'utf8').includes('inherited stderr'));
    }
    console.log(JSON.stringify({variant, elapsed, result}));
  } finally {
    // Let the known finite fixture retire; identity checks protect cleanup if an assertion fails.
    const end = now() + 4;
    const file = path.join(run, 'identity.json');
    while (now() < end && fs.existsSync(file)) {
      const info = JSON.parse(fs.readFileSync(file));
      if (!np.alive(info.pid) || np.token(info.pid) !== info.token) break;
      await sleep(20);
    }
    if (fs.existsSync(file)) {
      const info = JSON.parse(fs.readFileSync(file));
      assert(!np.alive(info.pid) || np.token(info.pid) !== info.token, 'no live finite fixture remains');
    }
    if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    const directEnd = now() + 1;
    while (child?.pid && child.exitCode === null && child.signalCode === null && now() < directEnd) await sleep(10);
    if (child?.pid) assert(child.exitCode !== null || child.signalCode !== null, 'direct fixture reaped');
    if (result) {
      const recorded = JSON.parse(fs.readFileSync(path.join(run, 'native-wait.json')));
      assert.deepEqual(recorded, variant === 'native' ? result.native : result, 'late close cannot overwrite terminal receipt');
    }
  }
}
async function main() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'blood2-pipe-deadline-'));
  try {
    for (const variant of ['normal', 'delay', 'hard', 'native', 'spawn-error', 'stream-error', 'owner', 'owner-error']) {
      const dir = path.join(root, variant); fs.mkdirSync(dir);
      const p = cp.spawn(process.execPath, [__filename, 'case', dir, variant], {stdio: ['ignore', 'pipe', 'pipe']});
      let stdout = '', stderr = '', expired = false;
      p.stdout.on('data', b => stdout += b); p.stderr.on('data', b => stderr += b);
      const timer = setTimeout(() => { expired = true; p.kill('SIGKILL'); p.stdout.destroy(); p.stderr.destroy(); }, 7500);
      const result = await new Promise((resolve, reject) => {
        p.once('error', reject); p.once('close', (exit, signal) => resolve({exit, signal}));
      }).finally(() => clearTimeout(timer));
      assert(!expired, 'independent outer watchdog');
      assert.deepEqual(result, {exit: 0, signal: null}, stderr + stdout);
      assert(p.stdout.readableEnded && p.stderr.readableEnded);
      process.stdout.write(stdout);
    }
    console.log('PASS Blood2 output deadlines: normal EOF, inherited delayed EOF, incomplete hard deadline, production native caller');
  } finally { fs.rmSync(root, {recursive: true, force: true}); }
}
