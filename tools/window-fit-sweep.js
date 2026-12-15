#!/usr/bin/env node
// Does each app's top-level window fit the desktop it is started on?
//
// One short headless run per app (strictly one at a time) on a fixed
// --screen, reading run.js's own output:
//
//   [API] CreateWindowExA/W (parent=0)   what the guest ASKED for
//   [CreateWindow] ... pos=X,Y size=WxH  where WAT PLACED it (CW_USEDEFAULT
//                                        resolved, clamps applied)
//   [API] SetWindowPos / MoveWindow      later moves and resizes of it
//   [ShowWindow] hwnd=... cmd=N          which of them became visible
//   IDirectDraw_SetDisplayMode,
//   ChangeDisplaySettings*               the app changes the display mode
//                                        (fullscreen: the desktop follows it,
//                                        so a window/desktop mismatch is moot)
//
// For every top-level window that was shown it records the requested and the
// final rect, and the extent (right/bottom edge) against the desktop. An app
// whose extent passes the desktop gets `fit: "exceeds"` and the smallest
// standard desktop that holds it (800x600, 1024x768, 1280x1024) as
// `suggestMinDesktop` -- the value for its lib/apps.js `minDesktop`.
//
//   node tools/window-fit-sweep.js --jsonl=OUT.jsonl [--apps=a,b | --desktop]
//        [--screen=640x480] [--seconds=25] [--use-min-desktop]
//
// --desktop sweeps lib/apps.js DESKTOP_APPS. Rows are appended as each run
// ends, so an interrupted sweep resumes (ids already in OUT are skipped).
// --dismiss gets past a startup message box (nag/about) before the main
// window: the idle detector stays off and Enter is pressed a few times.
// --use-min-desktop starts each app on max(--screen, its minDesktop), which is
// what the browser shell and `run.js --app=` do, to verify a fix.
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const argv = process.argv.slice(2);
const flag = (n) => argv.some(a => a === `--${n}`);
const opt = (n, d) => { const a = argv.find(x => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };

const { APPS, DESKTOP_APPS } = require('../lib/apps');
const jsonl = opt('jsonl', null);
if (!jsonl) { console.error('window-fit-sweep: --jsonl=FILE is required'); process.exit(2); }
const [baseW, baseH] = opt('screen', '640x480').split('x').map(Number);
const seconds = +opt('seconds', 25);
const ids = opt('apps', null) ? opt('apps').split(',').filter(Boolean)
  : flag('desktop') ? DESKTOP_APPS.map(r => r[0]) : null;
if (!ids) { console.error('window-fit-sweep: --apps=a,b or --desktop'); process.exit(2); }

const STANDARD = [[640, 480], [800, 600], [1024, 768], [1280, 1024], [1600, 1200]];
const done = new Set(fs.existsSync(jsonl)
  ? fs.readFileSync(jsonl, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l).id) : []);
const logDir = opt('log-dir', path.join(path.dirname(path.resolve(jsonl)), 'window-fit-logs'));
fs.mkdirSync(logDir, { recursive: true });

const num = (s) => {
  if (s === undefined) return null;
  const v = s.startsWith('0x') ? parseInt(s, 16) | 0 : parseInt(s, 10);
  return Number.isFinite(v) ? v : null;
};
const CW_USEDEFAULT = 0x80000000 | 0;

function parse(text) {
  const wins = new Map();   // hwnd -> record
  const requests = [];      // top-level CreateWindowEx asks, in order
  let pendingAsk = null;
  const displayModes = [];
  for (const line of text.split('\n')) {
    let m;
    if ((m = /\] (CreateWindowEx[AW])\((.*)\) \[esp=/.exec(line))) {
      const a = m[2];
      const field = (k) => { const r = new RegExp(`(?:^|, )${k}=([^,]+)`).exec(a); return r ? r[1].trim() : undefined; };
      const parent = field('parent');
      const style = field('style') || '';
      // Owned popups (parent=owner, no WS_CHILD) are top-level windows too.
      const topLevel = !/WS_CHILD/.test(style) && !(num(style) & 0x40000000);
      pendingAsk = topLevel ? {
        title: (field('title') || '').replace(/^"|"$/g, ''), style,
        x: num(field('x')), y: num(field('y')), w: num(field('w')), h: num(field('h')),
      } : null;
      if (pendingAsk) requests.push(pendingAsk);
    } else if ((m = /^\[CreateWindow\] hwnd=0x([0-9a-f]+) title="(.*)" style=0x(-?[0-9a-f]+) pos=(-?\d+),(-?\d+) size=(-?\d+)x(-?\d+)/.exec(line))) {
      const style = parseInt(m[3], 16) >>> 0;
      if (style & 0x40000000) { pendingAsk = null; continue; }   // WS_CHILD
      const hwnd = parseInt(m[1], 16) >>> 0;
      wins.set(hwnd, {
        hwnd: '0x' + hwnd.toString(16), title: m[2], style: '0x' + style.toString(16),
        asked: pendingAsk, placed: { x: +m[4], y: +m[5], w: +m[6], h: +m[7] },
        final: { x: +m[4], y: +m[5], w: +m[6], h: +m[7] },
        shown: !!(style & 0x10000000), moves: 0,
      });
      pendingAsk = null;
    } else if ((m = /^\[ShowWindow\] hwnd=0x([0-9a-f]+) cmd=(\d+)/.exec(line))) {
      const w = wins.get(parseInt(m[1], 16) >>> 0);
      // SW_MAXIMIZE (3) sizes the window to the desktop whatever it asked.
      if (w) { w.shown = +m[2] !== 0; w.maximized = +m[2] === 3 || (w.maximized && [5, 8].includes(+m[2])); }
    } else if ((m = /\] (SetWindowPos|MoveWindow)\((.*?)\) \[esp=/.exec(line))) {
      // Positional args either raw ("0x00010005, ...") or named ("hwnd=hwnd:0x..").
      const a = m[2].split(', ').map(s => s.replace(/^\w+=/, '').replace(/^hwnd:/, ''));
      const w = wins.get(parseInt(a[0], 16) >>> 0);
      if (!w) continue;
      const v = (s) => num(s);
      if (m[1] === 'MoveWindow') {
        w.final = { x: v(a[1]), y: v(a[2]), w: v(a[3]), h: v(a[4]) };
      } else {
        const f = a[6] || '0';
        const flags = /^0x|^\d/.test(f) ? (num(f) >>> 0) : [
          /NOSIZE/.test(f) ? 1 : 0, /NOMOVE/.test(f) ? 2 : 0, /SHOWWINDOW/.test(f) ? 0x40 : 0,
        ].reduce((s, x) => s | x, 0);
        if (!(flags & 2)) { w.final.x = v(a[2]); w.final.y = v(a[3]); }
        if (!(flags & 1)) { w.final.w = v(a[4]); w.final.h = v(a[5]); }
        if (flags & 0x40) w.shown = true;
        if (flags & 0x80) w.shown = false;
      }
      w.moves++;
    } else if ((m = /\] (IDirectDraw_SetDisplayMode|IVBDirectDraw7_SetDisplayMode|ChangeDisplaySettings\w*)\((.*?)\) \[/.exec(line))) {
      displayModes.push(`${m[1]}(${m[2].slice(0, 80)})`);
    }
  }
  return { windows: [...wins.values()], requests, displayModes };
}

