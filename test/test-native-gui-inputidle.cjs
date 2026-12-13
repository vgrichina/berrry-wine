'use strict';
// Opt-in finite native integration. Caller supplies resource admission/locks.
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawn } = require('node:child_process');
const fixture = require('./helpers/native-gui-inputidle-pe.cjs');
const root = path.resolve(__dirname, '..');
const dir = process.env.EVIDENCE_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'input-idle-'));
fs.mkdirSync(dir, { recursive: true });
const red = process.argv.includes('--expect-red'), off = process.argv.includes('--off');
const snapshotStage=process.env.NATIVE_IDLE_SNAPSHOT_STAGE, checkpoint=process.env.NATIVE_IDLE_CHECKPOINT;
const selected = process.argv.find(a => a.startsWith('--case='))?.slice(7);
const cases = ['gui','window','thread','waitmessage','msgwait','busy','console'].flatMap(mode=>[false,true].map(wide=>({name:mode+(wide?'-W':'-A'),mode,wide,retire:true}))).concat(
  {name:'gui-infinite',mode:'gui',infinite:true,retire:true},
  ...['gui','console'].flatMap(mode=>[false,true].map(wide=>({name:'pipe-'+mode+(wide?'-W':'-A'),mode,wide,pipe:true,retire:true}))),
  ...['gui','console'].flatMap(mode=>[false,true].map(wide=>({name:'memory-'+mode+(wide?'-W':'-A'),mode,wide,memory:true,retire:true}))),
  {name:'self-A',mode:'self'});
async function run(test) {
  const d = path.join(dir, test.name); fs.mkdirSync(d, { recursive: true });
  const vfs = path.join(d, 'vfs'); fs.mkdirSync(vfs,{recursive:true});
  const inputs = {};
  const image = fixture({ ...test, native: true, child: true }); fs.writeFileSync(path.join(vfs, 'CHILD.EXE'), image);
  if (test.pipe) fs.writeFileSync(path.join(d, 'CHILD.EXE'), image);
  const exe = path.join(d, 'PARENT.EXE'); fs.writeFileSync(exe, fixture({ ...test, native: true }));
  for(const f of [exe,path.join(vfs,'CHILD.EXE')]) inputs[path.basename(f)] = require('node:crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex');
  const protocol = path.join(d, snapshotStage ? snapshotStage+'-protocol' : 'protocol'); fs.mkdirSync(protocol);
  const snapshotFile=path.resolve(d,'state.wasnap');
  const argv = ['test/run.js', '--exe=' + exe, '--vfs-tree=' + vfs, '--spawn-processes', '--no-build',
    '--wasm=' + path.resolve(process.env.QUERY_WASM || 'build/wine-assembly.wasm'), '--quiet-api', '--quiet-blocks',
    ...(test.memory?['--child-transport=memory']:[]),
    '--max-seconds=22', '--max-batches=1000000000', '--vlan-max-waits=1000000000', '--stuck-after=0', '--no-audio', '--no-renderer',
    ...(!off ? ['--trace-api=OutputDebugStringA,WaitForInputIdle'] : []),
    '--pipe-child-args=--threads --threads-serial' + (snapshotStage?' --clock=batch --tick-ms-per-batch=1':'') + (!off ? ' --trace-api=OutputDebugStringA' : ''),
    ...(snapshotStage ? ['--clock=batch','--tick-ms-per-batch=1',snapshotStage==='save'?'--snapshot-save=1000+100:'+snapshotFile:'--snapshot-load='+snapshotFile,...(snapshotStage==='save'?['--snapshot-save-exit']:[])] : [])];
  const now = Date.now() / 1000;
  const proc = spawn(process.execPath, ['tools/native-supervise.cjs', path.join(d, snapshotStage ? snapshotStage+'-native' : 'native'), String(now + 35), String(now + 45),
    '--grace=2', '--disk-path=/home', '--disk-min-free=1560000000', '--', process.execPath, ...argv],
  { cwd: root, env: { ...process.env, WINE_COM_PROTOCOL_DIR: protocol }, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '', stderr = '';
  proc.stdout.on('data', b => stdout += b); proc.stderr.on('data', b => stderr += b);
  const terminal = await new Promise(resolve => proc.once('close', (code, signal) => resolve({ code, signal,
    stdoutEOF: proc.stdout.readableEnded, stderrEOF: proc.stderr.readableEnded })));
  fs.writeFileSync(path.join(d, snapshotStage ? snapshotStage+'-stdout.log' : 'stdout.log'), stdout); fs.writeFileSync(path.join(d, snapshotStage ? snapshotStage+'-stderr.log' : 'stderr.log'), stderr);
  const receipt = JSON.parse(fs.readFileSync(path.join(d, snapshotStage ? snapshotStage+'-native/receipt.json' : 'native/receipt.json')));
  fs.writeFileSync(path.join(d, snapshotStage ? snapshotStage+'-terminal.json' : 'terminal.json'), JSON.stringify({ test, inputs, argv, ...terminal }, null, 2));
  assert.equal(receipt.leaked, false); assert(terminal.stdoutEOF && terminal.stderrEOF);
  assert.equal(terminal.code, 0, stdout + stderr);
  // Identity closure is checked against the supervisor's recorded descendants;
  // no guest API uses an OS identity.
  for (const pid of receipt.tracked) assert.throws(() => process.kill(pid, 0), /ESRCH/);
  const waits = fs.readdirSync(protocol).filter(n => /^native-child-.*-wait.json$/.test(n)).map(n => JSON.parse(fs.readFileSync(path.join(protocol, n))));
  for (const w of waits) assert(w.actualWait && w.closed && w.stdoutEOF && w.stderrEOF, JSON.stringify(w));
  if(snapshotStage==='save') {
    assert(fs.existsSync(snapshotFile),'snapshot must be saved');
    assert.match(stdout,new RegExp('5364:snapshot:'+checkpoint));
    assert.doesNotMatch(stdout+stderr,/5364:FAIL:|CRASH|\[max-seconds\]/);
  } else if (red) {
    assert(!/^\[Exit\] code=0$/m.test(stdout), 'baseline/mutant must fail the public continuation');
    assert((process.env.NATIVE_IDLE_EXPECT_FAILURE||'original-child-first-idle').split(',').some(label=>stdout.includes('5364:FAIL:'+label)),stdout+stderr);
  } else {
    assert.doesNotMatch(stdout + stderr, /5364:FAIL:|CRASH|\[max-seconds\]/);
    assert.equal(stdout.match(/^\[Exit\] code=-?\d+$/gm)?.at(-1), '[Exit] code=0', 'parent success exit must be last');
    assert.doesNotMatch(stdout, /^\[Exit\] code=254$/m);
    if (!off) assert.match(stdout, /5364:done/);
  }
  return { test, inputs, markers: stdout.match(/5364:[^\r\n"]+/g)?.sort(), exits: stdout.match(/\[Exit\] code=-?\d+/g)?.sort(), waits };
}
(async () => {
  assert.equal(process.versions.node.split('.')[0], '24');
  const results = [];
  for (const test of cases.filter(t => !selected || (selected.endsWith('*')?t.name.startsWith(selected.slice(0,-1)):t.name === selected))) { results.push(await run({...test,checkpoint})); console.log('PASS', test.name, red ? 'expected RED' : off ? 'tracing off' : 'observed'); }
  assert(results.length); fs.writeFileSync(path.join(dir, snapshotStage ? snapshotStage+'-results.json' : 'results.json'), JSON.stringify({ red, off, results }, null, 2));
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  if (!process.env.EVIDENCE_DIR) fs.rmSync(dir, { recursive: true, force: true });
});
