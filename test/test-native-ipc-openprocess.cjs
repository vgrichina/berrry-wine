'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const fixture = require('./helpers/native-ipc-openprocess-pe.cjs');
const root = path.resolve(__dirname, '..');
const dir = process.env.NATIVE_OPENPROCESS_EVIDENCE || fs.mkdtempSync(path.join(os.tmpdir(), 'native-openprocess-'));
fs.mkdirSync(dir, { recursive: true });
const baseline = process.env.NATIVE_OPENPROCESS_BASELINE === '1';
const off = process.env.NATIVE_OPENPROCESS_OFF === '1';
const isolation = process.env.NATIVE_OPENPROCESS_ISOLATION === '1';
async function unrelatedRoot(directory) {
  const exe = path.join(directory, 'UNRELATED.EXE'); fs.writeFileSync(exe, fixture({ rootOnly: true }));
  const now = Date.now() / 1000;
  const child = spawn(process.execPath, ['tools/native-supervise.cjs', path.join(directory, 'unrelated-native'),
    String(now + 12), String(now + 18), '--grace=2', '--', process.execPath, 'test/run.js', '--exe=' + exe,
    '--no-build', '--wasm=' + path.resolve(process.env.QUERY_WASM || 'build/wine-assembly.wasm'), '--quiet-api',
    '--quiet-blocks', '--no-renderer', '--no-audio', '--max-seconds=5', '--trace-api=OutputDebugStringA'],
  { cwd: root, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = ''; child.stdout.on('data', b => log += b); child.stderr.on('data', b => log += b);
  const result = await new Promise(resolve => child.once('close', (code, signal) => resolve({ code, signal,
    stdoutEOF: child.stdout.readableEnded, stderrEOF: child.stderr.readableEnded })));
  fs.writeFileSync(path.join(directory, 'unrelated.log'), log);
  const receipt = JSON.parse(fs.readFileSync(path.join(directory, 'unrelated-native/receipt.json')));
  assert.equal(result.code, 0, log); assert.equal(receipt.leaked, false); assert(result.stdoutEOF && result.stderrEOF);
  assert.match(log, /5312:unrelated-root:private-discovery/); assert.doesNotMatch(log, /5312:FAIL:|\[max-seconds\]/);
  for (const pid of receipt.tracked) assert.throws(() => process.kill(pid, 0), /ESRCH/);
  return receipt;
}
async function run(options, index) {
  const d = path.join(dir, 'case-' + index); fs.mkdirSync(d, { recursive: true });
  const vfs = path.join(d, 'vfs'); fs.mkdirSync(vfs);
  fs.writeFileSync(path.join(vfs, 'CHILD.EXE'), fixture({ ...options, child: true }));
  if (options.pipe) fs.writeFileSync(path.join(d, 'CHILD.EXE'), fixture({ ...options, child: true }));
  const parent = path.join(d, 'PARENT.EXE'); fs.writeFileSync(parent, fixture({ ...options, baseline }));
  const protocol = path.join(d, 'protocol'); fs.mkdirSync(protocol);
  const argv = ['test/run.js', '--exe=' + parent, '--vfs-tree=' + vfs, '--spawn-processes', '--no-build',
    '--wasm=' + path.resolve(process.env.QUERY_WASM || 'build/wine-assembly.wasm'), '--quiet-api', '--quiet-blocks',
    '--max-seconds=22', '--max-batches=1000000000', '--vlan-max-waits=1000000000', '--stuck-after=0', '--no-audio', '--no-renderer',
    ...(!off ? ['--trace-api=OutputDebugStringA' + (options.trace ? ',OpenProcess,GetExitCodeProcess,WaitForSingleObject,DuplicateHandle,CloseHandle' : ''),
      '--pipe-child-args=--trace-api=OutputDebugStringA'] : [])];
  const now = Date.now() / 1000;
  const child = spawn(process.execPath, ['tools/native-supervise.cjs', path.join(d, 'native'), String(now + 35), String(now + 45),
    '--grace=2', '--disk-path='+root, '--disk-min-free=1560000000', '--', process.execPath, ...argv],
  { cwd: root, env: { ...process.env, WINE_COM_PROTOCOL_DIR: protocol }, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '', stderr = '', unrelated, windowOpenedAt;
  child.stdout.on('data', b => {
    stdout += b;
    if (options.isolationHold && !unrelated && stdout.includes('5312:parent:isolation-window')) {
      windowOpenedAt = Date.now();
      unrelated = unrelatedRoot(d).then(receipt => ({ receipt }), error => ({ error: String(error.stack) }));
    }
  }); child.stderr.on('data', b => stderr += b);
  const result = await new Promise(resolve => child.once('close', (code, signal) => resolve({ code, signal,
    stdoutEOF: child.stdout.readableEnded, stderrEOF: child.stderr.readableEnded })));
  fs.writeFileSync(path.join(d, 'stdout.log'), stdout); fs.writeFileSync(path.join(d, 'stderr.log'), stderr);
  fs.writeFileSync(path.join(d, 'run.json'), JSON.stringify({ options, argv, ...result }, null, 2));
  if (options.isolationHold) {
    assert(unrelated, 'first root must open the public live-child window');
    const other = await unrelated; assert(!other.error, other.error);
    assert(Date.parse(other.receipt.finishedAt) <= windowOpenedAt + 4500,
      'unrelated root must finish inside the authored 5000ms native wait while the first child is held on its pipe');
    const originalReceipt = JSON.parse(fs.readFileSync(path.join(d, 'native/receipt.json')));
    assert(Date.parse(other.receipt.startedAt) < Date.parse(originalReceipt.finishedAt), 'unrelated root ran while original parent/child were alive');
  }
  const receipt = JSON.parse(fs.readFileSync(path.join(d, 'native/receipt.json')));
  assert.equal(receipt.leaked, false); assert(result.stdoutEOF && result.stderrEOF);
  assert.equal(result.code, 0, stdout + stderr);
  const waits = fs.readdirSync(protocol).filter(n => /^native-child-.*-wait.json$/.test(n)).map(n => JSON.parse(fs.readFileSync(path.join(protocol, n))));
  assert.equal(waits.length, options.pipe ? 0 : 1, 'VFS child uses its existing EOF receipt; pipe transport uses supervisor closure');
  assert(receipt.tracked.length >= 2, 'actual native parent and child observed');
  for (const pid of receipt.tracked) assert.throws(() => process.kill(pid, 0), /ESRCH/);
  for (const w of waits) {
    assert(w.actualWait && w.closed && w.stdoutEOF && w.stderrEOF, JSON.stringify(w));
    assert.notEqual(w.guestPid, w.pid, 'virtual PID must differ from Node OS PID');
    assert.throws(() => process.kill(w.pid, 0), /ESRCH/);
  }
  if (!off) assert.match(stdout, /5312:parent:initial-query-wait/);
  if (baseline) assert.match(stdout, /5312:FAIL:OpenProcess/);
  else {
    assert.doesNotMatch(stdout + stderr, /5312:FAIL:|CRASH|\[max-seconds\]/);
    assert.match(stdout, /^\[Exit\] code=0$/m, 'parent must reach its public success ExitProcess');
    if (!off) {
      assert.match(stdout, /5312:parent:done/); assert.match(stdout, /5312:child:done/);
      if (options.pipe) assert.match(stdout, /5312:parent:PID-agreement/);
    }
  }
  return { options, markers: stdout.match(/5312:[^\r\n"]+/g), exits: stdout.match(/\[Exit\] code=-?\d+/g)?.sort() };
}
(async () => {
  const results = [];
  const cases = isolation ? [{ pipe: true, code: 37, isolationHold: true }] : baseline ? [{ code: 37 }] :
    [false, true].flatMap(pipe => [0, 37, 259, 0xfedcba98].map(code => ({ pipe, code, wide: code === 259 })));
  const selected = process.env.NATIVE_OPENPROCESS_CASE;
  for (let i = 0; i < cases.length; i++) if (selected == null || i === Number(selected)) results.push(await run(cases[i], i));
  if (!baseline && process.env.NATIVE_OPENPROCESS_TRACE === '1') {
    const on = await run({ pipe: true, code: 37, trace: true }, cases.length);
    assert.deepEqual(on.markers?.sort(), results.find(r => r.options.pipe && r.options.code === 37).markers?.sort());
  }
  fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify({ off, baseline, results }, null, 2));
  console.log('PASS actual authored native IPC OpenProcess ' + (baseline ? 'baseline RED' : 'contract') + ' ' + cases.length);
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  if (!process.env.NATIVE_OPENPROCESS_EVIDENCE) fs.rmSync(dir, { recursive: true, force: true });
});
