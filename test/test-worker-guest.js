#!/usr/bin/env node

// The guest's main thread running in a Web Worker, with host imports brokered
// back to the main thread (lib/guest-rpc.js, lib/guest-worker.js).
//
// Only reachable from a browser: it needs a Worker, a shared WebAssembly.Memory
// that survives postMessage, and therefore cross-origin isolation — so this
// test's own server sends COOP/COEP, which is also what makes the mode testable
// at all before the service-worker route is deployed anywhere.
//
// What it asserts is PARITY, not just liveness. The same app launched both ways
// must create the same windows: worker mode has already produced two failures
// that looked fine from the outside — a caption-less window because the guest's
// message wait was never resumed, and MFC refusing to load because set_winver
// was written to the idle main-thread instance. Both were invisible without a
// side-by-side count.

'use strict';

const assert = require('assert');
const fs = require('fs');
const { startStaticServer: startSharedStaticServer } = require('./static-server');
const path = require('path');
const puppeteer = require('puppeteer');
const { BASE } = require('../lib/region-map.generated');

const ROOT = path.join(__dirname, '..');
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT = path.join(ROOT, 'test', 'output', 'worker-guest');
const SECONDS = Number(process.env.WORKER_GUEST_SECONDS || 18);

if (!fs.existsSync(CHROME)) {
  console.log('SKIP  Chrome not found for worker-guest test');
  process.exit(0);
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.wasm': 'application/wasm',
  '.wat': 'text/plain; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.png': 'image/png', '.exe': 'application/octet-stream', '.dll': 'application/octet-stream',
  '.fon': 'application/octet-stream', '.ttf': 'font/ttf', '.mid': 'audio/midi',
};

function startIsolatedServer() {
  return startSharedStaticServer({
    root: ROOT,
    mimeTypes: MIME,
    cacheControl: 'no-cache',
    crossOriginIsolated: true,
    allowedRealRoots: ['binaries', 'test/binaries', 'fonts']
      .map(dir => path.join(ROOT, dir)).filter(dir => fs.existsSync(dir)),
  });
}

const wait = ms => new Promise(r => setTimeout(r, ms));

async function clickGuest(page, x, y) {
  const point = await page.evaluate(({ x, y }) => {
    const canvas = document.getElementById('screen');
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + (x / canvas.width) * rect.width,
      y: rect.top + (y / canvas.height) * rect.height,
    };
  }, { x, y });
  await page.mouse.click(point.x, point.y);
}

