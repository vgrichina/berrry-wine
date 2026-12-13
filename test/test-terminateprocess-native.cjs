'use strict';
// Opt-in finite native integration. Caller supplies resource admission/locks.
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const fixture = require('./helpers/terminateprocess-pe.cjs');
const root = path.resolve(__dirname, '..');
const dir = process.env.EVIDENCE_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'terminateprocess-'));
fs.mkdirSync(dir, { recursive: true });
const red = process.argv.includes('--expect-red'), off = process.argv.includes('--off');
const selected = process.argv.find(a => a.startsWith('--case='))?.slice(7);
const invalidOnly = process.argv.includes('--invalid-only');
const cases = invalidOnly ? [{ name: 'invalid', invalidOnly: true }] :
  [false, true].flatMap(pipe => [0, 37, 259, 0xfedcba98].map(code => ({ name: (pipe ? 'pipe' : 'vfs') + '-' + code, pipe, code })))
    .concat(['pseudo', 'real', 'duplicate'].map(mode => ({ name: 'self-' + mode, mode, code: 0xfedcba98 })));
async function run(test) {
  const d = path.join(dir, test.name); fs.mkdirSync(d, { recursive: true });
  const vfs = path.join(d, 'vfs'); fs.mkdirSync(vfs);
  const image = fixture({ ...test, native: true, child: true }); fs.writeFileSync(path.join(vfs, 'CHILD.EXE'), image);
  if (test.pipe) fs.writeFileSync(path.join(d, 'CHILD.EXE'), image);
  const exe = path.join(d, 'PARENT.EXE'); fs.writeFileSync(exe, fixture({ ...test, native: true }));
  const protocol = path.join(d, 'protocol'); fs.mkdirSync(protocol);
  const argv = ['test/run.js', '--exe=' + exe, '--vfs-tree=' + vfs, '--spawn-processes', '--no-build',
    '--wasm=' + path.resolve(process.env.QUERY_WASM || 'build/wine-assembly.wasm'), '--quiet-api', '--quiet-blocks',
    '--max-seconds=22', '--max-batches=1000000000', '--vlan-max-waits=1000000000', '--stuck-after=0', '--no-audio', '--no-renderer',
    ...(!off ? ['--trace-api=OutputDebugStringA', '--pipe-child-args=--trace-api=OutputDebugStringA'] : [])];
  const now = Date.now() / 1000;
  const proc = spawn(process.execPath, ['tools/native-supervise.cjs', path.join(d, 'native'), String(now + 35), String(now + 45),
    '--grace=2', '--disk-path=/home', '--disk-min-free=1560000000', '--', process.execPath, ...argv],
  { cwd: root, env: { ...process.env, WINE_COM_PROTOCOL_DIR: protocol }, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '', stderr = '';
  proc.stdout.on('data', b => stdout += b); proc.stderr.on('data', b => stderr += b);
  const terminal = await new Promise(resolve => proc.once('close', (code, signal) => resolve({ code, signal,
    stdoutEOF: proc.stdout.readableEnded, stderrEOF: proc.stderr.readableEnded })));
  fs.writeFileSync(path.join(d, 'stdout.log'), stdout); fs.writeFileSync(path.join(d, 'stderr.log'), stderr);
  const receipt = JSON.parse(fs.readFileSync(path.join(d, 'native/receipt.json')));
  fs.writeFileSync(path.join(d, 'terminal.json'), JSON.stringify({ test, argv, ...terminal }, null, 2));
  assert.equal(receipt.leaked, false); assert(terminal.stdoutEOF && terminal.stderrEOF);
  assert.equal(terminal.code, 0, stdout + stderr);
  // Identity closure is checked against the supervisor's recorded descendants;
  // no guest API uses an OS identity.
  for (const pid of receipt.tracked) assert.throws(() => process.kill(pid, 0), /ESRCH/);
  const waits = fs.readdirSync(protocol).filter(n => /^native-child-.*-wait.json$/.test(n)).map(n => JSON.parse(fs.readFileSync(path.join(protocol, n))));
  for (const w of waits) assert(w.actualWait && w.closed && w.stdoutEOF && w.stderrEOF, JSON.stringify(w));
  if (red) {
    assert(!/^\[Exit\] code=0$/m.test(stdout), 'baseline/mutant must fail the public continuation');
    assert(/\[Exit\] code=37|5324:FAIL:/.test(stdout), stdout + stderr);
  } else {
    assert.doesNotMatch(stdout + stderr, /5324:FAIL:|CRASH|\[max-seconds\]/);
    assert.equal(stdout.match(/^\[Exit\] code=-?\d+$/gm)?.at(-1), '[Exit] code=0', 'parent success exit must be last');
    assert.doesNotMatch(stdout, /^\[Exit\] code=254$/m);
    if (!off) assert.match(stdout, /5324:done/);
  }
  return { test, markers: stdout.match(/5324:[^\r\n"]+/g)?.sort(), exits: stdout.match(/\[Exit\] code=-?\d+/g)?.sort(), waits };
}
(async () => {
  assert.equal(process.versions.node.split('.')[0], '24');
  const results = [];
  for (const test of cases.filter(t => !selected || t.name === selected)) { results.push(await run(test)); console.log('PASS', test.name, red ? 'expected RED' : off ? 'tracing off' : 'observed'); }
  assert(results.length); fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify({ red, off, results }, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  if (!process.env.EVIDENCE_DIR) fs.rmSync(dir, { recursive: true, force: true });
});
