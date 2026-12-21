'use strict';

// DOS programs on the desktop (docs/dos-on-desktop.md): the registry kind,
// the launch spec the page and the headless driver share, the window's
// aspect fit, the driver's input script, and the wiring that routes a DOS
// entry away from the Win32 host. Game files are gitignored, so nothing
// here needs them.

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const { APPS, LOCAL_CANDIDATE_APPS } = require('../lib/apps');
const { dosLaunchSpec, fitSize, uopSpec } = require('../lib/dos-app');
const { keyEvent, parseScript } = require('../tools/toyvm/dos-app-run');
const { physicalKeyFor } = require('../tools/toyvm/live');

// Every DOS entry: exe and files under its root, a spec with relative names.
const dosIds = Object.keys(APPS).filter(id => APPS[id].dos);
assert(dosIds.length >= 6, `DOS entries: ${dosIds.join(' ')}`);
for (const id of dosIds) {
  const app = APPS[id];
  assert(id.startsWith('dos_'), `${id}: DOS ids start with dos_`);
  assert(app.dos.root.startsWith('binaries/dos-games/'), `${id}: root ${app.dos.root}`);
  const spec = dosLaunchSpec(app);
  assert.strictEqual(spec.root, app.dos.root);
  assert(!spec.exe.includes('/') || !spec.exe.startsWith(spec.root), `${id}: exe is relative`);
  assert.strictEqual(spec.files[0].name, spec.exe, `${id}: the exe is the first file`);
  assert(spec.files.every(f => f.url === `${spec.root}/${f.name}`), `${id}: names are relative to the root`);
  // What is fetched: `#` and `%` in a DOS name (Tyrian's NEWSH#.SHP) escaped.
  assert(spec.files.every(f => decodeURIComponent(f.href) === f.url && !/[#?]/.test(f.href)), `${id}: every href is the escaped url`);
  assert.strictEqual(new Set(spec.files.map(f => f.name.toLowerCase())).size, spec.files.length, `${id}: no duplicate file`);
  // A 10 MIPS 386 unless the entry names its machine (DOOM: 20 MIPS 486).
  assert.strictEqual(spec.mips, app.dos.mips || 10, `${id}: mips`);
  assert.strictEqual(spec.cpu, app.dos.cpu || 386, `${id}: cpu`);
  assert([386, 486].includes(spec.cpu), `${id}: cpu is a level the toy VM decodes`);
  assert(spec.mips >= 1 && spec.mips <= 60, `${id}: mips is a machine speed`);
}

// The machine each measured title was chosen to be, [mips, cpu]: the table in
// docs/dos-on-desktop.md "Machine speed per title", which says why. A registry
// edit that changes one of these has to change the table (and re-measure).
const MEASURED = {
  dos_doom: [20, 486], dos_tyrian2000: [20, 486], dos_wolf3d: [10, 386], dos_keen1: [10, 386],
  dos_jill1: [10, 386], dos_epic_pinball: [10, 386], dos_lemmings: [10, 386], dos_scorch: [10, 386],
  dos_keen4: [10, 386], dos_cosmo1: [10, 386], dos_duke2: [20, 486],
  // Duke Nukem 3D needs the 486 to boot at all; 30 MIPS keeps about a third
  // of each second spare in Chrome on the M1 (re-notes/dos-duke3d.md).
  dos_duke3d: [30, 486],
  dos_heretic: [10, 486], dos_blakestone: [10, 386], dos_rott: [20, 486], dos_hexen_demo: [15, 486],
  dos_descent: [25, 486], dos_deathrally: [40, 486], dos_jazz: [12, 386],
  // Paged titles, retuned once paged code compiled (fix 30); C&C 25 after fix 31,
  // Jazz 8 after fix 32, 12 after fix 33.
  dos_quake: [15, 386], dos_bass_demo: [25, 386], dos_cc_demo: [25, 386], dos_daggerfall_demo: [10, 386],
};
for (const [id, [mips, cpu]] of Object.entries(MEASURED)) {
  assert(APPS[id] && APPS[id].dos, `${id}: measured but not registered`);
  const spec = dosLaunchSpec(APPS[id]);
  assert.deepStrictEqual([spec.mips, spec.cpu], [mips, cpu], `${id}: the measured machine`);
}

// The µop loop tier per title (dos.uop, docs/toyvm-jit-levers.md sixth
// round): loop functions on Tyrian only, measured there (-39% host
// instructions, exact) and a loss on DOOM; off everywhere else.
const UOP = { dos_tyrian2000: 'loopfn' };
for (const id of dosIds) {
  const spec = dosLaunchSpec(APPS[id]);
  if (!UOP[id]) { assert.strictEqual(spec.uop, null, `${id}: no µop tier unless measured`); continue; }
  assert.deepStrictEqual(spec.uop, { engine: UOP[id], passes: 'all', top: 8, maxHeads: 16, sampleAfter: 2e6, profileFor: 2e6 }, `${id}: the measured µop arm`);
}
assert.strictEqual(uopSpec('off'), null);
assert.strictEqual(uopSpec('e1').engine, 'e1');
assert.strictEqual(uopSpec({ engine: 'loopfn', top: 4 }).top, 4);
assert.throws(() => uopSpec('fast'), /unknown engine/);
// Every launcher hands the spec's tier to LiveRun.
for (const f of ['lib/dos-app.js', 'tools/toyvm/dos-app-run.js']) {
  assert(/uop: spec\.uop/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')), `${f}: passes spec.uop to LiveRun`);
}

// Listed on the private desktop only where it is registered as DOS.
const listed = LOCAL_CANDIDATE_APPS.filter(([id]) => id.startsWith('dos_'));
assert(listed.length >= 5, 'working DOS titles are on the local desktop list');
for (const [id, title, emoji] of listed) {
  assert(APPS[id] && APPS[id].dos, `${id}: listed but not a DOS registry entry`);
  assert(/\(DOS|DOS\)/.test(title) || /DOS/.test(title), `${id}: the title says DOS`);
  assert(emoji && emoji.length <= 4, `${id}: one emoji`);
}

// Original ROMEDEMO.ZIP is a promotional slideshow. Start its sound-choice
// launcher, not the child directly; every original member must be fetched.
// This fixed inventory comes from the original archive, not local fixtures.
{
  const spec = dosLaunchSpec(APPS.dos_rome_demo);
  assert.strictEqual(APPS.dos_rome_demo.requiredFiles, true, 'Rome requires its original companions');
  assert.strictEqual(spec.exe, 'DEMO.EXE', 'Rome retains the original sound-selection launcher');
  assert.strictEqual(spec.args, '', 'Rome leaves sound selection to the original menu');
  assert.deepStrictEqual(spec.config, [], 'Rome uses unchanged original files');
  assert.deepStrictEqual([spec.mips, spec.cpu], [10, 386]);
  const originalMembers = `ADLIB.MUS ADLIB.OVL AERIAL0.GFX AERIAL1.GFX AERIAL2.GFX
    ARENA.GFX BRITLOSE.GFX CLEO.GFX DEMO.EXE E.MSG ISOBRIT1.GFX ISOBRIT2.GFX
    ISOCHARS.GFX ISOEGYP1.GFX ISOHERC1.GFX ISOMAP.DTA ISOROME2.GFX ISOVGA.EXE
    MAXIS.GFX MEN.GFX MEN2.GFX PAGE1.GFX PAGE2.GFX PAGE3.GFX PAGE4.GFX PAGE5.GFX
    PLAYER.BIN RULES.PRG SCREEN.GFX SURROUND.GFX SYSREQ.GFX TITLE.GFX WINALL.GFX`
    .split(/\s+/).sort();
  assert.strictEqual(originalMembers.length, 33);
  assert.deepStrictEqual(spec.files.map(f => f.name).sort(), originalMembers,
    'Rome mounts all 33 original files, including its child and sound resources');
  const menuEntries = listed.filter(([id]) => id === 'dos_rome_demo');
  assert.strictEqual(menuEntries.length, 1, 'Rome has one local DOS menu entry');
  assert(menuEntries[0][1].includes('Rome AD 92 / Pathway to Power'), 'Rome menu names both original titles');
  assert(/DOS.*promotional slideshow/i.test(menuEntries[0][1]), 'Rome menu identifies the promotional slideshow');
}

// A file outside the root is refused, not fetched from elsewhere.
assert.throws(() => dosLaunchSpec({ exe: 'a/GAME.EXE', files: ['b/DATA.DAT'], dos: { root: 'a' } }), /outside a/);
assert.throws(() => dosLaunchSpec({ exe: 'a/GAME.EXE' }), /not a DOS app/);
// Arguments: the registry's, replaced by an explicit override (?app-args=).
const one = { exe: 'r/G.EXE', dos: { root: 'r/', args: '/v' } };
assert.strictEqual(dosLaunchSpec(one).args, '/v');
assert.strictEqual(dosLaunchSpec(one, { args: '' }).args, '');
assert.strictEqual(dosLaunchSpec(one).exe, 'G.EXE', 'a trailing slash on the root is dropped');

// 4:3 always; whole multiples of 320x240 in a window, the whole box fullscreen.
assert.deepStrictEqual(fitSize(800, 600, false), { width: 640, height: 480 });
assert.deepStrictEqual(fitSize(1000, 500, false), { width: 640, height: 480 });
assert.deepStrictEqual(fitSize(1000, 500, true), { width: 667, height: 500 });
assert.deepStrictEqual(fitSize(300, 400, false), { width: 300, height: 225 });
assert.strictEqual(fitSize(0, 100, false), null);

// The driver's script: key = press and a held release; type = taps; click =
// move, press, release; unknown actions fail.
const s = parseScript('2:key:ArrowUp,1:type:ab,3:click:10:20,4:png:x.png');
assert.deepStrictEqual(s.map(e => e.action), ['down', 'up', 'down', 'up', 'down', 'up', 'move', 'buttons', 'buttons', 'png']);
assert.strictEqual(s.find(e => e.action === 'up' && e.name === 'ArrowUp').at, 2.25);
assert.throws(() => parseScript('1:wiggle'), /unknown input action/);
assert.throws(() => parseScript('soon:key:a'), /bad input time/);
// Key names become the browser events bindInput sees, which map to scancodes:
// arrows extended, Ctrl/Alt and F-keys included.
const key = name => physicalKeyFor(keyEvent(name));
const expect = { ArrowUp: [0x48, true], ArrowLeft: [0x4B, true], ArrowRight: [0x4D, true], ArrowDown: [0x50, true],
  ControlLeft: [0x1D, false], ControlRight: [0x1D, true], AltLeft: [0x38, false], F1: [0x3B, false],
  F10: [0x44, false], F11: [0x57, false], F12: [0x58, false], Enter: [0x1C, false], Escape: [0x01, false],
  Space: [0x39, false], a: [0x1E, false], KeyZ: [0x2C, false], Digit1: [0x02, false], Home: [0x47, true] };
for (const [name, [scan, extended]] of Object.entries(expect)) {
  assert.deepStrictEqual(key(name), { scan, extended }, name);
}

// The page routes a DOS entry to lib/dos-app.js before any Win32 launch work,
// and loads that file; the Win32 CLI refuses one with a pointer to the driver.
const shell = fs.readFileSync(path.join(ROOT, 'lib', 'browser-shell.js'), 'utf8');
assert(/if \(registryApp\.dos\) \{[\s\S]{0,400}window\.wineDos\.launch\(/.test(shell), 'browser-shell hands DOS entries to wineDos.launch');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
assert(/"lib\/apps\.js",\s*"lib\/dos-app\.js"/.test(html), 'index.html loads lib/dos-app.js after lib/apps.js');
let refused = null;
try {
  execFileSync(process.execPath, [path.join(ROOT, 'test', 'run.js'), `--app=${dosIds[0]}`, '--max-seconds=1'], { stdio: 'pipe', timeout: 30000 });
} catch (e) { refused = String(e.stderr); }
assert(refused && refused.includes('dos-app-run.js'), `test/run.js refuses a DOS app: ${refused}`);

{
  const spec = dosLaunchSpec({ exe: 'g/T.EXE', files: ['g/NEWSH#.SHP', 'g/NEWSH%.SHP', 'g/SUB/A$B.DAT'], dos: { root: 'g' } });
  assert.deepStrictEqual(spec.files.map(f => f.href), ['g/T.EXE', 'g/NEWSH%23.SHP', 'g/NEWSH%25.SHP', 'g/SUB/A%24B.DAT']);
}

console.log(`PASS DOS desktop apps: ${dosIds.length} registry entries, launch spec, 4:3 fit, input script, routing`);
