#!/usr/bin/env node
'use strict';

// Where does a launch spend its wall time before the first interactive frame?
//
//   node tools/startup-phases.js --out=DIR [--every-ms=N] [--interactive=SECONDS]
//        [--timeout=SECONDS] -- <test/run.js arguments>
//
// Runs test/run.js once, stamps every output line with milliseconds since
// spawn, and splits the launch into phases using lines run.js and the loader
// already print (no source instrumentation):
//
//   node+compile   spawn            -> "PE loaded"          (node start, wasm
//                                                             compile/instantiate,
//                                                             EXE parse)
//   vfs            "PE loaded"      -> "[files] policy"     (manifest mount)
//   dll-load       "[files]"        -> "After patching"     (DLL PE loads,
//                                                             relocations, imports)
//   dllmain        "After patching" -> first line after the last
//                                       "Calling DllMain"   (DllMain bodies)
//   guest-init     DllMain done     -> first "[ShowWindow]" that shows
//                                       (WinMain up to its first visible window)
//   window->frame  first window     -> first non-blank capture
//   intro          first frame      -> the capture you name as interactive
//                                       (--interactive=SECONDS of wall, after
//                                       you have looked at the captures)
//
// Captures: the run gets --control-stdin and a {"action":"png"} command every
// --every-ms of WALL clock (default 1000), into DIR/png/t<ms>.png -- wall, not
// batches, because a batch is no unit of time (41x work spread inside one
// app) and a per-batch schedule cannot be written for a run whose speed is
// unknown; it also keeps --input free, which would turn skipIntro off. Each
// capture's batch, wall ms, byte size and md5 land in DIR/phases.json; "blank"
// means the PNG is under 3 KB (a uniform canvas). Distinct-md5 transitions are
// listed so the first menu frame is found by looking at a handful of images.
//
// Wall times on a loaded laptop are not evidence; run this on a quiet box.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const argv = process.argv.slice(2);
const sep = argv.indexOf('--');
const own = sep >= 0 ? argv.slice(0, sep) : argv;
const runArgs = sep >= 0 ? argv.slice(sep + 1) : [];
const opt = (name, dflt) => {
  const a = own.find(s => s.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3) : dflt;
};
const OUT = opt('out', null);
const EVERY_MS = Math.max(100, parseInt(opt('every-ms', '1000'), 10));
const TIMEOUT = parseInt(opt('timeout', '0'), 10) || 0;
const INTERACTIVE = opt('interactive', null);
if (!OUT || !runArgs.length) {
  console.error('usage: node tools/startup-phases.js --out=DIR [--every-ms=N] ' +
    '[--interactive=SECONDS] [--timeout=S] -- <test/run.js args>');
  process.exit(2);
}
fs.mkdirSync(path.join(OUT, 'png'), { recursive: true });

const args = runArgs.includes('--control-stdin') ? runArgs.slice() : [...runArgs, '--control-stdin'];

const repo = path.resolve(__dirname, '..');
const t0 = process.hrtime.bigint();
const ms = () => Number(process.hrtime.bigint() - t0) / 1e6;
const child = spawn(process.execPath, [path.join(repo, 'test/run.js'), ...args],
  { cwd: repo, stdio: ['pipe', 'pipe', 'pipe'] });
child.stdin.on('error', () => {});
let shotId = 0;
const shooter = setInterval(() => {
  const t = Math.round(ms());
  if (child.stdin.writable) child.stdin.write(JSON.stringify({ id: ++shotId, action: 'png',
    path: path.join(OUT, 'png', `t${String(t).padStart(7, '0')}.png`) }) + '\n');
}, EVERY_MS);
let killer = null;
if (TIMEOUT) killer = setTimeout(() => child.kill('SIGTERM'), TIMEOUT * 1000);

const log = fs.createWriteStream(path.join(OUT, 'run.log'));
const marks = {};
const mark = (name, t) => { if (marks[name] === undefined) marks[name] = t; };
let lastDllMainCall = null;
let afterDllMain = null;
const captures = [];
let stats = null;

