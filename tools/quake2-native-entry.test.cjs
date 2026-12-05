'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {createTransfer, privateLoader, sha} = require('./quake2-native-entry.cjs');
const bytes = text => Buffer.from(text);
function fixture() {
  const sources = new Map([['package-lock.json', bytes('{}')], ['entry.cjs', bytes('module.exports = 7')]]);
  const helpers = new Map(['tools/quake2-authenticated-package.cjs', 'tools/quake2-computed-imports.cjs'].map(f => [f, bytes('module.exports = {}')]));
  const archive = bytes('authored test bytes; never a valid package'), manifest = {fixture: true};
  return {sources, pins: new Map([...sources].map(([f, b]) => [f, sha(b)])), helpers,
    helperPins: new Map([...helpers].map(([f, b]) => [f, sha(b)])), archive, manifest, manifestPin: sha(bytes(JSON.stringify(manifest))),
    packageIdentity: {archiveSha256: sha(archive), lockSha256: sha(sources.get('package-lock.json'))},
    guard(n) {assert(Number.isSafeInteger(n) && n >= 0);}};
}
test('private original source Map supplies imports without checkout or global cache', () => {
  const sources = new Map([['entry.cjs', bytes("module.exports = require('./child')")], ['child.js', bytes('module.exports = 19')]]);
  const pins = new Map([...sources].map(([f, b]) => [f, sha(b)]));
  const loader = privateLoader(sources, pins);
  assert.equal(loader.load('entry.cjs'), 19);
  sources.delete('child.js'); assert.throws(() => loader.load('entry.cjs'), /MAP_IDENTITY/);
});

// These processes use authored dependencies and private locks. No game, saved
// state, original-source recovery, or global emulator slot is needed.
function processFixtures(t) {
  const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
  const root = fs.mkdtempSync(path.join(process.env.QUAKE2_FIXTURE_ROOT || os.tmpdir(), 'quake2-stage-'));
  t.after(() => fs.rmSync(root, {recursive: true, force: true}));
  return {root, locks: [1, 2, 3].map(n => path.join(root, 'slot-' + n)), guard(n) {assert(Number.isSafeInteger(n) && n >= 0);}};
}
function closedProcess(t, result) {
  const fs = require('node:fs');
  assert(result.observation.close);
  assert(result.observation.stdoutEOF && result.observation.stderrEOF);
  assert(result.observation.kill0Absent && result.observation.procAbsent);
  assert.equal(result.receipt.leaked, false);
  assert.equal(result.receipt.disk.path, '/home');
  assert.equal(result.receipt.disk.minFreeBytes, 1560000000);
  const pids = new Set([result.observation.pid, ...result.receipt.tracked, ...result.progress.events.map(e => e.pid).filter(Boolean)]);
  for (const pid of pids) {
    assert.throws(() => process.kill(pid, 0), e => e.code === 'ESRCH');
    assert.equal(fs.existsSync('/proc/' + pid), false);
  }
  const {command, wrapped, ...receipt} = result.receipt;
  t.diagnostic('closure-base64 ' + Buffer.from(JSON.stringify({...result,
    receipt: {...receipt, commandSha256: sha(bytes(JSON.stringify(command))), wrappedSha256: sha(bytes(JSON.stringify(wrapped)))}})).toString('base64'));
}
async function holdLock(t, file) {
  const cp = require('node:child_process');
  const child = cp.spawn('flock', ['-F', file, process.execPath, '-e',
    'console.log(process.pid);setTimeout(()=>process.exit(2),10000);process.stdin.resume();process.stdin.on("end",()=>process.exit(0))'], {stdio: ['pipe', 'pipe', 'pipe']});
  let stdoutEOF = false, stderrEOF = false;
  child.stdout.on('end', () => {stdoutEOF = true;}); child.stderr.on('end', () => {stderrEOF = true;});
  child.stderr.resume();
  const done = new Promise((resolve, reject) => {child.once('close', (code, signal) => resolve({code, signal})); child.once('error', reject);});
  const timer = setTimeout(() => child.kill('SIGKILL'), 11000);
  await new Promise((resolve, reject) => {child.stdout.once('data', b => {
    assert.equal(Number(b.toString().trim()), child.pid); resolve();
  }); child.once('error', reject); child.once('exit', () => reject(Error('LOCK_HOLDER_EXIT_BEFORE_READY')));});
  let released = false;
  const release = async () => {
    if (released) return; released = true;
    child.stdin.end(); const status = await done; clearTimeout(timer);
    assert.equal(status.code, 0); assert.equal(status.signal, null); assert(stdoutEOF && stderrEOF);
    assert.throws(() => process.kill(child.pid, 0), e => e.code === 'ESRCH');
    assert.equal(require('node:fs').existsSync('/proc/' + child.pid), false);
    t.diagnostic(JSON.stringify({lockHolder: {pid: child.pid, ...status, stdoutEOF, stderrEOF, absent: true}}));
  };
  t.after(release); return release;
}

