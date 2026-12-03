#!/usr/bin/env node
'use strict';

// Tiny authored text only; no original media, archive expansion or runtime.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { loadInputs, fetchFixture } = require('../tools/fetch-fixture.js');
const real = loadInputs();
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'gta2-recovery-test-'));
const base = 'test/binaries/candidates/gta2-demo';
const installed = base + '/installed/Program_Executable_Files';
let serial = 0, passed = 0, transportCalls = 0;
function inputs() {
  const root = path.join(temp, String(++serial));
  fs.mkdirSync(root);
  const game = structuredClone(real.apps.gta2_demo);
  // Synthetic metadata omits optional generated sizes so authored text remains tiny.
  game.files = game.files.map(({ size, ...mapping }) => mapping);
  return { ...real, root, apps: { ...real.apps, gta2_demo: game },
    manifest: structuredClone(real.manifest) };
}
function write(i, relative, text = 'authored tiny synthetic text, never guest bytes') {
  const p = path.join(i.root, relative);
  fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); return p;
}
function snapshot(p) {
  const s = fs.statSync(p);
  return { size: s.size, ino: s.ino, mtimeMs: s.mtimeMs,
    sha256: crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex') };
}
const never = async () => { transportCalls++; throw new Error('unexpected transport'); };
const run = i => fetchFixture('gta2_demo', i, { transport: never }); // Default, not just --plan.
async function check(name, fn) { await fn(); passed++; console.log('PASS ' + name); }
async function main() {
  await check('absent originals report exact registered paths and manual chain without creating a destination', async () => {
    const i = inputs(), p = await run(i);
    assert.equal(p.status, 'unsupported'); assert.equal(p.local.complete, false);
    assert.equal(p.local.missing.length, 71); assert.equal(p.local.registeredClosurePresent, false);
    assert(p.local.missing.includes(installed + '/gta2 manager.exe'));
    assert(p.local.missing.includes(installed + '/mss32.dll'));
    assert(p.local.missing.includes(installed + '/data/wildemo.gmp'));
    assert.equal(p.recovery.package.sha1State, 'absent');
    assert.equal(p.recovery.package.sha256State, 'absent');
    assert.equal(p.recovery.automaticExtraction, false); assert.equal(p.recipe, null);
    assert.equal(p.recovery.installed.documentedPayloadCount, 73);
    assert.equal(p.recovery.installed.documentedInstalledCountIncludingUninstaller, 74);
    assert.equal(p.recovery.installed.completePayloadPins, false);
    assert.equal(p.recovery.installed.installerAcceptanceVerified, false);
    assert.equal(p.recovery.installed.gameplayReady, false);
    assert.equal(fs.existsSync(path.join(i.root, base)), false);
    assert(p.recovery.steps.join(' ').includes('Unshield'));
    assert(p.recovery.steps.join(' ').includes('test/test-gta2-demo-installer.js'));
  });
  await check('partial originals and invalid installer are retained byte-for-byte, inode and mtime unchanged', async () => {
    const i = inputs();
    const paths = [write(i, base + '/gta2demo.exe'), write(i, installed + '/gta2.exe'),
      write(i, installed + '/data/wildemo.gmp'), write(i, installed + '/test/warning.log')];
    const before = paths.map(snapshot), p = await run(i);
    assert.equal(p.status, 'local-partial-sync');
    assert(p.local.invalid.includes(installed + '/gta2.exe'));
    assert(!p.local.missing.includes(installed + '/data/wildemo.gmp'));
    assert.equal(p.recovery.package.sha256State, 'invalid');
    assert.equal(p.recovery.package.sha1State, 'invalid');
    assert.deepEqual(paths.map(snapshot), before);
  });
  await check('all registered paths and two extra logs cannot fabricate 73-file authentic acceptance', async () => {
    const i = inputs(), a = i.apps.gta2_demo;
    for (const p of [a.exe, ...a.dlls, ...a.files.map(f => f.url)]) write(i, p);
    write(i, installed + '/test/warning.log'); write(i, installed + '/test/error.log');
    const p = await run(i);
    assert.equal(p.local.missing.length, 0); assert.equal(p.local.invalid.length, 2);
    assert.equal(p.local.complete, false); assert.equal(p.recovery.installed.gameplayReady, false);
    assert.equal(p.recovery.installed.registeredFileCount, 71);
    assert.equal(p.recovery.installed.files.filter(f => f.localState === 'present-unverified').length, 69);
    assert(!p.recovery.installed.files.some(f => f.destination.endsWith('.log')));
  });
  await check('empty companions and directory impostors are invalid exact destinations', async () => {
    const i = inputs(); write(i, installed + '/data/wil.sty', '');
    fs.mkdirSync(path.join(i.root, installed, 'mss32.dll'));
    const p = await run(i);
    assert(p.local.invalid.includes(installed + '/data/wil.sty'));
    assert(p.local.invalid.includes(installed + '/mss32.dll'));
  });
  await check('registered companion sizes are enforced independently from presence', async () => {
    const i = inputs(), f = i.apps.gta2_demo.files[0]; f.size = 500;
    write(i, f.url, 'tiny'); const p = await run(i);
    assert(p.local.invalid.includes(f.url));
    assert.equal(p.recovery.installed.files.find(p => p.destination === f.url).registeredSize, 500);
  });
  await check('source and registration drift fail closed before any recovery recipe', async () => {
    const mutations = [
      i => { i.gta2Notes = ''; }, i => { i.originalSources = ''; },
      i => { i.sources = ''; },
      i => { i.manifest.candidates.find(c => c.id === 'gta2-demo').packages[0].sha1 = '0'.repeat(40); },
      i => { i.manifest.candidates.find(c => c.id === 'gta2-demo').packages[0].url += '?other'; },
      i => { i.apps.gta2_demo.dlls = []; },
      i => { i.apps.gta2_demo.files.pop(); },
      i => { i.apps.gta2_demo.files.push({ url: installed + '/extra.dll', vfsPath: 'c:\\extra.dll' }); },
      i => { i.apps.gta2_demo.files[0].vfsPath = 'c:\\wrong.dll'; },
      i => { i.apps.gta2_demo.files[0].vfsPaths = ['c:\\wrong.dll']; },
      i => { i.apps.gta2_demo.exe = installed + '/other.exe'; },
      i => { i.apps.gta2_demo.startupRegistry = [{ keyPath: 'HKCU\\fake' }]; },
    ];
    for (const mutate of mutations) {
      const i = inputs(); mutate(i); const p = await run(i);
      assert.equal(p.status, 'missing-provenance'); assert.equal(p.local.complete, false);
      assert.equal(p.recovery, undefined);
    }
  });
  await check('equivalent mapping key order preserves the recovery plan in default and inspection modes', async () => {
    const i = inputs();
    write(i, installed + '/data/wildemo.gmp');
    const before = await run(i);
    i.apps.gta2_demo.files = i.apps.gta2_demo.files.map(f => ({ vfsPath: f.vfsPath, url: f.url }));
    assert.deepEqual(await run(i), before);
    assert.deepEqual(await fetchFixture('gta2_demo', i, { planOnly: true, transport: never }), before);
  });
  await check('symlinked installer, required companion and installed root reject without transport or writes', async () => {
    for (const relative of [base + '/gta2demo.exe', installed + '/data/wil.sty', installed]) {
      const i = inputs(), outside = write(i, 'sentinel.txt'), before = snapshot(outside);
      const link = path.join(i.root, relative); fs.mkdirSync(path.dirname(link), { recursive: true });
      fs.symlinkSync(outside, link);
      await assert.rejects(run(i), /symlink/); assert.deepEqual(snapshot(outside), before);
    }
  });
  assert.equal(transportCalls, 0);
  console.log(`${passed} GTA2 recovery groups passed; 12 drift cases; zero transport, media or runtime.`);
}
main().catch(e => { console.error(e); process.exitCode = 1; })
  .finally(() => fs.rmSync(temp, { recursive: true, force: true }));