function suggest(right, bottom) {
  const s = STANDARD.find(([w, h]) => w >= right && h >= bottom);
  return s ? { w: s[0], h: s[1] } : null;
}

const TRACE = 'CreateWindowExA,CreateWindowExW,SetWindowPos,MoveWindow,' +
  'IDirectDraw_SetDisplayMode,IVBDirectDraw7_SetDisplayMode,' +
  'ChangeDisplaySettingsA,ChangeDisplaySettingsW,ChangeDisplaySettingsExA';

const DISMISS = ['--stuck-after=0', '--input=' + [30, 90, 150, 210]
  .map(b => `${b}:keydown:13,${b + 1}:keyup:13`).join(',')];

for (const id of ids) {
  if (done.has(id)) continue;
  const app = APPS[id];
  if (!app) { fs.appendFileSync(jsonl, JSON.stringify({ id, error: 'unknown app id' }) + '\n'); continue; }
  const min = flag('use-min-desktop') && app.minDesktop ? app.minDesktop : null;
  const sw = Math.max(baseW, min ? +min.w : 0), sh = Math.max(baseH, min ? +min.h : 0);
  const logFile = path.join(logDir, `${id}.log`);
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [
    'test/run.js', `--app=${id}`, '--no-build', '--quiet-api', `--max-seconds=${seconds}`, '--max-batches=100000000',
    `--screen=${sw}x${sh}`, `--trace-api=${TRACE}`, ...(flag('dismiss') ? DISMISS : flag('no-stuck') ? ['--stuck-after=0'] : []),
  ], { cwd: ROOT, encoding: 'utf8', maxBuffer: 512 << 20, timeout: (seconds + 60) * 1000 });
  const text = (r.stdout || '') + '\n' + (r.stderr || '');
  fs.writeFileSync(logFile, text);
  const { windows, requests, displayModes } = parse(text);
  const shown = windows.filter(w => w.shown && w.final.w > 0 && w.final.h > 0);
  let right = 0, bottom = 0;
  for (const w of shown) {
    if (w.maximized) continue;
    right = Math.max(right, w.final.x + w.final.w);
    bottom = Math.max(bottom, w.final.y + w.final.h);
  }
  const clamped = windows.filter(w => w.asked && w.asked.w > 0 && w.asked.h > 0 &&
    w.asked.w !== CW_USEDEFAULT && (w.placed.w < w.asked.w || w.placed.h < w.asked.h));
  const exceeds = right > sw || bottom > sh;
  const row = {
    id, screen: `${sw}x${sh}`, minDesktop: app.minDesktop || null,
    singleAppMinDesktop: app.singleAppMinDesktop || null,
    secs: Math.round((Date.now() - t0) / 100) / 10, exit: r.status, signal: r.signal || null,
    fit: displayModes.length ? 'display-mode' : !shown.length ? 'no-window' : exceeds ? 'exceeds' : 'fits',
    extent: shown.length ? { right, bottom } : null,
    suggestMinDesktop: exceeds ? suggest(right, bottom) : null,
    clamped: clamped.map(w => ({ hwnd: w.hwnd, asked: w.asked, placed: w.placed })),
    displayModes: displayModes.slice(0, 4),
    windows: shown.map(w => ({ hwnd: w.hwnd, title: w.title, style: w.style, asked: w.asked, placed: w.placed, final: w.final, moves: w.moves, maximized: !!w.maximized })),
    requests: requests.length,
    log: path.relative(ROOT, logFile),
  };
  fs.appendFileSync(jsonl, JSON.stringify(row) + '\n');
  console.log(`${id.padEnd(24)} ${row.fit.padEnd(12)} ${row.extent ? `${right}x${bottom}` : '-'} on ${row.screen}` +
    `${row.suggestMinDesktop ? ` -> minDesktop ${row.suggestMinDesktop.w}x${row.suggestMinDesktop.h}` : ''}` +
    `${clamped.length ? ' CLAMPED' : ''} (${row.secs}s)`);
}
