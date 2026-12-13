#!/usr/bin/env node
'use strict';

// Authored UI only. Serve the actual production bootstrap and catalog, deny
// original bytes, and replace only the guest-allocation boundary. The caller
// supplies admission, a finite native supervisor and an independent deadline.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const Module = require('node:module');
const puppeteer = require('puppeteer');
const { startStaticServer, closeServer } = require('./static-server');
const { launchBrowserApp } = require('../tools/browser-launch-ui.cjs');
const ROOT = path.resolve(__dirname, '..');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const out = process.env.DESKTOP_CATALOG_UI_OUT;
const rows = [], served = new Map();
const production = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const marker = '    /* Ordinary desktop catalog scrolling.';
const endMarker = '    /* Which build am I looking at?';

function variant(name) {
  if (name === 'production') return production;
  const start = production.indexOf(marker), end = production.indexOf(endMarker, start);
  assert(start >= 0 && end > start, 'exact production fix block required for mutations');
  const block = production.slice(start, end);
  let replacement;
  if (name === 'exact-source-reversion') replacement = '';
  else {
    const changes = {
      'overflow-hidden': ['overflow-y: auto;', 'overflow-y: hidden;'],
      'empty-grid-loses-pointer': ['pointer-events: auto;', 'pointer-events: none;'],
      'canvas-over-grid': ['z-index: 2;', 'z-index: 0;'],
      'unbounded-grid-height': ['box-sizing: border-box;', 'box-sizing: border-box; height: max-content !important;'],
    };
    assert(changes[name], name);
    const [from, to] = changes[name];
    assert.equal(block.split(from).length, 2, `one mutation site: ${name}`);
    replacement = block.replace(from, to);
  }
  return production.slice(0, start) + replacement + production.slice(end);
}

function hiddenFallbackMutant() {
  // Deliberately wrong, in-memory helper only: hidden-choice failure secretly
  // invokes the launch handler. The independent zero-intent oracle must kill
  // this even though the helper still reports its original visibility error.
  const filename = require.resolve('../tools/browser-launch-ui.cjs');
  const source = fs.readFileSync(filename, 'utf8');
  const from = "fail('control unavailable/hidden');";
  assert.equal(source.split(from).length, 2);
  const mod = new Module(filename, module); mod.filename = filename; mod.paths = module.paths;
  mod._compile(source.replace(from, `{ if (el.matches('.desktop-icon')) {
    document.getElementById('app-select').value = el.dataset.app;
    window.launchApp();
  } fail('control unavailable/hidden'); }`), filename);
  return mod.exports.launchBrowserApp;
}