test('weighted launcher distinguishes empty success, empty failure, admitted75 and missing command', async t => {
  const {launchWithSlots} = require('./quake2-native-entry.cjs'), f = processFixtures(t);
  for (const [label, command, status] of [
    ['success', [process.execPath, '-e', ''], 0],
    ['failure', [process.execPath, '-e', 'process.exit(1)'], 1],
    ['admitted75', [process.execPath, '-e', 'process.exit(75)'], 75],
    ['missing', [f.root + '/missing-command'], 127],
  ]) {
    let result;
    try {result = await launchWithSlots({...f, lockFiles: f.locks, runDirectory: f.root + '/' + label, command, waitMs: 200, totalMs: 2000});}
    catch (e) {assert.notEqual(status, 0); result = e.result;}
    closedProcess(t, result); assert.equal(result.stageEOF, true);
    assert.equal(result.receipt.exit, status);
    assert.equal(result.progress.stage, 'command-closed');
    assert.equal(result.progress.events.filter(e => e.stage === 'slot-acquired').length, 1);
    assert.equal(result.progress.error?.code || null, status ? 'COMMAND_EXIT_' + status : null);
    assert.equal(result.observation.stdout, '');
    if (label !== 'missing') assert.equal(result.observation.stderr, '');
  }
});
test('weighted admission tries any free pair and releases all locks after close', async t => {
  const {launchWithSlots} = require('./quake2-native-entry.cjs'), f = processFixtures(t);
  const release = await holdLock(t, f.locks[0]);
  const result = await launchWithSlots({...f, lockFiles: f.locks, runDirectory: f.root + '/available', command: [process.execPath, '-e', ''], waitMs: 500, totalMs: 2000});
  closedProcess(t, result);
  assert.deepEqual(result.progress.events.find(e => e.stage === 'slot-acquired').locks, f.locks.slice(1));
  await release();
  for (const file of f.locks) assert.equal(require('node:child_process').spawnSync('flock', ['-n', file, 'true']).status, 0);
});
test('contended weighted admission ends finitely with concrete refusal and no command', async t => {
  const {launchWithSlots} = require('./quake2-native-entry.cjs'), f = processFixtures(t);
  const release1 = await holdLock(t, f.locks[0]), release2 = await holdLock(t, f.locks[1]);
  const baseline = require('node:child_process').spawnSync('flock', ['-n', f.locks[0], 'flock', '-n', f.locks[1], process.execPath, '-e', ''], {encoding: 'utf8', timeout: 1000});
  assert.equal(baseline.status, 1); assert.equal(baseline.stdout, ''); assert.equal(baseline.stderr, '');
  t.diagnostic('original-nonblocking-reproduction empty stdout/stderr exit1; execution phase absent');
  await assert.rejects(launchWithSlots({...f, lockFiles: f.locks, runDirectory: f.root + '/refused',
    command: [process.execPath, '-e', 'throw Error("COMMAND_MUST_NOT_RUN")'], waitMs: 120, totalMs: 2000}), e => {
    closedProcess(t, e.result); assert.equal(e.message, 'SLOT_ADMISSION_TIMEOUT');
    assert.equal(e.result.progress.stage, 'slot-refused');
    assert.equal(e.result.progress.error.stage, 'slot-refused');
    assert(!e.result.progress.events.some(s => s.stage === 'slot-acquired')); return true;
  });
  assert.equal(require('node:child_process').spawnSync('flock', ['-n', f.locks[2], 'true']).status, 0);
  await release1(); await release2();
});
test('admitted runtime deadline closes target and releases weighted locks', async t => {
  const {launchWithSlots} = require('./quake2-native-entry.cjs'), f = processFixtures(t);
  await assert.rejects(launchWithSlots({...f, lockFiles: f.locks, runDirectory: f.root + '/deadline', command:
    [process.execPath, '-e', 'console.log(process.pid);setInterval(()=>{},1000)'], waitMs: 100, totalMs: 500}), e => {
    closedProcess(t, e.result);
    const pid = Number(e.result.observation.stdout.trim()); assert(pid > 0);
    assert.throws(() => process.kill(pid, 0), error => error.code === 'ESRCH');
    assert.equal(require('node:fs').existsSync('/proc/' + pid), false);
    assert(e.result.progress.events.some(s => s.stage === 'slot-acquired'));
    assert.equal(e.message, 'NATIVE_RUNTIME_DEADLINE');
    assert.equal(e.result.progress.error.code, 'NATIVE_RUNTIME_DEADLINE');
    assert.equal(e.result.receipt.terminationCause.source, 'runtime-deadline'); return true;
  });
  for (const file of f.locks) assert.equal(require('node:child_process').spawnSync('flock', ['-n', file, 'true']).status, 0);
});

