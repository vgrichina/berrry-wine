'use strict';
// Authored fixtures only. Authentic original-source exercise lives with its run.
const assert = require('node:assert/strict');
const { PARENTS, sha256, manifestDigest, originalRouteManifest, createResolution: create } = require('./quake2-computed-imports.cjs');
const createResolution = f => create({...f, manifestPin: f.manifestPin || manifestDigest(f.manifest)});
function fixture(edit = () => {}) {
  const sources = new Map(Object.values(PARENTS).map(p => [p, Buffer.from('// authored selector fixture\n')]));
  sources.set('lib/choice.js', Buffer.from('module.exports = {value: 42};'));
  const manifest = originalRouteManifest({ regionOverride: null, evidence: 'authored environment fixture' });
  manifest.sites.mediaName = { state: 'selected', reason: 'authored active fixture', bindings: [{ request: './choice', target: 'lib/choice.js' }] };
  edit(sources, manifest);
  const pins = new Map([...sources].map(([p, b]) => [p, sha256(b)]));
  return { sources, pins, manifest };
}
async function main() {
  let count = 0;
  async function test(name, fn) { await fn(); count++; console.log('PASS ' + name); }
  await test('selected bytes execute through private cache', () => {
    const r = createResolution(fixture()); assert.equal(r.siteRequire('mediaName')('./choice').value, 42);
    assert.equal(r.imported.join(), 'lib/choice.js');
  });
  await test('missing bytes with retained pin refuse', () => {
    const f = fixture(); f.sources.delete('lib/choice.js'); assert.throws(() => createResolution(f), /MISSING_AUTHENTICATED_BYTES/);
  });
  await test('selected pin absent refuses before selector', () => {
    const f = fixture(); f.pins.delete('lib/choice.js'); assert.throws(() => createResolution(f), /MISSING_SELECTED_PIN/);
  });
  await test('postqueue drift and cached import are sticky', () => {
    const f = fixture(), r = createResolution(f); r.siteRequire('mediaName')('./choice');
    f.sources.get('lib/choice.js')[0] ^= 1;
    assert.throws(() => r.siteRequire('mediaName')('./choice'), /DRIFT/);
    f.sources.set('lib/choice.js', Buffer.from('module.exports = {value: 42};'));
    assert.throws(r.check, /DRIFT/);
  });
  await test('duplicate binding is ambiguous', () => {
    const f = fixture(); f.manifest.sites.mediaName.bindings.push(f.manifest.sites.mediaName.bindings[0]);
    assert.throws(() => createResolution(f), /AMBIGUOUS_BINDING/);
  });
  await test('extension alternatives are ambiguous, never first wins', () => {
    const f = fixture(s => s.set('lib/choice.json', Buffer.from('{}'))), r = createResolution(f);
    assert.throws(() => r.siteRequire('mediaName')('./choice'), /AMBIGUOUS_IMPORT/);
  });
  await test('inactive and unknown sites refuse', () => {
    assert.throws(() => createResolution(fixture()).select('browserURL', 'https://stale.invalid/'), /INACTIVE_SITE/);
    const f = fixture(); f.manifest.sites.regionOverride.state = 'unknown';
    assert.throws(() => createResolution(f).select('regionOverride', '/anything'), /UNKNOWN_SITE/);
  });
  await test('manifest and pin mutations cannot authorize another target', () => {
    const f = fixture(), r = createResolution(f); f.manifest.sites.mediaName.bindings[0].request = './other'; f.pins.clear();
    assert.throws(() => r.siteRequire('mediaName')('./choice'), /MANIFEST_DRIFT/);
    assert.throws(() => r.siteRequire('mediaName')('./other'), /MANIFEST_DRIFT/);
  });
  await test('swallowed original require error still fails final check', async () => {
    const r = createResolution(fixture());
    await assert.rejects(r.exercise(() => { try { r.siteRequire('mediaName')('./wrong'); } catch {} return null; }), /UNMANIFESTED_SELECTION/);
  });
  await test('data reads have no current tree fallback', () => {
    const f = fixture(); f.sources.set('lib/choice.js', Buffer.from("module.exports = require('fs').readFileSync('/etc/passwd');"));
    f.pins.set('lib/choice.js', sha256(f.sources.get('lib/choice.js')));
    assert.throws(() => createResolution(f).siteRequire('mediaName')('./choice'), /OUTSIDE_OR_AMBIGUOUS/);
  });
  await test('explicit original environment required, no ambient inference', () => {
    assert.throws(() => originalRouteManifest({ evidence: 'fixture' }), /ENVIRONMENT_REQUIRED/);
    assert.equal(originalRouteManifest({ regionOverride: undefined, evidence: 'missing historical env' }).sites.regionOverride.state, 'unknown');
  });
  await test('original-style computed require cannot bypass inactive policy', async () => {
    const f = fixture(s => s.set(PARENTS.mediaName, Buffer.from('module.exports = name => {try {return require(name)} catch {return null}};')));
    f.manifest.sites.mediaName = {state: 'inactive', reason: 'authored inactive route', bindings: []};
    const r = createResolution(f), choose = r.load(PARENTS.mediaName);
    await assert.rejects(r.exercise(() => choose('./choice')), /INACTIVE_SITE/);
  });
  await test('unknown original environment cannot silently load default map', () => {
    const f = fixture(); f.manifest.sites.regionOverride.state = 'unknown';
    assert.throws(() => createResolution(f).load(PARENTS.regionOverride), /UNKNOWN_SITE/);
  });
  await test('manifest authentication rejects missing or forged digest', () => {
    assert.throws(() => create(fixture()), /MANIFEST_AUTHENTICATION/);
    assert.throws(() => create({...fixture(), manifestPin: '0'.repeat(64)}), /MANIFEST_AUTHENTICATION/);
  });
  console.log(count + ' computed-import fixture tests passed');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
