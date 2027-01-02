#!/usr/bin/env node
'use strict';

// Authored UI ONLY: actual index.html/bootstrap and trusted Chromium gestures.
// The shell's guest-launch boundary is replaced with a call-count/selection
// fixture. No PE, emulator, guest memory, audio or game acceptance is exercised.
// Caller owns resource admission and finite native supervision.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const Module = require('node:module');
const puppeteer = require('puppeteer');
const { startStaticServer, closeServer } = require('./static-server');
const { launchBrowserApp } = require('../tools/browser-launch-ui.cjs');
const { launchProbeApp } = require('../tools/web-input-probe.js');
const ROOT = path.resolve(__dirname, '..');
const sourcePath = require.resolve('../tools/browser-launch-ui.cjs');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function mutant(from, to) {
  const source = fs.readFileSync(sourcePath, 'utf8');
  assert.equal(source.split(from).length, 2, 'mutant must replace one exact helper site');
  const mod = new Module(sourcePath, module);
  mod.filename = sourcePath;
  mod.paths = module.paths;
  mod._compile(source.replace(from, to), sourcePath);
  return mod.exports.launchBrowserApp;
}

async function defaults(page) {
  const value = await page.evaluate(() => ({
    url: location.href, width: innerWidth, height: innerHeight, dpr: devicePixelRatio,
    clock: Date.now.toString(), threads: window.WINE_THREADS,
    renderWorker: window.WINE_D3D_RENDER_WORKER, serial: window.WINE_THREADS_SERIAL,
    audioMixerKeys: Object.keys(window.wineShell.sharedAudioMixer),
    controls: Object.fromEntries(['slice-size-select', 'presentation-scale-select', 'crt-preset-select',
      'd3d-renderer-select', 'sw-quality-select', 'threads-toggle', 'skip-intro-toggle', 'lazy-sync-toggle']
      .map(id => { const el = document.getElementById(id); return [id, el.type === 'checkbox' ? el.checked : el.value]; })),
    storage: Object.fromEntries(Object.keys(localStorage)
      .filter(k => k !== 'wine-assembly:recent-debug-apps').map(k => [k, localStorage.getItem(k)])),
    registry: JSON.stringify(window.wineApps.APPS),
  }));
  value.registry = sha(value.registry);
  return value;
}

