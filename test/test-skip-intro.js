#!/usr/bin/env node
'use strict';

// Every `skipIntro` entry in lib/apps.js is well-formed, and test/run.js
// applies one: its args join the command line, its registry values are
// written, its scripted presses are scheduled (absolute ones directly,
// `P<n>+<d>` ones only once the guest presents), and --no-skip-intro /
// an explicit --input / --snapshot-load turn the parts off as documented
// (docs/skip-intro.md).
//
//   node test/test-skip-intro.js [--source-only]
//
// --source-only skips the run.js launches (they need build/wine-assembly.wasm).

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const { APPS, resolveSkipIntro, withSkipIntroFiles } = require('../lib/apps');

// 1. Registry entries.
let n = 0;
for (const [id, app] of Object.entries(APPS)) {
  if (!app.skipIntro) continue;
  n++;
  let plan;
  assert.doesNotThrow(() => { plan = resolveSkipIntro(app); }, `${id}: skipIntro is malformed`);
  for (const step of plan.input) {
    assert(/^[a-z][a-z0-9-]*(:[^:,]+)*$/.test(step.action), `${id}: input action "${step.action}"`);
    if (step.present) assert(step.delay <= 20000, `${id}: a press ${step.delay} batches after a present is a guess, not a trigger`);
  }
  if (plan.args) assert(!String(app.args || '').includes(plan.args), `${id}: skipIntro.args already in the app args`);
}
// The measured ones (docs/skip-intro.md); a removal should be deliberate.
for (const id of ['deus_ex_demo', 'unreal_special_demo']) assert(APPS[id].skipIntro, `${id} lost its skipIntro`);

// 2. The resolver refuses what the runner could not apply.
const bad = [
  { method: 'clock', why: 'run the clock faster' },
  { method: 'args', why: 'too short' },
  { method: 'args', why: 'game flag for no intro', args: '' },
  { method: 'input', why: 'press escape on the first frame', input: 'X1+0:keydown:27' },
  { method: 'input', why: 'press escape on the first frame', input: 'P0+0:keydown:27' },
  { method: 'registry', why: 'registry key but none given', args: '-x' },
  { method: 'args', why: 'game flag for no intro', args: '-x', speed: 2 },
];
for (const s of bad) assert.throws(() => resolveSkipIntro({ skipIntro: s }), `refused: ${JSON.stringify(s)}`);
const ok = resolveSkipIntro({ skipIntro: { method: 'input', why: 'Esc on the first video frame',
  input: 'P1+0:keydown:27,P1+3:keyup:27,500:click:10:10' } });
assert.deepStrictEqual(ok.input, [
  { present: 1, delay: 0, action: 'keydown:27' },
  { present: 1, delay: 3, action: 'keyup:27' },
  { batch: 500, action: 'click:10:10' },
]);

// 3. An INI edit replaces the app's copy of that guest path (hosts mount the
// first entry claiming a path), and leaves every other file alone.
const appFiles = [{ url: 'a/game.ini', vfsPaths: ['c:\\Game.ini', 'c:\\System\\Game.ini'] }, 'a/game.exe',
  { url: 'a/other.ini', vfsPath: 'c:\\other.ini' }];
const edited = withSkipIntroFiles(appFiles, resolveSkipIntro({ skipIntro: { method: 'ini', why: 'intro map off in the ini',
  files: [{ url: 'a/game.ini', vfsPaths: ['C:/System/game.ini'], iniSet: { URL: { LocalMap: 'Menu' } } }] } }));
assert.deepStrictEqual(edited.map(f => typeof f === 'string' ? f : f.url + (f.iniSet ? '+ini' : '')),
  ['a/game.ini+ini', 'a/game.ini', 'a/game.exe', 'a/other.ini'], 'skipIntro INI edit goes first');
assert.deepStrictEqual(edited[1].vfsPaths, ['c:\\game.ini'], 'the app copy keeps only the path the edit does not claim');
assert.strictEqual(withSkipIntroFiles(appFiles, null), appFiles);

// 3b. The page: on by default, the URL then the checkbox opt out, and only
// args/INI/registry ever apply -- an input-only entry is nothing there.
const shell = require('../lib/browser-shell');
const wanted = shell.skipIntroWanted;
assert.strictEqual(wanted('', null), true, 'default on');
assert.strictEqual(wanted('?app=x', '1'), true);
assert.strictEqual(wanted('', '0'), false, 'checkbox off is remembered');
for (const q of ['?skip-intro=0', '?skip-intro=false', '?skip-intro=off', '?no-skip-intro', '?skip-intro&no-skip-intro'])
  assert.strictEqual(wanted(q, null), false, `${q} keeps the intro`);
