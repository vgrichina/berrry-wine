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
