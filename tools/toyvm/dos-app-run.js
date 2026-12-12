#!/usr/bin/env node
'use strict';

// Run a DOS desktop app (lib/apps.js entry with `dos:`) headless, the way the
// desktop window runs it, with a timed input script.
//
//   node tools/toyvm/dos-app-run.js --app=keen1 --seconds=60 --guest-seconds=30 \
//     --input=4:key:Enter,6:key:Space,8:down:ArrowRight,10:up:ArrowRight,12:png:out.png
//
// Same LiveRun class, same keyDown/keyUp/mouseInput entry points, same file
// list as lib/dos-app.js mounts in the page -- so "works here" means the
// desktop's code path works, not some other driver's. What differs is only
// the host: the guest is stepped as fast as this process can go (unpaced),
// the clock is the guest's own (dispatches / MIPS), and the canvas is a stub
// that keeps the last frame.
//
// Input script, comma-separated `T:ACTION[:ARGS]`, T in guest seconds:
//   key:NAME     press and release KEY_HOLD (0.25) guest s later (NAME = KeyboardEvent.code
//                or a single character: Enter Escape Space ArrowLeft F1 KeyY y 1)
//   down:NAME / up:NAME   hold / release
//   type:TEXT    one key per character, 0.15 s apart
//   move:X:Y / click:X:Y / rclick:X:Y   pointer at surface pixel X,Y (the
//                picture's own resolution, as the canvas shows it). For an entry
//                with dos.mouse 'lock' the pointer is captured, as in the page:
//                each move sends only the motion from the previous scripted
//                point (the first one only sets that point), as mickeys.
//   png:FILE     screenshot of what the canvas shows
//
// --log prints the machine's log (EXEC, exit codes, mode sets) with guest times.
// --trace-io=3d4,3d5 prints those ports' accesses (hex, comma-separated) with
// guest times, from --trace-from=SECONDS on; --trace-io alone prints every port.
// --exe=NAME runs another program from the same root; --save-files=DIR copies
// out what the guest wrote; --wav=FILE the sound; --json=FILE everything.
// --mips=N / --cpu=386|486 run another machine than the entry names.
// --exits-from=S prints why the guest left wasm (handback kinds) from guest
// second S to the end; every perSecond row carries its handbacks.
//
// Reported: per guest second, distinct frames (sampled at 70 Hz, which is the
// game's own frame rate up to the VGA refresh), and the host speed: guest
// dispatches per wall second against the MIPS the page paces at, i.e. whether
// a browser on this machine could keep real time. --json=FILE writes it all.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const { APPS } = require(path.join(ROOT, 'lib', 'apps.js'));
const { dosLaunchSpec } = require(path.join(ROOT, 'lib', 'dos-app.js'));
const live = require('./live');
const fb = require('./framebuffer');
const { wavBytes } = require('./audio');
const { vgaGeometry } = require('./dos');

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const hit = argv.find(a => a.startsWith(`--${name}=`));
  return hit === undefined ? fallback : hit.slice(name.length + 3);
};
const flag = name => argv.includes(`--${name}`);

// A KeyboardEvent-shaped object for a name, the fields live.js reads.
function keyEvent(name) {
  if (name.length === 1) {
    const up = name.toUpperCase();
    const code = /[A-Z]/.test(up) ? `Key${up}` : /[0-9]/.test(name) ? `Digit${name}` : name === ' ' ? 'Space' : '';
    return { key: name, code, location: 0, repeat: false };
  }
  const keyOf = {
    Space: ' ', ControlLeft: 'Control', ControlRight: 'Control', AltLeft: 'Alt', AltRight: 'Alt',
    ShiftLeft: 'Shift', ShiftRight: 'Shift',
  };
  if (/^Key[A-Z]$/.test(name)) return { key: name.slice(3).toLowerCase(), code: name, location: 0, repeat: false };
  if (/^Digit[0-9]$/.test(name)) return { key: name.slice(5), code: name, location: 0, repeat: false };
  return { key: keyOf[name] || name, code: name, location: 0, repeat: false };
}