test('admitted command signal is recorded without retry and releases locks', async t => {
  const {launchWithSlots} = require('./quake2-native-entry.cjs'), f = processFixtures(t);
  await assert.rejects(launchWithSlots({...f, lockFiles: f.locks, runDirectory: f.root + '/signal',
    command: [process.execPath, '-e', 'process.kill(process.pid,"SIGTERM")'], waitMs: 200, totalMs: 2000}), e => {
    closedProcess(t, e.result);
    assert.equal(e.result.progress.events.filter(s => s.stage === 'slot-acquired').length, 1);
    assert.equal(e.result.progress.stage, 'command-closed');
    assert.equal(e.result.progress.error.code, 'COMMAND_SIGNAL_SIGTERM');
    assert.equal(e.result.progress.events.at(-1).signal, 'SIGTERM');
    return true;
  });
  for (const file of f.locks) assert.equal(require('node:child_process').spawnSync('flock', ['-n', file, 'true']).status, 0);
});

test('finite slot wait admits after contention clears, and weight one uses the remaining slot', async t => {
  const {launchWithSlots} = require('./quake2-native-entry.cjs'), f = processFixtures(t);
  const release1 = await holdLock(t, f.locks[0]), release2 = await holdLock(t, f.locks[1]);
  const single = await launchWithSlots({...f, lockFiles: f.locks, weight: 1, runDirectory: f.root + '/single',
    command: [process.execPath, '-e', ''], waitMs: 300, totalMs: 2000});
  closedProcess(t, single);
  assert.deepEqual(single.progress.events.find(e => e.stage === 'slot-acquired').locks, f.locks.slice(2));
  let releaseDone;
  const timer = setTimeout(() => {releaseDone = release1();}, 150);
  t.after(() => clearTimeout(timer));
  const paired = await launchWithSlots({...f, lockFiles: f.locks, runDirectory: f.root + '/wait',
    command: [process.execPath, '-e', ''], waitMs: 1000, totalMs: 2000});
  await releaseDone; closedProcess(t, paired);
  assert.deepEqual(paired.progress.events.find(e => e.stage === 'slot-acquired').locks, [f.locks[0], f.locks[2]]);
  await release2();
});
test('slot launch requires a guard, finite limits and distinct lock paths before spawning', async () => {
  const {launchWithSlots} = require('./quake2-native-entry.cjs');
  await assert.rejects(launchWithSlots(), /BYTE_GUARD/);
  for (const change of [{waitMs: 180001}, {totalMs: 780001}, {waitMs: Infinity}, {totalMs: 0}, {weight: 3}, {lockFiles: ['/x', '/x', '/x']}])
    await assert.rejects(launchWithSlots({command: ['true'], guard() {}, ...change}), /FINITE_LAUNCH_ARGUMENTS/);
});

