#!/usr/bin/env node
'use strict';

// Compile-free, no game media. Real registry/recipe metadata is read as source;
// test-only package pins bind synthetic text ZIPs, never pretend guest bytes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const zlib = require('node:zlib');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { plan, loadInputs, fetchFixture, unzip, crc32, digest, download } = require('../tools/fetch-fixture.js');
const real = loadInputs();
const original = real.manifest.candidates.find(c => c.id === 'cave-story');
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-fetch-fixture-test-'));
let serial = 0, passed = 0;
function zip(entries, deflate = false) {
  const locals = [], centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name), data = Buffer.from(entry.data || '');
    const packed = deflate ? zlib.deflateRawSync(data) : data;
    const local = Buffer.alloc(30), central = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4);
    local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt32LE(crc32(data), 14); local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(data.length, 22); local.writeUInt16LE(name.length, 26);
    central.writeUInt32LE(0x02014b50); central.writeUInt16LE(0x314, 4);
    central.writeUInt16LE(20, 6); central.writeUInt16LE(deflate ? 8 : 0, 10);
    central.writeUInt32LE(crc32(data), 16); central.writeUInt32LE(packed.length, 20);
    central.writeUInt32LE(data.length, 24); central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(entry.attrs === undefined ? 0x81a40000 : entry.attrs, 38);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, packed); centrals.push(central, name);
    offset += local.length + name.length + packed.length;
  }
  const directory = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}
