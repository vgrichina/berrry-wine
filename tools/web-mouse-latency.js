#!/usr/bin/env node
// Mouse-to-screen latency of a game that draws its OWN cursor, stage by stage,
// in a real browser (Playwright: Chromium or WebKit).
//
//   node tools/web-mouse-latency.js --origin=http://127.0.0.1:8611 \
//        --browser=webkit --headful --app=heroes3_demo --moves=40 \
//        --ready-ref=menu.png --ready-click=400,300 --points=90,440:480,300 \
//        --out=scratch/runs/<id>/webkit-a
//
// WHY: a software cursor reaches the screen only when the guest presents, so
// "the cursor lags" can be the page's input path, the guest Worker, the game's
// own redraw cadence, or our present/composite path -- and the HUD's input
// line (enqueue -> take) sees only the first of those. This tool jumps the
// pointer between two points and stamps, in page performance.now() time:
//
//   evt    the DOM pointermove's event.timeStamp (browser input dispatch)
//   pub    renderer._setMousePoint: the position is in shared memory, where a
//          Worker's GetCursorPos reads it (guest-rpc get_mouse_position)
//   drawn  a probe Worker polling the guest's DirectDraw PRIMARY DIB in shared
//          memory (~0.5 ms) saw the cursor patch at the target change: the
//          game blitted its cursor there. drawn - pub is the game's own
//          cadence plus the guest Worker's scheduling.
//   frame  the guest's present reached the page (host onGuestFrame)
//   upload the page converted the primary into its presentation canvas
//          (sharedGdi.presentBestDxOffscreen) and that canvas shows the patch
//          changed
//   paint  renderer.repaint() finished after that upload (composite to #screen)
//   vsync  the first requestAnimationFrame timestamp after paint
//
// A second patch that the pointer never visits is hashed the same way, so an
// animated background shows up as control changes instead of fake arrivals.
//
// Load (os.loadavg) is recorded before and after; on a loaded laptop compare
// arms back to back. Real Safari needs Develop > Allow Remote Automation and
// drives the owner's browser, so this uses Playwright's WebKit build instead.
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const argv = process.argv.slice(2);
const opt = (name, dflt) => {
  const a = argv.find(x => x.startsWith(`--${name}=`));
  return a ? a.slice(name.length + 3) : dflt;
};
const flag = name => argv.includes(`--${name}`);