function transferProcessFixture(mode) {
  const fs = require('node:fs'), cp = require('node:child_process'), path = require('node:path');
  const o = fixture();
  for (const f of ['tools/native-supervise.cjs', 'tools/native-proc.cjs', 'lib/cli-child-observation.js'])
    o.sources.set(f, fs.readFileSync(path.join(__dirname, '..', f)));
  o.sources.set('lib/raster-canvas.js', bytes('module.exports={}'));
  o.helpers.set('tools/quake2-authenticated-package.cjs', bytes('module.exports={authenticate:()=>({}),consumer:()=>({check(){},imported:[]})}'));
  o.helpers.set('tools/quake2-computed-imports.cjs', bytes(`module.exports={PARENTS:{regionOverride:'authored'},createResolution:()=>({
    check(){},imported:[],resolutions:[],exercise:f=>f(),load(){
      ${mode === 'error' ? 'throw Error("AUTHORED_CONSUMER_FAILURE")' : mode === 'hang' ? 'return new Promise(()=>{setInterval(()=>{},1000)})' : 'return 19'}
    }})}`));
  o.pins = new Map([...o.sources].map(([f, b]) => [f, sha(b)]));
  o.helperPins = new Map([...o.helpers].map(([f, b]) => [f, sha(b)]));
  o.node = {file: process.execPath, version: process.version,
    sha256: cp.execFileSync('sha256sum', [process.execPath], {encoding: 'utf8'}).split(' ')[0]};
  return o;
}
test('actual private transfer reports READY, parent write, child start and consumer result/error', async t => {
  const f = processFixtures(t);
  for (const mode of ['success', 'error', 'hang', 'cancel']) {
    const o = transferProcessFixture(mode), controller = new AbortController(); let result;
    try {result = await createTransfer(o).run({operation: 'region', runDirectory: f.root + '/' + mode, totalMs: mode === 'hang' ? 500 : 2000,
      signal: controller.signal, onReady: () => {if (mode === 'cancel') controller.abort();}});}
    catch (e) {
      assert.notEqual(mode, 'success'); result = e.result;
      assert.equal(e.message, {error: 'AUTHORED_CONSUMER_FAILURE', hang: 'NATIVE_RUNTIME_DEADLINE',
        cancel: 'CANCELLED_NATIVE_TRANSFER'}[mode]);
    }
    closedProcess(t, result); assert.equal(result.ready, true);
    const names = result.progress.events.map(e => e.stage);
    if (mode === 'cancel') {
      assert.equal(result.consumerStarted, false); assert(!names.includes('consume-write'));
      assert.equal(result.progress.error.stage, 'ready');
    } else {
      assert(names.includes('consume-write') && names.includes('consume-written') && names.includes('consumer-started'));
      assert.equal(result.consumerStarted, true);
      assert.equal(result.consumed, mode === 'success');
      if (mode === 'error') assert.equal(result.progress.error.code, 'AUTHORED_CONSUMER_FAILURE');
      if (mode === 'hang') assert.equal(result.progress.error.stage, 'consumer-started');
    }
  }
});
test('post-cache byte drift refuses', () => {
  const o = fixture(), loader = privateLoader(o.sources, o.pins);
  assert.equal(loader.load('entry.cjs'), 7);
  o.sources.set('entry.cjs', bytes('module.exports=8'));
  assert.throws(() => loader.load('entry.cjs'), /DRIFT/);
});
test('unretained package and relative dependency refuse', () => {
  for (const request of ['pngjs', './missing']) {
    const sources = new Map([['entry.cjs', bytes('module.exports=require(' + JSON.stringify(request) + ')')]]);
    const pins = new Map([...sources].map(([f, b]) => [f, sha(b)]));
    assert.throws(() => privateLoader(sources, pins).load('entry.cjs'), /NO_LIVE_PACKAGE|PRIVATE_IMPORT_IDENTITY/);
  }
});
test('ambiguous retained extensions refuse', () => {
  const sources = new Map([['entry.cjs', bytes("require('./x')")], ['x.js', bytes('')], ['x.cjs', bytes('')]]);
  assert.throws(() => privateLoader(sources, new Map([...sources].map(([f, b]) => [f, sha(b)]))).load('entry.cjs'), /PRIVATE_IMPORT_IDENTITY/);
});
test('explicit byte guard is mandatory', () => assert.throws(() => createTransfer({...fixture(), guard: undefined}), /BYTE_GUARD/));
test('missing private source and unpinned extras refuse', () => {
  const o = fixture(); o.sources.delete('entry.cjs'); assert.throws(() => createTransfer(o), /MAP_IDENTITY/);
  o.sources.set('entry.cjs', bytes('module.exports=7')); assert.throws(() => createTransfer(o), /DRIFT/);
});
test('manifest and archive identity drift refuse', () => {
  const o = fixture(); o.manifest.fixture = false; assert.throws(() => createTransfer(o), /MANIFEST_AUTHENTICATION/);
  const p = fixture(); p.archive[0] ^= 1; assert.throws(() => createTransfer(p), /PACKAGE_IDENTITY/);
});
test('helper identity and byte drift refuse', () => {
  const o = fixture(); o.helpers.set('tools/quake2-computed-imports.cjs', bytes('drift'));
  assert.throws(() => createTransfer(o), /DRIFT/);
});
test('pre-abort closes transfer scope without a native spawn', async () => {
  const controller = new AbortController(); controller.abort(); const entry = createTransfer(fixture());
  await assert.rejects(entry.run({operation: 'raster', signal: controller.signal}), /CANCELLED_BEFORE_SETUP/);
  await assert.rejects(entry.run({operation: 'raster'}), /SCOPE_CLOSED/);
});
test('finite operation and deadline are mandatory', async () => {
  await assert.rejects(createTransfer(fixture()).run({operation: 'game'}), /FINITE_OPERATION/);
  await assert.rejects(createTransfer(fixture()).run({operation: 'raster', totalMs: Infinity}), /FINITE_DEADLINE/);
});
test('queued source drift refuses before engine lookup or spawn', async () => {
  const o = fixture(), entry = createTransfer(o); o.sources.set('entry.cjs', bytes('drift'));
  await assert.rejects(entry.run({operation: 'raster'}), /DRIFT/);
});
test('mutating caller pins cannot bless queued drift', async () => {
  const o = fixture(), entry = createTransfer(o), changed = bytes('module.exports = 99');
  o.sources.set('entry.cjs', changed); o.pins.set('entry.cjs', sha(changed));
  await assert.rejects(entry.run({operation: 'raster'}), /DRIFT/);
});

