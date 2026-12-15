'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawn } = require('node:child_process'), diagnostic = require('./helpers/tls-deadline-state-5652.cjs');
const base = process.env.EVIDENCE_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'tls-deadline-5652-'));
const selected = process.argv.find(a => a.startsWith('--case='))?.slice(7);
(async () => {
  assert.equal(process.versions.node.split('.')[0], '24');
  const wasm = path.resolve(process.env.QUERY_WASM || 'build/wine-assembly.wasm');
  for (const name of ['never-ready', 'success-on', 'success-off']) {
    if (selected && name !== selected) continue;
    const success = name !== 'never-ready', enabled = name !== 'success-off';
    const dir = path.resolve(base, name); fs.mkdirSync(dir, { recursive: true });
    const workers = path.join(dir, 'workers'); fs.mkdirSync(workers);
    const reads = path.join(dir, 'consumed'); fs.mkdirSync(reads);
    const exe = path.join(dir, 'TLS5652.EXE'), output = path.join(dir, 'deadline-state.json'), config = path.join(dir, 'config.json');
    fs.writeFileSync(exe, diagnostic.smallFixture(success).bytes);
    fs.writeFileSync(config, JSON.stringify({ ...diagnostic.configFor(success ? 'success-5652' : 'never-ready-5652', fs.readFileSync(wasm), output), consumedFiles: [exe, wasm] }));
    const args = ['--require', path.resolve('test/helpers/startup-dll-tls-worker-observer-5548.cjs'),
      ...(enabled ? ['--require', path.resolve('test/helpers/tls-deadline-state-5652.cjs')] : []),
      'test/run.js', '--exe=' + exe, '--wasm=' + wasm, '--no-build', '--threads',
      '--quiet-api', '--quiet-blocks', '--no-renderer', '--no-audio', '--stuck-after=0',
      '--max-batches=1000000', '--max-seconds=2', ...(enabled ? ['--authored-tls-deadline-state=' + config] : [])];
    const now = Date.now() / 1000;
    const p = spawn(process.execPath, ['tools/native-supervise.cjs', path.join(dir, 'native'), String(now + 12), String(now + 20), '--grace=2', '--', process.execPath, ...args], {
      env: { ...process.env, DLL_TLS_WORKER_RECEIPTS: workers,
        ...(enabled ? { TLS5652_READ_CONFIG: config, TLS5652_READ_RECEIPTS: reads } : {}) }, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    p.stdout.on('data', b => stdout += b); p.stderr.on('data', b => stderr += b);
    const terminal = await new Promise((resolve, reject) => { p.once('error', reject); p.once('close', (code, signal) => resolve({ code, signal, stdoutEOF: p.stdout.readableEnded, stderrEOF: p.stderr.readableEnded })); });
    fs.writeFileSync(path.join(dir, 'stdout.log'), stdout); fs.writeFileSync(path.join(dir, 'stderr.log'), stderr);
    fs.writeFileSync(path.join(dir, 'terminal.json'), JSON.stringify({ terminal, args }, null, 2));
    const receipt = JSON.parse(fs.readFileSync(path.join(dir, 'native/receipt.json')));
    assert.equal(receipt.leaked, false); assert(terminal.stdoutEOF && terminal.stderrEOF);
    for (const pid of receipt.tracked) assert.throws(() => process.kill(pid, 0), /ESRCH/);
    const events = fs.readdirSync(workers).flatMap(f => fs.readFileSync(path.join(workers, f), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse));
    const created = events.filter(e => e.type === 'created'); assert(created.length >= 1);
    for (const c of created) for (const type of ['exit', 'joined']) assert(events.some(e => e.pid === c.pid && e.id === c.id && e.type === type), type);
    if (!success) {
      assert.match(stdout, /\[max-seconds\]/);
      assert(fs.existsSync(output), 'at-limit diagnostic must exist before guest Worker retirement');
      const state = JSON.parse(fs.readFileSync(output));
      assert.equal(state.reason, 'max-seconds-before-cleanup');
      assert.equal(state.pins.moduleSHA256, diagnostic.sha(fs.readFileSync(wasm)));
      assert.deepEqual(state.ranges.find(r => r.name === 'bits').words, [0x56520001, 0x56520002, 0, 0]);
      assert.equal(state.main.yield, 1); assert.equal(state.main.waitObject.type, 'thread');
      assert(state.threads.some(t => t.state === 'active' && t.link._stopped === false && t.link._stopping !== true && t.link._retirementComplete !== true));
      assert(state.threads.some(t => t.sleepCount > 0 && t.lastYield === 0));
      const capture = events.findIndex(e => e.type === 'deadline-captured'); assert(capture >= 0);
      assert(events[capture].workers.some(id => created.some(e => e.id === id)));
      for (const id of events[capture].workers) assert(events.findIndex(e => e.type === 'exit' && e.id === id) > capture, 'capture precedes actual exit');
      assert(fs.statSync(output).size <= 65536); assert.equal(terminal.code, 1, stdout + stderr);
      assert.doesNotMatch(stdout, /\[Exit\]/);
    } else {
      assert.equal(terminal.code, 0, stdout + stderr); assert.match(stdout, /\[Exit\] code=37/);
      assert.doesNotMatch(stdout, /\[max-seconds\]|authored-tls-deadline-state/); assert(!fs.existsSync(output));
    }
    console.log('PASS', name, 'actual guest Worker exits/terminate joins', created.length);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