const payload = [
  { name: 'doukutsu/Doukutsu.exe', data: 'synthetic text only; never executed' },
  { name: 'doukutsu/data/Stage/test.txt', data: 'synthetic asset' },
  { name: 'doukutsu/data/empty.txt', data: '' },
];
const archive = zip(payload, true);
function setup(bytes = archive, id = 'cave_story') {
  const root = path.join(temp, String(++serial));
  fs.mkdirSync(path.join(root, 'test/binaries/candidates'), { recursive: true });
  const manifest = JSON.parse(JSON.stringify(real.manifest));
  const candidate = manifest.candidates.find(c => c.id === (id === 'cave_story' ? 'cave-story' : 'elasto-mania'));
  // Only test-local metadata changes. Transport receives the real recorded URL;
  // it maps that URL to a localhost synthetic server, never the public network.
  candidate.packages[0].sha1 = digest(bytes, 'sha1');
  candidate.packages[0].sha256 = digest(bytes, 'sha256');
  return { root, manifest, sources: real.sources, apps: real.apps };
}
function target(inputs, suffix = '') { return path.join(inputs.root, 'test/binaries/candidates/cave-story', suffix); }
async function check(name, run) { await run(); passed++; console.log(`PASS ${name}`); }
const never = async () => { throw new Error('unexpected network request'); };
async function main() {
  const civId = 'civilization_3_demo_preparation';
  const civCandidate = real.manifest.candidates.find(c => c.id === 'civilization-3-demo');
  const civBytes = Buffer.from('authored synthetic Wise package placeholder; never executed');
  function civSetup() {
    const inputs = setup();
    const candidate = inputs.manifest.candidates.find(c => c.id === civCandidate.id);
    // Generated fixture identities exist only in this temporary metadata tree.
    Object.assign(candidate.preparation.package, { size: civBytes.length,
      sha1: digest(civBytes, 'sha1'), sha256: digest(civBytes, 'sha256') });
    return { inputs, candidate, file: path.join(inputs.root, candidate.preparation.package.destination) };
  }
  function civWrite(f, bytes) { fs.mkdirSync(path.dirname(f.file), { recursive: true }); fs.writeFileSync(f.file, bytes); }
  await check('Civ3 is a registered preparation and unregistered game candidate with authentic installer pins', () => {
    assert.equal(real.apps[civId], undefined);
    assert.equal(Object.values(real.apps).some(a => /civilization-3-demo\//.test(a.exe)), false);
    assert.deepEqual(civCandidate.packages, []);
    assert.deepEqual(civCandidate.preparation.package, {
      destination: 'test/binaries/candidates/civilization-3-demo/Civ3-GameoftheYear.exe', url: null,
      size: 398157168, sha1: 'f9dfca4e525df25ce0667588da6fb51246fb3ba1',
      sha256: 'd0207027cf0ace1818d299db8c2b65f3a57067867cbe756d4dc6fa6d3aa96aad' });
    assert.throws(() => plan('civilization-3-demo', real), /unknown registered appId/);
  });
  await check('Civ3 missing-after-loss uses dated original acquisition and creates no fixture', async () => {
    const f = civSetup(), p = await fetchFixture(civId, f.inputs, { download: never });
    assert.equal(p.status, 'preparation-media-missing'); assert.equal(p.recipe, null);
    assert.equal(p.recovery.availability, 'missing-after-loss'); assert.equal(p.local.complete, false);
    assert.equal(p.recovery.acquisition.recordedAt, '2026-11-27T07:46:48Z');
    assert.equal(fs.existsSync(path.dirname(f.file)), false);
  });
  await check('Civ3 truncated partial sync stays untouched and invalid', async () => {
    const f = civSetup(); civWrite(f, civBytes.subarray(0, 7));
    const before = fs.statSync(f.file);
    const p = await fetchFixture(civId, f.inputs, { download: never });
    assert.equal(p.status, 'preparation-media-invalid'); assert.equal(p.recovery.package.localState, 'invalid');
    assert.deepEqual(fs.statSync(f.file), before); assert.deepEqual(fs.readFileSync(f.file), civBytes.subarray(0, 7));
  });
  await check('Civ3 same-size corruption cannot pass original package identity', () => {
    const f = civSetup(), bad = Buffer.from(civBytes); bad[0] ^= 1; civWrite(f, bad);
    const p = plan(civId, f.inputs);
    assert.equal(p.status, 'preparation-media-invalid'); assert.deepEqual(p.local.invalid, [f.candidate.preparation.package.destination]);
    assert.deepEqual(p.recovery.package.verifiedAlgorithms, []);
  });
  await check('Civ3 matching generated original-package pins never verify installed payload or gameplay', async () => {
    const f = civSetup(); civWrite(f, civBytes);
    const p = await fetchFixture(civId, f.inputs, { download: never });
    assert.equal(p.status, 'preparation-package-verified'); assert.equal(p.registeredApp, false);
    assert.equal(p.registeredPreparation, true); assert.equal(p.local.complete, false); assert.equal(p.recipe, null);
    assert.deepEqual(p.recovery.package.verifiedAlgorithms, ['sha1', 'sha256']);
    assert.equal(p.recovery.installed.mapping, 'unverified'); assert.equal(p.recovery.installed.dependencyClosure, 'unknown');
    assert.equal(p.recovery.installed.trialActivation, 'unknown'); assert.equal(p.recovery.installed.gameplayReady, false);
  });
  await check('Civ3 incomplete source/acquisition metadata cannot assert loss or readiness', () => {
    for (const mutate of [c => { delete c.preparation; }, c => { c.preparation.acquisition.status = 'unknown'; },
      c => { c.preparation.package.sha256 = null; }, c => { c.preparation.package.url = 'https://example.test/guessed.exe'; }]) {
      const f = civSetup(); mutate(f.candidate);
      const p = plan(civId, f.inputs); assert.equal(p.status, 'missing-provenance');
      assert.equal(p.recovery, undefined); assert.equal(p.local.complete, false);
    }
  });
  await check('Civ3 refuses symlink original media without changing the retained target', () => {
    const f = civSetup(), retained = path.join(f.inputs.root, 'retained-original');
    fs.writeFileSync(retained, civBytes); fs.mkdirSync(path.dirname(f.file), { recursive: true });
    fs.symlinkSync(retained, f.file);
    assert.throws(() => plan(civId, f.inputs), /symlink|link/i);
    assert.deepEqual(fs.readFileSync(retained), civBytes);
  });
  const rfPayload = [
    { name: 'RFIRE/DEMO.EXE', data: 'synthetic EXE text; never executed' },
    { name: 'RFIRE/ART/ART.CAR', data: 'synthetic art text' },
    { name: 'RFIRE/RFIREDAT/SOUND/TESTDIR.TMP', data: '' },
    { name: 'RFIRE/WORLDS/A1.WRL', data: 'synthetic world text' },
  ];
  function rfSetup(entries = rfPayload, deflate = true) {
    const bytes = zip(entries, deflate), inputs = setup();
    const candidate = inputs.manifest.candidates.find(c => c.id === 'return-fire-demo');
    // Test-local generated distribution identities; no authentic pins changed.
    Object.assign(candidate.packages[0], { size: bytes.length,
      sha256: digest(bytes, 'sha256'), sha1: digest(bytes, 'sha1') });
    inputs.returnFireInventory = { schemaVersion: 1, sourceSha1: candidate.packages[0].sha1,
      files: rfPayload.map(f => ({ path: f.name.slice(6), size: Buffer.byteLength(f.data), sha256: digest(Buffer.from(f.data), 'sha256') })) };
    inputs.apps = { ...inputs.apps, return_fire_demo: structuredClone(inputs.apps.return_fire_demo) };
    return { inputs, bytes, candidate };
  }
  const rfBase = 'test/binaries/candidates/return-fire-demo';
  const rfTarget = (inputs, relative = '') => path.join(inputs.root, rfBase, relative);
  const rfBrowser = inputs => rfTarget(inputs, '.wine-assembly-browser.json');
  await check('Return Fire maintained package and all 58 payload pins retain distinct provenance', () => {
    const inputs = setup(); inputs.returnFireInventory = real.returnFireInventory;
    const p = plan('return_fire_demo', inputs);
    assert.equal(p.status, 'files-not-local-known-recipe');
    assert.equal(p.recipe.destination, rfBase); assert.equal(p.recipe.exe, 'RFIRE/DEMO.EXE');
    assert.equal(p.recipe.requiredFiles.length, 58); assert.equal(p.recipe.size, 942701);
    assert.equal(p.recipe.hashes.sha1, 'd0adc4af348f0e255d60d59c8ba24b760d3cb729');
    assert.equal(p.recipe.hashes.sha256, '8e55e2761753d1773cbf52d86eb30900a977f7b281ccc920ffb80fbb5b5e56be');
    assert.equal(p.recipe.requiredFiles.find(f => f.path === 'RFIRE/DEMO.EXE').sha256,
      'b3407ec82d5e8d181116d2bb7a4998ff180773f3b6f91e98e7156979f3859a63');
  });
  await check('Return Fire stored and deflated generated ZIPs publish registered tree and exact VFS inventory', async () => {
    for (const deflate of [false, true]) {
      const { inputs, bytes } = rfSetup(rfPayload, deflate);
      let requests = 0;
      const server = http.createServer((req, res) => { requests++; res.end(bytes); });
      await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
      try {
        const p = await fetchFixture('return_fire_demo', inputs, { transport: url => {
          assert.equal(url, 'https://archive.org/download/Rfire/RFIRE.zip');
          return download(`http://127.0.0.1:${server.address().port}/RFIRE.zip`);
        } });
        assert.equal(p.status, 'fetched'); assert.equal(p.local.complete, true); assert.equal(requests, 1);
        assert.equal(p.local.verification, 'registered-inventory-size-and-sha256');
        assert.equal(p.archive.sha256, digest(bytes, 'sha256')); assert.equal(p.publishedFiles, rfPayload.length);
        for (const f of rfPayload) {
          assert.equal(fs.readFileSync(rfTarget(inputs, f.name), 'utf8'), f.data);
          assert.equal(fs.statSync(rfTarget(inputs, f.name)).nlink, 1);
        }
        assert.deepEqual(JSON.parse(fs.readFileSync(rfBrowser(inputs))).files,
          rfPayload.slice(1).map(f => ({ url: f.name, vfsPath: 'c:\\' + f.name.slice(6).replaceAll('/', '\\'), size: Buffer.byteLength(f.data) })));
        assert.equal((await fetchFixture('return_fire_demo', inputs, { transport: never })).status, 'local-complete');
        assert.deepEqual(fs.readdirSync(path.dirname(rfTarget(inputs))), ['return-fire-demo']);
      } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
    }
  });
  await check('Return Fire rejects archive size, SHA-1 and SHA-256 mismatch before publication', async () => {
    for (const field of ['size', 'sha1', 'sha256']) {
      const { inputs, bytes, candidate } = rfSetup();
      candidate.packages[0][field] = field === 'size' ? bytes.length + 1 : '0'.repeat(field === 'sha1' ? 40 : 64);
      if (field === 'sha1') inputs.returnFireInventory.sourceSha1 = candidate.packages[0].sha1;
      await assert.rejects(fetchFixture('return_fire_demo', inputs, { transport: async () => bytes }), /recorded archive/);
      assert.deepEqual(fs.readdirSync(path.dirname(rfTarget(inputs))), []);
    }
  });
  await check('Return Fire rejects independently invalid payload identity and ZIP layout despite matching package pins', async () => {
    const damaged = structuredClone(rfPayload); damaged[1].data = 'X'.repeat(damaged[1].data.length);
    for (const entries of [damaged, rfPayload.slice(0, -1),
      [...rfPayload, { name: 'RFIRE/unrecorded.txt', data: 'extra' }],
      rfPayload.map(f => ({ ...f, name: f.name.replace('RFIRE/', 'installed/') }))]) {
      const { inputs, bytes } = rfSetup(entries);
      await assert.rejects(fetchFixture('return_fire_demo', inputs, { transport: async () => bytes }), /payload|registered executable/);
      assert.deepEqual(fs.readdirSync(path.dirname(rfTarget(inputs))), []);
    }
    const { inputs, candidate } = rfSetup(), invalid = Buffer.from('not a ZIP archive even though its package hashes match');
    Object.assign(candidate.packages[0], { size: invalid.length, sha256: digest(invalid, 'sha256'), sha1: digest(invalid, 'sha1') });
    inputs.returnFireInventory.sourceSha1 = candidate.packages[0].sha1;
    await assert.rejects(fetchFixture('return_fire_demo', inputs, { transport: async () => invalid }), /ZIP/);
    assert.deepEqual(fs.readdirSync(path.dirname(rfTarget(inputs))), []);
  });
  await check('Return Fire rejects provenance or registered destination drift without transport', async () => {
    for (const change of [
      i => { i.apps.return_fire_demo.exe = rfBase + '/installed/DEMO.EXE'; },
      i => { i.apps.return_fire_demo.localFileManifest = rfBase + '/other.json'; },
      i => { i.apps.return_fire_demo.files.push({ url: 'unexpected.dll' }); },
      i => { i.manifest.assetRoot = 'elsewhere'; },
      i => { i.manifest.candidates.find(c => c.id === 'return-fire-demo').packages[0].into = 'installed'; },
      i => { i.returnFireInventory.sourceSha1 = '0'.repeat(40); }, i => { i.sources = ''; },
    ]) {
      const { inputs } = rfSetup(); change(inputs);
      assert.equal((await fetchFixture('return_fire_demo', inputs, { transport: never })).status, 'missing-provenance');
      assert.deepEqual(fs.readdirSync(path.dirname(rfTarget(inputs))), []);
    }
  });
  await check('Return Fire verifies local payload bytes and complete companion mappings, not presence', async () => {
    for (const change of [
      i => { const f = rfTarget(i, rfPayload[1].name); fs.writeFileSync(f, 'X'.repeat(rfPayload[1].data.length)); },
      i => fs.writeFileSync(rfBrowser(i), '{partial sync'),
      i => { const b = JSON.parse(fs.readFileSync(rfBrowser(i))); b.files.pop(); fs.writeFileSync(rfBrowser(i), JSON.stringify(b)); },
      i => { const b = JSON.parse(fs.readFileSync(rfBrowser(i))); b.files[0].vfsPath = 'c:\\wrong'; fs.writeFileSync(rfBrowser(i), JSON.stringify(b)); },
      i => { const b = JSON.parse(fs.readFileSync(rfBrowser(i))); b.files[0].loadMode = 'optional'; fs.writeFileSync(rfBrowser(i), JSON.stringify(b)); },
    ]) {
      const { inputs, bytes } = rfSetup();
      await fetchFixture('return_fire_demo', inputs, { transport: async () => bytes }); change(inputs);
      const before = identity(rfBrowser(inputs));
      const p = await fetchFixture('return_fire_demo', inputs, { transport: never });
      assert.equal(p.status, 'local-partial-sync'); assert.equal(p.local.complete, false);
      assert.deepEqual(identity(rfBrowser(inputs)), before);
    }
  });
  await check('Return Fire preserves preexisting partial and during-download laptop sync with no merge', async () => {
    for (const during of [false, true]) {
      const { inputs, bytes } = rfSetup();
      const filename = rfTarget(inputs, 'RFIRE/laptop-save.dat'); let before;
      const sync = () => { fs.mkdirSync(path.dirname(filename), { recursive: true }); fs.writeFileSync(filename, 'foreign sync'); before = identity(filename); };
      if (!during) sync();
      const p = await fetchFixture('return_fire_demo', inputs, { transport: during ? async () => { sync(); return bytes; } : never });
      assert.equal(p.status, 'local-partial-sync'); assert.deepEqual(identity(filename), before);
      assert.deepEqual(fs.readdirSync(rfTarget(inputs, 'RFIRE')), ['laptop-save.dat']);
      assert.deepEqual(fs.readdirSync(path.dirname(rfTarget(inputs))), ['return-fire-demo']);
    }
  });
  await check('Return Fire refuses linked destinations, payloads and inventories without modifying sync', async () => {
    for (const relative of ['', 'RFIRE/DEMO.EXE', '.wine-assembly-browser.json']) {
      const { inputs } = rfSetup(), outside = path.join(inputs.root, 'outside');
      fs.mkdirSync(outside); fs.writeFileSync(path.join(outside, 'marker'), 'keep');
      const link = rfTarget(inputs, relative); fs.mkdirSync(path.dirname(link), { recursive: true }); fs.symlinkSync(outside, link);
      const before = identity(path.join(outside, 'marker'));
      await assert.rejects(fetchFixture('return_fire_demo', inputs, { transport: never }), /symlink/);
      assert.deepEqual(identity(path.join(outside, 'marker')), before);
      assert.deepEqual(fs.readdirSync(outside), ['marker']);
    }
  });
  function arcanum() { return { ...setup(), manifest: structuredClone(real.manifest),
    apps: { ...real.apps, arcanum_demo: structuredClone(real.apps.arcanum_demo) },
    arcanumNotes: real.arcanumNotes, arcanumIdentityNotes: real.arcanumIdentityNotes }; }
  const arcanumBase = 'test/binaries/candidates/arcanum-demo/';
  function arcanumFile(inputs, name, bytes = 'partial original sync') {
    const filename = path.join(inputs.root, arcanumBase, name);
    fs.mkdirSync(path.dirname(filename), { recursive: true }); fs.writeFileSync(filename, bytes); return filename;
  }
  await check('Arcanum reports original RAR, unpinned MSI and prepared installation separately without transport', async () => {
    const inputs = arcanum(), p = await fetchFixture('arcanum_demo', inputs, { transport: never });
    assert.equal(p.status, 'unsupported'); assert.equal(p.recipe, null); assert.equal(p.local.complete, false);
    const r = p.recovery;
    assert.equal(r.collectionArchive, null); assert.equal(r.automaticExtraction, false);
    assert.equal(r.package.url, 'https://archive.org/download/ArcanumDemo/ArcanumDemo.rar');
    assert.equal(r.package.size, 260344675); assert.equal(r.package.sha1, '3a9b2db49644186120a9520cd2eb5eefe509bcd0');
    assert.equal(r.package.sha256, null); assert.equal(r.package.localState, 'absent');
    assert.equal(r.installer.files.length, 3); assert(r.installer.files.every(f => f.size === null && f.sha256 === null));
    assert.equal(r.installed.files[0].sha256, '7a08deec1e919ffcf2293df4ca218876e3ea84a93554ae49ddc764423057bad9');
    assert(r.installed.files.slice(1).every(f => f.sha256 === null));
    assert.equal(r.installed.inventory.sha256, null); assert.equal(r.installed.completePayloadPins, false);
    assert.equal(r.installed.gameplayReady, false); assert.equal(r.installed.preparationAsset.size, 328);
    assert.equal(r.installed.preparationAsset.sha256, null);
    assert.match(r.steps.join(' '), /T-797f7d86/); assert.match(r.steps.join(' '), /DATA only/);
    assert.match(r.steps.join(' '), /content\/origin are UNKNOWN/);
    assert.deepEqual(fs.readdirSync(path.join(inputs.root, 'test/binaries/candidates')), []);
  });
  await check('Arcanum preserves malformed inventory, partial source, installed files, saves and concurrent sync', async () => {
    const inputs = arcanum();
    const names = ['ArcanumDemo.rar', 'Setup.msi', '.wine-assembly-browser.json', 'installed/arcanum.exe',
      'installed/binkw32.dll', 'installed/mss32.dll', 'installed/data/art/missing.dat', 'installed/save/owner.sav'];
    const filenames = names.map(n => arcanumFile(inputs, n, '{partial sync'));
    const before = filenames.map(identity);
    let p = await fetchFixture('arcanum_demo', inputs, { transport: never });
    assert.equal(p.status, 'local-partial-sync'); assert.equal(p.recovery.package.localState, 'invalid');
    assert.equal(p.recovery.installer.files[1].localState, 'present-unverified');
    assert.equal(p.recovery.installed.inventory.localState, 'present-unverified');
    assert.equal(p.recovery.installed.files[0].localState, 'invalid');
    assert.equal(p.local.complete, false); assert.equal(p.recovery.installed.gameplayReady, false);
    const added = arcanumFile(inputs, 'installed/save/new.sav', 'concurrent sync'); const addedIdentity = identity(added);
    p = await fetchFixture('arcanum_demo', inputs, { transport: never });
    assert.deepEqual(filenames.map(identity), before); assert.deepEqual(identity(added), addedIdentity);
    assert.equal(p.local.complete, false);
  });
  await check('Arcanum refuses changed provenance and registered path mappings before local reads', async () => {
    for (const change of [
      i => { i.manifest.candidates.find(c => c.id === 'arcanum-demo').packages[0].sha1 = '0'.repeat(40); },
      i => { i.manifest.candidates.find(c => c.id === 'arcanum-demo').browser.exe = '../escape'; },
      i => { i.manifest.assetRoot = '../escape'; }, i => { i.apps.arcanum_demo.exe = '../escape'; },
      i => { i.apps.arcanum_demo.dlls[0] = 'C:/escape'; }, i => { i.apps.arcanum_demo.localFileManifest = '../escape'; },
      i => { i.apps.arcanum_demo.files.push({ url: '../escape' }); },
      i => { i.arcanumNotes = ''; }, i => { i.arcanumIdentityNotes = ''; }, i => { i.sources = ''; },
    ]) {
      const inputs = arcanum(); change(inputs);
      const p = await fetchFixture('arcanum_demo', inputs, { transport: never });
      assert.equal(p.status, 'missing-provenance'); assert.equal(p.recovery, undefined);
      assert.deepEqual(fs.readdirSync(path.join(inputs.root, 'test/binaries/candidates')), []);
    }
  });
  await check('Arcanum refuses source, setup, installed, inventory and ancestor symlinks', async () => {
    for (const name of ['ArcanumDemo.rar', 'Setup.msi', 'installed/arcanum.exe', 'installed/binkw32.dll',
      '.wine-assembly-browser.json', 'installed/data', 'installed', '']) {
      const inputs = arcanum(), outside = path.join(inputs.root, 'outside'); fs.mkdirSync(outside);
      const marker = path.join(outside, 'marker'); fs.writeFileSync(marker, 'keep'); const before = identity(marker);
      const filename = path.resolve(inputs.root, arcanumBase, name); fs.mkdirSync(path.dirname(filename), { recursive: true });
      fs.symlinkSync(outside, filename);
      await assert.rejects(fetchFixture('arcanum_demo', inputs, { transport: never }), /symlink/);
      assert.deepEqual(identity(marker), before); assert.deepEqual(fs.readdirSync(outside), ['marker']);
    }
  });
  await check('Arcanum never certifies hardlinked setup, inventory or installed anchors', async () => {
    const inputs = arcanum();
    for (const name of ['Setup.msi', '.wine-assembly-browser.json', 'installed/arcanum.exe', 'installed/binkw32.dll']) {
      const filename = arcanumFile(inputs, name); fs.linkSync(filename, filename + '.peer');
    }
    const p = await fetchFixture('arcanum_demo', inputs, { transport: never });
    assert.equal(p.recovery.installer.files[1].localState, 'invalid');
    assert.equal(p.recovery.installed.inventory.localState, 'invalid');
    assert(p.recovery.installed.files.slice(0, 2).every(f => f.localState === 'invalid'));
    assert.equal(p.local.complete, false);
  });
  function bg2() { return { ...setup(), manifest: structuredClone(real.manifest),
    apps: { ...real.apps, baldurs_gate2_demo: structuredClone(real.apps.baldurs_gate2_demo) },
    bg2SourceRecord: real.bg2SourceRecord, bg2InstalledRecord: real.bg2InstalledRecord, bg2Notes: real.bg2Notes }; }
  const bg2Base = 'test/binaries/candidates/baldurs-gate2-demo/';
  const aliases = '[Alias]\r\nHD0:=C:\\\r\nCD1:=C:\\CD1\\\r\nCD2:=C:\\CD2\\\r\nCD3:=C:\\CD3\\\r\nCD4:=C:\\CD4\\\r\n';
  function aliasFile(inputs) {
    const filename = path.join(inputs.root, bg2Base, 'baldur.ini');
    fs.mkdirSync(path.dirname(filename), { recursive: true }); fs.writeFileSync(filename, aliases); return filename;
  }
  await check('BG2 distinguishes outer archive, seven ordered installer parts and installed identities', async () => {
    const inputs = bg2(), p = await fetchFixture('baldurs_gate2_demo', inputs, { transport: never });
    assert.equal(p.status, 'unsupported'); assert.equal(p.recipe, null); assert.equal(p.local.complete, false);
    const r = p.recovery;
    assert.equal(r.automaticExtraction, false); assert.equal(r.availability, 'missing-after-loss');
    assert.equal(r.collectionArchive.size, 7169873753); assert.equal(r.collectionArchive.sha256, null);
    assert.equal(r.collectionArchive.sha1, 'c53417bcc617790d9671ec385c49ee6f018846c9');
    assert.equal(r.collectionArchive.localState, 'not-assessed');
    assert.deepEqual(r.installer.concatenationOrder, ['bg2demogs.EXE', 'bg2demogs.W02', 'bg2demogs.W03', 'bg2demogs.W04', 'bg2demogs.W05', 'bg2demogs.W06', 'bg2demogs.W07']);
    assert.equal(r.installer.parts.reduce((n, p) => n + p.size, 0), 647670892);
    assert.equal(r.installer.concatenatedSHA256, null); assert.equal(r.installer.innerSetupCompletePayloadPins, false);
    assert.equal(r.installer.parts[0].sha256, '772c67fd2d73599e60a43c74466df11641a55f68ccce02fb82b38e26e666f689');
    assert.equal(r.installer.parts[6].size, 33270892);
    assert(r.installer.parts.every(p => p.localState === 'absent' && p.destination.includes('/source/')));
    assert.equal(r.installed.files.length, 645); assert.equal(r.installed.completePayloadPins, true);
    assert.equal(r.installed.files.reduce((n, p) => n + p.size, 0), 850839386);
    assert.equal(r.installed.files.find(f => f.destination.endsWith('/BGMain.exe')).sha256, '944db091d82c6144db8c9a21c085e4504bdc549fca8003c31e309646567bb98b');
    assert.equal(r.installed.identitiesVerified, false); assert.equal(r.installed.gameplayReady, false);
    assert.equal(r.installed.inventory.sha256, null); assert.equal(r.installed.inventory.size, null);
    assert.equal(p.local.missing.length, 645); assert.equal(p.local.missingManifest, true);
    assert.match(r.installer.pinProvenance, /not independent historical pins/);
    assert.match(r.steps.join(' '), /T-797f7d86/); assert.match(r.steps.join(' '), /DATA only/);
    assert.deepEqual(fs.readdirSync(path.join(inputs.root, 'test/binaries/candidates')), []);
  });
  await check('BG2 independently verifies documented alias identity and detects same-size corruption', async () => {
    const inputs = bg2(), filename = aliasFile(inputs);
    let p = plan('baldurs_gate2_demo', inputs);
    assert.equal(p.recovery.installed.files.find(f => f.destination.endsWith('/baldur.ini')).localState, 'verified');
    assert.equal(p.local.complete, false); assert.equal(p.recovery.installed.identitiesVerified, false);
    fs.writeFileSync(filename, aliases.replace('[Alias]', '[ALIAS]'));
    p = await fetchFixture('baldurs_gate2_demo', inputs, { transport: never });
    assert.deepEqual(p.local.invalid, [bg2Base + 'baldur.ini']); assert.equal(fs.readFileSync(filename, 'utf8'), aliases.replace('[Alias]', '[ALIAS]'));
  });
  await check('BG2 preserves partial source, malformed inventory, saves and concurrent sync additions', async () => {
    const inputs = bg2(); aliasFile(inputs);
    const paths = ['source/bg2demogs.W02', '.wine-assembly-browser.json', 'save/owner.sav', 'characters/owner.chr'];
    for (const name of paths) { const f = path.join(inputs.root, bg2Base, name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, '{partial sync'); }
    const before = paths.map(n => identity(path.join(inputs.root, bg2Base, n)));
    let p = await fetchFixture('baldurs_gate2_demo', inputs, { transport: never });
    assert.equal(p.status, 'local-partial-sync'); assert.equal(p.local.complete, false);
    assert.equal(p.recovery.installer.parts[1].localState, 'invalid');
    assert.equal(p.recovery.installed.inventory.localState, 'present-unverified');
    assert.deepEqual(paths.map(n => identity(path.join(inputs.root, bg2Base, n))), before);
    const addition = path.join(inputs.root, bg2Base, 'mpsave/new.sav'); fs.mkdirSync(path.dirname(addition)); fs.writeFileSync(addition, 'new sync');
    const added = identity(addition); p = await fetchFixture('baldurs_gate2_demo', inputs, { transport: never });
    assert.deepEqual(identity(addition), added); assert.equal(p.recovery.installed.gameplayReady, false);
    assert.deepEqual(fs.readdirSync(path.join(inputs.root, 'test/binaries/candidates')), ['baldurs-gate2-demo']);
  });
  await check('BG2 refuses candidate, source record, installed pinset and save mapping drift before transport', async () => {
    for (const change of [
      i => { i.manifest.candidates.find(c => c.id === 'baldurs-gate2-demo').packages.reverse(); },
      i => { i.manifest.candidates.find(c => c.id === 'baldurs-gate2-demo').packages[0].destination = '../escape'; },
      i => { i.manifest.assetRoot = '../escape'; },
      i => { i.bg2SourceRecord = i.bg2SourceRecord.replace('772c67fd', '00000000'); },
      i => { i.bg2InstalledRecord = i.bg2InstalledRecord.replace('Autorun.ini', '../escape'); },
      i => { i.apps.baldurs_gate2_demo.exe = '../escape'; },
      i => { i.apps.baldurs_gate2_demo.files.push({ url: 'c:/escape' }); },
      i => { i.apps.baldurs_gate2_demo.localFileManifest = '../escape'; },
      i => { i.apps.baldurs_gate2_demo.persistFiles.pop(); },
      i => { i.bg2Notes = ''; }, i => { i.sources = ''; },
    ]) {
      const inputs = bg2(); change(inputs);
      const p = await fetchFixture('baldurs_gate2_demo', inputs, { transport: never });
      assert.equal(p.status, 'missing-provenance'); assert.equal(p.recovery, undefined);
      assert.deepEqual(fs.readdirSync(path.join(inputs.root, 'test/binaries/candidates')), []);
    }
  });
  await check('BG2 rejects source, installed, inventory and ancestor symlinks without touching targets', async () => {
    for (const relative of ['source/bg2demogs.EXE', 'BGMain.exe', '.wine-assembly-browser.json', 'data', 'source']) {
      const inputs = bg2(), outside = path.join(inputs.root, 'outside'); fs.mkdirSync(outside); fs.writeFileSync(path.join(outside, 'marker'), 'keep');
      const filename = path.join(inputs.root, bg2Base, relative); fs.mkdirSync(path.dirname(filename), { recursive: true }); fs.symlinkSync(outside, filename);
      const before = identity(path.join(outside, 'marker'));
      await assert.rejects(fetchFixture('baldurs_gate2_demo', inputs, { transport: never }), /symlink/);
      assert.deepEqual(identity(path.join(outside, 'marker')), before); assert.deepEqual(fs.readdirSync(outside), ['marker']);
    }
  });
  await check('BG2 never certifies hardlinked installed files or linked mutable inventory', async () => {
    const inputs = bg2(), filename = aliasFile(inputs); fs.linkSync(filename, path.join(inputs.root, 'outside-alias'));
    fs.linkSync(filename, path.join(inputs.root, bg2Base, '.wine-assembly-browser.json'));
    const before = identity(filename), p = await fetchFixture('baldurs_gate2_demo', inputs, { transport: never });
    assert.deepEqual(p.local.invalid, [bg2Base + 'baldur.ini']); assert.equal(p.local.missingManifest, true);
    assert.deepEqual(identity(filename), before);
  });
  await check('BG2 refuses same-byte file replacement between lstat and open without reading replacement', async () => {
    const inputs = bg2(), filename = aliasFile(inputs), open = fs.openSync, read = fs.readSync;
    let swapped = false, replacementRead = false, watched;
    fs.openSync = function(file, ...args) {
      if (file === filename && !swapped) { swapped = true; fs.renameSync(filename, filename + '.retained'); fs.writeFileSync(filename, aliases); watched = open.call(fs, file, ...args); return watched; }
      return open.call(fs, file, ...args);
    };
    fs.readSync = function(fd, ...args) { if (fd === watched) replacementRead = true; return read.call(fs, fd, ...args); };
    let p; try { p = await fetchFixture('baldurs_gate2_demo', inputs, { transport: never }); }
    finally { fs.openSync = open; fs.readSync = read; }
    assert.equal(swapped, true); assert.equal(replacementRead, false);
    assert.deepEqual(p.local.invalid, [bg2Base + 'baldur.ini']);
    assert.equal(fs.readFileSync(filename, 'utf8'), aliases); assert.equal(fs.readFileSync(filename + '.retained', 'utf8'), aliases);
  });
  await check('BG2 refuses same-byte replacement during hashing while preserving both sync versions', async () => {
    const inputs = bg2(), filename = aliasFile(inputs), read = fs.readSync;
    let swapped = false;
    fs.readSync = function(fd, ...args) {
      const count = read.call(fs, fd, ...args);
      if (count && !swapped) { swapped = true; fs.renameSync(filename, filename + '.retained'); fs.writeFileSync(filename, aliases); }
      return count;
    };
    let p; try { p = await fetchFixture('baldurs_gate2_demo', inputs, { transport: never }); }
    finally { fs.readSync = read; }
    assert.equal(swapped, true); assert.deepEqual(p.local.invalid, [bg2Base + 'baldur.ini']);
    assert.equal(fs.readFileSync(filename, 'utf8'), aliases); assert.equal(fs.readFileSync(filename + '.retained', 'utf8'), aliases);
  });
  await check('BG2 refuses final-file symlink swapped immediately before open', async () => {
    const inputs = bg2(), filename = aliasFile(inputs), open = fs.openSync;
    const outside = path.join(inputs.root, 'outside'); fs.writeFileSync(outside, aliases);
    const before = identity(outside); let swapped = false;
    fs.openSync = function(file, ...args) {
      if (file === filename && !swapped) { swapped = true; fs.renameSync(filename, filename + '.retained'); fs.symlinkSync(outside, filename); }
      return open.call(fs, file, ...args);
    };
    let p; try { p = await fetchFixture('baldurs_gate2_demo', inputs, { transport: never }); }
    finally { fs.openSync = open; }
    assert.equal(swapped, true); assert.deepEqual(p.local.invalid, [bg2Base + 'baldur.ini']);
    assert.deepEqual(identity(outside), before); assert.equal(fs.readFileSync(filename + '.retained', 'utf8'), aliases);
  });
  await check('BG2 refuses file changed in place after bytes have been read', async () => {
    const inputs = bg2(), filename = aliasFile(inputs), read = fs.readSync; let changed = false;
    fs.readSync = function(fd, ...args) {
      const count = read.call(fs, fd, ...args);
      if (count && !changed) {
        changed = true; fs.writeFileSync(filename, aliases.replace('[Alias]', '[ALIAS]'));
        const later = new Date(Date.now() + 10000); fs.utimesSync(filename, later, later);
      }
      return count;
    };
    let p; try { p = await fetchFixture('baldurs_gate2_demo', inputs, { transport: never }); }
    finally { fs.readSync = read; }
    assert.equal(changed, true); assert.deepEqual(p.local.invalid, [bg2Base + 'baldur.ini']);
    assert.equal(fs.readFileSync(filename, 'utf8'), aliases.replace('[Alias]', '[ALIAS]'));
  });
  function disciples2() { return { ...setup(), manifest: structuredClone(real.manifest),
    apps: { ...real.apps, disciples2_demo: structuredClone(real.apps.disciples2_demo) },
    disciples2Notes: real.disciples2Notes }; }
  await check('Disciples II identifies authentic collection/Wise original separately from installed anchors', async () => {
    const inputs = disciples2(), p = await fetchFixture('disciples2_demo', inputs, { transport: never });
    assert.equal(p.status, 'unsupported'); assert.equal(p.recipe, null);
    assert.equal(p.recovery.automaticExtraction, false); assert.equal(p.local.complete, false);
    const source = p.recovery.package, installed = p.recovery.installed;
    assert.equal(source.sourcePage, 'https://archive.org/details/win-98-games-a-d.-7z');
    assert.equal(source.destination, 'test/binaries/win98-games-a-d/Discipless2_demo-D3D.exe');
    assert.equal(source.size, 143913296);
    assert.equal(source.sha256, 'e37753c2319380a933fb105b28639d5cacb2ed429731f5ae53706f047c8d03b0');
    assert.equal(source.url, null); assert.equal(source.sha1, null);
    assert.equal(source.collectionArchive.filename, 'Win98_Games-A-D.7z');
    assert.equal(source.collectionArchive.size, 7169873753);
    assert.equal(source.collectionArchive.sha1, 'c53417bcc617790d9671ec385c49ee6f018846c9');
    assert.equal(source.collectionArchive.md5, '7610b389f075be9f4ea8b521157e87d2');
    assert.equal(source.collectionArchive.sha256, null); assert.equal(source.collectionArchive.url, null);
    assert.equal(source.collectionArchive.localState, 'not-assessed');
    assert.equal(source.localState, 'absent'); assert.equal(p.recovery.availability, 'missing-after-loss');
    assert.equal(installed.files[0].sha256, 'adba242a0a3563651baffa6ec7d9a6c0978b7ae844a1cccedb2a1f4e8eb7b1f8');
    assert.equal(installed.files[0].size, undefined, 'no invented executable size');
    assert.equal(installed.files[1].size, 112672);
    assert.notEqual(source.sha256, installed.files[0].sha256);
    assert.deepEqual(installed.files.map(e => e.destination), [inputs.apps.disciples2_demo.exe, ...inputs.apps.disciples2_demo.dlls]);
    assert.equal(installed.files.filter(e => e.sha256 === null).length, 4);
    assert.equal(installed.inventory.sha256, null); assert.equal(installed.completePayloadPins, false);
    assert.equal(installed.historicalInstalledTreeFileCount, 128); assert.equal(installed.historicalInstalledTreeBytes, 174933888);
    assert.equal(installed.gameplayReady, false);
    assert.match(p.recovery.steps.join(' '), /BEFORE any manual extraction/);
    assert.match(p.recovery.steps.join(' '), /exact internal archive path are unknown/);
    assert.match(p.recovery.steps.join(' '), /postbattle Load fidelity/);
    assert.deepEqual(fs.readdirSync(path.join(inputs.root, 'test/binaries/candidates')), []);
  });
  await check('Disciples II preserves partial and concurrent sync, never parses unpinned inventory', async () => {
    const inputs = disciples2(), p = plan('disciples2_demo', inputs);
    const inventory = path.join(inputs.root, p.recovery.installed.inventory.destination);
    fs.mkdirSync(path.dirname(inventory), { recursive: true }); fs.writeFileSync(inventory, '{partial sync');
    const marker = path.join(path.dirname(inventory), 'owner-file'); fs.writeFileSync(marker, 'retain');
    const before = [inventory, marker].map(identity);
    const after = await fetchFixture('disciples2_demo', inputs, { transport: never });
    assert.equal(after.status, 'local-partial-sync'); assert.equal(after.local.complete, false);
    assert.equal(after.recovery.installed.inventory.localState, 'present-unverified');
    assert.deepEqual([inventory, marker].map(identity), before);
    const addition = path.join(path.dirname(inventory), 'installed/concurrent.bin');
    fs.mkdirSync(path.dirname(addition)); fs.writeFileSync(addition, 'new laptop sync');
    const added = identity(addition); await fetchFixture('disciples2_demo', inputs, { transport: never });
    assert.deepEqual(identity(addition), added);
    assert.deepEqual(fs.readdirSync(path.join(inputs.root, 'test/binaries/candidates')), ['disciples2-demo']);
  });
  await check('Disciples II complete-looking authored payloads never qualify original recovery', async () => {
    const inputs = disciples2(), p = plan('disciples2_demo', inputs);
    for (const e of [...p.recovery.installed.files, p.recovery.installed.inventory, p.recovery.package]) {
      const file = path.join(inputs.root, e.destination); fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, 'authored small fixture, never original media');
    }
    const after = await fetchFixture('disciples2_demo', inputs, { transport: never });
    assert.equal(after.status, 'local-partial-sync'); assert.equal(after.local.complete, false);
    assert.equal(after.recovery.availability, 'invalid-local-original');
    assert.deepEqual(after.recovery.installed.files.slice(0, 2).map(e => e.localState), ['invalid', 'invalid']);
    assert(after.recovery.installed.files.slice(2).every(e => e.localState === 'present-unverified'));
    assert.equal(after.local.missing.length, 0); assert.equal(after.local.invalid.length, 2);
  });
  await check('Disciples II source and registered history drift fails closed without transport', async () => {
    for (const change of [
      i => { i.manifest.candidates.find(c => c.id === 'disciples2-demo').sourcePage += '/other'; },
      i => { i.manifest.candidates.find(c => c.id === 'disciples2-demo').packages.push({ url: 'https://example.invalid/guessed.exe' }); },
      i => { i.apps.disciples2_demo.exe += '.other'; },
      i => { i.apps.disciples2_demo.dlls.pop(); },
      i => { i.apps.disciples2_demo.files.push({ url: '../escape' }); },
      i => { i.apps.disciples2_demo.localFileManifest += '.other'; },
      i => { i.apps.disciples2_demo.startupRegistry = [{ key: 'drift' }]; },
      i => { i.disciples2Notes = i.disciples2Notes.replaceAll('e37753c2319380a933fb105b28639d5cacb2ed429731f5ae53706f047c8d03b0', 'unknown'); },
      i => { i.disciples2Notes = i.disciples2Notes.replaceAll('adba242a0a3563651baffa6ec7d9a6c0978b7ae844a1cccedb2a1f4e8eb7b1f8', 'unknown'); },
      i => { i.sources = ''; },
      i => { i.sources = i.sources.replaceAll('c53417bcc617790d9671ec385c49ee6f018846c9', 'unknown'); },
    ]) {
      const inputs = disciples2(); change(inputs);
      const p = await fetchFixture('disciples2_demo', inputs, { transport: never });
      assert.equal(p.status, 'missing-provenance'); assert.equal(p.recovery, undefined);
    }
  });
  await check('Disciples II refuses source, payload, inventory and ancestor links without mutation', async () => {
    for (const select of [p => p.recovery.package.destination,
      p => p.recovery.installed.files[0].destination, p => p.recovery.installed.files[2].destination,
      p => p.recovery.installed.inventory.destination, () => 'test/binaries/candidates/disciples2-demo']) {
      const inputs = disciples2(), relative = select(plan('disciples2_demo', inputs));
      const outside = path.join(inputs.root, 'outside'); fs.mkdirSync(outside); fs.writeFileSync(path.join(outside, 'marker'), 'keep');
      const filename = path.join(inputs.root, relative); fs.mkdirSync(path.dirname(filename), { recursive: true }); fs.symlinkSync(outside, filename);
      const before = identity(path.join(outside, 'marker'));
      await assert.rejects(fetchFixture('disciples2_demo', inputs, { transport: never }), /symlink/);
      assert.deepEqual(identity(path.join(outside, 'marker')), before); assert.deepEqual(fs.readdirSync(outside), ['marker']);
    }
  });
  function mdk2() { return { ...setup(), manifest: structuredClone(real.manifest),
    apps: { ...real.apps, mdk2_demo: structuredClone(real.apps.mdk2_demo) }, mdk2Notes: real.mdk2Notes }; }
  await check('MDK2 reports authentic IS6 source and separate installed/prepared anchors without transport', async () => {
    const inputs = mdk2(), p = await fetchFixture('mdk2_demo', inputs, { transport: never });
    assert.equal(p.status, 'unsupported'); assert.equal(p.recipe, null);
    assert.equal(p.local.complete, false); assert.equal(p.recovery.automaticExtraction, false);
    assert.equal(p.recovery.availability, 'missing-after-loss');
    assert.equal(p.recovery.package.url, 'https://archive.org/download/Mdk2Demo/MDK2Demo.exe');
    assert.equal(p.recovery.package.size, 86442069);
    assert.equal(p.recovery.package.sha1, '981cd1f0774c6dae690cdf97bf08d975a43f8e81');
    assert.equal(p.recovery.package.sha256, null);
    assert.match(p.recovery.package.destination, /\/sources\/MDK2Demo.exe$/);
    const installed = p.recovery.installed;
    assert.equal(installed.executable.destination, real.apps.mdk2_demo.exe);
    assert.equal(installed.executable.size, 761856);
    assert.equal(installed.executable.sha256, 'b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1');
    assert.equal(installed.inventory.destination, real.apps.mdk2_demo.localFileManifest);
    assert.equal(installed.config.size, 88); assert.equal(installed.historicalInstalledTreeFileCount, 28);
    assert.equal(installed.completePayloadPins, false); assert.equal(installed.gameplayReady, false);
    assert.deepEqual(installed.files, []); assert.equal(p.local.missing.length, 3);
    assert.match(p.recovery.steps.join(' '), /BEFORE any manual extraction/);
    assert.match(p.recovery.steps.join(' '), /unshield groups Minimum \+ english/);
    assert.match(p.recovery.steps.join(' '), /unsafe archive paths/);
    assert.deepEqual(fs.readdirSync(path.join(inputs.root, 'test/binaries/candidates')), []);
  });
  await check('MDK2 preserves partial sync and never parses an unpinned inventory', async () => {
    const inputs = mdk2(), p = plan('mdk2_demo', inputs);
    const entries = [p.recovery.package, p.recovery.installed.executable,
      p.recovery.installed.inventory, p.recovery.installed.config];
    for (const e of entries) {
      const file = path.join(inputs.root, e.destination);
      fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, '{partial sync, not valid JSON');
    }
    const before = entries.map(e => fs.readFileSync(path.join(inputs.root, e.destination)));
    const after = await fetchFixture('mdk2_demo', inputs, { transport: never });
    assert.equal(after.status, 'local-partial-sync'); assert.equal(after.local.complete, false);
    assert.equal(after.recovery.package.localState, 'invalid');
    assert.equal(after.recovery.installed.inventory.localState, 'invalid');
    assert.deepEqual(after.recovery.installed.files, []); assert.equal(after.local.invalid.length, 3);
    entries.forEach((e, i) => assert.deepEqual(fs.readFileSync(path.join(inputs.root, e.destination)), before[i]));
    // A later sync addition remains untouched on the next read-only fetch.
    const addition = path.join(inputs.root, 'test/binaries/candidates/mdk2-demo/installed/mdk2demo/data/local.zip');
    fs.mkdirSync(path.dirname(addition), { recursive: true }); fs.writeFileSync(addition, 'authored sync sentinel');
    await fetchFixture('mdk2_demo', inputs, { transport: never });
    assert.equal(fs.readFileSync(addition, 'utf8'), 'authored sync sentinel');
    assert.equal(fs.readdirSync(path.join(inputs.root, 'test/binaries/candidates')).some(n => n.startsWith('.mdk2')), false);
  });
  await check('MDK2 complete-looking prepared files do not establish original recovery', async () => {
    const inputs = mdk2(), p = plan('mdk2_demo', inputs), installed = p.recovery.installed;
    for (const e of [installed.executable, installed.config, installed.inventory]) {
      const file = path.join(inputs.root, e.destination); fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, e === installed.inventory ? JSON.stringify({ schemaVersion: 1, files: [] }) : Buffer.alloc(e.size, 65));
    }
    const after = await fetchFixture('mdk2_demo', inputs, { transport: never });
    assert.equal(after.local.complete, false); assert.equal(after.recovery.availability, 'missing-after-loss');
    assert.equal(after.recovery.installed.executable.localState, 'invalid');
    assert.equal(after.recovery.installed.config.localState, 'invalid');
    assert.equal(after.recovery.installed.inventory.localState, 'invalid');
  });
  await check('MDK2 documented prepared config verifies independently without qualifying source or installed media', async () => {
    const inputs = mdk2(), p = plan('mdk2_demo', inputs);
    const config = Buffer.from('chSetVideoMode(640, 480, 16, 16, 60, 1, 1, 0.8, 0, 1, 0, 0)\r\nchSndForceSoftwareMode(1)\r\n');
    assert.equal(config.length, 88);
    const filename = path.join(inputs.root, p.recovery.installed.config.destination);
    fs.mkdirSync(path.dirname(filename), { recursive: true }); fs.writeFileSync(filename, config);
    const after = await fetchFixture('mdk2_demo', inputs, { transport: never });
    assert.equal(after.recovery.installed.config.localState, 'verified');
    assert.equal(after.recovery.package.localState, 'absent');
    assert.equal(after.recovery.installed.executable.localState, 'absent');
    assert.equal(after.local.complete, false); assert.equal(after.recovery.installed.gameplayReady, false);
    assert.deepEqual(fs.readFileSync(filename), config);
  });
  await check('MDK2 fails closed on source, extraction chain, mapping and history drift', async () => {
    for (const change of [
      i => { i.manifest.candidates.find(c => c.id === 'mdk2-demo').packages[0].sha1 = '0'.repeat(40); },
      i => { i.manifest.candidates.find(c => c.id === 'mdk2-demo').sourcePage += '/other'; },
      i => { i.manifest.candidates.find(c => c.id === 'mdk2-demo').postExtract[2].group = 'other'; },
      i => { i.apps.mdk2_demo.exe = 'test/binaries/candidates/mdk2-demo/installed/mdk2demo/MDK2.exe'; },
      i => { i.apps.mdk2_demo.files.push({ url: 'test/binaries/foreign.dll' }); },
      i => { i.apps.mdk2_demo.workingDirectory = 'c:\\'; },
      i => { i.apps.mdk2_demo.dlls = ['test/binaries/foreign.dll']; },
      i => { i.mdk2Notes = i.mdk2Notes.replaceAll('b3e0226e411abff17ddabb723e493e95579490cb49bfe3787b1eade1144e27c1', 'unknown'); },
      i => { i.manifest.assetRoot = '../outside'; },
    ]) {
      const inputs = mdk2(); change(inputs);
      const p = await fetchFixture('mdk2_demo', inputs, { transport: never });
      assert.equal(p.status, 'missing-provenance'); assert.equal(p.local.complete, false); assert.equal(p.recovery, undefined);
    }
  });
  await check('MDK2 rejects symlinked source and installed inventory without touching targets', async () => {
    for (const select of [p => p.recovery.package, p => p.recovery.installed.inventory]) {
      const inputs = mdk2(), e = select(plan('mdk2_demo', inputs));
      const outside = path.join(inputs.root, 'sentinel'); fs.writeFileSync(outside, 'authored sentinel');
      const file = path.join(inputs.root, e.destination); fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.symlinkSync(outside, file);
      await assert.rejects(fetchFixture('mdk2_demo', inputs, { transport: never }), /symlink/);
      assert.equal(fs.readFileSync(outside, 'utf8'), 'authored sentinel');
    }
  });
  function worms2() { return { ...setup(), manifest: structuredClone(real.manifest),
    apps: { ...real.apps, worms2_demo: structuredClone(real.apps.worms2_demo) }, worms2Notes: real.worms2Notes }; }
  await check('Worms 2 records separate original ZIP, setup and installed identities without transport', async () => {
    const inputs = worms2(), p = await fetchFixture('worms2_demo', inputs, { transport: never });
    assert.equal(p.status, 'unsupported'); assert.equal(p.recipe, null);
    assert.equal(p.local.complete, false); assert.equal(p.recovery.automaticExtraction, false);
    assert.equal(p.recovery.availability, 'missing-after-loss');
    assert.equal(p.recovery.package.size, 7299379);
    assert.equal(p.recovery.package.sha1, '30d3c4858cc99c412a21085e1740bd7ca9123a8a');
    assert.equal(p.recovery.package.sha256, 'c65d36cef69437f066a3d50d8ff26d43d228a0595d7bcc106d541375e1d3cfd8');
    assert.match(p.recovery.package.destination, /\/Worms2Demo10Oct.zip$/);
    assert.match(p.recovery.setup.destination, /\/installer-10oct\/SETUP.EXE$/);
    assert.equal(p.recovery.setup.size, null); assert.equal(p.recovery.setup.completePayloadPins, false);
    assert.equal(p.recovery.setup.sha256, '795c2f00a669bdbcea105402c5341a1efecdb7d4e64d0a4d8d9ab3d509649e12');
    const installed = p.recovery.installed;
    assert.equal(installed.historicalInstallationFileCount, 158);
    assert.equal(installed.registeredInputCount, 149); assert.equal(installed.completePayloadPins, false);
    assert.equal(installed.gameplayReady, false); assert.equal(installed.registeredClosurePresent, false);
    assert.equal(installed.files.filter(f => f.sha256).length, 4);
    assert.equal(installed.files.filter(f => f.sha256 === null).length, 145);
    assert.deepEqual(installed.files.map(f => f.destination),
      [real.apps.worms2_demo.exe, ...real.apps.worms2_demo.files.map(f => f.url)]);
    assert.match(p.recovery.steps.join(' '), /BEFORE any manual extraction/);
    assert.match(p.recovery.steps.join(' '), /unsafe archive paths/);
    assert.deepEqual(fs.readdirSync(path.join(inputs.root, 'test/binaries/candidates')), []);
  });
  await check('Worms 2 partial sync is preserved and invalid source/setup/game anchors stay separate', async () => {
    const inputs = worms2(), initial = plan('worms2_demo', inputs);
    const entries = [initial.recovery.package, initial.recovery.setup, ...initial.recovery.installed.files];
    for (const entry of entries) {
      const name = path.join(inputs.root, entry.destination);
      fs.mkdirSync(path.dirname(name), { recursive: true }); fs.writeFileSync(name, 'authored small text fixture');
    }
    const before = entries.map(e => {
      const name = path.join(inputs.root, e.destination), s = fs.statSync(name);
      return [s.ino, s.mtimeMs, s.size, digest(fs.readFileSync(name), 'sha256')];
    });
    const p = await fetchFixture('worms2_demo', inputs, { transport: never });
    assert.equal(p.status, 'local-partial-sync'); assert.equal(p.local.complete, false);
    assert.equal(p.recovery.availability, 'invalid-local-original');
    assert.equal(p.recovery.package.localState, 'invalid'); assert.equal(p.recovery.setup.localState, 'invalid');
    assert.equal(p.local.invalid.length, 4); assert.deepEqual(p.local.missing, []);
    assert.equal(p.recovery.installed.files.filter(f => f.localState === 'present-unverified').length, 145);
    assert.equal(p.local.registeredClosurePresent, false);
    assert.deepEqual(entries.map(e => {
      const name = path.join(inputs.root, e.destination), s = fs.statSync(name);
      return [s.ino, s.mtimeMs, s.size, digest(fs.readFileSync(name), 'sha256')];
    }), before);
    fs.unlinkSync(path.join(inputs.root, real.apps.worms2_demo.files.at(-1).url));
    assert.deepEqual(plan('worms2_demo', inputs).local.missing, [real.apps.worms2_demo.files.at(-1).url]);
  });
  await check('Worms 2 changed source pins, setup path, VFS mappings and dependencies fail closed', async () => {
    for (const mutate of [
      (c, a, i) => { i.worms2Notes = ''; },
      c => { c.packages[0].sha1 = '0'.repeat(40); },
      c => { c.packages[0].url += '?other'; },
      c => { c.packages[0].into = 'installed-10oct'; },
      c => { c.sourcePage = 'https://example.invalid'; },
      c => { c.executables = ['installed-10oct/worms2.dat']; },
      c => { c.postExtract = [{ type: 'unshield' }]; },
      (c, a) => { a.files.pop(); },
      (c, a) => { a.files[0].vfsPath = 'c:\\wrong'; },
      (c, a) => { a.dlls = ['test/binaries/foreign.dll']; },
      (c, a) => { a.exe += '.other'; },
    ]) {
      const inputs = worms2(); mutate(inputs.manifest.candidates.find(c => c.id === 'worms-2-demo'), inputs.apps.worms2_demo, inputs);
      assert.equal((await fetchFixture('worms2_demo', inputs, { transport: never })).status, 'missing-provenance');
      assert.deepEqual(fs.readdirSync(path.join(inputs.root, 'test/binaries/candidates')), []);
    }
  });
  await check('Worms 2 even matching all four anchors and present companions cannot qualify incomplete pins', async () => {
    const inputs = worms2(), initial = plan('worms2_demo', inputs);
    const pins = new Map();
    for (const [index, entry] of initial.recovery.installed.files.entries()) {
      const name = path.join(inputs.root, entry.destination), text = 'authored-worms-anchor-' + index;
      fs.mkdirSync(path.dirname(name), { recursive: true }); fs.writeFileSync(name, text);
      if (entry.sha256) pins.set(text, entry.sha256);
    }
    // Inject only the four digest results over tiny authored text inputs.
    // No authored byte identity is represented as authentic game media.
    const originalHash = crypto.createHash;
    crypto.createHash = algorithm => {
      const actual = originalHash(algorithm); let text = '';
      return { update(bytes) { text += bytes.toString(); actual.update(bytes); return this; },
        digest(format) { return algorithm === 'sha256' && pins.has(text) ? pins.get(text) : actual.digest(format); } };
    };
    try {
      const p = await fetchFixture('worms2_demo', inputs, { transport: never });
      assert.equal(p.status, 'local-partial-sync'); assert.equal(p.local.complete, false);
      assert.equal(p.local.registeredClosurePresent, true);
      assert.equal(p.recovery.installed.completePayloadPins, false); assert.equal(p.recovery.installed.gameplayReady, false);
      assert.equal(p.recovery.installed.files.filter(f => f.localState === 'verified').length, 4);
      assert.equal(p.recovery.package.localState, 'absent'); assert.equal(p.recovery.setup.localState, 'absent');
      assert.deepEqual(p.local.invalid, []); assert.deepEqual(p.local.missing, []);
    } finally { crypto.createHash = originalHash; }
  });
  await check('Worms 2 setup and package symlinks are refused without reading outside sync', async () => {
    for (const kind of ['package', 'setup']) {
      const inputs = worms2(), p = plan('worms2_demo', inputs);
      const outside = path.join(inputs.root, 'outside.txt'); fs.writeFileSync(outside, 'retain');
      const name = path.join(inputs.root, p.recovery[kind].destination);
      fs.mkdirSync(path.dirname(name), { recursive: true }); fs.symlinkSync(outside, name);
      await assert.rejects(fetchFixture('worms2_demo', inputs, { transport: never }), /symlink/);
      assert.equal(fs.readFileSync(outside, 'utf8'), 'retain'); assert.equal(fs.lstatSync(name).isSymbolicLink(), true);
    }
  });
  const d2Root = 'test/binaries/candidates/diablo-2-demo-installer';
  const d2Record = fs.readFileSync(path.join(__dirname, '../docs/re-notes/diablo2-fixtures-20261019.json'), 'utf8');
  const d2Pins = JSON.parse(d2Record).files;
  function diablo2() { return { ...setup(), manifest: structuredClone(real.manifest),
    diablo2Record: d2Record, diablo2Notes: real.diablo2Notes }; }
  function d2Write(inputs, pin) {
    const filename = path.join(inputs.root, d2Root, pin.path);
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    const fd = fs.openSync(filename, 'w');
    fs.writeSync(fd, Buffer.from('fixture-pin:' + pin.path + '\n'));
    fs.ftruncateSync(fd, pin.bytes); fs.closeSync(fd);
    return filename;
  }
  async function d2Synthetic(run) {
    // Sparse text fixtures exercise the production stream/size/path checks.
    // Only their digest is mocked; no synthetic bytes are called authentic.
    const originalHash = crypto.createHash;
    crypto.createHash = algorithm => {
      const actual = originalHash(algorithm); let first, total = 0;
      return { update(bytes) { bytes = Buffer.from(bytes); first ??= bytes.subarray(0, 256).toString(); total += bytes.length;
        actual.update(bytes); return this; }, digest(format) {
        if (!first?.startsWith('fixture-pin:')) return actual.digest(format);
        const pin = d2Pins.find(p => p.path === first.split('\n')[0].slice(12));
        assert(pin); assert.equal(total, pin.bytes); assert.equal(format, 'hex');
        return algorithm === 'sha1' ? 'f7aa7f76b9f4c7584d4980cb32a7de97394a3f05' : pin.sha256;
      } };
    };
    try { await run(); } finally { crypto.createHash = originalHash; }
  }
  await check('Diablo II missing after loss has one manual original recipe and all 25 exact payload destinations', async () => {
    const inputs = diablo2();
    for (const id of ['diablo2_demo', 'diablo2_demo_installer']) {
      const p = await fetchFixture(id, inputs, { transport: never });
      assert.equal(p.status, 'unsupported'); assert.equal(p.recipe, null); assert.equal(p.local.complete, false);
      assert.equal(p.recovery.automaticExtraction, false);
      assert.equal(p.recovery.availability, 'missing-after-loss');
      assert.equal(p.recovery.package.size, 138309685);
      assert.equal(p.recovery.package.sha1, 'f7aa7f76b9f4c7584d4980cb32a7de97394a3f05');
      assert.equal(p.recovery.package.sha256, d2Pins[0].sha256);
      assert.equal(p.recovery.installed.files.length, 25);
      assert.deepEqual(p.recovery.installed.files.map(p => p.destination).sort(),
        d2Pins.slice(1).map(p => d2Root + '/' + p.path).sort());
      assert.equal(p.recovery.installed.gameplayReady, false);
      assert.match(p.recovery.installed.pinProvenance, /historical-local-observations/);
      assert.match(p.recovery.steps.join(' '), /Adding shortcuts/);
      assert.equal(p.recovery.optionalMetadataRequired, false);
    }
    assert.deepEqual(fs.readdirSync(path.join(inputs.root, 'test/binaries/candidates')), []);
  });
  await check('Diablo II all installed identities do not require wrapper or optional metadata and never prove gameplay', () => d2Synthetic(async () => {
    const inputs = diablo2(); d2Pins.slice(1).forEach(p => d2Write(inputs, p));
    const p = await fetchFixture('diablo2_demo', inputs, { transport: never });
    assert.equal(p.status, 'local-complete'); assert.equal(p.local.complete, true);
    assert.equal(p.recovery.package.localState, 'absent');
    assert.equal(p.recovery.installed.gameplayReady, false);
    assert(p.recovery.installed.files.every(f => f.localState === 'verified'));
    assert.equal(plan('diablo2_demo_installer', inputs).local.complete, false);
    d2Write(inputs, d2Pins[0]);
    assert.equal(plan('diablo2_demo_installer', inputs).status, 'local-complete');
  }));
  await check('Diablo II missing native DLLs, MPQ and EXE each refuse despite other verified files', () => d2Synthetic(async () => {
    const inputs = diablo2(); d2Pins.forEach(p => d2Write(inputs, p));
    for (const pin of d2Pins.slice(1)) {
      const filename = path.join(inputs.root, d2Root, pin.path); fs.unlinkSync(filename);
      const p = await fetchFixture('diablo2_demo', inputs, { transport: never });
      assert.equal(p.status, 'local-partial-sync'); assert.equal(p.local.complete, false);
      assert.deepEqual(p.local.missing, [d2Root + '/' + pin.path]);
      d2Write(inputs, pin);
    }
  }));
  await check('Diablo II same-size tampered native DLL and wrapper fail real hashes and partial sync stays unchanged', async () => {
    const inputs = diablo2(); const pins = [d2Pins[0], d2Pins.find(p => p.path.endsWith('/storm.dll'))];
    const names = pins.map(p => d2Write(inputs, p));
    const before = names.map(n => fs.statSync(n));
    const p = await fetchFixture('diablo2_demo', inputs, { transport: never });
    assert.equal(p.status, 'local-partial-sync'); assert.equal(p.local.complete, false);
    assert.equal(p.recovery.package.localState, 'invalid');
    assert.deepEqual(p.local.invalid, [d2Root + '/' + pins[1].path]);
    names.forEach((n, i) => { const after = fs.statSync(n);
      assert.equal(after.size, before[i].size); assert.equal(after.mtimeMs, before[i].mtimeMs);
      assert.equal(after.ino, before[i].ino); });
  });
  await check('Diablo II changed provenance, omitted/extra dependencies and exact path drift fail closed', async () => {
    const game = real.apps.diablo2_demo;
    for (const mutate of [
      i => { i.diablo2Record = ''; },
      i => { i.diablo2Record = i.diablo2Record.replace(d2Pins[1].sha256, '0'.repeat(64)); },
      i => { i.diablo2Notes = ''; }, i => { i.sources = ''; },
      i => { i.manifest.candidates.find(c => c.id === 'diablo-2-demo-installer').packages[0].sha1 = '0'.repeat(40); },
      i => { i.manifest.candidates.find(c => c.id === 'diablo-2-demo-installer').sourcePage = 'https://example.invalid/repack'; },
      ...[
        { dlls: game.dlls.slice(1) }, { dlls: [...game.dlls, d2Root + '/extra.dll'] },
        { files: game.files.slice(1) }, { files: [...game.files, d2Root + '/extra.mpq'] },
        { exe: game.exe.replace('installed-extracted/', 'installed-extracted-extra/') },
        { dlls: [d2Root + '/installed-extracted/../storm.dll', ...game.dlls.slice(1)] },
        { localFileManifest: d2Root + '/metadata.json' },
      ].map(change => i => { i.apps = { ...i.apps, diablo2_demo: { ...game, ...change } }; }),
    ]) {
      const inputs = diablo2(); mutate(inputs);
      const p = await fetchFixture('diablo2_demo', inputs, { transport: never });
      assert.equal(p.status, 'missing-provenance'); assert.equal(p.local.complete, false);
      assert.equal(p.recovery, undefined);
    }
  });
  await check('Diablo II exact package/payload containment rejects ancestor and native DLL symlinks', () => {
    for (const relative of ['', '/installed-extracted', '/installed-extracted/storm.dll', '/DiabloIIDemo.exe']) {
      const inputs = diablo2(), filename = path.join(inputs.root, d2Root + relative);
      fs.mkdirSync(path.dirname(filename), { recursive: true }); fs.symlinkSync(temp, filename);
      assert.throws(() => plan('diablo2_demo', inputs), /symlink/);
    }
  });
  const h3Root = 'test/binaries/candidates/heroes-3-demo-installer';
  function heroes3() {
    return { ...setup(), manifest: structuredClone(real.manifest), heroes3Notes: real.heroes3Notes };
  }
  function h3Write(inputs, relative, bytes = 'synthetic text; never executed') {
    const filename = path.join(inputs.root, h3Root, relative);
    fs.mkdirSync(path.dirname(filename), { recursive: true }); fs.writeFileSync(filename, bytes);
    return filename;
  }
  await check('Heroes III both IDs distinguish lost original wrapper, setup and installed game without fetching', async () => {
    const inputs = heroes3();
    for (const id of ['heroes3_demo', 'heroes3_demo_installer']) {
      const p = await fetchFixture(id, inputs, { transport: never });
      assert.equal(p.status, 'unsupported'); assert.equal(p.recipe, null); assert.equal(p.local.complete, false);
      const r = p.recovery;
      assert.equal(r.availability, 'missing-after-loss'); assert.equal(r.automaticExtraction, false);
      assert.match(r.historicalAcquisition, /installed-game-recorded/);
      assert.equal(r.package.url, 'https://archive.org/download/HeroesOfMightAndMagicIiiTheRestorationOfErathia/h3demo.exe');
      assert.equal(r.package.destination, h3Root + '/h3demo.exe');
      assert.equal(r.package.sha1, '8d44f794a3fe80bea524f90b38fed3325ca3d1cb');
      assert.equal(r.package.sha256, null); assert.equal(r.package.size, null);
      assert.equal(r.installed.completePayloadPins, false); assert.equal(r.installed.gameplayReady, false);
      assert.equal(r.extractedSetup.installerReady, false);
      assert.equal(r.installed.availability, 'missing-after-loss');
      assert.equal(r.extractedSetup.availability, 'missing-after-loss');
      assert.equal(r.installed.files.length, 24); assert.equal(r.extractedSetup.files.length, 20);
      assert.equal(r.installed.files[0].destination, h3Root + '/installed-extracted/Program_Files/h3demo.exe');
      assert.equal(r.extractedSetup.files[0].destination, h3Root + '/installer-engine/_ins5576._mp');
      assert(r.installed.files.concat(r.extractedSetup.files).every(f => f.sha256 === null && f.size === null));
      assert.match(r.steps.join(' '), /four middleware.*fourteen MP3s/);
      assert.match(r.steps.join(' '), /final shortcut\/readme page/);
      assert.match(r.extraction, /unsupported-installshield/);
    }
    assert.deepEqual(fs.readdirSync(path.join(inputs.root, 'test/binaries/candidates')), []);
  });
  await check('Heroes III complete-looking synthetic sync cannot masquerade as verified recovery', async () => {
    const inputs = heroes3(), initial = plan('heroes3_demo', inputs);
    for (const file of initial.recovery.installed.files.concat(initial.recovery.extractedSetup.files)) {
      h3Write(inputs, file.destination.slice(h3Root.length + 1));
    }
    h3Write(inputs, 'h3demo.exe');
    for (const id of ['heroes3_demo', 'heroes3_demo_installer']) {
      const p = await fetchFixture(id, inputs, { transport: never });
      assert.equal(p.status, 'local-partial-sync'); assert.equal(p.local.complete, false);
      assert.deepEqual(p.local.missing, []);
      assert.equal(p.recovery.package.localState, 'invalid');
      assert.equal(p.recovery.availability, 'invalid-local-original');
      assert(p.recovery.installed.files.every(f => f.localState === 'present-unverified'));
      assert(p.recovery.extractedSetup.files.every(f => f.localState === 'present-unverified'));
      assert.equal(p.recovery.installed.gameplayReady, false);
    }
    assert.equal(fs.readFileSync(path.join(inputs.root, h3Root, 'h3demo.exe'), 'utf8'), 'synthetic text; never executed');
  });
  await check('Heroes III partial laptop sync retains files and reports exact missing destinations including empty DLL', async () => {
    const inputs = heroes3();
    h3Write(inputs, 'installed-extracted/Program_Files/h3demo.exe', 'retain game sync');
    h3Write(inputs, 'installed-extracted/Program_Files/MSS32.DLL', '');
    h3Write(inputs, 'owner-file', 'retain unrelated sync');
    const p = await fetchFixture('heroes3_demo', inputs, { transport: never });
    assert.equal(p.status, 'local-partial-sync'); assert.equal(p.local.missing.length, 23);
    assert(p.local.missing.includes(h3Root + '/installed-extracted/Program_Files/MSS32.DLL'));
    assert.equal(p.recovery.installed.availability, 'partial-or-unverified-local');
    assert.equal(p.recovery.package.localState, 'absent');
    assert.equal(fs.readFileSync(path.join(inputs.root, h3Root, 'owner-file'), 'utf8'), 'retain unrelated sync');
    assert.equal(fs.readFileSync(path.join(inputs.root, h3Root, 'installed-extracted/Program_Files/h3demo.exe'), 'utf8'), 'retain game sync');
  });
  await check('Heroes III verified wrapper SHA-1 never verifies either registered executable or manufactures SHA-256 pins', async () => {
    const inputs = heroes3(); h3Write(inputs, 'h3demo.exe', 'synthetic-wrapper');
    const originalHash = crypto.createHash, calls = [];
    // Test-only success seam for small text, not an authentic distribution.
    crypto.createHash = algorithm => ({ update(bytes) { calls.push([algorithm, bytes.toString()]); return this; },
      digest() { return '8d44f794a3fe80bea524f90b38fed3325ca3d1cb'; } });
    try {
      for (const id of ['heroes3_demo', 'heroes3_demo_installer']) {
        const p = await fetchFixture(id, inputs, { transport: never });
        assert.equal(p.status, 'local-partial-sync'); assert.equal(p.local.complete, false);
        assert.equal(p.recovery.availability, 'verified-local-original-wrapper-sha1-only');
        assert.deepEqual(p.recovery.package.verifiedAlgorithms, ['sha1']);
        assert.equal(p.recovery.package.sha256, null);
        assert.equal(p.recovery.installed.gameplayReady, false); assert.equal(p.recovery.extractedSetup.installerReady, false);
      }
      assert.deepEqual(calls, [['sha1', 'synthetic-wrapper'], ['sha1', 'synthetic-wrapper']]);
    } finally { crypto.createHash = originalHash; }
  });
  await check('Heroes III missing or altered provenance and added dependencies fail closed for both app IDs', async () => {
    for (const mutate of [
      i => { i.heroes3Notes = ''; }, i => { i.sources = ''; },
      i => { i.manifest.candidates = i.manifest.candidates.filter(c => c.id !== 'heroes-3-demo-installer'); },
      ...['sha1', 'url', 'type', 'destination', 'sha256'].map(key => i => {
        i.manifest.candidates.find(c => c.id === 'heroes-3-demo-installer').packages[0][key] = 'replacement';
      }),
      ...['heroes3_demo', 'heroes3_demo_installer'].flatMap(id => [
        i => { i.apps = { ...i.apps, [id]: { ...i.apps[id], exe: h3Root + '/h3demo.exe' } }; },
        i => { i.apps = { ...i.apps, [id]: { ...i.apps[id], dlls: [] } }; },
        i => { i.apps = { ...i.apps, [id]: { ...i.apps[id], files: [...i.apps[id].files, h3Root + '/extra.dat'] } }; },
        i => { i.apps = { ...i.apps, [id]: { ...i.apps[id], localFileManifest: h3Root + '/untrusted.json' } }; },
      ]),
    ]) {
      const inputs = heroes3(); mutate(inputs);
      for (const id of ['heroes3_demo', 'heroes3_demo_installer']) {
        const p = await fetchFixture(id, inputs, { transport: never });
        assert.equal(p.status, 'missing-provenance'); assert.equal(p.local.complete, false);
        assert.equal(p.recovery, undefined); assert.equal(p.recipe, null);
      }
    }
  });
  await check('Heroes III symlink wrapper, engine and game tree are refused without writes', () => {
    for (const relative of ['h3demo.exe', 'installer-engine', 'installed-extracted']) {
      const inputs = heroes3(); fs.mkdirSync(path.join(inputs.root, h3Root), { recursive: true });
      fs.symlinkSync(temp, path.join(inputs.root, h3Root, relative));
      assert.throws(() => plan('heroes3_demo', inputs), /symlink/);
    }
  });
  function claw() {
    const inputs = setup();
    inputs.manifest = structuredClone(real.manifest);
    inputs.originalSources = real.originalSources;
    return inputs;
  }
  const clawRoot = 'test/binaries/candidates/captain-claw-demo';
  const clawTarget = (inputs, relative) => path.join(inputs.root, clawRoot, relative);
  const lf2Root = 'test/binaries/candidates/little-fighter-2-installer';
  function lf2() { return { ...claw(), lf2Notes: real.lf2Notes }; }
  function lf2Write(inputs, relative, bytes) {
    const filename = path.join(inputs.root, lf2Root, relative);
    fs.mkdirSync(path.dirname(filename), { recursive: true }); fs.writeFileSync(filename, bytes);
    return filename;
  }
  await check('LF2 both app IDs retain authentic separate installer and executable pins after loss', async () => {
    const inputs = lf2(), before = fs.readdirSync(path.join(inputs.root, 'test/binaries/candidates'));
    for (const id of ['little_fighter_2', 'little_fighter_2_installer']) {
      const p = await fetchFixture(id, inputs, { transport: never });
      assert.equal(p.status, 'unsupported'); assert.equal(p.recipe, null); assert.equal(p.local.complete, false);
      assert.equal(p.recovery.automaticExtraction, false);
      assert.equal(p.recovery.availability, 'missing-after-loss');
      assert.match(p.recovery.historicalAcquisition, /installed-game-recorded/);
      assert.equal(p.recovery.extraction, 'unsupported-original-win32-installer');
      assert.deepEqual(p.recovery.package, {
        url: 'https://archive.org/download/lf2_v19/lf2_v19.exe', size: 12669116,
        sha1: '708c6be6dc4a195c1011fde480157862c60fbdee',
        sha256: '1e4e93510fc47ac636c918cdde97c645e02bcac611ec9d3181f4ecaf9733b819',
        format: 'original-win32-installer', destination: lf2Root + '/lf2_v19.exe', localState: 'absent', verifiedAlgorithms: [],
      });
      assert.equal(p.recovery.installed.executable.sha256, '41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251');
      assert.equal(p.recovery.installed.executable.size, null);
      assert.equal(p.recovery.installed.completePayloadPins, false); assert.equal(p.recovery.installed.gameplayReady, false);
      assert.equal(p.recovery.installed.availability, 'missing-after-loss');
      assert.match(p.recovery.steps.join(' '), /Welcome -> Directory.*Confirmation -> End/);
      assert.match(p.recovery.steps.join(' '), /reduced compatibility index/);
    }
    assert.deepEqual(fs.readdirSync(path.join(inputs.root, 'test/binaries/candidates')), before);
  });
  await check('LF2 partial sync is preserved and wrong executable hash cannot pass presence checks', async () => {
    const inputs = lf2();
    const exe = lf2Write(inputs, 'installed/lf2.exe', 'synthetic wrong executable');
    lf2Write(inputs, 'installed/.wine-assembly-browser.json', JSON.stringify({ schemaVersion: 1, files: [
      { url: 'lf2.exe' }, { url: 'bg/sys/thv/bg.dat' },
    ] }));
    const p = await fetchFixture('little_fighter_2', inputs, { transport: never });
    assert.equal(p.status, 'local-partial-sync'); assert.equal(p.local.complete, false);
    assert.deepEqual(p.local.invalid, [lf2Root + '/installed/lf2.exe']);
    assert.deepEqual(p.local.missing, [lf2Root + '/installed/bg/sys/thv/bg.dat']);
    assert.equal(fs.readFileSync(exe, 'utf8'), 'synthetic wrong executable');
  });
  await check('LF2 exact-size corrupt installer fails both recorded hash checks', async () => {
    const inputs = lf2(), filename = lf2Write(inputs, 'lf2_v19.exe', 'synthetic');
    fs.truncateSync(filename, 12669116); // sparse, no media or expansion
    const p = await fetchFixture('little_fighter_2_installer', inputs, { transport: never });
    assert.equal(p.status, 'local-partial-sync'); assert.equal(p.local.complete, false);
    assert.equal(p.recovery.package.localState, 'invalid');
    assert.equal(p.recovery.availability, 'invalid-local-original');
    assert.deepEqual(p.local.invalid, [lf2Root + '/lf2_v19.exe']);
  });
  await check('LF2 verified installer or executable plus complete-looking manifest never verifies game payload', async () => {
    const inputs = lf2();
    const packageFile = lf2Write(inputs, 'lf2_v19.exe', 'installer'); fs.truncateSync(packageFile, 12669116);
    lf2Write(inputs, 'installed/lf2.exe', 'executable');
    lf2Write(inputs, 'installed/data/data.txt', 'synthetic unpinned index');
    lf2Write(inputs, 'installed/.wine-assembly-browser.json', JSON.stringify({ schemaVersion: 1, files: [{ url: 'data/data.txt' }] }));
    // Explicit synthetic hash seam, never authentic guest bytes. Real corrupt
    // hashes are exercised separately; here verify algorithm and byte routing.
    const originalHash = crypto.createHash, calls = [];
    crypto.createHash = algorithm => {
      let first, total = 0;
      return { update(bytes) { first ??= bytes.subarray(0, 10).toString(); total += bytes.length; return this; },
        digest(format) {
          calls.push([first, algorithm, total]); assert.equal(format, 'hex');
          if (first.startsWith('installer')) {
            assert.equal(total, 12669116);
            return algorithm === 'sha1' ? '708c6be6dc4a195c1011fde480157862c60fbdee' : '1e4e93510fc47ac636c918cdde97c645e02bcac611ec9d3181f4ecaf9733b819';
          }
          assert.equal(first, 'executable'); assert.equal(algorithm, 'sha256'); assert.equal(total, 10);
          return '41ee2d29f41eb8e6975d14b42922fe40481d40c6b11eb7a2c6b239fbc578f251';
        } };
    };
    try {
      const installer = await fetchFixture('little_fighter_2_installer', inputs, { transport: never });
      assert.equal(installer.status, 'local-complete'); assert.equal(installer.recovery.installed.gameplayReady, false);
      const game = await fetchFixture('little_fighter_2', inputs, { transport: never });
      assert.equal(game.status, 'local-partial-sync'); assert.equal(game.local.complete, false);
      assert.equal(game.local.missing.length, 0); assert.equal(game.local.invalid.length, 0);
      assert.equal(game.recovery.installed.executable.localState, 'verified');
      assert.equal(game.recovery.installed.completePayloadPins, false);
      assert.deepEqual(calls.map(c => c[1]), ['sha1', 'sha256', 'sha256', 'sha1', 'sha256', 'sha256']);
      fs.unlinkSync(packageFile);
      const installedOnly = await fetchFixture('little_fighter_2', inputs, { transport: never });
      assert.equal(installedOnly.status, 'local-partial-sync');
      assert.equal(installedOnly.recovery.package.localState, 'absent');
    } finally { crypto.createHash = originalHash; }
  });
  await check('LF2 installer requires agreement with both recorded hashes', () => {
    const inputs = lf2(), filename = lf2Write(inputs, 'lf2_v19.exe', 'synthetic'); fs.truncateSync(filename, 12669116);
    const originalHash = crypto.createHash;
    try {
      for (const bad of ['sha1', 'sha256']) {
        crypto.createHash = algorithm => ({ update() { return this; }, digest() {
          return algorithm === bad ? '0'.repeat(algorithm === 'sha1' ? 40 : 64) : algorithm === 'sha1' ?
            '708c6be6dc4a195c1011fde480157862c60fbdee' : '1e4e93510fc47ac636c918cdde97c645e02bcac611ec9d3181f4ecaf9733b819';
        } });
        const p = plan('little_fighter_2_installer', inputs);
        assert.equal(p.local.complete, false); assert.equal(p.recovery.package.localState, 'invalid');
      }
    } finally { crypto.createHash = originalHash; }
  });
  await check('LF2 altered provenance, extra dependencies and replacement packages fail closed for both IDs', async () => {
    for (const mutate of [
      i => { i.originalSources = ''; }, i => { i.lf2Notes = ''; }, i => { i.sources = ''; },
      i => { i.manifest.candidates = i.manifest.candidates.filter(c => c.id !== 'little-fighter-2-installer'); },
      i => { i.manifest.candidates.find(c => c.id === 'little-fighter-2-installer').packages[0].sha1 = 'a'.repeat(40); },
      i => { i.manifest.candidates.find(c => c.id === 'little-fighter-2-installer').packages[0].url = 'https://example.invalid/repack'; },
      i => { i.manifest.candidates.find(c => c.id === 'little-fighter-2-installer').packages.push({}); },
      i => { i.manifest.candidates.find(c => c.id === 'little-fighter-2-installer').cli.dlls = ['extra.dll']; },
      i => { i.manifest.candidates.find(c => c.id === 'little-fighter-2-installer').postExtract = ['command']; },
      ...['little_fighter_2', 'little_fighter_2_installer'].flatMap(id => [
        i => { i.apps = { ...i.apps, [id]: { ...i.apps[id], dlls: ['test/binaries/extra.dll'] } }; },
        i => { i.apps = { ...i.apps, [id]: { ...i.apps[id], files: ['test/binaries/extra.dat'] } }; },
        i => { i.apps = { ...i.apps, [id]: { ...i.apps[id], localFileManifest: 'test/binaries/extra.json' } }; },
      ]),
    ]) {
      const inputs = lf2(); mutate(inputs);
      for (const id of ['little_fighter_2', 'little_fighter_2_installer']) {
        const p = await fetchFixture(id, inputs, { transport: never });
        assert.equal(p.status, 'missing-provenance'); assert.equal(p.local.complete, false);
        assert.equal(p.recipe, null); assert.equal(p.recovery, undefined);
      }
    }
  });
  await check('LF2 symlink originals and unsafe local manifest paths fail before read', () => {
    for (const relative of ['lf2_v19.exe', 'installed']) {
      const inputs = lf2(); fs.mkdirSync(path.join(inputs.root, lf2Root), { recursive: true });
      fs.symlinkSync(temp, path.join(inputs.root, lf2Root, relative));
      assert.throws(() => plan('little_fighter_2', inputs), /symlink/);
    }
    const inputs = lf2();
    lf2Write(inputs, 'installed/.wine-assembly-browser.json', JSON.stringify({ schemaVersion: 1, files: ['../escape'] }));
    assert.throws(() => plan('little_fighter_2', inputs), /unsafe relative/);
  });
  await check('Claw production plan retains exact original package and all installed pins when absent', async () => {
    const inputs = claw(), before = fs.readdirSync(path.join(inputs.root, 'test/binaries/candidates'));
    const p = await fetchFixture('captain_claw_demo', inputs, { transport: never });
    assert.equal(p.status, 'unsupported');
    assert.equal(p.recipe, null);
    assert.equal(p.recovery.automaticExtraction, false);
    assert.match(p.recovery.historicalAcquisition, /original-package/);
    assert.equal(p.recovery.package.url, 'https://archive.org/download/CaptainClaw/claw_demo.exe');
    assert.equal(p.recovery.package.size, 11275313);
    assert.equal(p.recovery.package.sha1, '140c8526420de9b7f4d60f8d000f27dd7258964f');
    assert.equal(p.recovery.package.recordedSHA256, null);
    assert.equal(p.recovery.package.source, 'original');
    assert.equal(p.recovery.originalArchive.record, p.recovery.package.metadata);
    assert.match(p.recovery.originalArchive.meaning, /not a pin for the installed payloads/);
    assert.equal(p.recovery.package.localState, 'absent');
    assert.deepEqual(p.recovery.payloads.map(f => [f.destination, f.size, f.sha256]), [
      [clawRoot + '/installed/clawdemo.exe', 1227776, '16021c5b6c5566650af364edd6468f1384e19de5d0941346858d564c7a361376'],
      [clawRoot + '/installed/clawdemo.rez', 16414408, '7e9da15bfbeca783f638e2162d2f1184046d6ef0d9c2546f811f3c65089af97c'],
      [clawRoot + '/installed/mss32.dll', 159232, 'cc7e8d381b21049175ff25f2f628347718df7c8070661dfb31ec4c71fc47ab85'],
    ]);
    assert.deepEqual(p.local.missing, p.recovery.payloads.map(f => f.destination));
    assert.match(p.recovery.steps.join(' '), /Win16 bootstrap.*32-bit setup engine/);
    assert.deepEqual(fs.readdirSync(path.join(inputs.root, 'test/binaries/candidates')), before);
  });
  await check('Claw partial and invalid installed sync is preserved without download', async () => {
    const inputs = claw(); fs.mkdirSync(clawTarget(inputs, 'installed'), { recursive: true });
    fs.writeFileSync(clawTarget(inputs, 'installed/mss32.dll'), 'retain original sync WIP');
    const p = await fetchFixture('captain_claw_demo', inputs, { transport: never });
    assert.equal(p.status, 'local-partial-sync');
    assert.deepEqual(p.local.invalid, [clawRoot + '/installed/mss32.dll']);
    assert.equal(p.local.missing.length, 2);
    assert.equal(fs.readFileSync(clawTarget(inputs, 'installed/mss32.dll'), 'utf8'), 'retain original sync WIP');
  });
  await check('Claw exact-size corrupt payload and corrupt package fail real hashing', () => {
    const inputs = claw(); fs.mkdirSync(clawTarget(inputs, 'installed'), { recursive: true });
    for (const [name, size] of [['installed/clawdemo.exe', 1227776], ['claw_demo.exe', 11275313]]) {
      const fd = fs.openSync(clawTarget(inputs, name), 'wx'); fs.ftruncateSync(fd, size); fs.closeSync(fd);
    }
    const p = plan('captain_claw_demo', inputs);
    assert.equal(p.local.complete, false);
    assert.deepEqual(p.local.invalid, [clawRoot + '/installed/clawdemo.exe']);
    assert.equal(p.recovery.package.localState, 'invalid');
  });
  await check('Claw acquired package remains unsupported; complete plan requires all three verified payloads', async () => {
    const inputs = claw(), initial = plan('captain_claw_demo', inputs);
    fs.mkdirSync(clawTarget(inputs, 'installed'), { recursive: true });
    const pins = [...initial.recovery.payloads, { ...initial.recovery.package, name: 'claw_demo.exe' }];
    // Synthetic sparse text fixtures and explicit hash mock: exercise the real
    // production planner/stream/size/path branch without storing game media or
    // inventing authentic bytes. Corrupt real-hash behavior is checked above.
    const expected = new Map();
    for (const pin of pins) {
      const relative = pin.name === 'claw_demo.exe' ? pin.name : 'installed/' + pin.name;
      const filename = clawTarget(inputs, relative), marker = Buffer.from(pin.name);
      const fd = fs.openSync(filename, 'wx'); fs.writeSync(fd, marker); fs.ftruncateSync(fd, pin.size); fs.closeSync(fd);
      expected.set(pin.name, pin);
    }
    const originalHash = crypto.createHash;
    let hashes = 0;
    crypto.createHash = algorithm => {
      let first, total = 0;
      return { update(bytes) { first ??= bytes.subarray(0, 32).toString().split('\0')[0]; total += bytes.length; return this; },
        digest(format) { const pin = expected.get(first); assert(pin); assert.equal(total, pin.size); assert.equal(format, 'hex');
          assert.equal(algorithm, first === 'claw_demo.exe' ? 'sha1' : 'sha256'); hashes++; return pin[algorithm]; } };
    };
    try {
      const p = await fetchFixture('captain_claw_demo', inputs, { transport: never });
      assert.equal(p.status, 'local-complete'); assert.equal(hashes, 4);
      assert.equal(p.recovery.package.localState, 'verified');
      assert(p.recovery.payloads.every(f => f.localState === 'verified'));
      fs.unlinkSync(clawTarget(inputs, 'claw_demo.exe'));
      const installedOnly = await fetchFixture('captain_claw_demo', inputs, { transport: never });
      assert.equal(installedOnly.status, 'local-complete');
      assert.equal(installedOnly.recovery.package.localState, 'absent');
      // Package retention is independent of installed fixture completeness.
      const packagePin = pins.at(-1), fd = fs.openSync(clawTarget(inputs, 'claw_demo.exe'), 'wx');
      fs.writeSync(fd, Buffer.from(packagePin.name)); fs.ftruncateSync(fd, packagePin.size); fs.closeSync(fd);
      fs.unlinkSync(clawTarget(inputs, 'installed/mss32.dll'));
      assert.equal(plan('captain_claw_demo', inputs).status, 'local-partial-sync');
      for (const pin of initial.recovery.payloads.slice(0, 2)) fs.unlinkSync(clawTarget(inputs, 'installed/' + pin.name));
      fs.rmdirSync(clawTarget(inputs, 'installed'));
      const packageOnly = await fetchFixture('captain_claw_demo', inputs, { transport: never });
      assert.equal(packageOnly.status, 'unsupported');
      assert.equal(packageOnly.recovery.package.localState, 'verified');
      assert.equal(packageOnly.local.missing.length, 3);
    } finally { crypto.createHash = originalHash; }
  });
  await check('Claw invalid or missing provenance and changed registered paths fail closed even with files', async () => {
    for (const mutate of [
      i => { i.originalSources = ''; },
      i => { i.originalSources = i.originalSources.replaceAll('cc7e8d381b21049175ff25f2f628347718df7c8070661dfb31ec4c71fc47ab85', 'wrong'); },
      i => { i.manifest.candidates = i.manifest.candidates.filter(c => c.id !== 'captain-claw-demo'); },
      i => { i.manifest.candidates.find(c => c.id === 'captain-claw-demo').sourcePage = 'https://example.invalid/repack'; },
      i => { i.sources = ''; },
      i => { i.apps = { ...i.apps, captain_claw_demo: { ...i.apps.captain_claw_demo, dlls: [] } }; },
      i => { i.apps = { ...i.apps, captain_claw_demo: { ...i.apps.captain_claw_demo, dlls: [...i.apps.captain_claw_demo.dlls, 'test/binaries/unpinned.dll'] } }; },
      i => { i.apps = { ...i.apps, captain_claw_demo: { ...i.apps.captain_claw_demo, files: [...i.apps.captain_claw_demo.files, 'test/binaries/unpinned.dat'] } }; },
      i => { i.apps = { ...i.apps, captain_claw_demo: { ...i.apps.captain_claw_demo, localFileManifest: 'test/binaries/unpinned.json' } }; },
      i => { i.manifest.candidates.find(c => c.id === 'captain-claw-demo').cli.dlls.push('installed/unpinned.dll'); },
      i => { i.manifest.candidates.find(c => c.id === 'captain-claw-demo').browser.fileRoot = 'repack'; },
      i => { i.manifest.candidates.find(c => c.id === 'captain-claw-demo').packages = [{ url: 'https://example.invalid/repack.zip', sha256: 'a'.repeat(64) }]; },
    ]) {
      const inputs = claw(); mutate(inputs);
      const p = await fetchFixture('captain_claw_demo', inputs, { transport: never });
      assert.equal(p.status, 'missing-provenance'); assert.equal(p.recipe, null); assert.equal(p.recovery, undefined);
    }
  });
  await check('Claw installed and package symlinks are refused before reading', () => {
    for (const relative of ['installed', 'claw_demo.exe']) {
      const inputs = claw(); fs.mkdirSync(clawTarget(inputs, ''), { recursive: true });
      fs.symlinkSync(temp, clawTarget(inputs, relative));
      assert.throws(() => plan('captain_claw_demo', inputs), /symlink/);
    }
  });
  await check('real Tier A Cave Story metadata and recorded hash preserved', () => {
    assert.equal(original.sourcePage, 'https://archive.org/details/CaveStory');
    assert.equal(original.packages[0].url, 'https://archive.org/download/CaveStory/dou_1006.zip');
    assert.equal(original.packages[0].sha1, '6e0da3450bebba2e82169c926632622ac2e503b3');
    const inputs = setup();
    inputs.manifest = real.manifest;
    const p = plan('cave_story', inputs);
    assert.equal(p.status, 'files-not-local-known-recipe');
    assert.equal(p.recipe.exe, 'doukutsu/Doukutsu.exe');
    assert.equal(p.recipe.hashes.sha1, original.packages[0].sha1);
    assert.equal(p.provenance.recordedSHA256, null);
  });
  await check('plan/status never fetch or write', async () => {
    const inputs = setup(), before = fs.readdirSync(path.dirname(target(inputs)));
    assert.equal((await fetchFixture('cave_story', inputs, { planOnly: true, transport: never })).status, 'files-not-local-known-recipe');
    assert.deepEqual(fs.readdirSync(path.dirname(target(inputs))), before);
  });
  await check('full registered Cave Story path recipe via synthetic HTTP and deflated ZIP', async () => {
    const inputs = setup();
    let requests = 0;
    const server = http.createServer((req, res) => {
      requests++;
      if (req.url === '/redirect') { res.writeHead(302, { Location: '/fixture.zip' }); res.end(); }
      else { res.writeHead(200); res.end(archive); }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      const result = await fetchFixture('cave_story', inputs, { transport: url => {
        assert.equal(url, original.packages[0].url);
        return download(`http://127.0.0.1:${server.address().port}/redirect`);
      } });
      assert.equal(result.status, 'fetched');
      assert.equal(result.local.complete, true);
      assert.equal(result.archive.sha256, digest(archive, 'sha256'));
      assert.equal(requests, 2);
      for (const entry of payload) assert.equal(fs.readFileSync(target(inputs, entry.name), 'utf8'), entry.data);
      const local = JSON.parse(fs.readFileSync(target(inputs, '.wine-assembly-browser.json')));
      assert.deepEqual(local.files, [
        { url: payload[1].name, vfsPath: 'c:\\data\\Stage\\test.txt', size: Buffer.byteLength(payload[1].data) },
        { url: payload[2].name, vfsPath: 'c:\\data\\empty.txt', size: 0 },
      ]);
      assert.equal((await fetchFixture('cave_story', inputs, { transport: never })).status, 'local-complete');
      assert.deepEqual(fs.readdirSync(path.dirname(target(inputs))), ['cave-story']);
    } finally { await new Promise(resolve => server.close(resolve)); }
  });
  await check('second Tier A recorded direct ZIP recipe: Elasto Mania', async () => {
    const bytes = zip([{ name: 'Elma/Elma.exe', data: 'synthetic Elasto fixture' }, { name: 'Elma/Elma.res', data: 'resource' }]);
    const inputs = setup(bytes, 'elasto_mania');
    assert.equal(plan('elasto_mania', inputs).recipe.url, 'https://archive.org/download/elmav10/Elmav10.zip');
    assert.equal((await fetchFixture('elasto_mania', inputs, { transport: async () => bytes })).status, 'fetched');
    assert.equal((await fetchFixture('elasto_mania', inputs, { transport: never })).status, 'local-complete');
  });
  const falloutPayload = [
    { name: 'falldemo/Falldemo.exe', data: 'authored text executable placeholder; never executed' },
    { name: 'falldemo/Falldemo.dat', data: 'authored companion placeholder' },
    { name: 'falldemo/ereg/readme.txt', data: 'preserve nested distribution files' },
  ];
  const falloutArchive = zip(falloutPayload, true);
  function fallout(bytes = falloutArchive) {
    const inputs = setup(); inputs.manifest = structuredClone(real.manifest);
    inputs.apps = { ...real.apps, fallout_demo: { ...real.apps.fallout_demo,
      files: [{ ...real.apps.fallout_demo.files[0], size: Buffer.byteLength(falloutPayload[1].data) }] } };
    const pkg = inputs.manifest.candidates.find(c => c.id === 'fallout-demo').packages[0];
    // Test-local identities only; production metadata is never rewritten.
    pkg.sha1 = digest(bytes, 'sha1'); pkg.size = bytes.length;
    return inputs;
  }
  function falloutTarget(inputs, relative = '') {
    return path.join(inputs.root, 'test/binaries/candidates/fallout-demo', relative);
  }
  await check('Tier B Fallout uses the recorded original ZIP, not the installed executable SHA-1', async () => {
    const inputs = fallout(); inputs.manifest = real.manifest; inputs.apps = real.apps;
    const p = await fetchFixture('fallout_demo', inputs, { planOnly: true, transport: never });
    assert.equal(p.status, 'files-not-local-known-recipe');
    assert.equal(p.recipe.url, 'https://archive.org/download/FalloutDemo/falldemo.zip');
    assert.deepEqual(p.recipe.hashes, { sha1: '214c6b8931f75aa2a9a11f521a26b0cb8e565ad9' });
    assert.notEqual(p.recipe.hashes.sha1, 'e8340e0cf5604f7f2e916b8126446894f993307a');
    assert.equal(p.provenance.recordedSHA256, null);
    assert.equal(p.recipe.generateManifest, false);
    assert.equal(p.recipe.requiredFiles[1].size, 22073505);
    assert.deepEqual(p.recipe.requiredFiles.map(f => f.path), falloutPayload.slice(0, 2).map(f => f.name));
    assert.deepEqual(fs.readdirSync(path.dirname(falloutTarget(inputs))), []);
  });
  await check('Fallout complete authored ZIP recovers unchanged files via local HTTP without a browser manifest', async () => {
    const inputs = fallout(); let requests = 0;
    const server = http.createServer((req, res) => { requests++; res.end(falloutArchive); });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      const result = await fetchFixture('fallout_demo', inputs, { transport: url => {
        assert.equal(url, 'https://archive.org/download/FalloutDemo/falldemo.zip');
        return download(`http://127.0.0.1:${server.address().port}/fixture.zip`);
      } });
      assert.equal(result.status, 'fetched'); assert.equal(result.local.complete, true);
      assert.equal(requests, 1); assert.equal(result.publishedFiles, 3);
      assert.deepEqual(result.archive.verifiedRecordedHashes, { sha1: digest(falloutArchive, 'sha1') });
      assert.equal(result.archive.sha256, digest(falloutArchive, 'sha256'));
      assert.equal(result.provenance.recordedSHA256, undefined);
      for (const entry of falloutPayload) assert.equal(fs.readFileSync(falloutTarget(inputs, entry.name), 'utf8'), entry.data);
      assert.deepEqual(fs.readdirSync(falloutTarget(inputs)), ['falldemo']);
      assert.equal((await fetchFixture('fallout_demo', inputs, { transport: never })).status, 'local-complete');
    } finally { await new Promise(resolve => server.close(resolve)); }
  });
  await check('Fallout archive identity rejects corrupt transport before ZIP parsing or publication', async () => {
    for (const bytes of [Buffer.from('not a ZIP'), Buffer.from(falloutArchive)]) {
      const inputs = fallout(); bytes[0] ^= 1;
      await assert.rejects(fetchFixture('fallout_demo', inputs, { transport: async () => bytes }), /recorded archive size mismatch|recorded archive sha1 mismatch/);
      assert.deepEqual(fs.readdirSync(path.dirname(falloutTarget(inputs))), []);
    }
  });
  await check('Fallout pinned incomplete, empty, wrong-case, corrupt and conflicting ZIP payloads publish nothing', async () => {
    const badCRC = zip(falloutPayload); badCRC[30 + Buffer.byteLength(falloutPayload[0].name)] ^= 1;
    const cases = [
      [zip(falloutPayload.slice(0, 1)), /missing\/invalid registered payload/],
      [zip(falloutPayload.map((f, i) => i === 1 ? { ...f, data: '' } : f)), /missing\/invalid registered payload/],
      [zip(falloutPayload.map((f, i) => i === 1 ? { ...f, data: 'wrong recorded size' } : f)), /missing\/invalid registered payload/],
      [zip(falloutPayload.map((f, i) => i === 1 ? { ...f, name: 'falldemo/falldemo.dat' } : f)), /missing\/invalid registered payload/],
      [zip([...falloutPayload, { name: 'falldemo/FALLDEMO.DAT', data: 'conflict' }]), /duplicate ZIP path/],
      [zip([...falloutPayload, { name: 'outside.txt', data: 'outside layout' }]), /outside recorded fileRoot/],
      [badCRC, /ZIP size\/CRC mismatch/],
    ];
    for (const [bytes, error] of cases) {
      const inputs = fallout(bytes);
      await assert.rejects(fetchFixture('fallout_demo', inputs, { transport: async () => bytes }), error);
      assert.deepEqual(fs.readdirSync(path.dirname(falloutTarget(inputs))), []);
    }
  });
  await check('Fallout preserves installed partial sync before or during fetch and refuses publication conflicts', async () => {
    const inputs = fallout(), name = falloutTarget(inputs, falloutPayload[0].name);
    fs.mkdirSync(path.dirname(name), { recursive: true }); fs.writeFileSync(name, 'laptop-owned partial');
    const before = identity(name);
    assert.equal((await fetchFixture('fallout_demo', inputs, { transport: never })).status, 'local-partial-sync');
    assert.deepEqual(identity(name), before);
    const racing = fallout(), marker = falloutTarget(racing, 'laptop.txt');
    const result = await fetchFixture('fallout_demo', racing, { transport: async () => {
      fs.mkdirSync(falloutTarget(racing)); fs.writeFileSync(marker, 'laptop-owned'); return falloutArchive;
    } });
    assert.equal(result.status, 'local-partial-sync');
    assert.deepEqual(fs.readdirSync(falloutTarget(racing)), ['laptop.txt']);
    const conflict = fallout(), link = fs.linkSync;
    fs.linkSync = (source, destination) => { fs.writeFileSync(destination, 'concurrent laptop file'); return link(source, destination); };
    try {
      await assert.rejects(fetchFixture('fallout_demo', conflict, { transport: async () => falloutArchive }), { code: 'EEXIST' });
      assert.equal(fs.readFileSync(falloutTarget(conflict, falloutPayload[0].name), 'utf8'), 'concurrent laptop file');
      assert.deepEqual(fs.readdirSync(path.dirname(falloutTarget(conflict))), ['fallout-demo']);
    } finally { fs.linkSync = link; }
  });
  await check('SHA-1-only historical provenance accepted honestly; SHA-256 computed only', async () => {
    const inputs = setup();
    delete inputs.manifest.candidates.find(c => c.id === 'cave-story').packages[0].sha256;
    const result = await fetchFixture('cave_story', inputs, { transport: async () => archive });
    assert.equal(result.status, 'fetched');
    assert.deepEqual(Object.keys(result.archive.verifiedRecordedHashes), ['sha1']);
    assert.equal(result.archive.sha256, digest(archive, 'sha256'));
  });
  await check('local complete fixture requires no provenance or network', async () => {
    const inputs = setup(); inputs.apps = { inline: { exe: 'binaries/demo.exe', files: ['binaries/data.txt'] } }; inputs.manifest.candidates = [];
    fs.writeFileSync(path.join(inputs.root, 'test/binaries/demo.exe'), 'synthetic');
    fs.writeFileSync(path.join(inputs.root, 'test/binaries/data.txt'), 'data');
    assert.equal((await fetchFixture('inline', inputs, { transport: never })).status, 'local-complete');
  });
  function localClosure(guarded = false) {
    const inputs = setup();
    const base = 'test/binaries/candidates/cave-story';
    const app = { exe: base + '/game/demo.exe', files: [], dlls: [base + '/game/runtime.dll'],
      localFileManifest: base + '/.wine-assembly-browser.json' };
    inputs.apps = { cave_story: app };
    const write = (relative, bytes) => {
      const filename = path.join(inputs.root, relative);
      fs.mkdirSync(path.dirname(filename), { recursive: true }); fs.writeFileSync(filename, bytes);
    };
    const bytes = { 'demo.exe': 'authored executable placeholder', 'runtime.dll': 'authored runtime placeholder' };
    const local = { schemaVersion: 1, files: [
      { url: 'game/runtime.dll', vfsPath: 'c:\\runtime.dll', size: Buffer.byteLength(bytes['runtime.dll']) },
    ] };
    const saveManifest = () => write(app.localFileManifest, JSON.stringify(local));
    for (const [name, data] of Object.entries(bytes)) write(base + '/game/' + name, data);
    if (guarded) {
      const inventory = JSON.stringify({ schemaVersion: 1, files: Object.entries(bytes).map(([name, data]) =>
        ({ path: name, bytes: Buffer.byteLength(data), sha256: digest(Buffer.from(data), 'sha256') })) });
      app.localManifestIntegrity = { inventory: 'test/inventory.json', sha256: digest(Buffer.from(inventory), 'sha256') };
      write(app.localManifestIntegrity.inventory, inventory);
    }
    saveManifest();
    let calls = 0;
    return { inputs, app, local, write, saveManifest,
      assess: async () => {
        try { return await fetchFixture('cave_story', inputs, { transport: async () => { calls++; throw new Error('unexpected transport'); } }); }
        finally { assert.equal(calls, 0, 'local assessment must never use transport'); }
      } };
  }
  function identity(filename) {
    const info = fs.statSync(filename);
    return { ino: info.ino, size: info.size, mtimeMs: info.mtimeMs, sha256: digest(fs.readFileSync(filename), 'sha256') };
  }
  await check('generic required DLL absence is reported and partial payload preserved without transport', async () => {
    const c = localClosure();
    c.local.files = []; c.saveManifest();
    fs.unlinkSync(path.join(c.inputs.root, c.app.dlls[0]));
    const filename = path.join(c.inputs.root, c.app.exe), before = identity(filename);
    const result = await c.assess();
    assert.equal(result.status, 'local-partial-sync'); assert.equal(result.local.complete, false);
    assert.deepEqual(result.local.missing, c.app.dlls);
    assert.deepEqual(identity(filename), before);
  });
  await check('generic DLL binaries alias resolves to its registered local destination', async () => {
    const c = localClosure(); c.local.files = []; c.saveManifest();
    c.app.dlls = ['binaries/runtime.dll'];
    assert.deepEqual((await c.assess()).local.missing, c.app.dlls);
    c.write('test/binaries/runtime.dll', 'authored runtime');
    assert.equal((await c.assess()).status, 'local-complete');
  });
  await check('absent optional registry and manifest rows do not make a local closure incomplete', async () => {
    const c = localClosure();
    c.app.files = [{ url: 'binaries/optional-codec.dll', optional: true }];
    c.local.files.push({ url: 'game/optional-movie.dat', size: 12, optional: true }); c.saveManifest();
    const result = await c.assess();
    assert.equal(result.status, 'local-complete'); assert.deepEqual(result.local.missing, []);
    assert.equal(result.local.verification, 'presence-and-recorded-sizes-only');
  });
  await check('registered integrity rejects a guarded partial manifest without transport or payload mutation', async () => {
    const c = localClosure(true); c.local.files = []; c.saveManifest();
    fs.unlinkSync(path.join(c.inputs.root, c.app.dlls[0]));
    const filename = path.join(c.inputs.root, c.app.exe), before = identity(filename);
    await assert.rejects(c.assess(), /local media integrity: exact companion mappings required/);
    assert.deepEqual(identity(filename), before);
  });
  await check('registered integrity checks inventory and same-size executable and companion identities', async () => {
    for (const member of ['inventory', 'exe', 'dll']) {
      const c = localClosure(true);
      const relative = member === 'inventory' ? c.app.localManifestIntegrity.inventory : member === 'exe' ? c.app.exe : c.app.dlls[0];
      const filename = path.join(c.inputs.root, relative), bytes = fs.readFileSync(filename);
      bytes[0] ^= 1; fs.writeFileSync(filename, bytes);
      const before = identity(filename);
      await assert.rejects(c.assess(), /local media integrity: identity mismatch/);
      assert.deepEqual(identity(filename), before);
    }
  });
  await check('guarded closure reports a missing payload truthfully and preserves the remaining files', async () => {
    const c = localClosure(true); fs.unlinkSync(path.join(c.inputs.root, c.app.dlls[0]));
    await assert.rejects(c.assess(), error => error.code === 'ENOENT' && error.path === path.join(c.inputs.root, c.app.dlls[0]));
  });
  await check('complete registered integrity closure validates without transport', async () => {
    const c = localClosure(true), result = await c.assess();
    assert.equal(result.status, 'local-complete'); assert.deepEqual(result.local.missing, []);
    assert.equal(result.local.verification, 'registered-inventory-size-and-sha256');
  });
  await check('unguarded empty manifest retains presence-only semantics without an added policy', async () => {
    const c = localClosure(); c.local.files = []; c.saveManifest();
    assert.equal((await c.assess()).status, 'local-complete');
  });
  await check('missing exact hash/source and never-acquired are distinct from known recipe', async () => {
    for (const mutation of [c => { c.packages = []; }, c => { delete c.packages[0].sha1; delete c.packages[0].sha256; }, c => { delete c.sourcePage; }, c => { c.packages[0].url = 'https://example.invalid/page'; c.packages[0].sha1 = 'guessed'; delete c.packages[0].sha256; }]) {
      const inputs = setup(); mutation(inputs.manifest.candidates.find(c => c.id === 'cave-story'));
      assert.equal((await fetchFixture('cave_story', inputs, { transport: never })).status, 'missing-provenance');
      assert(!statTarget(inputs));
    }
    const inputs = setup(); inputs.manifest.candidates = [];
    assert.equal(plan('cave_story', inputs).status, 'missing-provenance');
  });
  await check('recorded installers remain explicitly unsupported', async () => {
    const inputs = setup();
    const result = await fetchFixture('warcraft3_demo', inputs, { transport: never });
    assert.equal(result.status, 'unsupported');
    assert.match(result.reason, /installer\/SFX/);
  });
  await check('existing incomplete laptop sync is untouched; no duplicate download', async () => {
    const inputs = setup(); fs.mkdirSync(target(inputs)); fs.writeFileSync(target(inputs, 'owner-file'), 'sync');
    const result = await fetchFixture('cave_story', inputs, { transport: never });
    assert.equal(result.status, 'local-partial-sync');
    assert.equal(fs.readFileSync(target(inputs, 'owner-file'), 'utf8'), 'sync');
    assert.deepEqual(fs.readdirSync(target(inputs)), ['owner-file']);
  });
  await check('sync appearing during download wins; owned staging removed', async () => {
    const inputs = setup();
    const result = await fetchFixture('cave_story', inputs, { transport: async () => {
      fs.mkdirSync(target(inputs)); fs.writeFileSync(target(inputs, 'sync-file'), 'retain'); return archive;
    } });
    assert.equal(result.status, 'local-partial-sync');
    assert.deepEqual(fs.readdirSync(target(inputs)), ['sync-file']);
    assert.deepEqual(fs.readdirSync(path.dirname(target(inputs))), ['cave-story']);
  });
  await check('lock prevents concurrent duplicate fetch; foreign lock preserved', async () => {
    const inputs = setup(), lock = path.join(path.dirname(target(inputs)), '.cave-story.fetch-lock');
    fs.mkdirSync(lock); fs.writeFileSync(path.join(lock, 'foreign'), 'retain');
    assert.equal((await fetchFixture('cave_story', inputs, { transport: never })).status, 'fetch-in-progress');
    assert.equal(fs.readFileSync(path.join(lock, 'foreign'), 'utf8'), 'retain');
  });
  await check('publication collision never overwrites a concurrent sync file', async () => {
    const inputs = setup(), link = fs.linkSync;
    let injected = false;
    fs.linkSync = (source, destination) => {
      if (!injected) { injected = true; fs.writeFileSync(destination, 'concurrent sync owns this'); }
      return link(source, destination);
    };
    try {
      await assert.rejects(fetchFixture('cave_story', inputs, { transport: async () => archive }), { code: 'EEXIST' });
      assert.equal(fs.readFileSync(target(inputs, payload[0].name), 'utf8'), 'concurrent sync owns this');
      assert.deepEqual(fs.readdirSync(path.dirname(target(inputs))), ['cave-story']);
      assert.equal(plan('cave_story', inputs).status, 'local-partial-sync');
    } finally { fs.linkSync = link; }
  });
  await check('final publication assessment preserves missing companion and remaining file identities', async () => {
    const inputs = setup(), link = fs.linkSync;
    let injected = false, before;
    const retained = [payload[0].name, payload[2].name, 'sync-owned.txt'];
    fs.linkSync = (source, destination) => {
      if (destination === target(inputs, '.wine-assembly-browser.json')) {
        injected = true;
        fs.writeFileSync(target(inputs, 'sync-owned.txt'), 'concurrent sync marker');
        before = retained.map(name => identity(target(inputs, name)));
        fs.unlinkSync(target(inputs, payload[1].name));
      }
      return link(source, destination);
    };
    let result;
    try { result = await fetchFixture('cave_story', inputs, { transport: async () => archive }); }
    finally { fs.linkSync = link; }
    assert.equal(injected, true);
    assert.equal(result.local.complete, false);
    assert.deepEqual(result.local.missing, [plan('cave_story', inputs).recipe.destination + '/' + payload[1].name]);
    assert.deepEqual(retained.map(name => identity(target(inputs, name))), before);
    assert.deepEqual(fs.readdirSync(path.dirname(target(inputs))), ['cave-story']);
    assert.equal(result.status, 'local-partial-sync');
  });
  await check('CLI fails final partial publication and succeeds for stable complete publication', () => {
    for (const remove of [true, false]) {
      const inputs = setup();
      // Execute the unchanged production main in a bounded child. Only its
      // input/transport boundaries use authored fixtures, never real media.
      const child = spawnSync(process.execPath, ['-e', `
        const fs = require('node:fs'), Module = require('node:module');
        const config = JSON.parse(fs.readFileSync(0, 'utf8'));
        const filename = require.resolve('./tools/fetch-fixture.js');
        const fixture = new Module(filename, module);
        fixture.filename = filename;
        fixture.paths = module.paths;
        const link = fs.linkSync;
        fs.linkSync = (source, destination) => {
          if (config.remove && destination.endsWith('/.wine-assembly-browser.json'))
            fs.unlinkSync(require('node:path').join(require('node:path').dirname(destination), 'doukutsu/data/Stage/test.txt'));
          return link(source, destination);
        };
        fixture._compile(fs.readFileSync(filename, 'utf8') + '\\n' +
          'loadInputs = () => (' + JSON.stringify(config.inputs) + ');\\n' +
          'download = async () => Buffer.from(' + JSON.stringify(config.archive) + ', "base64");\\n' +
          'main(["cave_story"]).catch(error => { console.error(error); process.exitCode = 1; });', filename);
      `], { cwd: path.join(__dirname, '..'), input: JSON.stringify({ inputs, remove, archive: archive.toString('base64') }),
        encoding: 'utf8', timeout: 10000, maxBuffer: 128 * 1024 });
      assert.ifError(child.error); assert.equal(child.signal, null); assert.equal(child.stderr, '');
      const result = JSON.parse(child.stdout);
      assert.equal(result.local.complete, !remove);
      assert.deepEqual(fs.readdirSync(path.dirname(target(inputs))), ['cave-story']);
      assert.equal(result.status, remove ? 'local-partial-sync' : 'fetched');
      assert.equal(child.status, remove ? 2 : 0);
    }
  });
  await check('local manifest paths are checked before filesystem access', () => {
    const inputs = setup(); fs.mkdirSync(target(inputs));
    fs.writeFileSync(target(inputs, '.wine-assembly-browser.json'), JSON.stringify({ schemaVersion: 1, files: [{ url: '../escape' }] }));
    assert.throws(() => plan('cave_story', inputs), /unsafe relative/);
  });
  await check('archive hash and size checked BEFORE malformed ZIP parsing/extraction', async () => {
    const inputs = setup();
    await assert.rejects(fetchFixture('cave_story', inputs, { transport: async () => Buffer.from('not a zip') }), /archive sha256 mismatch/);
    assert(!statTarget(inputs)); assert.deepEqual(fs.readdirSync(path.dirname(target(inputs))), []);
    const sized = setup(); sized.manifest.candidates.find(c => c.id === 'cave-story').packages[0].size = archive.length + 1;
    await assert.rejects(fetchFixture('cave_story', sized, { transport: async () => archive }), /archive size mismatch/);
  });
  await check('pinned ZIP traversal and symlink rejected without publication', async () => {
    for (const bad of [zip([{ name: '../escape', data: 'no' }]), zip([{ name: 'doukutsu/link', data: 'target', attrs: 0xa1ff0000 }])]) {
      const inputs = setup(bad);
      await assert.rejects(fetchFixture('cave_story', inputs, { transport: async () => bad }), /unsafe relative|symlink\/special/);
      assert(!statTarget(inputs)); assert.deepEqual(fs.readdirSync(path.dirname(target(inputs))), []);
    }
  });
  await check('preexisting symlink destination/ancestor refused and target preserved', async () => {
    for (const ancestor of [false, true]) {
      const inputs = setup(), outside = path.join(inputs.root, 'outside'); fs.mkdirSync(outside);
      fs.writeFileSync(path.join(outside, 'marker'), 'keep');
      const link = ancestor ? path.dirname(target(inputs)) : target(inputs);
      if (ancestor) fs.rmdirSync(link);
      fs.symlinkSync(outside, link);
      await assert.rejects(fetchFixture('cave_story', inputs, { transport: never }), /symlink/);
      assert.deepEqual(fs.readdirSync(outside), ['marker']);
    }
  });
  await check('ZIP bounds/CRC, collisions, absolute/Windows paths and SFX rejected', () => {
    assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
    assert.equal(unzip(zip(payload)).size, 3);
    for (const name of ['/absolute', 'C:/absolute', 'a\\..\\evil', 'a/../evil', 'a//b', 'a./b', 'a/', 'NUL.txt']) {
      assert.throws(() => unzip(zip([{ name, data: 'x' }])));
    }
    assert.throws(() => unzip(zip([{ name: 'A', data: 'x' }, { name: 'a', data: 'y' }])), /duplicate/);
    assert.throws(() => unzip(zip([{ name: 'a', data: 'x' }, { name: 'a/b', data: 'y' }])), /collision/);
    assert.throws(() => unzip(zip([{ name: 'A', data: 'x' }, { name: 'a/b', data: 'y' }])), /collision/);
    const corrupt = zip(payload); corrupt[30 + Buffer.byteLength(payload[0].name)] ^= 1;
    assert.throws(() => unzip(corrupt), /CRC/);
    assert.throws(() => unzip(archive, 20), /limit/);
    assert.throws(() => unzip(Buffer.concat([Buffer.from('MZ'), archive])));
  });
  await check('unexpected archive layout is unsupported rather than partial install', async () => {
    for (const entries of [[{ name: 'other/game.exe', data: 'text' }], [...payload, { name: '.candidate-source.json', data: 'spoof' }]]) {
      const bytes = zip(entries), inputs = setup(bytes);
      await assert.rejects(fetchFixture('cave_story', inputs, { transport: async () => bytes }), /missing registered executable|outside recorded fileRoot/);
      assert(!statTarget(inputs));
    }
  });
  await check('truncated HTTP body publishes nothing, releases its lock and permits verified retry', async () => {
    const inputs = setup();
    let requests = 0;
    const server = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Length': archive.length, Connection: 'close' });
      res.end(++requests === 1 ? archive.subarray(0, Math.floor(archive.length / 2)) : archive);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const transport = () => download(`http://127.0.0.1:${server.address().port}/fixture.zip`, { timeoutMs: 1000 });
    try {
      await assert.rejects(fetchFixture('cave_story', inputs, { transport }), /aborted/);
      assert.equal(requests, 1);
      assert.deepEqual(fs.readdirSync(path.dirname(target(inputs))), []);
      const result = await fetchFixture('cave_story', inputs, { transport });
      assert.equal(requests, 2);
      assert.equal(result.status, 'fetched'); assert.equal(result.local.complete, true);
      assert.equal(result.archive.sha256, digest(archive, 'sha256'));
      for (const entry of payload) assert.equal(fs.readFileSync(target(inputs, entry.name), 'utf8'), entry.data);
      assert.deepEqual(fs.readdirSync(path.dirname(target(inputs))), ['cave-story']);
    } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  });
  await check('malformed redirect rejects, cleans acquisition state and allows a fresh retry', () => {
    const inputs = setup();
    // Isolate an uncaught HTTP callback exception so the regression cannot
    // kill the suite. Both requests and all publication use authored fixtures.
    const child = spawnSync(process.execPath, ['--unhandled-rejections=strict', '-e', `
      const assert = require('node:assert/strict'), fs = require('node:fs');
      const path = require('node:path'), http = require('node:http');
      const { fetchFixture, download } = require('./tools/fetch-fixture.js');
      const { inputs, archive } = JSON.parse(fs.readFileSync(0, 'utf8'));
      const bytes = Buffer.from(archive, 'base64');
      const parent = path.join(inputs.root, 'test/binaries/candidates');
      let requests = 0;
      const server = http.createServer((req, res) => {
        requests++;
        if (req.url === '/bad') { res.writeHead(302, { Location: 'http://[' }); res.end(); }
        else res.end(bytes);
      });
      (async () => {
        await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
        const base = 'http://127.0.0.1:' + server.address().port;
        try {
          await assert.rejects(fetchFixture('cave_story', inputs, {
            transport: () => download(base + '/bad', { timeoutMs: 1000 })
          }), { code: 'ERR_INVALID_URL' });
          assert.equal(requests, 1, 'failure must not retry automatically');
          assert.deepEqual(fs.readdirSync(parent), [], 'stage and lock removed, no destination');
          const result = await fetchFixture('cave_story', inputs, {
            transport: () => download(base + '/good', { timeoutMs: 1000 })
          });
          assert.equal(result.status, 'fetched');
          assert.equal(result.local.complete, true);
          assert.equal(result.archive.sha256, inputs.manifest.candidates.find(c => c.id === 'cave-story').packages[0].sha256);
          assert.equal(requests, 2);
          assert.deepEqual(fs.readdirSync(parent), ['cave-story']);
        } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
      })().catch(error => { console.error(error); process.exitCode = 1; });
    `], { cwd: path.join(__dirname, '..'), input: JSON.stringify({ inputs, archive: archive.toString('base64') }),
      encoding: 'utf8', timeout: 10000, maxBuffer: 128 * 1024 });
    assert.ifError(child.error); assert.equal(child.signal, null);
    assert.equal(child.status, 0, child.stderr); assert.equal(child.stderr, '');
  });
  await check('discarded HTTP error and redirect bodies close their sockets without waiting for EOF', async () => {
    const pending = new Set();
    const server = http.createServer((req, res) => {
      if (req.url === '/done') { res.end('authored download'); return; }
      pending.add(req.socket);
      req.socket.once('close', () => pending.delete(req.socket));
      const location = { '/redirect': '/done', '/malformed': 'http://[',
        '/unsupported': 'file:///unused', '/loop': '/loop' }[req.url];
      res.writeHead(req.url === '/error' ? 404 : 302,
        { Connection: 'close', ...(location ? { Location: location } : {}) });
      res.write('unfinished discarded body'); // Deliberately never send EOF.
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
      for (const [route, error] of [['/error', /HTTP 404/], ['/malformed', /Invalid URL/],
        ['/unsupported', /unsupported/], ['/missing-location', /redirect/], ['/loop', /redirect/],
        ['/redirect', null]]) {
        if (error) await assert.rejects(download(base + route, { timeoutMs: 1000 }), error);
        else assert.equal((await download(base + route, { timeoutMs: 1000 })).toString(), 'authored download');
        // Allow close delivery, but bound a regression even for a peer that
        // never completes its discarded body. Teardown owns all test sockets.
        await new Promise(resolve => {
          if (!pending.size) return resolve();
          const timer = setTimeout(resolve, 200);
          for (const socket of pending) socket.once('close', () => {
            if (!pending.size) { clearTimeout(timer); resolve(); }
          });
        });
        assert.equal(pending.size, 0, `${route} left discarded response sockets open`);
      }
    } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  });
  await check('bounded HTTP non-200, redirect limit, byte cap and fixed deadline', async () => {
    const server = http.createServer((req, res) => {
      if (req.url === '/loop') { res.writeHead(302, { Location: '/loop' }); res.end(); }
      else if (req.url === '/big') res.end(Buffer.alloc(1024));
      else if (req.url === '/wait') { res.writeHead(200); res.write('pending'); }
      else { res.writeHead(404); res.end(); }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
      await assert.rejects(download(base + '/missing'), /HTTP 404/);
      await assert.rejects(download(base + '/loop'), /redirect/);
      await assert.rejects(download(base + '/big', { limit: 10 }), /byte limit/);
      await assert.rejects(download(base + '/wait', { timeoutMs: 40 }), /deadline/);
    } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  });
  console.log(`${passed} compile-free pureJS fixture recovery checks passed; no guest/runtime/compiler/media downloads.`);
}
function statTarget(inputs) { return fs.existsSync(target(inputs)); }
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => fs.rmSync(temp, { recursive: true, force: true }));
