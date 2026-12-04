'use strict';
// Only authored, independently finite Node processes. No emulator or game.
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const cp = require('node:child_process');
const {supervise} = require('../tools/native-supervise.cjs');
const now = () => Date.now() / 1000;

if (process.argv[2] === 'descendant') {
  process.on('SIGTERM', () => {});
  process.stdout.write('descendant stdout\n');
  process.stderr.write('descendant stderr\n');
  process.send(process.pid);
  setTimeout(() => process.exit(90), 4000);
} else if (process.argv[2] === 'leader') {
  const child = cp.spawn(process.execPath, [__filename, 'descendant'], {stdio: ['ignore', 'inherit', 'inherit', 'ipc']});
  child.once('message', () => {
    if (process.argv[3] === 'sweep') setTimeout(() => process.exit(7), 200);
  });
  setTimeout(() => process.exit(91), 4500);
} else if (process.argv[2] === 'scope') {
  const mode = process.argv[3], run = process.argv[4];
  const slow = mode === 'slow-poll';
  supervise(run, [process.execPath, ...(slow ? ['-e', 'process.exit(7)'] : [__filename, 'leader', mode])], {
    level: 'pgid', stdio: 'inherit', pollMs: slow ? 1800 : 10, grace: 0.15,
    deadline: now() + (slow ? 0.8 : 0.9), cleanup_deadline: now() + (slow ? 1.3 : 2.5),
  }).then(r => console.log('receipt ' + JSON.stringify(r))).catch(e => { console.error(e); process.exitCode = 1; });
} else main().catch(e => { console.error(e); process.exitCode = 1; });

async function main() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'native-lifetime-'));
  try {
    for (const mode of ['deadline', 'sweep', 'slow-poll']) {
      const run = path.join(root, mode);
      const child = cp.spawn(process.execPath, [__filename, 'scope', mode, run], {stdio: ['ignore', 'pipe', 'pipe']});
      let stdout = '', stderr = '';
      child.stdout.on('data', b => stdout += b); child.stderr.on('data', b => stderr += b);
      const watchdog = setTimeout(() => child.kill('SIGKILL'), 5500);
      const waited = await new Promise((resolve, reject) => {
        child.once('error', reject);
        child.once('close', (code, signal) => resolve({code, signal}));
      }).finally(() => clearTimeout(watchdog));
      assert.deepEqual(waited, {code: 0, signal: null}, stderr);
      assert(child.stdout.readableEnded && child.stderr.readableEnded, 'both actual pipe EOFs');
      const r = JSON.parse(fs.readFileSync(path.join(run, 'receipt.json'), 'utf8'));
      assert.equal(r.leaked, false);
      assert(Date.parse(r.finishedAt) / 1000 < r.cleanupDeadline, 'poller must stop within cleanup deadline');
      if (mode === 'slow-poll') {
        assert.equal(r.exit, 7); assert.equal(r.terminated, null);
        assert(Date.parse(r.finishedAt) - Date.parse(r.startedAt) < 1200, 'ordinary exit cancels sleeping poll');
      } else {
        assert.match(stdout, /descendant stdout/); assert.match(stderr, /descendant stderr/);
        const term = r.events.find(e => e.kind === 'signal' && e.signal === 'SIGTERM');
        const kill = r.events.find(e => e.kind === 'signal' && e.signal === 'SIGKILL');
        assert(term && kill); assert(r.tracked.length >= 2);
        assert(kill.at - term.at < 0.45, 'leader exit must not postpone escalation');
        assert.equal(r.exit, mode === 'sweep' ? 7 : null);
        assert.equal(r.signal, mode === 'sweep' ? null : 'SIGTERM');
        for (const pid of r.tracked) {
          try { assert(['Z', 'X'].includes(require('../tools/native-proc.cjs').state(pid)), 'no live fixture'); }
          catch (e) { if (!['ENOENT', 'ESRCH'].includes(e.code)) throw e; }
        }
      }
      console.log(JSON.stringify({mode, waited, bothEOF: true, receipt: r}));
    }
    console.log('PASS native process lifetime (3 groups)');
  } finally { fs.rmSync(root, {recursive: true, force: true}); }
}