// A person's tap. Shorter ones are lost by menus that poll the key state
// between redraws (Wolf3D's misses about one 0.1 s tap in three).
const KEY_HOLD = 0.25;

function parseScript(spec) {
  const out = [];
  for (const item of String(spec || '').split(',').filter(Boolean)) {
    const [t, action, ...rest] = item.split(':');
    const at = Number(t);
    if (!Number.isFinite(at)) throw new Error(`bad input time in ${item}`);
    if (action === 'key') {
      out.push({ at, action: 'down', name: rest[0] });
      out.push({ at: at + KEY_HOLD, action: 'up', name: rest[0] });
    } else if (action === 'type') {
      [...rest.join(':')].forEach((ch, i) => {
        out.push({ at: at + i * 0.15, action: 'down', name: ch });
        out.push({ at: at + i * 0.15 + 0.07, action: 'up', name: ch });
      });
    } else if (action === 'click' || action === 'rclick') {
      const button = action === 'click' ? 1 : 2;
      out.push({ at, action: 'move', x: Number(rest[0]), y: Number(rest[1]) });
      out.push({ at: at + 0.05, action: 'buttons', buttons: button, x: Number(rest[0]), y: Number(rest[1]) });
      out.push({ at: at + 0.15, action: 'buttons', buttons: 0, x: Number(rest[0]), y: Number(rest[1]) });
    } else if (action === 'move') {
      out.push({ at, action: 'move', x: Number(rest[0]), y: Number(rest[1]) });
    } else if (action === 'down' || action === 'up') {
      out.push({ at, action, name: rest[0] });
    } else if (action === 'png') {
      out.push({ at, action, file: rest.join(':') });
    } else throw new Error(`unknown input action ${action}`);
  }
  return out.sort((a, b) => a.at - b.at);
}

// The canvas the page would have, minus the pixels on a screen: it keeps the
// last frame LiveRun.paint drew so a screenshot is exactly that.
function stubCanvas() {
  const canvas = {
    width: 0, height: 0, last: null,
    getContext: () => ({
      createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: (img) => { canvas.last = img; },
    }),
  };
  return canvas;
}

function hashRgba(data) {
  const v = new Uint32Array(data.buffer, data.byteOffset, data.byteLength >> 2);
  let h = 0x811C9DC5;
  for (let i = 0; i < v.length; i += 3) h = Math.imul(h ^ v[i], 0x01000193);
  return h >>> 0;
}

function writePng(file, img) {
  const { PNG } = require(path.join(ROOT, 'node_modules', 'pngjs'));
  const png = new PNG({ width: img.width, height: img.height });
  png.data.set(img.data);
  fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  fs.writeFileSync(file, PNG.sync.write(png));
}