const ORIGIN = (opt('origin', '') || '').replace(/\/$/, '');
const BROWSER = opt('browser', 'chromium');
const HEADFUL = flag('headful');
const APP = opt('app', 'heroes3_demo');
const QUERY = opt('query', 'debug&perf');
const MOVES = Number(opt('moves', 30));
const GAP_MS = Number(opt('gap', 450));
const OUT = opt('out', '');
const READY_REF = opt('ready-ref', '');
const READY_RECT = (opt('ready-rect', '20,10,360,140')).split(',').map(Number);
const READY_SCORE = Number(opt('ready-score', 0.8));
const READY_CLICK = opt('ready-click', '');
const READY_TIMEOUT = Number(opt('ready-timeout', 180)) * 1000;
const SETTLE_MS = Number(opt('settle', 3000));
const POINTS = (opt('points', '90,440:480,300')).split(':').map(p => p.split(',').map(Number));
const CONTROL = (opt('control', '700,560')).split(',').map(Number);
const PATCH = (opt('patch', '1,1,8,12')).split(',').map(Number); // dx,dy,w,h from the hotspot
const CHROME = process.env.CHROME ||
  path.join(os.homedir(), '.cache/puppeteer/chrome/mac_arm-152.0.7977.42/chrome-mac-arm64/' +
    'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
const VIEW = { width: 1100, height: 800 };

if ((!ORIGIN || !OUT) && !process.argv.some(a => a.startsWith('--reanalyze='))) {
  console.error('usage: --origin=URL (an isolated dev-server) --out=DIR [--browser=chromium|webkit] ...');
  process.exit(2);
}
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const load = () => os.loadavg().map(v => +v.toFixed(2));

// Runs in the page. Zero-gain every connection to a destination so the
// session is silent while the AudioContext clock still runs (WebKit has no
// --mute-audio).
function muteInit() {
  const C = window.AudioNode && AudioNode.prototype;
  if (!C || C.__muted) return;
  const connect = C.connect;
  C.connect = function (dest, ...rest) {
    if (dest && dest instanceof AudioDestinationNode) {
      const g = this.context.createGain();
      g.gain.value = 0;
      connect.call(this, g, ...rest);
      return connect.call(g, dest);
    }
    return connect.call(this, dest, ...rest);
  };
  C.__muted = true;
}

// Runs in the page once the app is up: arms every seam in the header.
function armProbe(cfg) {
  if (window.__mouseLat) return 'already armed';
  // index.html's top-level `const runningApps` is a global lexical binding,
  // not a window property.
  // eslint-disable-next-line no-undef
  const apps = typeof runningApps !== 'undefined' ? runningApps : (window.runningApps || []);
  const app = apps.find(a => (a.appId || a.name) === cfg.app);
  const wine = app && app.wine;
  const r = wine && wine.renderer;
  const gdi = wine && wine.hostCtx && wine.hostCtx.sharedGdi;
  if (!r || !gdi) return 'no renderer/sharedGdi';
  const log = { moves: [], pubs: [], frames: [], uploads: [], paints: [], rafs: [], drawn: [],
    slices: [], targets: [], threads: !!wine.guestWorker, timeOrigin: performance.timeOrigin };
  window.__mouseLat = log;
  const now = () => performance.now();
  const onMove = e => { if (log.moves.length < 20000) log.moves.push([e.timeStamp, now(), e.clientX, e.clientY]); };
  window.addEventListener('pointermove', onMove, true);
  const setPt = r._setMousePoint;
  r._setMousePoint = function (x, y) {
    const res = setPt.call(this, x, y);
    if (log.pubs.length < 20000) log.pubs.push([now(), x | 0, y | 0]);
    return res;
  };
  // DirectDraw primary in shared guest memory.
  const RM = window.RegionMap;
  const DX = RM.BASE.DX_OBJECTS, SLOTS = (RM.SIZE.DX_OBJECTS / 32) | 0;
  const mem = wine.memory;
  const dvAt = () => new DataView(mem.buffer);
  const primary = () => {
    const dv = dvAt();
    for (let s = 0; s < SLOTS; s++) {
      const e = DX + s * 32;
      if (dv.getUint32(e, true) !== 2) continue;
      if (!(dv.getUint32(e + 28, true) & 1)) continue;
      return { slot: s, entry: e };
    }
    return null;
  };
  const prim = primary();
  if (!prim) return 'no DirectDraw primary';
  log.primarySlot = prim.slot;
  const [pdx, pdy, pw, ph] = cfg.patch;
  const spots = cfg.points.concat([cfg.control]);
  // Canvas side: hash the same patches in the derived presentation canvas.
  const pres = () => gdi.surfacePresentations && gdi.surfacePresentations.get(0x200000 + prim.slot);
  // The DirectDraw frame layer the compositor draws (host-imports
  // _presentDxSurfaceToMainWindow), else the derived presentation canvas.
  const layerCanvas = () => {
    for (const w of Object.values(r.windows || {})) {
      const l = w && w._dxFrameLayer;
      if (l && l.canvas) return l.canvas;
    }
    const p = pres();
    return p && p.canvas;
  };
  const canvasHashes = () => {
    const c = layerCanvas();
    if (!c || !c.getContext) return null;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    return spots.map(([x, y]) => {
      const d = ctx.getImageData(x + pdx, y + pdy, pw, ph).data;
      let h = 2166136261;
      for (let i = 0; i < d.length; i++) h = Math.imul(h ^ d[i], 16777619);
      return h >>> 0;
    });
  };
  const present = gdi.presentBestDxOffscreen;
  gdi.presentBestDxOffscreen = function (...args) {
    const t0 = now();
    const res = present.apply(this, args);
    const t1 = now();
    let hs = null;
    try { hs = canvasHashes(); } catch (e) { log.canvasError = String(e && e.message || e); }
    if (log.uploads.length < 20000) log.uploads.push([t0, t1, res ? 1 : 0, hs]);
    return res;
  };
  const prevFrame = wine.onGuestFrame;
  wine.onGuestFrame = function (frame) {
    if (log.frames.length < 20000) log.frames.push(now());
    return prevFrame ? prevFrame.call(this, frame) : undefined;
  };
  const repaint = r.repaint;
  r.repaint = function (...args) {
    const t0 = now();
    const res = repaint.apply(this, args);
    if (log.paints.length < 40000) log.paints.push([t0, now()]);
    return res;
  };
  const tick = ts => { if (log.rafs.length < 40000) log.rafs.push(ts); if (!log.stopped) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  // Worker slices (Threads): when publication is held.
  const gw = wine.guestWorker;
  if (gw && typeof gw.slice === 'function') {
    const slice = gw.slice.bind(gw);
    gw.slice = async (...args) => {
      const t0 = now();
      const res = await slice(...args);
      if (log.slices.length < 40000) log.slices.push([t0, now(), (res && res.blocks) | 0, (res && res.yield) | 0]);
      return res;
    };
  }
  // The poller: a Worker reading the primary's DIB patches every ~0.5 ms.
  const src = `
    let stop = false;
    onmessage = e => {
      if (e.data.stop) { stop = true; return; }
      const { mem, entry, spots, patch } = e.data;
      const [pdx, pdy, pw, ph] = patch;
      const sleep = new Int32Array(new SharedArrayBuffer(4));
      const last = spots.map(() => 0);
      const out = [];
      const base = performance.timeOrigin;
      const loop = () => {
        const dv = new DataView(mem.buffer);
        const bpp = dv.getUint16(entry + 16, true), pitch = dv.getUint16(entry + 18, true);
        const dib = dv.getUint32(entry + 20, true), bypp = bpp >> 3;
        const u8 = new Uint8Array(mem.buffer);
        for (let i = 0; i < spots.length; i++) {
          const [x, y] = spots[i];
          let h = 2166136261;
          for (let yy = 0; yy < ph; yy++) {
            let p = dib + (y + pdy + yy) * pitch + (x + pdx) * bypp;
            for (let k = 0; k < pw * bypp; k++) h = Math.imul(h ^ u8[p + k], 16777619);
          }
          h >>>= 0;
          if (h !== last[i]) { last[i] = h; out.push([base + performance.now(), i, h]); }
        }
        if (out.length >= 64) postMessage(out.splice(0));
      };
      // Poll in 20 ms bursts, yielding to the event loop between them so the
      // stop message can arrive.
      const burst = () => {
        if (stop) return;
        const end = performance.now() + 20;
        while (performance.now() < end) { loop(); Atomics.wait(sleep, 0, 0, 0.5); }
        if (out.length) postMessage(out.splice(0));
        setTimeout(burst, 0);
      };
      burst();
    };`;
  const pw2 = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  pw2.onmessage = e => {
    for (const [abs, i, h] of e.data) log.drawn.push([abs - performance.timeOrigin, i, h]);
  };
  pw2.postMessage({ mem, entry: prim.entry, spots, patch: cfg.patch });
  log.stopPoller = () => { pw2.postMessage({ stop: true }); log.stopped = true; };
  window.__mouseLatStop = () => log.stopPoller();
  return 'armed slot=' + prim.slot + ' threads=' + log.threads;
}

function score(a, b, rect) {
  // a: candidate PNG (any size), b: reference PNG; rect in reference pixels.
  const [x0, y0, w, h] = rect;
  let m = 0, n = 0;
  for (let y = y0; y < y0 + h; y += 4) {
    for (let x = x0; x < x0 + w; x += 4) {
      const ax = Math.min(a.width - 1, Math.round(x * a.width / b.width));
      const ay = Math.min(a.height - 1, Math.round(y * a.height / b.height));
      const pa = (ay * a.width + ax) * 4, pb = (y * b.width + x) * 4;
      const d = Math.abs(a.data[pa] - b.data[pb]) + Math.abs(a.data[pa + 1] - b.data[pb + 1]) +
        Math.abs(a.data[pa + 2] - b.data[pb + 2]);
      m += d < 45; n++;
    }
  }
  return m / n;
}

const pct = (vals, p) => {
  if (!vals.length) return null;
  const s = vals.slice().sort((x, y) => x - y);
  return +s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))].toFixed(1);
};
const summary = vals => ({ n: vals.length, p50: pct(vals, 0.5), p90: pct(vals, 0.9), max: pct(vals, 1),
  mean: vals.length ? +(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1) : null });