function onLine(line, t) {
  log.write(`[+${(t / 1000).toFixed(3)}] ${line}\n`);
  mark('first-output', t);
  if (line.startsWith('PE loaded')) mark('pe-loaded', t);
  else if (line.startsWith('[files]')) mark('vfs-mounted', t);
  else if (line.startsWith('DLL: ')) mark('first-dll', t);
  else if (line.startsWith('After patching')) mark('imports-patched', t);
  // The load-time DllMain burst only: a LoadLibrary seconds later is guest init.
  else if (line.startsWith('Calling DllMain')) { if (afterDllMain === null) lastDllMainCall = t; }
  else if (line.startsWith('[CreateWindow]')) mark('first-create-window', t);
  // The first SHOWN window, not the first created one: UE1 creates its hidden
  // log window seconds before the game window it actually shows.
  else if (line.startsWith('[ShowWindow]') && !/ cmd=0\b/.test(line)) mark('first-window', t);
  else if (line.startsWith('Stats:')) stats = line;
  if (lastDllMainCall !== null && afterDllMain === null && !line.startsWith('Calling DllMain')
      && !line.startsWith('DllMain returned')) afterDllMain = t;
  if (line.startsWith('[ctl] ')) {
    try {
      const r = JSON.parse(line.slice(6));
      if (r.ok && r.value && r.value.path) captures.push({ file: r.value.path, bytes: r.value.bytes, batch: r.value.batch, wallMs: Math.round(t) });
    } catch (_) {}
  }
}

function pipeLines(stream) {
  let buf = '';
  stream.on('data', d => {
    const t = ms();
    buf += d.toString('latin1');
    let i;
    while ((i = buf.indexOf('\n')) >= 0) { onLine(buf.slice(0, i), t); buf = buf.slice(i + 1); }
  });
  stream.on('end', () => { if (buf) onLine(buf, ms()); });
}
pipeLines(child.stdout);
pipeLines(child.stderr);

child.on('exit', (code, signal) => {
  if (killer) clearTimeout(killer);
  clearInterval(shooter);
  const end = ms();
  if (afterDllMain !== null) mark('dllmain-done', afterDllMain);
  for (const c of captures) {
    try { c.md5 = crypto.createHash('md5').update(fs.readFileSync(c.file)).digest('hex').slice(0, 12); }
    catch (_) { c.md5 = null; }
    c.blank = c.bytes < 3072;
  }
  const shown = marks['first-window'];
  const firstFrame = captures.find(c => !c.blank && (shown === undefined || c.wallMs >= shown)) || null;
  const transitions = [];
  for (const c of captures) {
    if (!transitions.length || transitions[transitions.length - 1].md5 !== c.md5) transitions.push(c);
  }
  const at = k => (marks[k] === undefined ? null : Math.round(marks[k]));
  const span = (a, b) => (at(a) === null || at(b) === null ? null : at(b) - at(a));
  const interactive = INTERACTIVE ? captures.find(c => c.wallMs >= +INTERACTIVE * 1000) || null : null;
  const phases = {
    'node+compile': at('pe-loaded'),
    vfs: span('pe-loaded', 'vfs-mounted'),
    'dll-load': span('vfs-mounted', 'imports-patched'),
    dllmain: span('imports-patched', 'dllmain-done'),
    'guest-init': at('first-window') !== null && at('dllmain-done') !== null
      ? at('first-window') - at('dllmain-done')
      : (at('first-window') !== null && at('vfs-mounted') !== null ? at('first-window') - at('vfs-mounted') : null),
    'window->frame': firstFrame && at('first-window') !== null ? firstFrame.wallMs - at('first-window') : null,
    intro: interactive && firstFrame ? interactive.wallMs - firstFrame.wallMs : null,
  };
  const summary = {
    args: runArgs, exit: { code, signal }, wallMs: Math.round(end), marks: Object.fromEntries(
      Object.keys(marks).map(k => [k, Math.round(marks[k])])),
    phases, firstFrame, interactive, stats,
    transitions: transitions.map(c => ({ file: path.basename(c.file), batch: c.batch, wallMs: c.wallMs, md5: c.md5, bytes: c.bytes, blank: c.blank })),
    captures: captures.length,
  };
  fs.writeFileSync(path.join(OUT, 'phases.json'), JSON.stringify(summary, null, 2) + '\n');
  log.end();
  console.log(`exit ${code ?? signal}; wall ${(end / 1000).toFixed(1)} s; ${captures.length} captures`);
  for (const [k, v] of Object.entries(phases)) console.log(`  ${k.padEnd(14)} ${v === null ? '-' : (v / 1000).toFixed(2) + ' s'}`);
  if (firstFrame) console.log(`  first frame: batch ${firstFrame.batch} at ${(firstFrame.wallMs / 1000).toFixed(1)} s`);
  console.log(`  ${transitions.length} distinct-picture runs (s:batch): ` + transitions.map(c => `${(c.wallMs / 1000).toFixed(0)}:${c.batch}`).join(' '));
  if (stats) console.log('  ' + stats);
});