test('new native entry requires an explicit caller context, never historical absence', async () => {
  await assert.rejects(createTransfer(fixture()).run({operation: 'entry'}), /EXPLICIT_LAUNCH_CONTEXT_REQUIRED/);
});
test('context digest cannot be omitted or replaced by ambient environment', () => {
  const {launchPolicy} = require('./quake2-native-entry.cjs');
  for (const launchContext of [undefined, {}, {kind: 'original0532'}])
    assert.throws(() => launchPolicy({...fixture(), launchContext}), /CONTEXT_AUTHENTICATION/);
});
test('historical route labels and implicit override values refuse before artifact access', () => {
  const {launchPolicy} = require('./quake2-native-entry.cjs');
  for (const context of [
    {kind: 'original0532', id: 'original0532'},
    {kind: 'new-caller-supplied-quake2-v1', id: 'original0532'},
    {kind: 'new-caller-supplied-quake2-v1', id: 'new:test', regionOverride: undefined},
    {kind: 'new-caller-supplied-quake2-v1', id: 'new:test', regionOverride: '/live/map.js'},
  ]) {
    const o = fixture(); o.manifest = {sites: {regionOverride: {state: 'unknown'}}};
    o.manifestPin = sha(bytes(JSON.stringify(o.manifest)));
    Object.assign(context, {app: 'quake2_demo', originalManifestPin: o.manifestPin});
    assert.throws(() => launchPolicy({...o, launchContext: context, launchContextPin: sha(bytes(JSON.stringify(context)))}), /CONTEXT_IDENTITY/);
  }
});
test('new route cannot overwrite a historically selected or inactive region record', () => {
  const {launchPolicy} = require('./quake2-native-entry.cjs');
  for (const state of ['inactive', 'selected']) {
    const o = fixture(); o.manifest = {sites: {regionOverride: {state}}}; o.manifestPin = sha(bytes(JSON.stringify(o.manifest)));
    const c = {kind: 'new-caller-supplied-quake2-v1', id: 'new:test', app: 'quake2_demo', regionOverride: null, originalManifestPin: o.manifestPin};
    assert.throws(() => launchPolicy({...o, launchContext: c, launchContextPin: sha(bytes(JSON.stringify(c)))}), /CONTEXT_IDENTITY/);
  }
});
test('explicit launch context binds the selected original source graph', () => {
  const {launchPolicy} = require('./quake2-native-entry.cjs'), o = fixture();
  o.manifest = {sites: {regionOverride: {state: 'unknown'}}}; o.manifestPin = sha(bytes(JSON.stringify(o.manifest)));
  const c = {kind: 'new-caller-supplied-quake2-v1', id: 'new:test', app: 'quake2_demo', regionOverride: null,
    originalManifestPin: o.manifestPin, sourceGraphSha256: '0'.repeat(64)};
  assert.throws(() => launchPolicy({...o, launchContext: c, launchContextPin: sha(bytes(JSON.stringify(c)))}), /GRAPH_MISMATCH/);
});
test('artifact metadata reader requires finite canonical pinned files', () => {
  const {retainedArtifact} = require('./quake2-native-entry.cjs');
  for (const pin of [null, {}, {file: '/x/../y', bytes: 8, sha256: '0'.repeat(64)},
    {file: '/x', bytes: Infinity, sha256: '0'.repeat(64)}, {file: '/x', bytes: 8}])
    assert.throws(() => retainedArtifact(pin, 'module'), /ARTIFACT_PIN_REQUIRED/);
});

