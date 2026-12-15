'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawn } = require('node:child_process');
const root = path.resolve(__dirname, '..'), fixture = require('./helpers/shared-heap-snapshot-5672.cjs');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'heap6344-'));
  const exe = path.join(dir, 'guest.exe'), saved = path.join(dir, 's.wasnap');
  fs.writeFileSync(exe, fixture(true, true).bytes);
  console.log('6344 artifacts ' + dir);
  for (const mode of ['source', 'success', 'fail']) {
    const args = ['test/run.js', '--exe=' + exe, '--no-build', '--no-threads', '--quiet-api', '--quiet-blocks',
      '--no-renderer', '--no-audio', '--batch-size=1000', '--max-seconds=20', '--max-batches=200', '--clock=batch',
      '--tick-ms-per-batch=1', '--stuck-after=0', '--entropy-seed=6344',
      '--trace-api=OutputDebugStringA',
      mode === 'source' ? '--snapshot-save=5:' + saved : '--snapshot-load=' + saved];
    const child = spawn(process.execPath, args, { cwd: root, env: { ...process.env, HEAP6344_MODE: mode,
      NODE_OPTIONS: '--require=' + path.join(__dirname, 'helpers/shared-heap-owned-restore-6344.cjs') },
      stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = ''; child.stdout.on('data', b => stdout += b); child.stderr.on('data', b => stderr += b);
    const terminal = await new Promise((resolve, reject) => {
      child.once('error', reject); child.once('close', (code, signal) => resolve({ code, signal,
        stdoutEOF: child.stdout.readableEnded, stderrEOF: child.stderr.readableEnded }));
    });
    fs.writeFileSync(path.join(dir, mode + '.json'), JSON.stringify({ args, terminal, stdout, stderr }, null, 2));
    assert.equal(terminal.code, mode === 'fail' ? 1 : 0, stdout + stderr);
    assert.equal(terminal.signal, null); assert(terminal.stdoutEOF && terminal.stderrEOF);
    if (mode === 'fail') assert.match(stdout, /6344:populated-boot-memory-globals-instances-export-census-registry-session-rollback:PASS/);
    else { assert.match(stdout, /5644:PASS/); if (mode === 'success') assert.match(stdout, /6344:populated-boot-restore:PASS/); }
    console.log('PASS populated runtime ' + mode);
  }
  if (!process.env.HEAP6344_KEEP) fs.rmSync(dir, { recursive: true, force: true });
})().catch(error => { console.error(error); process.exitCode = 1; });