async function main() {
  // --root=DIR --exe=NAME runs an unregistered program (the tests' small
  // guests) through exactly the same path as a registered app.
  const id = arg('app') || (arg('root') ? path.basename(arg('exe') || 'guest') : null);
  // --config=NAME=TEXT seeds one configuration file, as a registry entry's
  // dos.config does.
  const cfg = arg('config') ? arg('config').match(/^([^=]+)=([\s\S]*)$/) : null;
  const app = arg('root') ? { exe: `${arg('root')}/${arg('exe')}`,
    dos: { root: arg('root'), config: cfg ? { [cfg[1]]: cfg[2] } : undefined } } : APPS[id];
  if (!app || !app.dos) { console.error(`--app=${id}: not a DOS app in lib/apps.js`); process.exit(2); }
  const spec = dosLaunchSpec(app, { args: arg('args') });
  // --exe=NAME runs another program of the same install (its setup, say),
  // with the same root and file list.
  if (arg('exe')) spec.exe = arg('exe');
  const rootDir = path.resolve(ROOT, spec.root);
  const exeBytes = fs.readFileSync(path.join(rootDir, spec.exe));
  // Every listed file must exist: the page fetches exactly this list.
  for (const f of spec.files) {
    if (!fs.existsSync(path.resolve(ROOT, f.url))) throw new Error(`listed file missing: ${f.url}`);
  }
  const wallLimit = Number(arg('seconds', 60)) * 1000;
  const guestLimit = Number(arg('guest-seconds', 30));
  const script = parseScript(arg('input', ''));
  const mips = Number(arg('mips', spec.mips));
  const cpu = Number(arg('cpu', spec.cpu));
  if (typeof globalThis.requestAnimationFrame !== 'function') globalThis.requestAnimationFrame = () => 0;
  if (typeof globalThis.cancelAnimationFrame !== 'function') globalThis.cancelAnimationFrame = () => {};

  const canvas = stubCanvas();
  let stamp = () => 0;                  // the script's guest clock, once it exists
  const run = new live.LiveRun({
    canvas, exe: spec.exe, files: { [spec.exe]: exeBytes }, args: spec.args, cpu,
    mips, paced: false, env: spec.env, card: spec.card, fileRoot: rootDir,
    vcpi: spec.vcpi || flag('vcpi'),
    seedFiles: Object.fromEntries(spec.config.map(c => [c.name, Buffer.from(c.text, 'latin1')])),
    slice: 1e5,
    // --log prints the machine's own lines (exec, exit codes, mode sets),
    // each stamped with the guest second it happened at.
    log: flag('log') ? (msg) => console.log(`[${stamp().toFixed(2)}s] ${msg}`) : null,
  });
  await run.start();
  const s = run.session, m = run.machine;
  // --compile-census=FILE: why cached code is compiled (compile-census.js),
  // counted from --exits-from on (whole run without it).
  const census = arg('compile-census') ? new (require('./compile-census').CompileCensus)() : null;
  if (census) { s.cache.census = census; census.on = arg('exits-from') === undefined; }
  // What the CRTC says at a screenshot (start, stride, split row...): the
  // first thing to read when a picture is offset, torn or tiled.
  if (argv.some(a => a === '--trace-io' || a.startsWith('--trace-io='))) {
    const ports = arg('trace-io', '');
    const from = Number(arg('trace-from', 0));
    m.ioPorts = ports ? new Set(ports.split(',').map(p => parseInt(p, 16))) : null;
    m.ioTrace = line => { if (stamp() >= from) console.log(`[${stamp().toFixed(3)}s] ${line}`); };
  }
  // --trace-int[=21,16]: each serviced interrupt (vector, AX in, return
  // address), from --trace-from on -- where a program waits or what it asked.
  if (argv.some(a => a === '--trace-int' || a.startsWith('--trace-int='))) {
    const vecs = arg('trace-int', '') ? new Set(arg('trace-int').split(',').map(v => parseInt(v, 16))) : null;
    const from = Number(arg('trace-from', 0)), hex = n => n.toString(16);
    s.hooks.onInt = e => {
      if ((!vecs || vecs.has(e.vec)) && stamp() >= from) {
        console.log(`[${stamp().toFixed(3)}s] int ${hex(e.vec)}h ax=${hex(e.before[0])} bx=${hex(e.before[1])} cx=${hex(e.before[2])} dx=${hex(e.before[3])} -> ${hex(e.ax)} ret ${hex(e.retCs)}:${hex(e.retIp)}${m.keyRetry || m.blockedOnKey ? ' (blocked on key)' : ''}`);
      }
    };
  }
  const videoState = () => m.vga && m.vga.bpp ? (({ attr, ...g }) => g)(vgaGeometry(m.vga)) : null;
  // Sound: the same sink shape the page's ring takes, measured instead of
  // played. Peak and RMS per guest second say whether anything was audible.
  const rate = 22050;
  const chunks = [];
  const wav = arg('wav');
  let sumSq = 0, peak = 0, samples = 0;
  m.audio.rate = rate;
  m.audio.sink = (buf) => {
    for (let i = 0; i < buf.length; i++) {
      const v = buf[i];
      sumSq += v * v; if (Math.abs(v) > peak) peak = Math.abs(v);
    }
    samples += buf.length;
    if (wav) chunks.push(Float32Array.from(buf));
  };

  const speed = mips * 1e6;
  const guestNow = () => s.dispatched / speed;
  let virtualOffset = 0;                // guest time skipped while blocked on a key
  const now = () => guestNow() + virtualOffset;
  stamp = now;
  const t0 = Date.now();
  const frameEvery = 1 / 70;
  let nextFrame = 0, lastHash = 0, second = 0;
  const perSecond = [];
  let cur = { second: 0, frames: 0, changed: 0, dispatched: 0, wallMs: 0, peak: 0, rms: 0, mode: null };
  // CPU next to wall: on a shared host the wall second measures the other
  // processes too, and the process's own CPU time is what a page would spend.
  const cpuNow = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
  let curStart = { d: 0, w: Date.now(), c: cpuNow(), sq: 0, n: 0, h: 0 };
  // --exits-from=S: why the guest left wasm (DosSession.exitKinds), counted
  // from guest second S to the end -- the gameplay window, not the boot.
  const exitsFrom = arg('exits-from') === undefined ? null : Number(arg('exits-from'));
  let exitsAt = null;
  const pointer = { x: 0, y: 0, buttons: 0, last: null, carry: { x: 0, y: 0, mx: 0, my: 0 } };
  const pngs = [];
  let ev = 0;

  const surfacePoint = (x, y) => {
    // Surface pixels -> canvas fractions -> the same grid bindInput uses.
    run.paint();
    const g = live.pointerGrid(run, canvas, (x + 0.5) / canvas.width, (y + 0.5) / canvas.height);
    return g;
  };
  const sendPointer = (x, y, buttons) => {
    const g = surfacePoint(x, y);
    if (!g) return;
    const same = pointer.last && pointer.last.width === g.width && pointer.last.height === g.height;
    const dx = same ? g.x - pointer.last.x : 0, dy = same ? g.y - pointer.last.y : 0;
    const mc = require('./mouse-callback');
    // Captured: motion since the previous scripted point, in surface pixels.
    // The page shows the picture 4:3, and a mouse counts both axes alike.
    const sdx = same ? x - pointer.sx : 0, sdy = same ? y - pointer.sy : 0;
    const [mx, my, mdx, mdy] = spec.mouse === 'lock'
      ? mc.relativeInput(m.mouse, sdx / canvas.width * mc.MICKEYS_PER_WIDTH * spec.mouseScale,
        sdy / canvas.height * mc.MICKEYS_PER_WIDTH * 0.75 * spec.mouseScale, g.width, g.height, pointer.carry)
      : mc.screenInput(m.mouse, g.x, g.y, g.width, g.height, dx, dy);
    run.mouseInput(mx, my, buttons, mdx, mdy);
    pointer.last = g; pointer.sx = x; pointer.sy = y;
  };

  const fire = (e) => {
    if (e.action === 'down') run.keyDown(keyEvent(e.name));
    else if (e.action === 'up') run.keyUp(keyEvent(e.name));
    else if (e.action === 'move') sendPointer(e.x, e.y, pointer.buttons);
    else if (e.action === 'buttons') { pointer.buttons = e.buttons; sendPointer(e.x, e.y, e.buttons); }
    else if (e.action === 'png') { run.paint(); writePng(e.file, canvas.last); pngs.push({ at: e.at, file: e.file, width: canvas.last.width, height: canvas.last.height, video: videoState() }); }
  };
  const closeSecond = () => {
    const sq = sumSq - curStart.sq, n = samples - curStart.n;
    cur.dispatched = s.dispatched - curStart.d;
    cur.wallMs = Date.now() - curStart.w;
    cur.cpuMs = Math.round(cpuNow() - curStart.c);
    cur.handbacks = s.handbacks - curStart.h;
    cur.rms = n ? Math.sqrt(sq / n) : 0;
    cur.mode = fb.screenSurface(m).text ? 'text' : `${canvas.width}x${canvas.height}`;
    perSecond.push(cur);
    curStart = { d: s.dispatched, w: Date.now(), c: cpuNow(), sq: sumSq, n: samples, h: s.handbacks };
    if (exitsFrom !== null && exitsAt === null && perSecond.length >= exitsFrom) {
      exitsAt = { kinds: new Map(s.exitKinds), handbacks: s.handbacks, dispatched: s.dispatched, second: perSecond.length,
        volatile: s.stats().volatile, volResident: s.stats().volResident,
        compiles: s.stats().compiles, compiledWords: s.stats().compiledWords, arenaResets: s.stats().arenaResets,
        crossLinks: s.stats().crossLinks, unlinks: s.stats().unlinks };
      if (census) census.on = true;
    }
  };

  let stop = 'guest-seconds';
  while (now() < guestLimit) {
    if (Date.now() - t0 > wallLimit) { stop = 'wall-seconds'; break; }
    while (ev < script.length && script[ev].at <= now()) fire(script[ev++]);
    if (s.done) {
      if (m.exited) { stop = 'exited'; break; }
      if (m.blockedOnKey) {
        // Waiting on a key: guest time stands still in toyvm, the person's
        // does not. Skip to the next scripted event.
        if (ev >= script.length) { stop = 'waiting for a key'; break; }
        virtualOffset += Math.max(0, script[ev].at - now());
        fire(script[ev++]);
        if (m.keyOnItsWay()) m.blockedOnKey = false;
        continue;
      }
      stop = `stopped: ${s.stuckAt !== null ? 'stuck' : s.protectedTransferStop !== undefined ? 'protected transfer' : 'session done'}`;
      break;
    }
    s.step();
    if (m.audio && m.audio.rate) { /* rendered inside step via the sink */ }
    while (now() >= nextFrame) {
      run.paint();
      const h = hashRgba(canvas.last.data);
      cur.frames++;
      if (h !== lastHash) { cur.changed++; lastHash = h; }
      nextFrame += frameEvery;
    }
    const sec = Math.floor(now());
    while (sec > second) {
      closeSecond();
      second++;
      cur = { second, frames: 0, changed: 0, dispatched: 0, wallMs: 0, peak: 0, rms: 0, mode: null };
    }
  }
  closeSecond();
  // Anything scripted after the stop is still applied if it is a screenshot,
  // so a run that ends early still says what was on the screen.
  while (ev < script.length) { if (script[ev].action === 'png') fire(script[ev]); ev++; }
  const wallS = (Date.now() - t0) / 1000;
  const result = {
    app: id, exe: spec.exe, mips, cpu, stop, guestSeconds: +now().toFixed(2), wallSeconds: +wallS.toFixed(2),
    dispatched: s.dispatched,
    hostMips: +(s.dispatched / wallS / 1e6).toFixed(1),
    realtimeFactor: +((s.dispatched / wallS) / speed).toFixed(2),
    videoModes: m.videoModes, audio: {
      peak: +peak.toFixed(3), rms: +(samples ? Math.sqrt(sumSq / samples) : 0).toFixed(4),
      sbIrqs: m.sb.irqs, oplKeyOns: m.audio.opl.keyOns, speakerWrites: m.audio.speakerWrites,
      gus: m.gus ? m.gus.stats.starts : 0,
    },
    mouse: m.mouse ? { x: m.mouse.x, y: m.mouse.y, rangeX: m.mouse.rangeX || null, rangeY: m.mouse.rangeY || null,
      ratioX: m.mouse.ratioX || null, ratioY: m.mouse.ratioY || null, callback: !!(m.mouse.callback && m.mouse.callback.mask) } : null,
    perSecond, pngs,
    filesMissed: m.filesMissed || [],
    filesOpened: m.filesOpened || [],
    unhandled: [...(m.unhandledFn || new Map())].sort((a, b) => b[1] - a[1]).slice(0, 12)
      .map(([k, n]) => `int ${k.replace(':', 'h AH=')} x${n}`),
    where: `${run.vm.get('cs').toString(16)}:${run.vm.get('gip').toString(16)}`,
    log: (s.stuckAt !== null && s.stuckAt !== undefined) ? String(s.stuckAt) : null,
    exits: exitsAt && {
      from: exitsAt.second, handbacks: s.handbacks - exitsAt.handbacks, dispatched: s.dispatched - exitsAt.dispatched,
      kinds: Object.fromEntries([...s.exitKinds].map(([k, n]) => [k, n - (exitsAt.kinds.get(k) || 0)])
        .filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])),
      // dos-loop.js stats().volatile, counted over the same window.
      volatile: (() => { const v = s.stats().volatile; return v.map((n, i) => i === 0 ? n : n - exitsAt.volatile[i]); })(),
      volResident: (() => { const v = s.stats().volResident; return v.map((n, i) => n - exitsAt.volResident[i]); })(),
      earlySitesWholeRun: s.stats().earlySites,
      // Every compile the window paid for (cached, volatile and resident).
      compiles: s.stats().compiles - exitsAt.compiles, compiledWords: s.stats().compiledWords - exitsAt.compiledWords,
      arenaResets: s.stats().arenaResets - exitsAt.arenaResets,
      crossLinks: s.stats().crossLinks - exitsAt.crossLinks, unlinks: s.stats().unlinks - exitsAt.unlinks,
    },
  };
  if (wav) fs.writeFileSync(wav, wavBytes(chunks, rate));
  // --save-files=DIR: what the program wrote (configuration, saves). They
  // live in memory only; the install on disk is never written.
  if (arg('save-files')) {
    for (const f of require('./save-files').saveFiles(arg('save-files'), m.tempFiles)) console.log(`  saved ${f}`);
  }
  const fpsSeries = perSecond.map(p => p.changed).join(' ');
  console.log(`${id}: stop=${stop} guest=${result.guestSeconds}s wall=${result.wallSeconds}s host=${result.hostMips} MIPS (x${result.realtimeFactor} of ${mips})`);
  console.log(`  modes ${m.videoModes.map(v => v.toString(16)).join('->')}  audio peak ${result.audio.peak} rms ${result.audio.rms} sb-irqs ${result.audio.sbIrqs} opl-keyons ${result.audio.oplKeyOns} speaker ${result.audio.speakerWrites}`);
  console.log(`  changed frames per guest second: ${fpsSeries}`);
  if (result.unhandled.length) console.log(`  unhandled: ${result.unhandled.join(', ')}`);
  if (stop !== 'guest-seconds') console.log(`  stopped at ${result.where}${result.log ? ` (${result.log})` : ''}`);
  if (flag('mouse') && result.mouse) console.log(`  mouse ${JSON.stringify(result.mouse)}`);
  if (result.exits) {
    const x = result.exits;
    console.log(`  from guest s${x.from}: ${x.handbacks} handbacks, ${Math.round(x.dispatched / Math.max(1, x.handbacks))} dispatches each; `
      + Object.entries(x.kinds).slice(0, 10).map(([k, n]) => `${k} ${n}`).join(', '));
    console.log(`  volatile [paras, uncached compiles, promotions, demotions, pure, links, reused]: ${x.volatile.join(' ')}; `
      + `early sites (whole run): ${x.earlySitesWholeRun.map(([k, n]) => `${k} ${n}`).join(', ')}`);
    if (x.volResident) {
      console.log(`  volatile resident [guard hits, misses, no site, installs, resets, host hits, scratch, patches, claimed]: ${x.volResident.join(' ')}`);
    }
    console.log(`  compiles ${x.compiles} (${x.compiledWords} words), arena resets ${x.arenaResets}, cross-program links ${x.crossLinks} (unlinked ${x.unlinks})`);
    // Why a store into cached code was not repaired in place (an "smc2
    // flush"): CodeCache.decline's reasons, keyed with the written range.
    const why = [...(s.stats().repairWhy || [])].sort((a, b) => b[1] - a[1]).slice(0, 6);
    if (why.length) console.log(`  smc repairs declined (whole run): ${why.map(([k, n]) => `${k} x${n}`).join('; ')}`);
  }
  if (result.filesMissed.length) console.log(`  files missed: ${result.filesMissed.join(' ')}`);
  if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(result, null, 1));
  if (census) fs.writeFileSync(arg('compile-census'), JSON.stringify(census.report(), null, 1));
  run.stop();
}

// A paged-mode shutdown carries the fault chain that led to it (vector, CS:EIP,
// registers, what failed delivering it): print it, as run-dos.js --trace-fault does.
if (require.main === module) main().catch(e => {
  console.error(e.stack || String(e));
  if (e.pagingException) console.error(`paged exception chain: ${JSON.stringify(e.pagingException)}`);
  process.exitCode = 1;
});

module.exports = { keyEvent, parseScript };
