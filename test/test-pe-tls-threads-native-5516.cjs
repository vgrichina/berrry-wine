'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawn } = require('node:child_process');
const fixture = require('./helpers/pe-tls-threads-5516.cjs');
const base = process.env.EVIDENCE_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'tls5516-native-'));
(async () => {
  assert.equal(process.versions.node.split('.')[0], '24');
  for (const serial of [true, false]) for (const callbacks of [false, true]) {
    const name = `${serial ? 'serial' : 'parallel'}-${callbacks ? 'callbacks' : 'static'}`;
    if (process.env.TLS_CASE && process.env.TLS_CASE !== name) continue;
    const dir = path.join(base, name); fs.mkdirSync(dir, { recursive: true });
    const exe = path.join(dir, 'TLS5516.EXE'); fs.writeFileSync(exe, fixture({ callbacks, rounds: 4 }).bytes);
    const args = ['test/run.js', '--exe=' + exe, '--no-build', '--wasm=' + path.resolve(process.env.QUERY_WASM || 'build/wine-assembly.wasm'),
      '--threads', ...(serial ? ['--threads-serial'] : []), '--quiet-api', '--quiet-blocks', '--no-renderer', '--no-audio',
      '--trace-api=OutputDebugStringA', '--max-seconds=30', '--max-batches=1000000', '--stuck-after=0'];
    const now = Date.now() / 1000;
    const p = spawn(process.execPath, ['tools/native-supervise.cjs', path.join(dir, 'native'), String(now + 40), String(now + 50), '--grace=2', '--', process.execPath, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = ''; p.stdout.on('data', b => stdout += b); p.stderr.on('data', b => stderr += b);
    const terminal = await new Promise((resolve, reject) => { p.once('error', reject); p.once('close', (code, signal) => resolve({ code, signal, stdoutEOF: p.stdout.readableEnded, stderrEOF: p.stderr.readableEnded })); });
    fs.writeFileSync(path.join(dir, 'stdout.log'), stdout); fs.writeFileSync(path.join(dir, 'stderr.log'), stderr);
    fs.writeFileSync(path.join(dir, 'terminal.json'), JSON.stringify({ terminal, args }, null, 2));
    const receipt = JSON.parse(fs.readFileSync(path.join(dir, 'native/receipt.json')));
    assert.equal(receipt.leaked, false); assert.equal(terminal.code, 0, stdout + stderr); assert(terminal.stdoutEOF && terminal.stderrEOF);
    for (const pid of receipt.tracked) assert.throws(() => process.kill(pid, 0), /ESRCH/);
    assert.doesNotMatch(stdout + stderr, /5516:FAIL:|CRASH|\[max-seconds\]/);
    assert.match(stdout, /5516:PASS/); assert.match(stdout, /\[Exit\] code=37/);
    console.log('PASS', name);
  }
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => { if (!process.env.EVIDENCE_DIR) fs.rmSync(base, { recursive: true, force: true }); });