function analyze(log, schedule) {
  const rows = [];
  const firstAfter = (arr, t, get = x => x) => arr.find(x => get(x) >= t);
  for (const mv of schedule) {
    const [px, py] = mv.point;
    const evt = firstAfter(log.moves, mv.pageT, m => m[1]);
    if (!evt) continue;
    // WebKit stamps synthetic (automation) events on another timebase; fall
    // back to the listener's own performance.now() when they disagree.
    const t0 = Math.abs(evt[0] - evt[1]) < 1000 ? evt[0] : evt[1];
    const pub = log.pubs.find(p => p[0] >= evt[1] - 1 && Math.abs(p[1] - px) <= 2 && Math.abs(p[2] - py) <= 2);
    const drawn = log.drawn.find(d => d[0] >= t0 && d[1] === mv.index);
    const frame = drawn ? log.frames.find(f => f >= drawn[0]) : null;
    // the upload whose canvas patch differs from the last upload before the move
    const before = [...log.uploads].reverse().find(u => u[1] < t0 && u[3]);
    const up = before ? log.uploads.find(u => u[1] >= t0 && u[3] && u[3][mv.index] !== before[3][mv.index]) : null;
    const paint = up ? log.paints.find(p => p[0] >= up[1]) : null;
    const vsync = paint ? log.rafs.find(t => t >= paint[1]) : null;
    const nextMove = schedule[mv.seq + 1];
    const until = nextMove ? nextMove.pageT : Infinity;
    const ctlChanges = log.drawn.filter(d => d[1] === log.spots && d[0] >= t0 && d[0] < until).length;
    rows.push({
      seq: mv.seq, point: mv.point, evt: t0,
      a_evtToPub: pub ? +(pub[0] - t0).toFixed(2) : null,
      bc_pubToDrawn: pub && drawn ? +(drawn[0] - pub[0]).toFixed(2) : null,
      d1_drawnToFrame: drawn && frame != null ? +(frame - drawn[0]).toFixed(2) : null,
      d2_drawnToUpload: drawn && up ? +(up[1] - drawn[0]).toFixed(2) : null,
      d3_uploadToPaint: up && paint ? +(paint[1] - up[1]).toFixed(2) : null,
      d4_paintToVsync: paint && vsync != null ? +(vsync - paint[1]).toFixed(2) : null,
      total_evtToPaint: paint ? +(paint[1] - t0).toFixed(2) : null,
      total_evtToVsync: vsync != null ? +(vsync - t0).toFixed(2) : null,
      controlChanges: ctlChanges,
    });
  }
  const keys = ['a_evtToPub', 'bc_pubToDrawn', 'd1_drawnToFrame', 'd2_drawnToUpload', 'd3_uploadToPaint',
    'd4_paintToVsync', 'total_evtToPaint', 'total_evtToVsync'];
  const out = {};
  for (const k of keys) out[k] = summary(rows.map(r => r[k]).filter(v => v !== null));
  const durs = log.slices.map(s => s[1] - s[0]);
  out.workerSliceMs = summary(durs);
  const up = log.uploads.filter(u => u[2]).map(u => u[1] - u[0]);
  out.uploadCostMs = summary(up);
  const pt = log.paints.map(p => p[1] - p[0]);
  out.paintCostMs = summary(pt);
  const span = (log.rafs[log.rafs.length - 1] - log.rafs[0]) / 1000;
  out.rates = { rafPerSec: +(log.rafs.length / span).toFixed(1), framesPerSec: +(log.frames.length / span).toFixed(1),
    uploadsPerSec: +(log.uploads.filter(u => u[2]).length / span).toFixed(1),
    slicesPerSec: +(log.slices.length / span).toFixed(1), pointerEventsPerSec: +(log.moves.length / span).toFixed(1) };
  out.missing = rows.filter(r => r.total_evtToPaint === null).length;
  out.controlChangesTotal = rows.reduce((a, r) => a + r.controlChanges, 0);
  return { rows, summary: out };
}