async function main() {
  if (out) fs.mkdirSync(out, { recursive: true });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-catalog-ui-'));
  const closure = { emulatorCreated: false, stopAck: null, memoryRelease: null,
    reason: 'N/A: UI boundary; no emulator or guest memory created',
    chromeExit: null, stdoutEOF: false, stderrEOF: false, serverClosed: false, profileRemoved: false };
  let browser, child, server, exited, failure, browserVersion;
  let source = production;
  try {
    server = await startStaticServer({ root: ROOT, crossOriginIsolated: true,
      handleRequest(req, res) {
        const p = new URL(req.url, 'http://localhost').pathname;
        if (p === '/index.html') {
          res.writeHead(200, { 'Content-Type': 'text/html', 'Cache-Control': 'no-store' });
          res.end(source); return true;
        }
        if (p.includes('/binaries/') || /\.(wasm|exe|dll|iso|zip|wav|mp3|ogg|mid|mp4)$/i.test(p)) {
          res.writeHead(403); res.end('UI only: original bytes and emulator module denied'); return true;
        }
        return false;
      } });
    browser = await puppeteer.launch({ executablePath: process.env.CHROME || await puppeteer.executablePath(),
      headless: true, defaultViewport: null, userDataDir: profile,
      args: ['--no-sandbox', '--window-size=937,860', '--disable-dev-shm-usage'],
      timeout: 20000, protocolTimeout: 15000 });
    child = browser.process();
    browserVersion = await browser.version();
    closure.pid = child.pid;
    closure.pidStart = fs.readFileSync(`/proc/${child.pid}/stat`, 'utf8').split(') ')[1].split(' ')[19];
    exited = new Promise(resolve => child.once('close', (code, signal) => {
      closure.chromeExit = { code, signal }; resolve();
    }));
    child.stdout?.on('end', () => { closure.stdoutEOF = true; });
    child.stderr?.on('end', () => { closure.stderrEOF = true; });
    child.stdout?.resume(); child.stderr?.resume();

    async function check(name, { mobile = false, candidates = true } = {}) {
      source = variant(name === 'hidden-launch-fallback' ? 'production' : name);
      const context = await browser.createBrowserContext();
      const page = await context.newPage();
      const pending = [];
      const row = { name, mobile, candidates, sourceSha256: hash(source) };
      rows.push(row);
      page.on('response', response => {
        if (response.status() === 200 && /\.(html|js)$/.test(new URL(response.url()).pathname)) {
          pending.push(response.buffer().then(b => served.set(`${name}:${new URL(response.url()).pathname}`,
            { path: new URL(response.url()).pathname, sha256: hash(b), bytes: b.length })));
        }
      });
      try {
        assert.equal(page.viewport(), null, 'every browser page retains defaultViewport:null');
        const cdp = await page.createCDPSession();
        async function touchScroll({ x, y }) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
          for (let j = 1; j <= 10; j++) {
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove',
              touchPoints: [{ x, y: y - j * 36 }] });
            await pause(16);
          }
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        }
        // Initial device shape, before navigation. Never resize/zoom to reach an icon.
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: mobile ? 390 : 937,
          height: mobile ? 664 : 773, deviceScaleFactor: 1, mobile,
          screenWidth: mobile ? 390 : 1280, screenHeight: mobile ? 664 : 900 });
        if (mobile) await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
        const query = new URLSearchParams();
        if (candidates) query.set('candidates', '');
        await page.goto(`http://127.0.0.1:${server.address().port}/index.html?${query}`, { waitUntil: 'load' });
        await page.waitForFunction(() => window.wineShell && document.querySelector('.desktop-icon'));
        await page.evaluate(() => {
          window.__catalog = { calls: [], inputs: [], wheel: [], mouse: [], pending: false };
          for (const kind of ['click', 'wheel', 'touchstart', 'touchmove']) document.addEventListener(kind, e => {
            __catalog.inputs.push({ kind, trusted: e.isTrusted,
              app: e.target.closest?.('.desktop-icon')?.dataset.app || '',
              close: e.target.matches?.('.readme-close') || false });
          }, true);
          Object.defineProperty(wineShell, 'launchInFlight', { configurable: true, get: () => __catalog.pending });
          wineShell.launchApp = async () => {
            const id = document.getElementById('app-select').value;
            __catalog.calls.push(id); __catalog.pending = true;
            wineShell.runningApps.push({ name: id, wine: { running: true, _stopped: false } });
            document.body.classList.add('app-running');
            __catalog.pending = false;
          };
        });
        const initialReadme = await page.$eval('#readme-window', e => {
          const r = e.getBoundingClientRect(); return !e.hidden && r.width > 0 && r.height > 0;
        });
        if (!mobile) {
          assert(initialReadme, 'first-visit Read Me still appears');
          const covered = await page.evaluate(() => [...document.querySelectorAll('.desktop-icon[data-app]')]
            .find(e => {
              const r = e.getBoundingClientRect();
              return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('#readme-window');
            })?.dataset.app);
          assert(covered, 'Read Me stays above catalog and canvas');
          await assert.rejects(launchBrowserApp(page, covered, { timeout: 600 }), /covered\/nonclickable/);
          await page.click('#readme-window .readme-close');
          assert(await page.$eval('#readme-window', e => e.hidden), 'ordinary visible Close works');
          // Use the real production progress/error windows, without fetching
          // an app. Both must remain above the catalog and block covered icons.
          await page.evaluate(() => {
            window.__progress = wineLaunchUi.begin({ appId: 'authored_ui_only', label: 'Authored UI only' });
          });
          await page.waitForFunction(() => wineLaunchUi.onScreen?.visible);
          for (const kind of ['progress', 'error']) {
            if (kind === 'error') await page.evaluate(() => __progress.fail({ message: 'Authored UI error' }));
            const coveredApp = await page.evaluate(() => [...document.querySelectorAll('.desktop-icon[data-app]')]
              .find(e => {
                const r = e.getBoundingClientRect();
                const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
                return hit?.closest('#wine-launch-window');
              })?.dataset.app);
            assert(coveredApp, `${kind} window remains above catalog`);
            await assert.rejects(launchBrowserApp(page, coveredApp, { timeout: 600 }), /covered\/nonclickable/);
          }
          row.overlays = ['Read Me', 'production progress', 'production error'];
          await page.click('#wine-launch-window .wa-launch-x');
          await page.waitForFunction(() => !wineLaunchUi.onScreen);
          assert.deepEqual(await page.evaluate(() => __catalog.calls), [], 'overlays never launch behind themselves');
        }
        const info = await page.evaluate(() => {
          const all = [...document.querySelectorAll('.desktop-icon[data-app]')]
            .filter(e => Object.hasOwn(wineApps.APPS, e.dataset.app));
          const last = all.at(-1), r = last.getBoundingClientRect();
          const net = document.querySelector('.desktop-icon[data-app="nethack_win32"]')?.getBoundingClientRect();
          return { app: last.dataset.app, order: all.map(e => e.dataset.app),
            lastTop: r.top, lastBottom: r.bottom, width: innerWidth, height: innerHeight,
            single: document.body.classList.contains('single-app'), netTop: net?.top ?? null,
            scrollTop: document.getElementById('desktop-icons').scrollTop };
        });
        row.initial = info;
        assert.equal(info.single, mobile);
        assert(info.order.length > 30, 'sufficiently large actual catalog');
        assert(info.lastTop > info.height, 'last registered icon initially below viewport');
        await assert.rejects(launchBrowserApp(page, info.app, { timeout: 600 }), /outside viewport/);
        assert.deepEqual(await page.evaluate(() => __catalog.calls), [], 'refusal sends no launch intent');

        // Wire the actual production bridge to an authored renderer boundary,
        // as on a desktop returned from a guest. It must not eat catalog scroll.
        await page.evaluate(() => browserInput.wireCanvasInput(document.getElementById('screen'), {
          windows: { fixture: { visible: true, x: 0, y: 0, w: 10000, h: 10000 } },
          handleWheel: (...args) => __catalog.wheel.push(args),
          handleMouseMove() {}, handleMouseDown: (...args) => __catalog.mouse.push(args),
          handleMouseUp() {}, handleKeyDown() {}, handleKeyUp() {},
        }, { runningApps: wineShell.runningApps, debugMode: false }));

        const scrollState = () => page.evaluate(app => {
          const grid = document.getElementById('desktop-icons'), r = grid.getBoundingClientRect();
          const el = document.querySelector(`.desktop-icon[data-app="${CSS.escape(app)}"]`);
          const b = el.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2;
          return { top: grid.scrollTop, max: grid.scrollHeight - grid.clientHeight,
            point: { x: r.x + 5, y: r.y + Math.min(r.height * .8, 540) },
            reachable: y >= r.top && y < Math.min(r.bottom, innerHeight - 36) &&
              x >= 0 && x < innerWidth && el.contains(document.elementFromPoint(x, y)) };
        }, info.app);
        let state = await scrollState();
        row.beforeScroll = state;
        for (let n = 0; n < 45 && !state.reachable; n++) {
          const previous = state.top;
          if (mobile) {
            await touchScroll(state.point);
          } else {
            await page.mouse.move(state.point.x, state.point.y);
            await page.mouse.wheel({ deltaY: 620 });
          }
          await page.waitForFunction(before => document.getElementById('desktop-icons').scrollTop > before,
            { timeout: 1200 }, previous).catch(() => { throw Error('catalog did not scroll through trusted public gesture'); });
          await pause(120);
          state = await scrollState();
          row.scrollGestures = n + 1;
        }
        row.afterScroll = state;
        assert(state.reachable, 'last icon reachable by ordinary user scroll');
        assert.deepEqual(await page.evaluate(() => __catalog.wheel), [], 'no desktop scroll forwarded to guest');
        assert.deepEqual(await page.evaluate(() => __catalog.calls), [], 'scroll/drag does not launch');
        assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.desktop-icon[data-app]')]
          .filter(e => Object.hasOwn(wineApps.APPS, e.dataset.app)).map(e => e.dataset.app)), info.order,
        'catalog membership/order preserved');

        // Covered/hidden choices must still refuse after successful scrolling;
        // the launcher must never fall back to its hidden debug Launch button.
        await page.$eval(`.desktop-icon[data-app="${info.app}"]`, e => { e.style.visibility = 'hidden'; });
        const hiddenLaunch = name === 'hidden-launch-fallback' ? hiddenFallbackMutant() : launchBrowserApp;
        await assert.rejects(hiddenLaunch(page, info.app, { timeout: 600 }), /unavailable\/hidden/);
        assert.deepEqual(await page.evaluate(() => __catalog.calls), [], 'hidden choice must send no launch intent');
        await page.$eval(`.desktop-icon[data-app="${info.app}"]`, e => { e.style.visibility = ''; });
        await page.evaluate(() => {
          const cover = document.createElement('div'); cover.id = 'authored-modal';
          cover.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#c0c0c0';
          document.body.append(cover);
        });
        await assert.rejects(launchBrowserApp(page, info.app, { timeout: 600 }), /covered\/nonclickable/);
        await page.$eval('#authored-modal', e => e.remove());
        assert.deepEqual(await page.evaluate(() => __catalog.calls), []);
        if (out && name === 'production') await page.screenshot({ path: path.join(out,
          `${mobile ? 'mobile' : 'desktop'}-${candidates ? 'candidates' : 'curated'}-reachable.png`) });
        row.receipt = await launchBrowserApp(page, info.app, { timeout: 1500 });
        assert.deepEqual(await page.evaluate(() => __catalog.calls), [info.app], 'exactly one ordinary launch');
        const inputs = await page.evaluate(() => __catalog.inputs);
        assert(inputs.some(e => e.kind === (mobile ? 'touchmove' : 'wheel') && e.trusted));
        const clicks = inputs.filter(e => e.kind === 'click' && e.app === info.app);
        assert.equal(clicks.length, mobile ? 1 : 2);
        assert(clicks.every(e => e.trusted), 'launch is trusted, never canvas-forwarded synthetic input');
        if (!mobile) assert(inputs.some(e => e.close && e.trusted), 'visible Close was trusted');
        const afterLaunchScroll = await page.$eval('#desktop-icons', e => e.scrollTop);
        await page.mouse.move(info.width / 2, info.height / 2);
        await page.mouse.wheel({ deltaY: 123 });
        await page.waitForFunction(() => __catalog.wheel.length === 1, { timeout: 1200 });
        assert.equal(await page.$eval('#desktop-icons', e => e.scrollTop), afterLaunchScroll,
          'active guest wheel does not scroll desktop behind it');
        await page.mouse.click(info.width / 2, info.height / 2);
        assert.equal(await page.evaluate(() => __catalog.mouse.length), 1, 'real guest pointer bridge restored');
        assert.deepEqual(await page.evaluate(() => __catalog.calls), [info.app], 'no active canvas fallback launch');
        // Authored return-to-desktop state, not a guest Stop/ACK. The bridge
        // remains wired, as it does after closing a real guest window.
        await page.evaluate(() => {
          wineShell.runningApps.length = 0;
          document.body.classList.remove('app-running');
        });
        const returned = await scrollState();
        await page.mouse.move(returned.point.x, returned.point.y);
        await page.mouse.wheel({ deltaY: -123 });
        await page.waitForFunction(before => document.getElementById('desktop-icons').scrollTop < before,
          { timeout: 1200 }, returned.top);
        assert.equal(await page.evaluate(() => __catalog.wheel.length), 1,
          'returned desktop scrolling never reaches wired guest input');
        if (!mobile) {
          // Also exercise the new ordinary-desktop touch surface itself,
          // independently of the already scrollable single-app phone grid.
          await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
          const beforeTouch = await scrollState();
          await touchScroll(beforeTouch.point);
          await page.waitForFunction(before => document.getElementById('desktop-icons').scrollTop > before,
            { timeout: 1200 }, beforeTouch.top);
          assert.equal(await page.evaluate(() => __catalog.wheel.length), 1);
          assert.deepEqual(await page.evaluate(() => __catalog.calls), [info.app]);
          row.ordinaryDesktopTouchScroll = true;
        }
        row.trustedInputs = inputs.length;
        row.activeGuestInputBoundary = true;
        row.pass = true;
      } catch (error) { row.error = error.stack; throw error; }
      finally {
        await Promise.all(pending);
        await context.close();
      }
    }
    await check('production');
    await check('production', { mobile: true });
    await check('production', { candidates: false, mobile: true });
    if (!process.argv.includes('--green-only')) {
      for (const name of ['exact-source-reversion', 'overflow-hidden', 'empty-grid-loses-pointer',
        'canvas-over-grid', 'unbounded-grid-height', 'hidden-launch-fallback']) {
        await assert.rejects(check(name), /catalog did not scroll|last icon reachable|Read Me stays above|hidden choice must send no launch intent/,
          `meaningful mutation must fail: ${name}`);
        rows.at(-1).killed = true;
      }
    }
  } catch (error) { failure = error; }
  finally {
    if (browser?.connected) await browser.close();
    if (exited) await exited;
    await closeServer(server); closure.serverClosed = !server?.listening;
    closure.pidAbsent = !child || !fs.existsSync(`/proc/${child.pid}`);
    if (closure.pidAbsent) {
      fs.rmSync(profile, { recursive: true, force: true }); closure.profileRemoved = !fs.existsSync(profile);
    }
    if (out) fs.writeFileSync(path.join(out, 'catalog-checks.json'), JSON.stringify({ rows, closure,
      browserVersion: browserVersion || null,
      served: [...served.values()], failure: failure?.stack || null }, null, 2) + '\n');
  }
  if (failure) throw failure;
  assert.deepEqual(closure.chromeExit, { code: 0, signal: null });
  assert(closure.stdoutEOF && closure.stderrEOF && closure.pidAbsent && closure.serverClosed && closure.profileRemoved);
  console.log(`PASS desktop catalog: ${rows.length} production DOM cases; UI only; Chrome0/bothEOF/server/profile closed`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