async function main() {
  const out = process.env.BROWSER_LAUNCH_UI_OUT;
  if (out) fs.mkdirSync(out, { recursive: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-launch-ui-'));
  const rows = [], pages = [], served = new Map(), pendingResponses = new Set();
  const closure = { emulatorCreated: false, stopAck: null, memoryRelease: null,
    stopMemoryReason: 'N/A: authored UI boundary; no emulator created',
    chromeExit: null, stdoutEOF: false, stderrEOF: false, serverClosed: false, profileRemoved: false };
  let browser, child, server, failure;
  try {
    server = await startStaticServer({ root: ROOT, crossOriginIsolated: true,
      // Do not fetch a game binary even for production icon extraction.
      handleRequest(req, res) {
        const p = new URL(req.url, 'http://localhost').pathname;
        if (p.includes('/binaries/') || /\.(wasm|exe|dll|iso|zip|wav|mp3|ogg|mid|mp4)$/i.test(p)) {
          res.writeHead(403); res.end('UI-only boundary: guest/media not served'); return true;
        }
        return false;
      } });
    browser = await puppeteer.launch({ executablePath: process.env.CHROME || await puppeteer.executablePath(),
      headless: true, defaultViewport: null, userDataDir: profile,
      args: ['--no-sandbox', '--window-size=1280,900'], timeout: 20000, protocolTimeout: 15000 });
    child = browser.process();
    const exited = new Promise(resolve => child.once('close', (code, signal) => {
      closure.chromeExit = { code, signal }; resolve();
    }));
    child.stdout?.on('end', () => { closure.stdoutEOF = true; });
    child.stderr?.on('end', () => { closure.stderrEOF = true; });
    child.stdout?.resume();
    child.stderr?.resume();
    closure.pid = child.pid;
    closure.pidStart = fs.readFileSync(`/proc/${child.pid}/stat`, 'utf8').split(') ')[1].split(' ')[19];

    async function fixture(mode = 'desktop') {
      const context = await browser.createBrowserContext();
      const page = await context.newPage();
      pages.push({ page, context });
      assert.equal(page.viewport(), null, 'trusted UI tests keep defaultViewport:null');
      page.on('response', response => {
        const pathname = new URL(response.url()).pathname;
        if (response.status() === 200 && /\.(html|js)$/.test(pathname)) {
          const task = response.buffer().then(bytes => {
            const hash = sha(bytes), old = served.get(pathname);
            assert(!old || old.sha256 === hash, `served source changed during UI scope: ${pathname}`);
            served.set(pathname, { path: pathname, sha256: hash, bytes: bytes.length });
          });
          pendingResponses.add(task);
          task.catch(() => {});
        }
      });
      const query = mode === 'debug' ? '?debug' : mode === 'single' ? '?single-app=1' : '';
      await page.goto(`http://127.0.0.1:${server.address().port}/index.html${query}`, { waitUntil: 'load', timeout: 20000 });
      await page.waitForFunction(() => window.wineShell && window.wineApps &&
        (new URLSearchParams(location.search).has('debug')
          ? document.querySelector('#app-picker.enhanced') : document.querySelector('.desktop-icon')),
      { timeout: 15000 });
      // Acknowledge the real first-visit Welcome window by its visible button.
      if (await page.$eval('#readme-window', el => !el.hidden)) await page.click('.readme-ok');
      await page.evaluate(() => {
        window.__ui = { calls: [], inputs: [], pending: false, publish: true, delay: 40 };
        for (const kind of ['pointerdown', 'click', 'touchstart']) document.addEventListener(kind, e => {
          const target = e.target.closest('.desktop-icon, button, input, #start-menu [data-app]');
          __ui.inputs.push({ kind, trusted: e.isTrusted, app: target?.dataset.app || '',
            id: target?.id || '', detail: e.detail || 0 });
        }, true);
        // Stub only the guest-launch boundary and its in-flight status. All
        // production DOM, picker, icon handlers and page launchApp() wrapper
        // remain in use. No real host is constructed.
        Object.defineProperty(wineShell, 'launchInFlight', { configurable: true, get: () => __ui.pending });
        wineShell.launchApp = async () => {
          const id = document.getElementById('app-select').value;
          __ui.calls.push(id); __ui.pending = true;
          const wine = { running: false, _stopped: false };
          wine.graph = wine; // receipt must never serialize this fixture graph
          if (__ui.publish) {
            wineShell.runningApps.push({ name: id, wine });
          }
          await new Promise(resolve => setTimeout(resolve, __ui.delay));
          wine.running = true;
          await new Promise(resolve => setTimeout(resolve, __ui.delay));
          __ui.pending = false;
        };
      });
      return page;
    }
    async function state(page) {
      return page.evaluate(() => ({ calls: [...__ui.calls], inputs: [...__ui.inputs], pending: __ui.pending }));
    }
    async function close(page) {
      // Remove authored bookkeeping, not a guest Stop/memory receipt.
      await page.evaluate(() => { wineShell.runningApps.length = 0; });
      const entry = pages.find(e => e.page === page);
      await entry.context.close();
      pages.splice(pages.indexOf(entry), 1);
    }
    async function success(mode, launch = launchBrowserApp, app = 'notepad', timeout = 3000) {
      const page = await fixture(mode);
      try {
        const before = await defaults(page);
        const receipt = await launch(page, app, { timeout });
        const s = await state(page);
        assert.deepEqual(s.calls, [app], 'one launch of exactly the requested app');
        assert.equal(s.pending, false, 'receipt waits for authored lifecycle publication');
        assert.deepEqual(await defaults(page), before, 'viewport, registration, clock, audio/render/defaults preserved');
        assert.deepEqual(Object.keys(receipt).sort(), ['app', 'control', 'gesture', 'lifecycle', 'mode']);
        assert(Object.values(receipt).every(v => typeof v === 'string'), 'receipt contains scalars only');
        assert.equal(receipt.app, app); assert.equal(receipt.lifecycle, 'running');
        const launches = s.inputs.filter(e => e.kind === 'click' && e.app === app);
        // A program without a desktop icon takes one click in Start > Programs.
        const icon = await page.evaluate(id => window.wineApps.DESKTOP_ICONS.has(id), app);
        if (mode === 'desktop') {
          assert.equal(receipt.mode, 'desktop');
          assert.equal(receipt.gesture, icon ? 'two-clicks' : 'start-click');
          assert.equal(launches.length, icon ? 2 : 1); assert(launches.every(e => e.trusted));
          assert.equal(await page.$eval('#toolbar', el => getComputedStyle(el).display), 'none');
        } else if (mode === 'single') {
          assert.equal(receipt.mode, 'single-app'); assert.equal(receipt.gesture, icon ? 'tap' : 'start-tap');
          assert.equal(launches.length, 1); assert(launches[0].trusted);
          assert(s.inputs.some(e => e.kind === 'touchstart' && e.trusted));
        } else {
          assert.equal(receipt.mode, 'debug-toolbar');
          assert(await page.$eval('#app-select', el => {
            const r = el.getBoundingClientRect(); return r.width <= 1 && r.height <= 1;
          }), 'debug mode uses its visible custom picker, not clipped legacy select');
          assert(s.inputs.some(e => e.kind === 'click' && e.id === 'app-picker-button' && e.trusted));
          assert(s.inputs.some(e => e.kind === 'click' && e.app === app && e.trusted));
        }
        rows.push({ test: mode, app, receipt, calls: s.calls, trustedInputs: s.inputs.length });
      } finally { await close(page); }
    }
    async function refusal(name, mode, app, prepare, pattern) {
      const page = await fixture(mode);
      try {
        if (prepare) await page.evaluate(prepare);
        await assert.rejects(launchBrowserApp(page, app, { timeout: 1000 }), pattern);
        const s = await state(page);
        assert.deepEqual(s.calls, []); assert.deepEqual(s.inputs, [], 'refuse before any input');
        rows.push({ test: name, calls: 0, inputs: 0 });
      } finally { await close(page); }
    }

    // Concrete old helper reversion: hidden legacy selector fails in Chromium,
    // before launch; this is the original failure, not a hypothetical mock.
    let page = await fixture();
    await page.select('#app-select', 'notepad');
    await assert.rejects(page.click('button[onclick="launchApp()"]'), /not clickable|not an Element/i);
    assert.deepEqual((await state(page)).calls, []);
    rows.push({ test: 'exact-old-selector-reversion', rejectedBeforeLaunch: true });
    await close(page);

    // Independently show why detail/clickCount=2 is insufficient for this UI.
    page = await fixture();
    await page.click('.desktop-icon[data-app="notepad"]', { clickCount: 2 });
    assert.deepEqual((await state(page)).calls, []);
    rows.push({ test: 'clickCount2-is-one-callback', rejectedByProductionContract: true });
    await close(page);

    await success('desktop');
    await success('debug', launchBrowserApp, 'calc'); // non-default selection
    await success('single');
    // Programs without a desktop icon launch from Start > Programs.
    await success('desktop', launchBrowserApp, 'calc');
    await success('single', launchBrowserApp, 'calc');
    for (const mode of ['desktop', 'debug', 'single']) {
      await success(mode, (page, app, options) => launchProbeApp(page, app, options.timeout));
      rows.at(-1).test = `maintained-probe-${mode}`;
    }
    await refusal('missing-app', 'desktop', 'authored_missing_5388', null, /not registered/);
    await refusal('registered-but-not-on-desktop', 'desktop', 'notepad', () => {
      document.querySelector('.desktop-icon[data-app="notepad"]').remove();
    }, /no desktop choice/);
    await refusal('unavailable-app', 'desktop', 'notepad', () => {
      document.querySelector('#app-select option[value="notepad"]').disabled = true;
    }, /no available choice/);
    await refusal('disabled-select-debug', 'debug', 'calc', () => {
      document.getElementById('app-select').disabled = true;
    }, /no available choice/);
    await refusal('already-launched', 'desktop', 'notepad', () => {
      wineShell.runningApps.push({ name: 'notepad', wine: { running: true } });
    }, /already launched/);
    await refusal('offscreen-choice', 'single', 'notepad', () => {
      document.querySelector('.desktop-icon[data-app="notepad"]').style.transform = 'translateY(5000px)';
    }, /outside viewport/);
    await refusal('hidden-icon-no-toolbar-fallback', 'desktop', 'notepad', () => {
      document.querySelector('.desktop-icon[data-app="notepad"]').style.visibility = 'hidden';
    }, /unavailable\/hidden/);
    const overlay = () => {
      const el = document.createElement('div'); el.id = 'authored-overlay';
      el.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:white';
      document.body.append(el);
    };
    await refusal('covered-desktop', 'desktop', 'notepad', overlay, /covered\/nonclickable/);
    await refusal('covered-debug-before-selection', 'debug', 'calc', overlay, /covered\/nonclickable/);
    await refusal('pointer-events-none', 'single', 'notepad', () => {
      document.querySelector('.desktop-icon[data-app="notepad"]').style.pointerEvents = 'none';
    }, /covered\/nonclickable/);
    await refusal('disabled-launch-before-selection', 'debug', 'calc', () => {
      document.querySelector('button[onclick="launchApp()"]').disabled = true;
    }, /unavailable\/hidden/);
    await refusal('boot-in-progress', 'desktop', 'notepad', () => {
      document.body.classList.add('app-booting');
    }, /already in flight/);

    page = await fixture('single');
    await page.evaluate(() => { __ui.publish = false; });
    await assert.rejects(launchBrowserApp(page, 'notepad', { timeout: 250 }), /intent sent, no retry/);
    assert.deepEqual((await state(page)).calls, ['notepad'], 'readiness failure never retries');
    rows.push({ test: 'no-readiness-no-retry', calls: 1 });
    await close(page);

    // Actual helper mutations run through the same independent production UI
    // oracle: omit a click, choose the wrong icon, duplicate a toolbar launch.
    const mutants = [
      ['single-desktop-click', '        await page.mouse.click(p.x, p.y);\n        remaining();\n        await page.mouse.click(p.x, p.y);',
        '        await page.mouse.click(p.x, p.y);', 'desktop'],
      ['wrong-visible-icon', '      const control = `.desktop-icon[data-app="${CSS.escape(id)}"]`;',
        '      const control = `.desktop-icon[data-app="sol"]`;', 'desktop'],
      ['double-toolbar-launch', '      await click(choice.control);',
        '      await click(choice.control);\n      await click(choice.control);', 'debug'],
      ['premature-readiness', 'return !sh.launchInFlight && matches.length === 1 &&',
        'return matches.length === 1 &&', 'single'],
    ];
    for (const [name, from, to, mode] of mutants) {
      await assert.rejects(success(mode, mutant(from, to), 'notepad', 400));
      rows.push({ test: `mutant-${name}`, killed: true });
    }
    await Promise.all(pendingResponses);
    await browser.close(); await exited;
    assert.deepEqual(closure.chromeExit, { code: 0, signal: null });
    assert(closure.stdoutEOF && closure.stderrEOF, 'Chrome both pipe EOFs required');
  } catch (error) { failure = error; }
  finally {
    for (const { page, context } of pages) {
      if (!page.isClosed()) await page.evaluate(() => { if (window.wineShell) wineShell.runningApps.length = 0; }).catch(() => {});
      await context.close().catch(() => {});
    }
    if (browser?.connected) await browser.close();
    await closeServer(server); closure.serverClosed = !server?.listening;
    if (!child || child.exitCode !== null || child.signalCode !== null) {
      fs.rmSync(profile, { recursive: true, force: true }); closure.profileRemoved = !fs.existsSync(profile);
    }
    closure.pidAbsent = !child || !fs.existsSync(`/proc/${child.pid}`);
    if (out) {
      fs.writeFileSync(path.join(out, 'ui-checks.json'), JSON.stringify({ rows, closure,
        served: [...served.values()], helperSha256: sha(fs.readFileSync(sourcePath)),
        failure: failure?.stack || null }, null, 2) + '\n');
    }
  }
  if (failure) throw failure;
  assert(closure.pidAbsent && closure.profileRemoved && closure.serverClosed);
  console.log(`PASS browser-launch-ui: ${rows.length} production DOM UI-only checks; Chrome0/bothEOF/server/profile closed; Stop/memory N/A`);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