async function main() {
  const pw = require('playwright');
  const { PNG } = require('pngjs');
  const startLoad = load();
  const type = BROWSER === 'webkit' ? pw.webkit : pw.chromium;
  const launch = { headless: !HEADFUL };
  if (BROWSER !== 'webkit') {
    launch.executablePath = CHROME;
    launch.args = ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--no-first-run',
      `--window-size=${VIEW.width},${VIEW.height + 120}`];
  }
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: VIEW });
  await context.addInitScript(muteInit);
  await context.addInitScript(() => {
    try { if (localStorage.getItem('wine-assembly.threads') === null) localStorage.setItem('wine-assembly.threads', '1'); } catch (_) {}
  });
  const page = await context.newPage();
  const consoleTail = [];
  page.on('console', m => { consoleTail.push(m.text()); if (consoleTail.length > 200) consoleTail.shift(); });
  page.on('pageerror', e => consoleTail.push('PAGEERROR ' + e.message));
  await page.goto(`${ORIGIN}/index.html?app=${APP}&${QUERY}`, { waitUntil: 'load', timeout: 60000 });
  const meta = await page.evaluate(() => ({ ua: navigator.userAgent, isolated: !!window.crossOriginIsolated }));
  console.log('page', meta);
  const t0 = Date.now();
  let running = false;
  while (Date.now() - t0 < 60000) {
    // eslint-disable-next-line no-undef
    running = await page.evaluate(a => !!((typeof runningApps !== 'undefined' ? runningApps : []).find(x => (x.appId || x.name) === a)?.wine?.renderer), APP);
    if (running) break;
    await wait(500);
  }
  if (!running) throw new Error('app did not start');
  const backend = await page.evaluate(a => {
    // eslint-disable-next-line no-undef
    const w = runningApps.find(x => (x.appId || x.name) === a).wine;
    return { threads: !!w.guestWorker };
  }, APP);
  console.log('backend', backend);
  const canvasBox = async () => page.evaluate(() => {
    const c = document.getElementById('screen');
    const r = c.getBoundingClientRect();
    return { x: r.left, y: r.top, w: r.width, h: r.height, cw: c.width, ch: c.height };
  });
  const toPage = (box, [x, y]) => ({ x: box.x + (x + 0.5) * box.w / box.cw, y: box.y + (y + 0.5) * box.h / box.ch });
  const shot = async file => {
    const box = await canvasBox();
    const buf = await page.screenshot({ clip: { x: box.x, y: box.y, width: box.w, height: box.h } });
    if (file) fs.writeFileSync(file, buf);
    return PNG.sync.read(buf);
  };
  if (READY_REF) {
    const ref = PNG.sync.read(fs.readFileSync(READY_REF));
    const click = READY_CLICK ? READY_CLICK.split(',').map(Number) : null;
    let ok = false, last = 0;
    while (Date.now() - t0 < READY_TIMEOUT) {
      const s = score(await shot(), ref, READY_RECT);
      if (s !== last) console.log('ready score', s.toFixed(3), Math.round((Date.now() - t0) / 1000) + 's');
      last = s;
      if (s >= READY_SCORE) { ok = true; break; }
      if (click) {
        const box = await canvasBox();
        const p = toPage(box, click);
        await page.mouse.move(p.x, p.y);
        await page.mouse.down(); await wait(120); await page.mouse.up();
      }
      await wait(2500);
    }
    if (!ok) { await shot(path.join(OUT, 'not-ready.png')); throw new Error('ready screen not reached'); }
  }
  await wait(SETTLE_MS);
  const box = await canvasBox();
  const armed = await page.evaluate(armProbe, { app: APP, points: POINTS, control: CONTROL, patch: PATCH });
  console.log('probe', armed);
  if (!/^armed/.test(armed)) throw new Error(armed);
  await shot(path.join(OUT, 'before.png'));
  const moveLoad = load();
  const schedule = [];
  // Park on the opposite point first, so move 0 is a real jump.
  { const p = toPage(box, POINTS[1]); await page.mouse.move(p.x, p.y); await wait(GAP_MS); }
  for (let i = 0; i < MOVES; i++) {
    const index = i % POINTS.length;
    const p = toPage(box, POINTS[index]);
    const pageT = await page.evaluate(() => performance.now());
    await page.mouse.move(p.x, p.y);
    schedule.push({ seq: i, index, point: POINTS[index], pageT });
    await wait(GAP_MS + Math.round(Math.random() * 120));
  }
  await page.evaluate(() => window.__mouseLatStop && window.__mouseLatStop());
  await wait(300);
  await shot(path.join(OUT, 'after.png'));
  const log = await page.evaluate(() => {
    const l = window.__mouseLat;
    let hud = null;
    try { hud = window.WinePerf && window.WinePerf.snapshot ? window.WinePerf.snapshot() : null; } catch (_) {}
    return { ...l, stopPoller: undefined, hud };
  });
  log.spots = POINTS.length; // index of the control patch
  const res = analyze(log, schedule);
  const endLoad = load();
  const report = { browser: BROWSER, headful: HEADFUL, ua: meta.ua, isolated: meta.isolated, backend,
    origin: ORIGIN, app: APP, query: QUERY, points: POINTS, control: CONTROL, patch: PATCH, gapMs: GAP_MS,
    load: { start: startLoad, moves: moveLoad, end: endLoad }, primarySlot: log.primarySlot,
    summary: res.summary, hudInput: log.hud && log.hud.input, rows: res.rows };
  fs.writeFileSync(path.join(OUT, 'latency.json'), JSON.stringify(report, null, 2) + '\n');
  fs.writeFileSync(path.join(OUT, 'raw-log.json'), JSON.stringify({ schedule, log }) + '\n');
  fs.writeFileSync(path.join(OUT, 'console-tail.txt'), consoleTail.join('\n') + '\n');
  console.log(JSON.stringify(report.summary, null, 1));
  console.log('load', JSON.stringify(report.load));
  await browser.close();
}

// --reanalyze=DIR re-scores DIR/raw-log.json into DIR/latency.json's summary
// and rows without driving a browser.
const reDir = (process.argv.find(a => a.startsWith('--reanalyze=')) || '').slice(12);
if (reDir) {
  const { schedule, log } = JSON.parse(fs.readFileSync(path.join(reDir, 'raw-log.json'), 'utf8'));
  const res = analyze(log, schedule);
  const file = path.join(reDir, 'latency.json');
  const report = JSON.parse(fs.readFileSync(file, 'utf8'));
  report.summary = res.summary; report.rows = res.rows;
  fs.writeFileSync(file, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report.summary));
} else {
  main().catch(e => { console.error(e); process.exit(1); });
}