function startupFixture() {
  const wasmBytes = bytes('authored module handoff bytes; no guest construction');
  const APP_ENTRY = {exe: 'test/binaries/shareware/quake2/quake2.exe', dlls: [], files: ['fixture'], requiredFiles: []};
  const manifest = {app: 'quake2_demo', ...APP_ENTRY};
  return {data: {APP_ID: manifest.app, APP_ENTRY, EXE_PATH: '/quake2-original/' + APP_ENTRY.exe,
    WASM_PATH: '/retained/module.wasm', wasmBytes, snap: {active: true, loading: true}},
  context: {appManifestSha256: sha(bytes(JSON.stringify(manifest))),
    module: {file: '/retained/module.wasm', bytes: wasmBytes.length, sha256: sha(wasmBytes)}}};
}
test('startup reports executable, loading state and the actual bytes handed off by main', () => {
  const {startupHandoff} = require('./quake2-native-entry.cjs'), {data, context} = startupFixture();
  const result = startupHandoff(data, context);
  assert.equal(result.exePath, data.EXE_PATH);
  assert.equal(result.snapshotLoading, true);
  assert.deepEqual(result.module, context.module);
  assert.equal(result.manifestFiles, 1);
});
test('startup refuses a different or missing executable even when the manifest matches', () => {
  const {startupHandoff} = require('./quake2-native-entry.cjs');
  for (const exePath of [undefined, '/different/quake2.exe', '/quake2-original/test/../quake2.exe']) {
    const {data, context} = startupFixture(); data.EXE_PATH = exePath;
    assert.throws(() => startupHandoff(data, context), /ORIGINAL_ENTRY_CONTEXT_MISMATCH/);
  }
});
test('an active save or diagnostic session cannot stand in for snapshot loading', () => {
  const {startupHandoff} = require('./quake2-native-entry.cjs');
  for (const snap of [{active: true, loading: false}, {active: true}, {active: false, loading: true}, {active: true, loading: 'true'}]) {
    const {data, context} = startupFixture(); data.snap = snap;
    assert.throws(() => startupHandoff(data, context), /ORIGINAL_ENTRY_CONTEXT_MISMATCH/);
  }
});
test('startup checks the actual main buffer rather than trusting its pinned read path', () => {
  const {startupHandoff} = require('./quake2-native-entry.cjs');
  for (const alter of [data => {data.wasmBytes = undefined;}, data => {data.wasmBytes = new Uint8Array(data.wasmBytes);},
    data => {data.wasmBytes = data.wasmBytes.subarray(1);}, data => {data.wasmBytes[0] ^= 1;}]) {
    const {data, context} = startupFixture(); alter(data);
    assert.throws(() => startupHandoff(data, context), /ORIGINAL_MODULE_HANDOFF_MISMATCH/);
  }
});
test('fresh finite native handoffs report success and refuse each changed startup value', async () => {
  const cp = require('node:child_process'), fs = require('node:fs');
  const {startupHandoff} = require('./quake2-native-entry.cjs');
  for (const change of ['none', 'exe', 'loading', 'module']) {
    const {data, context} = startupFixture();
    const code = `const crypto=require('node:crypto'),path=require('node:path').posix;
      const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
      const startupHandoff=${startupHandoff.toString()};
      const data=${JSON.stringify(data)},context=${JSON.stringify(context)};
      data.wasmBytes=Buffer.from(data.wasmBytes.data);
      if(${JSON.stringify(change)}==='exe')data.EXE_PATH='/different/quake2.exe';
      if(${JSON.stringify(change)}==='loading')data.snap.loading=false;
      if(${JSON.stringify(change)}==='module')data.wasmBytes[0]^=1;
      try {console.log(JSON.stringify(startupHandoff(data,context)));}
      catch(e){console.error(e.message);process.exitCode=1;}`;
    const child = cp.spawn(process.execPath, ['-e', code], {stdio: ['ignore', 'pipe', 'pipe']});
    const result = await new Promise((resolve, reject) => {
      let stdout = '', stderr = '', stdoutEOF = false, stderrEOF = false, timedOut = false;
      const timer = setTimeout(() => {timedOut = true; child.kill('SIGKILL');}, 3000);
      child.once('error', e => {clearTimeout(timer); reject(e);});
      child.stdout.once('end', () => {stdoutEOF = true;});
      child.stderr.once('end', () => {stderrEOF = true;});
      for (const [stream, append] of [[child.stdout, b => {stdout += b;}], [child.stderr, b => {stderr += b;}]])
        stream.on('data', b => {append(b.toString()); if (stdout.length + stderr.length > 8192) child.kill('SIGKILL');});
      child.once('close', (code, signal) => {
        clearTimeout(timer); resolve({code, signal, stdout, stderr, stdoutEOF, stderrEOF, timedOut});
      });
    });
    assert.equal(result.timedOut, false);
    assert.equal(result.signal, null);
    assert(result.stdoutEOF && result.stderrEOF);
    assert.throws(() => process.kill(child.pid, 0), e => e.code === 'ESRCH');
    assert.equal(fs.existsSync('/proc/' + child.pid), false);
    if (change === 'none') {
      assert.equal(result.code, 0); assert.deepEqual(JSON.parse(result.stdout).module, context.module);
    } else {
      assert.equal(result.code, 1);
      assert.match(result.stderr, change === 'module' ? /ORIGINAL_MODULE_HANDOFF_MISMATCH/ : /ORIGINAL_ENTRY_CONTEXT_MISMATCH/);
    }
  }
});

