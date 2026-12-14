'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawn } = require('node:child_process');
const fixture = require('./helpers/cli-retirement-pe.cjs');
const root = path.resolve(__dirname, '..');
const dir = process.env.EVIDENCE_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'cli-retirement-'));
const baseline = process.argv.includes('--baseline');
const selected = process.argv.find(a => a.startsWith('--case='))?.slice(7);
const boundary = process.argv.find(a => a.startsWith('--boundary='))?.slice(11);
const cooperative = process.argv.includes('--cooperative'), parallel = process.argv.includes('--parallel');
(async () => {
  assert.equal(process.versions.node.split('.')[0], '24'); fs.mkdirSync(dir, { recursive: true });
  const results = [];
  for (const exit of ['process', 'last', 'sibling']) for (const events of ['none', 'closed', 'live']) {
    const name = `${exit}-${events}`; if ((selected && name !== selected) || (boundary && name !== 'process-live')) continue;
    const d = path.join(dir, name); fs.mkdirSync(d, { recursive: true });
    const workers = path.join(d, 'workers'); fs.mkdirSync(workers);
    const exe = path.join(d, 'AUTHORED.EXE'); fs.writeFileSync(exe, fixture({ exit, events, hold: boundary === 'stop' || boundary === 'cancel' }));
    const now = Date.now()/1000;
    const argv = ['test/run.js', '--exe='+exe, '--no-build', '--wasm='+path.resolve(process.env.QUERY_WASM || 'build/wine-assembly.wasm'),
      ...(cooperative ? ['--no-threads'] : ['--threads', ...(parallel ? [] : ['--threads-serial'])]),
      '--quiet-api', '--quiet-blocks', '--no-renderer', '--no-audio',
      '--max-seconds=15', '--max-batches=1000000000', '--stuck-after=0', '--trace-api=OutputDebugStringA'];
    if (boundary === 'stop') argv.push('--input=2:stop');
    const child = spawn(process.execPath, ['tools/native-supervise.cjs', path.join(d, 'native'), String(now+25), String(now+35), '--grace=2',
      '--disk-path=/home', '--disk-min-free=1560000000', '--', process.execPath, ...argv], {
      cwd: root, env: { ...process.env, CLI_WORKER_RECEIPTS: workers,
        ...(boundary === 'error' ? { CLI_STOP_FAILURE: '1' } : {}),
        NODE_OPTIONS: [process.env.NODE_OPTIONS || '', '--require='+path.join(__dirname, 'helpers/cli-worker-observer.cjs')].join(' ') },
      stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '', cancellation = null;
    child.stdout.on('data', b => {
      stdout += b;
      if (boundary === 'cancel' && !cancellation && stdout.includes('spawned WORKER thread')) {
        const row = fs.readdirSync(workers).flatMap(f => fs.readFileSync(path.join(workers, f), 'utf8').trim().split('\n').map(JSON.parse))
          .find(r => r.type === 'worker-created' && r.label === 'guest-worker');
        assert(row);
        const start = fs.readFileSync(`/proc/${row.pid}/stat`, 'utf8').split(') ')[1].split(' ')[19];
        assert.equal(start, row.start);
        cancellation = { pid: row.pid, start, signal: 'SIGTERM', sent: process.kill(row.pid, 'SIGTERM') };
      }
    }); child.stderr.on('data', b => stderr += b);
    const terminal = await new Promise(resolve => child.once('close', (code, signal) => resolve({ code, signal,
      stdoutEOF: child.stdout.readableEnded, stderrEOF: child.stderr.readableEnded, at: Date.now() })));
    fs.writeFileSync(path.join(d, 'stdout.log'), stdout); fs.writeFileSync(path.join(d, 'stderr.log'), stderr);
    const observations = fs.readdirSync(workers).flatMap(f => fs.readFileSync(path.join(workers, f), 'utf8').trim().split('\n').map(JSON.parse));
    const parents = observations.filter(r => r.type === 'parent-exit' && r.rows.length);
    const rows = parents.flatMap(r => r.rows);
    const missing = rows.filter(r => r.exit === null || !r.joins.length);
    const receipt = JSON.parse(fs.readFileSync(path.join(d, 'native/receipt.json')));
    results.push({ name, boundary, argv, terminal, receipt, parents, missing, cancellation });
    fs.writeFileSync(path.join(d, 'terminal.json'), JSON.stringify(results.at(-1), null, 2));
    assert.equal(terminal.code, boundary === 'error' ? 1 : 0, stdout+stderr); assert.equal(receipt.leaked, false);
    assert(terminal.stdoutEOF && terminal.stderrEOF); assert.doesNotMatch(stdout+stderr, /5544:FAIL|CRASH|\[max-seconds\]/);
    if (boundary === 'stop' || boundary === 'cancel') {
      assert.doesNotMatch(stdout, /^\[Exit\]/m, 'cancellation cannot fabricate guest process completion');
      assert.match(stdout, boundary === 'stop' ? /\[input\] stop at batch 2/ : /\[signal\] SIGTERM requested orderly shutdown/);
    } else {
      assert.match(stdout, cooperative ? /5544:sibling-complete/ : /worker thread 1 exited/);
      assert.match(stdout, new RegExp('^\\[Exit\\] code='+(exit === 'sibling' ? 259 : 37)+'$', 'm'));
    }
    if (boundary === 'error') assert.match(stderr, /5544:authored-stop-failure/);
    if (!cooperative) assert(rows.some(r => r.label === 'guest-worker'));
    if (baseline) assert(missing.some(r => r.label.startsWith('named-event-')), JSON.stringify(rows));
    else assert.deepEqual(missing, [], 'each constructed owned Worker must actually exit and join before parent exit');
    if (!baseline && !cooperative) assert(observations.some(r => r.type === 'stop-settled'));
    console.log(JSON.stringify({ name, workers: rows.map(r => ({ label: r.label, exit: r.exit, joins: r.joins })), terminal }));
  }
  fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify(results, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; });