async function launch(browser, port, app, { threaded }) {
  const page = await browser.newPage();
  await page.setViewport({ width: 1100, height: 820 });
  const problems = [];
  let boardChanged = 0;
  page.on('pageerror', e => problems.push(String(e)));
  page.on('console', m => {
    const t = m.text();
    if (/UNIMPLEMENTED API:|RuntimeError|LinkError|not supported in worker mode|trapped/i.test(t)) {
      problems.push(t);
    }
  });
  // Every page starts without a persisted preference. Exercise the actual UI
  // switch instead of smuggling the mode in through localStorage: real threads
  // are on by default (2026-09-28 release) and the checkbox turns them off.
  await page.evaluateOnNewDocument(() => {
    localStorage.removeItem('wine-assembly.threads');
  });
  await page.goto(`http://127.0.0.1:${port}/index.html?debug`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction('typeof launchApp === "function"', { timeout: 30000 });

  const isolated = await page.evaluate(() => crossOriginIsolated);
  assert(isolated, 'test server must make the page cross-origin isolated');

  const controls = await page.evaluate(async on => {
    const box = document.getElementById('threads-toggle');
    const initial = { checked: box.checked, enabled: window.WINE_THREADS };
    box.checked = on;
    await setThreads(box.checked);
    return {
      initial,
      checked: box.checked,
      enabled: window.WINE_THREADS,
      stored: localStorage.getItem('wine-assembly.threads'),
    };
  }, threaded);

  await page.evaluate(name => {
    const sel = document.getElementById('app-select');
    if (sel && ![...sel.options].some(o => o.value === name)) {
      const o = document.createElement('option');
      o.value = name; o.textContent = name;
      sel.appendChild(o);
    }
    if (sel) sel.value = name;
    launchApp();
  }, app);

  if (app === 'wep16_rodent') {
    await page.waitForFunction(name => {
      const running = (typeof runningApps !== 'undefined')
        ? runningApps.find(item => item && item.name === name) : null;
      const wine = running && running.wine;
      const windows = wine && wine.renderer && wine.renderer.windows
        ? Object.values(wine.renderer.windows) : [];
      return !!(wine && wine.guestWorker && wine.guestWorker.sliceStats.slices > 10
        && windows.filter(win => win && win.visible).length >= 2);
    }, { timeout: 120000 }, app);
    await page.waitForFunction(() => {
      const canvas = document.getElementById('screen');
      const pixels = canvas.getContext('2d')
        .getImageData(0, 0, canvas.width, canvas.height).data;
      let green = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] < 40 && pixels[i + 1] > 90 && pixels[i + 1] < 180
            && pixels[i + 2] < 80 && ++green > 10000) return true;
      }
      return false;
    }, { timeout: 60000, polling: 250 });
    const menu = await page.evaluate(() => {
      const win = Object.values(sharedRenderer.windows)
        .find(item => item && item.visible && /^Rodent's Revenge \[\d+\]$/.test(item.title || ''));
      return {
        gameX: win.x + 32, gameY: win.y + 38,
        newX: win.x + 42, newY: win.y + 59,
      };
    });
    await clickGuest(page, menu.gameX, menu.gameY);
    await wait(120);
    await clickGuest(page, menu.newX, menu.newY);
    await page.waitForFunction(() => {
      const wine = runningApps[0] && runningApps[0].wine;
      const focus = wine && (wine._workerFocusHwnd | 0);
      const focused = focus && sharedRenderer.windows[focus];
      return !!(focused && focused.isChild && focused.w >= 250 && focused.h >= 250);
    }, { timeout: 10000, polling: 50 });
    await wait(300);
    await page.evaluate(() => {
      const win = Object.values(sharedRenderer.windows)
        .find(item => item && item.visible && /^Rodent's Revenge \[\d+\]$/.test(item.title || ''));
      const rect = {
        x: win.x + 20, y: win.y + 100,
        w: Math.max(1, win.w - 40), h: Math.max(1, win.h - 120),
      };
      const ctx = document.getElementById('screen').getContext('2d');
      window.__workerRodentBefore = {
        rect,
        pixels: Array.from(ctx.getImageData(rect.x, rect.y, rect.w, rect.h).data),
      };
    });
    await page.keyboard.down('ArrowRight');
    await wait(1200);
    await page.keyboard.up('ArrowRight');
    await wait(500);
    boardChanged = await page.evaluate(() => {
      const before = window.__workerRodentBefore;
      const r = before.rect;
      const after = document.getElementById('screen').getContext('2d')
        .getImageData(r.x, r.y, r.w, r.h).data;
      let changed = 0;
      for (let i = 0; i < after.length; i += 4) {
        if (after[i] !== before.pixels[i] || after[i + 1] !== before.pixels[i + 1] ||
            after[i + 2] !== before.pixels[i + 2] || after[i + 3] !== before.pixels[i + 3]) {
          changed++;
        }
      }
      return changed;
    });
  } else if (app === 'rodent2000') {
    await page.waitForFunction(() => Object.values(sharedRenderer.windows || {}).some(win =>
      win && win.visible && win.w > 300 && /^Rodent's Revenge 2000/.test(win.title || '')),
    { timeout: 120000, polling: 250 });
    const menu = await page.evaluate(() => {
      const win = Object.values(sharedRenderer.windows).find(item =>
        item && item.visible && item.w > 300 && /^Rodent's Revenge 2000/.test(item.title || ''));
      return {
        gameX: win.x + 42, gameY: win.y + 38,
        newX: win.x + 52, newY: win.y + 58,
      };
    });
    await clickGuest(page, menu.gameX, menu.gameY);
    await wait(120);
    await clickGuest(page, menu.newX, menu.newY);
    await page.waitForFunction(() => Object.values(sharedRenderer.windows || {}).some(win =>
      win && win.visible && /Rodent's Revenge 2000 - Level 1/.test(win.title || '')),
    { timeout: 30000, polling: 100 });
    await wait(500);
    await page.evaluate(() => {
      const win = Object.values(sharedRenderer.windows).find(item =>
        item && item.visible && item.w > 300 && /Rodent's Revenge 2000 - Level 1/.test(item.title || ''));
      const rect = {
        x: win.x + 10, y: win.y + 70,
        w: Math.max(1, win.w - 20), h: Math.max(1, win.h - 80),
      };
      const ctx = document.getElementById('screen').getContext('2d');
      window.__workerRodentBefore = {
        rect,
        pixels: Array.from(ctx.getImageData(rect.x, rect.y, rect.w, rect.h).data),
      };
    });
    await page.keyboard.down('ArrowRight');
    await wait(1200);
    await page.keyboard.up('ArrowRight');
    await wait(500);
    boardChanged = await page.evaluate(() => {
      const before = window.__workerRodentBefore;
      const r = before.rect;
      const after = document.getElementById('screen').getContext('2d')
        .getImageData(r.x, r.y, r.w, r.h).data;
      let changed = 0;
      for (let i = 0; i < after.length; i += 4) {
        if (after[i] !== before.pixels[i] || after[i + 1] !== before.pixels[i + 1] ||
            after[i + 2] !== before.pixels[i + 2] || after[i + 3] !== before.pixels[i + 3]) {
          changed++;
        }
      }
      return changed;
    });
  } else {
    await wait(SECONDS * 1000);
  }

  const state = await page.evaluate(() => {
    const running = (typeof runningApps !== 'undefined' && runningApps[0]) || null;
    const wine = running ? running.wine : null;
    const gw = wine && wine.guestWorker;
    const canvas = document.getElementById('screen');
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let boardGreen = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] < 40 && pixels[i + 1] > 90 && pixels[i + 1] < 180
          && pixels[i + 2] < 80) boardGreen++;
    }
    return {
      threaded: !!gw,
      broker: gw && gw.broker ? gw.broker.stats() : null,
      slices: gw ? gw.sliceStats.slices : 0,
      // The time split tools/web-hold.js reads: Worker-reported guest ms, the
      // page's post->reply round trip, page-side gap, Atomics.wait on answers.
      split: gw ? { guestMs: gw.sliceStats.guestMs, roundTripMs: gw.sliceStats.roundTripMs,
        gapMs: gw.sliceStats.gapMs, rpcWaitMs: gw.sliceStats.rpcWaitMs } : null,
      windows: wine && wine.renderer && wine.renderer.windows
        ? Object.keys(wine.renderer.windows).length : 0,
      titles: wine && wine.renderer && wine.renderer.windows
        ? Object.values(wine.renderer.windows).map(w => w && w.title).filter(Boolean).sort() : [],
      boardGreen,
      focusHwnd: wine ? (wine._workerFocusHwnd | 0) : 0,
    };
  });
  state.boardChanged = boardChanged;

  fs.mkdirSync(OUT, { recursive: true });
  await page.screenshot({ path: path.join(OUT, `${app}-${threaded ? 'worker' : 'single'}.png`) });
  await page.close();
  return { state, problems, controls };
}

// Phase 2: the guest's OWN threads, each in its own Worker, all running at once.
//
// Winamp is the probe because it is the corpus app that genuinely threads: press
// Play and it creates a decode thread, an output thread and a visualizer helper.
// Nothing else here reaches CreateThread at all — notepad and calc never call it,
// so the parity checks above cannot see this code path.
//
// What this catches, and did: worker mode handled a parked WaitForSingleObject by
// clearing the yield. $run has already popped the return address by then, so that
// left the stdcall arguments on the guest stack — 12 bytes leaked per wait, and
// Winamp died at EIP=0xffffffff about six seconds into playback. It was invisible
// until guest threads ran, because until then nothing ever satisfied a wait.
async function guestThreadsProbe(browser, port) {
  const problems = [];
  const page = await browser.newPage();
  await page.setViewport({ width: 1100, height: 820 });
  page.on('pageerror', e => problems.push(String(e)));
  page.on('console', m => {
    const t = m.text();
    if (/RuntimeError|LinkError|trapped|worker spawn .* failed/i.test(t)) problems.push(t);
  });
  await page.evaluateOnNewDocument(() => localStorage.setItem('wine-assembly.threads', '1'));
  await page.goto(`http://127.0.0.1:${port}/index.html?debug`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction('typeof launchApp === "function"', { timeout: 30000 });
  await page.evaluate(() => { document.getElementById('app-select').value = 'winamp'; launchApp(); });
  await wait(10000);

  // The checked-in Winamp INI suppresses the first-run survey. Locate the real
  // player window and translate its window-local Play button (40,100) into
  // desktop coordinates. The old hard-coded desktop point (66,129) coupled the
  // probe to one placement and could silently hit the skin instead of Play.
  const clicked = await page.evaluate(() => {
    const wine = (typeof runningApps !== 'undefined' && runningApps[0])
      ? runningApps[0].wine : null;
    const windows = wine && wine.renderer && wine.renderer.windows
      ? Object.values(wine.renderer.windows) : [];
    const main = windows.find(w => w && w.visible && (w.w | 0) === 275
      && /Winamp/.test(w.title || ''));
    if (!main || !wine.renderer) return false;
    const x = main.x + 40;
    const y = main.y + 100;
    wine.renderer.handleMouseDown(x, y, 0);
    wine.renderer.handleMouseUp(x, y, 0);
    return true;
  });
  if (!clicked) throw new Error('Winamp player window did not become visible');

  // Sampled while playback is live: by the end of the clip every thread has
  // exited and a snapshot taken then cannot tell "ran and finished" from "never
  // started".
  // Keep the original 12 samples. A main slice can spend seconds servicing
  // RPCs before child scheduling resumes; allow bounded readiness recovery
  // without clicking Play again or relaxing any assertion.
  const sampleStarted = Date.now();
  const sampleDeadline = sampleStarted + 60000;
  let readyAtMs = null;
  let firstProgress = null;
  let lastProgress = null;
  const isReady = p => p.backend === 'worker' && p.spawned >= 2
    && p.workers >= 2 && (p.slices || 0) > 10;
  let peak = { workers: 0, spawned: 0, active: 0, backend: null };
  for (let i = 0; Date.now() < sampleDeadline
      && (i < 12 || !isReady(peak)); i++) {
    await wait(Math.max(0, Math.min(1000, sampleDeadline - Date.now())));
    if (Date.now() >= sampleDeadline) break;
    const s = await page.evaluate(() => {
      const wine = (typeof runningApps !== 'undefined' && runningApps[0]) ? runningApps[0].wine : null;
      const tm = wine && wine.threadManager;
      const gw = wine && wine.guestWorker;
      return {
        backend: tm ? tm.backend : null,
        spawned: tm ? tm._spawnedCount : 0,
        workers: gw && gw.threadLinks ? gw.threadLinks.size : 0,
        active: tm ? [...tm.threads.values()].filter(t => t.state === 'active').length : 0,
        slices: tm ? [...tm.threads.values()].reduce(
          (n, t) => n + (t.link && t.link.sliceStats ? t.link.sliceStats.slices : 0), 0) : 0,
        alive: typeof runningApps !== 'undefined' ? runningApps.length : 0,
        progress: {
          mainPending: gw && gw.link ? gw.link._pending.size : 0,
          mainSlices: gw && gw.link ? gw.link.sliceStats.slices : 0,
          rpcServed: gw && gw.link && gw.link.broker
            ? gw.link.broker.stats().served : 0,
        },
      };
    });
    if (s.spawned > peak.spawned) peak = Object.assign({}, s);
    if (s.slices > (peak.slices || 0)) peak.slices = s.slices;
    peak.alive = s.alive;
    peak.backend = s.backend || peak.backend;
    lastProgress = { elapsedMs: Date.now() - sampleStarted, ...s.progress };
    if (!firstProgress) firstProgress = lastProgress;
    if (readyAtMs === null && isReady(peak)) readyAtMs = lastProgress.elapsedMs;
  }
  console.log('Winamp worker readiness:', JSON.stringify({
    readyAtMs, elapsedMs: Date.now() - sampleStarted,
    ...(readyAtMs === null ? { firstProgress, lastProgress } : {}),
  }));
  fs.mkdirSync(OUT, { recursive: true });
  await page.screenshot({ path: path.join(OUT, 'winamp-guest-threads.png') });
  await page.close();
  return { peak, problems };
}

// A room member must not retain the main worker's default host address.
async function vlanAddressProbe(browser, port) {
  const page = await browser.newPage();
  try {
    await page.goto(`http://127.0.0.1:${port}/index.html?threads`, { waitUntil: 'load' });
    await page.waitForFunction('typeof launchApp === "function"');
    await page.evaluate(() => {
      // Model a room selected before launch, without needing a signaling peer.
      const init = WineAssembly.prototype.init;
      WineAssembly.prototype.init = function(...args) {
        this.joinVlan(null, '10.0.0.2');
        this.vlanNagleMs = 17;
        return init.apply(this, args);
      };
      document.getElementById('app-select').value = 'notepad';
      launchApp();
    });
    await page.waitForFunction(() => runningApps[0]?.wine?.guestWorker && runningApps[0].wine.running,
      { timeout: 60000 });
    const result = await page.evaluate(async () => {
      const w = runningApps[0].wine;
      const startup = await w.guestWorker.readExports(['get_vlan_local_ip', 'get_vlan_nagle_ms']);
      // Model the socket-time room picker after the guest worker exists.
      w.joinVlan(null, '10.0.0.3');
      const joined = await w.guestWorker.callExport('get_vlan_local_ip');
      return { startup, joined, mirror: w.instance.exports.get_vlan_local_ip() };
    });
    assert.strictEqual(result.startup.get_vlan_local_ip, 0x0a000002);
    assert.strictEqual(result.startup.get_vlan_nagle_ms, 17);
    assert.strictEqual(result.joined, 0x0a000003);
    assert.strictEqual(result.mirror, result.joined);
    console.log('PASS worker LAN address at startup and late join, plus LAN pacing', JSON.stringify(result));
  } finally { await page.close(); }
}

// Exercise the worker COM loader on a real parked activation. JigSawedME (a
// VB6 game) calls CoGetClassObject for a CLSID that lib/apps.js registers in
// HKCR against LDMinMax6.ocx, which is mounted but not preloaded, so the guest
// parks on yield reason 3 and host.js's _handleComDllLoadThreaded services it
// through GuestThreadHost.comLoadDll -- the message the worker answers by
// loading the name the guest is parked on (get_com_dll_name), keyed to the
// bytes the host sends. The spy only observes that call; with `miss` set it
// passes null bytes, exactly what the host sends when the fetch fails.
async function comLoadDllProbe(browser, port, { miss }) {
  const page = await browser.newPage();
  const problems = [];
  page.on('pageerror', e => problems.push(String(e)));
  await page.evaluateOnNewDocument(() => localStorage.setItem('wine-assembly.threads', '1'));
  await page.goto(`http://127.0.0.1:${port}/index.html?debug`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction('typeof launchApp === "function" && typeof GuestThreadHost === "function"',
    { timeout: 30000 });
  await page.evaluate(({ miss, guestBase }) => {
    const original = GuestThreadHost.prototype.comLoadDll;
    window.__comCalls = [];
    GuestThreadHost.prototype.comLoadDll = async function(bytes, fileName, exeBytes, link) {
      const wine = runningApps[0].wine;
      const names = ['get_dll_count', 'get_yield_reason', 'get_esp', 'get_eip', 'get_eax',
        'get_com_dll_name', 'get_image_base'];
      const before = await this.readExports(names);
      // The parked frame (ret, rclsid, pUnkOuter, dwClsContext, riid, ppv),
      // read straight out of the shared guest memory; the stack lives in the
      // direct window, so g2w is the plain image-base offset.
      const dv = new DataView(wine.memory.buffer);
      const g2w = ga => ga - before.get_image_base + guestBase;
      const esp = before.get_esp >>> 0;
      const ret = dv.getUint32(g2w(esp), true), ppv = dv.getUint32(g2w(esp + 20), true);
      let parkedName = '';
      const u8 = new Uint8Array(wine.memory.buffer);
      for (let i = before.get_com_dll_name >>> 0; i && u8[i] && parkedName.length < 260; i++)
        parkedName += String.fromCharCode(u8[i]);
      const result = await original.call(this, miss ? null : bytes, fileName, exeBytes, link);
      const after = await this.readExports(names);
      window.__comCalls.push({ fileName, hadBytes: !!bytes, parkedName, before, after, ret, ppv,
        ppvAfter: ppv ? dv.getUint32(g2w(ppv), true) : null,
        loadAddr: result && result.loadAddr || 0, error: result && result.error || null });
      return result;
    };
  }, { miss, guestBase: BASE.GUEST_BASE });
  await page.evaluate(() => {
    // Registered in lib/apps.js but not listed in the picker, as launch() handles.
    const sel = document.getElementById('app-select');
    if (![...sel.options].some(o => o.value === 'jigssawme')) {
      const o = document.createElement('option');
      o.value = o.textContent = 'jigssawme';
      sel.appendChild(o);
    }
    sel.value = 'jigssawme';
    launchApp();
  });
  await page.waitForFunction(() => window.__comCalls.length > 0, { timeout: 90000 });
  // Let the guest run past the retried activation before reading it again.
  await wait(3000);
  const result = await page.evaluate(async () => {
    const wine = runningApps[0].wine;
    const gw = wine.guestWorker;
    const now = await gw.readExports(['get_yield_reason', 'get_dll_count']);
    return { calls: window.__comCalls, now, threaded: !!gw,
      windows: Object.values(wine.renderer.windows || {}).filter(w => w && w.visible).map(w => w.title || '') };
  });
  result.problems = problems;
  await page.close();
  return result;
}

(async () => {
  const server = await startIsolatedServer();
  const port = server.address().port;
  const browser = await puppeteer.launch({
    headless: true, executablePath: CHROME,
    args: ['--no-sandbox', '--no-first-run', '--no-default-browser-check'],
  });
  let failures = 0;
  const check = (ok, label, detail) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  ${detail}` : ''}`);
    if (!ok) failures++;
  };

  try {
    await vlanAddressProbe(browser, port);
    if (process.env.WORKER_VLAN_ONLY === '1') return;
    for (const app of ['notepad', 'calc']) {
      const worker = await launch(browser, port, app, { threaded: true });
      const single = await launch(browser, port, app, { threaded: false });

      check(worker.controls.initial.checked && worker.controls.initial.enabled,
        `${app}: threads are on by default`);
      check(worker.controls.checked && worker.controls.enabled && worker.controls.stored === '1',
        `${app}: checking Threads enables and persists worker mode`);
      check(!single.controls.checked && !single.controls.enabled && single.controls.stored === '0',
        `${app}: leaving Threads unchecked selects cooperative mode`);
      check(worker.state.threaded, `${app}: guest runs in a worker`);
      check(!single.state.threaded, `${app}: control run is single-threaded`);
      check(worker.state.slices > 10, `${app}: worker executed slices`,
        `slices=${worker.state.slices}`);
      {
        const sp = worker.state.split || {};
        check(sp.roundTripMs >= sp.guestMs && sp.guestMs > 0 && sp.gapMs >= 0
          && Number.isFinite(sp.rpcWaitMs) && sp.rpcWaitMs >= 0,
        `${app}: slice time split is consistent (round trip covers guest time)`, JSON.stringify(sp));
      }
      check(!!worker.state.broker && worker.state.broker.missing.length === 0,
        `${app}: every host import the guest called was found`,
        worker.state.broker ? `served=${worker.state.broker.served} missing=${JSON.stringify(worker.state.broker.missing)}` : '');
      check(worker.state.windows > 0, `${app}: windows exist in worker mode`,
        `windows=${worker.state.windows}`);
      // Parity is the real assertion. A worker-mode run that boots but delivers
      // no messages still creates SOME windows, so only the comparison catches it.
      check(worker.state.windows === single.state.windows,
        `${app}: same window count as single-threaded`,
        `worker=${worker.state.windows} single=${single.state.windows}`);
      check(JSON.stringify(worker.state.titles) === JSON.stringify(single.state.titles),
        `${app}: same window titles as single-threaded`,
        `worker=${JSON.stringify(worker.state.titles)} single=${JSON.stringify(single.state.titles)}`);
      check(worker.problems.length === 0, `${app}: no errors in worker mode`,
        worker.problems.slice(0, 2).join(' | '));
    }

    // Win16 is not a cooperative exception to the switch. Its NE image, DLL
    // selector arena and far-import fixups must all be initialized inside slot
    // 0's Worker instance; loading those DLLs into the idle main-thread token
    // used to trap RODENT at its first VBRUN100 far jump (EIP 0x100010).
    const win16 = await launch(browser, port, 'wep16_rodent', { threaded: true });
    check(win16.state.threaded, 'Win16 main task stays in the guest Worker');
    check(win16.state.slices > 10, 'Win16 Worker executes past NE startup',
      `slices=${win16.state.slices}`);
    check(win16.state.windows >= 8, 'Win16 Worker creates the Rodent board windows',
      `windows=${win16.state.windows}`);
    check(win16.state.titles.some(title => /^Rodent's Revenge(?: \[\d+\])?$/.test(title)),
      'Win16 Worker retains the Rodent window title',
      `titles=${JSON.stringify(win16.state.titles)}`);
    check(win16.state.boardGreen > 10000, 'Win16 Worker renders the live Rodent board',
      `green=${win16.state.boardGreen}`);
    check(win16.state.boardChanged > 40, 'Win16 Worker routes held arrows to the focused Rodent playfield',
      `changed=${win16.state.boardChanged} focus=0x${(win16.state.focusHwnd >>> 0).toString(16)}`);
    check(win16.problems.length === 0, 'Win16 Worker has no trap or missing import',
      win16.problems.slice(0, 2).join(' | '));

    const remake = await launch(browser, port, 'rodent2000', { threaded: true });
    check(remake.state.threaded, 'Rodent2000 main task stays in the guest Worker');
    check(remake.state.titles.some(title => title === "Rodent's Revenge 2000 - Level 1"),
      'Rodent2000 Worker starts a new game from its real menu',
      `titles=${JSON.stringify(remake.state.titles)}`);
    check(remake.state.boardGreen > 10000, 'Rodent2000 Worker retains the rendered block field',
      `green=${remake.state.boardGreen}`);
    check(remake.state.boardChanged > 40, 'Rodent2000 Worker routes held arrows to the active game form',
      `changed=${remake.state.boardChanged}`);
    check(remake.problems.length === 0, 'Rodent2000 Worker has no trap or missing import',
      remake.problems.slice(0, 2).join(' | '));

    // Phase 2. Skipped rather than failed without the binary, like the CLI audio
    // test: winamp.exe and demo.mp3 are not in every checkout.
    if (fs.existsSync(path.join(ROOT, 'binaries', 'winamp.exe'))
        || fs.existsSync(path.join(ROOT, 'test', 'binaries', 'winamp.exe'))) {
      const t = await guestThreadsProbe(browser, port);
      check(t.peak.backend === 'worker', 'guest threads use the worker scheduler',
        `backend=${t.peak.backend}`);
      check(t.peak.spawned >= 2, 'playback spawned real guest threads',
        `spawned=${t.peak.spawned} workers=${t.peak.workers}`);
      check(t.peak.workers >= 2, 'each one got its own Worker', `workers=${t.peak.workers}`);
      check((t.peak.slices || 0) > 10, 'and they executed slices', `slices=${t.peak.slices || 0}`);
      check(t.peak.alive === 1, 'the app is still running after playback ends',
        `runningApps=${t.peak.alive}`);
      check(t.problems.length === 0, 'no traps or failed spawns with guest threads live',
        t.problems.slice(0, 2).join(' | '));
    } else {
      console.log('SKIP  winamp.exe not found — guest-thread probe needs a threading app');
    }

    // The COM server load (yield reason 3), on a real parked activation.
    if (fs.existsSync(path.join(ROOT, 'binaries', 'wep32-community', 'Jigssawme', 'JigSawedME.exe'))) {
      const hex = v => `0x${(v >>> 0).toString(16)}`;
      const hit = await comLoadDllProbe(browser, port, { miss: false });
      const h = hit.calls[0] || { before: {}, after: {} };
      check(hit.calls.length === 1, 'JigSawedME asks the host for its COM server exactly once',
        `calls=${hit.calls.length} ${hit.calls.map(c => c.fileName).join(',')}`);
      check(h.before.get_yield_reason === 3 && /ldminmax6\.ocx$/i.test(h.parkedName),
        'the guest is parked on yield 3 naming the registered server',
        `yield=${h.before.get_yield_reason} name=${h.parkedName}`);
      check(h.hadBytes && /^ldminmax6\.ocx$/i.test(h.fileName), 'the host sends the server bytes under that name',
        `fileName=${h.fileName} bytes=${h.hadBytes}`);
      check(h.after.get_dll_count === h.before.get_dll_count + 1,
        'comLoadDll loads the server into the worker instance',
        `dll_count ${h.before.get_dll_count} -> ${h.after.get_dll_count}`);
      check(h.loadAddr > 0, 'comLoadDll reports the load address', hex(h.loadAddr));
      check(!h.error, 'comLoadDll reported no error', h.error || '');
      check(h.after.get_yield_reason !== 3 && hit.now.get_yield_reason !== 3,
        'the guest leaves the COM yield and the retried activation does not re-park',
        `yield=${h.after.get_yield_reason} later=${hit.now.get_yield_reason}`);
      check(hit.windows.some(t => /JigSawedME/.test(t)), 'JigSawedME keeps running with its window',
        hit.windows.join(' | '));
      check(hit.problems.length === 0, 'no page errors on the COM load', hit.problems.slice(0, 2).join(' | '));

      // Miss: the host sends no bytes, as it does when the fetch fails. The
      // activation must fail like the synchronous path: REGDB_E_CLASSNOTREG,
      // *ppv cleared, ret + 5 stdcall args dropped, resumed at the caller.
      const miss = await comLoadDllProbe(browser, port, { miss: true });
      const m = miss.calls[0] || { before: {}, after: {} };
      check(m.before.get_yield_reason === 3 && m.loadAddr === 0,
        'a COM server that cannot be fetched loads nothing', `yield=${m.before.get_yield_reason} load=${hex(m.loadAddr || 0)}`);
      check(m.after.get_dll_count === m.before.get_dll_count, 'and maps no module',
        `dll_count ${m.before.get_dll_count} -> ${m.after.get_dll_count}`);
      check(m.after.get_yield_reason !== 3, 'and unparks the guest', `yield=${m.after.get_yield_reason}`);
      check(m.after.get_eax === 0x80040154, 'CoGetClassObject returns REGDB_E_CLASSNOTREG', hex(m.after.get_eax || 0));
      check(m.after.get_esp === m.before.get_esp + 24, 'and drops the return address plus five args',
        `esp ${hex(m.before.get_esp || 0)} -> ${hex(m.after.get_esp || 0)}`);
      check(m.after.get_eip === m.ret, 'and resumes the caller', `eip=${hex(m.after.get_eip || 0)} ret=${hex(m.ret || 0)}`);
      check(m.ppv && m.ppvAfter === 0, '*ppv is cleared', `ppv=${hex(m.ppv || 0)} -> ${hex(m.ppvAfter || 0)}`);
    } else {
      console.log('SKIP  JigSawedME.exe not found — COM load probe needs its registered in-proc server');
    }
  } finally {
    await browser.close();
    server.close();
  }

  console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
  process.exit(failures ? 1 : 0);
})().catch(err => { console.error('test-worker-guest failed:', err); process.exit(1); });