test('finite 180s admission and 780s overall bounds accept an immediate private command', async t => {
 const {launchWithSlots}=require('./quake2-native-entry.cjs'),f=processFixtures(t);
 const result=await launchWithSlots({...f,lockFiles:f.locks,runDirectory:f.root+'/extended',command:[process.execPath,'-e',''],waitMs:180000,totalMs:780000});
 closedProcess(t,result);
 assert.equal(result.progress.events.filter(e=>e.stage==='slot-acquired').length,1);
});

test('allocation fence executes callback owner and host setup before refusing guest memory', async () => {
  const {entryStartupSource}=require('./quake2-native-entry.cjs');
  const parser=new (require('node:module'))('node-bundled-acorn');
  parser._compile(process.binding('natives')['internal/deps/acorn/acorn/dist/acorn'],'node-bundled-acorn');
  const acorn=parser.exports, computed={nodes(text,predicate){const found=[];function visit(n){if(!n||typeof n!=='object')return;if(predicate(n))found.push(n);for(const v of Object.values(n))if(Array.isArray(v))v.forEach(visit);else if(v&&typeof v==='object')visit(v);}visit(acorn.parse(text,{ecmaVersion:'latest',allowReturnOutsideFunction:true}));return found;}};
  const source=`const APP_ID=1,APP_ENTRY=2,EXE_PATH=3,WASM_PATH=4,wasmBytes=5,args=6,snap=7,RegionMap=8;
    function main(){const exeBytes=read();const waveCallbackRouting=require('./owner').create();
      const ctx={owner:waveCallbackRouting};setup(ctx);const memoryPages=6469;
      const memory=new WebAssembly.Memory({initial:memoryPages});throw Error('UNREACHABLE');}return main();`;
  for(const missing of [false,true]){
    const events=[];
    const execute=new Function('require','read','setup','WebAssembly','__fence',entryStartupSource(computed,source,true));
    const invoke=()=>execute(request=>{assert.equal(request,'./owner');events.push('require-owner');if(missing)throw Error('MISSING_OWNER');return {create(){events.push('create-owner');return {owner:null};}};},()=>events.push('exe-read'),ctx=>{events.push('host-setup');ctx.processDesktop={close(){events.push('desktop-closed');}};},{Memory(){throw Error('GUEST_ALLOCATION');}},data=>{events.push('fence');assert.equal(data.memoryPages,6469);assert.equal(data.ctx.owner,data.waveCallbackRouting);return 'closed';});
    if(missing){assert.throws(invoke,/MISSING_OWNER/);assert.deepEqual(events,['exe-read','require-owner']);}
    else{assert.equal(await invoke(),'closed');assert.deepEqual(events,['exe-read','require-owner','create-owner','host-setup','fence','desktop-closed']);}
  }
  assert.throws(()=>entryStartupSource(computed,source.replace('waveCallbackRouting=require','otherOwner=require'),true),/ALLOCATION_FENCE_SHAPE/);
});