assert.strictEqual(wanted('?skip-intro', '0'), true, 'the URL wins over the checkbox for one load');
assert.strictEqual(wanted('?skip-intro=1', '0'), true);
const wineApps = { resolveSkipIntro };
assert.strictEqual(shell.browserSkipIntro(APPS.deus_ex_demo, wineApps), null, 'scripted presses never run in the page');
assert.strictEqual(shell.browserSkipIntro({ args: '-x' }, wineApps), null);
assert.strictEqual(shell.browserSkipIntro(APPS.unreal_special_demo, null), null);
const pageSkip = shell.browserSkipIntro(APPS.unreal_special_demo, wineApps);
assert.strictEqual(pageSkip.args, 'Nyleve.unr?game=UnrealI.SinglePlayer');
assert.deepStrictEqual(pageSkip.input, []);
const mixed = shell.browserSkipIntro({ skipIntro: { method: 'args', why: 'flag plus a press for the second movie',
  args: '-nointro', input: 'P1+0:keydown:27' } }, wineApps);
assert.deepStrictEqual([mixed.args, mixed.input], ['-nointro', []], 'a mixed entry keeps its args, drops its presses');
for (const [id, app] of Object.entries(APPS)) {
  const s = shell.browserSkipIntro(app, wineApps);
  if (s) assert.deepStrictEqual(s.input, [], `${id}: page skip carries no presses`);
}
const src = fs.readFileSync(path.join(ROOT, 'lib/browser-shell.js'), 'utf8');
assert(/skipIntroWanted\(location\.search, storedSkip\)/.test(src) && /browserSkipIntro\(registryApp, window\.wineApps\)/.test(src),
  'launchAppInner goes through skipIntroWanted and browserSkipIntro');
assert(!/resolveSkipIntro\(registryApp\)/.test(src), 'launchAppInner never takes the unfiltered entry');
const page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
assert(/id="skip-intro-toggle" type="checkbox" checked onchange="setSkipIntro\(this\.checked\)"/.test(page), 'launcher checkbox');

if (process.argv.includes('--source-only') || !fs.existsSync(path.join(ROOT, 'build/wine-assembly.wasm'))) {
  console.log(`PASS test-skip-intro (${n} entries; runner launches skipped)`);
  process.exit(0);
}

// 4. The runner applies one. SkiFree is in the repo and presents through GDI,
// so its present-triggered press must stay pending while the absolute one runs.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'skip-intro-'));
const preload = path.join(tmp, 'preload.js');
fs.writeFileSync(preload, `
const { APPS } = require(${JSON.stringify(path.join(ROOT, 'lib/apps.js'))});
APPS.ski32.skipIntro = { method: 'args', why: 'test: a flag, a registry value and two presses',
  args: '-skiptest',
  startupRegistry: [{ keyPath: 'HKCU\\\\Software\\\\SkipIntroTest', valueName: 'Seen', type: 4, data: 1 }],
  input: 'P1+0:keydown:27,20:dump-mem:0x00400000:4' };
`);
function run(extra) {
  const r = spawnSync(process.execPath, ['-r', preload, path.join(ROOT, 'test/run.js'), '--app=ski32',
    '--no-build', '--max-batches=40', '--quiet-api', ...extra], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  assert.strictEqual(r.status, 0, `run.js ${extra.join(' ')} exited ${r.status}\n${r.stderr}\n${r.stdout.slice(-2000)}`);
  return r.stdout;
}
const on = run([]);
assert(/\[skip-intro\] ski32: args -- test:/.test(on), 'banner names the method');
assert(on.includes('Extra cmdline args: "-skiptest"'), 'skipIntro.args reach the command line');
assert(/\[input\] dump-mem at batch 20\b/.test(on), 'absolute skipIntro press ran at its batch');
assert(!/\[skip-intro\] present #/.test(on), 'a GDI app never fires a present-triggered press');

const off = run(['--no-skip-intro']);
assert(!off.includes('[skip-intro] ski32'), '--no-skip-intro: no banner');
assert(!off.includes('-skiptest'), '--no-skip-intro: no args');
assert(!/\[input\] dump-mem at batch 20\b/.test(off), '--no-skip-intro: no presses');

// An explicit --input is a route timed against the real intro: whole skip off.
const owned = run(['--input=30:keydown:65']);
assert(owned.includes('[skip-intro] ski32: off beside an explicit --input'), 'explicit --input says the skip is off');
assert(!owned.includes('-skiptest'), 'explicit --input: no skipIntro args');
assert(!/\[input\] dump-mem at batch 20\b/.test(owned), 'explicit --input: skipIntro presses not scheduled');

const forced = run(['--input=30:keydown:65', '--skip-intro']);
assert(forced.includes('Extra cmdline args: "-skiptest"'), '--skip-intro applies the args beside --input');
assert(/\[input\] dump-mem at batch 20\b/.test(forced), '--skip-intro forces the presses beside --input');
const explicitArgs = run(['--args=-mine']);
assert(explicitArgs.includes('Extra cmdline args: "-mine"') && !explicitArgs.includes('-skiptest'),
  'explicit --args replaces app + skipIntro args');

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`PASS test-skip-intro (${n} entries, runner applies and withholds as documented)`);
