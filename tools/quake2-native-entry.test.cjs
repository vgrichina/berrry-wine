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
