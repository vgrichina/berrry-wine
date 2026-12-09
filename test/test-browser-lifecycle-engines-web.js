#!/usr/bin/env node
'use strict';

// Cross-engine browser lifecycle smoke (issue #22, item 5).
//
// Every other lifecycle test runs in Chrome or Node. This one runs the real
// page in Chromium, Firefox and WebKit (the Safari proxy), plus a WebKit
// context with an iPhone viewport and touch (the mobile proxy), and drives the
// shell's own lifecycle edges:
//
//   launch      Solitaire boots, owns a window and the renderer composites it.
//   close       wineShell.stopAllApps(); the host drops its 512 MB memory and
//               instance and every Worker it started is terminated.
//   relaunch    the same page launches Solitaire again.
//   visibility  document hidden -> visibilitychange -> shown again; the guest
//               keeps running afterwards with no error.
//   pagehide    the real index.html pagehide listener (releaseForPageHide),
//               dispatched with persisted=true (the back/forward-cache case),
//               stops the guest and releases it synchronously in every mode:
//               a Threads host terminates its guest and render Workers inside
//               the listener (issue #43), so the memory reference and every
//               Worker are gone before the listener returns. Then a relaunch
//               works.
//   worklet     the voice AudioWorklet is the one audio object sharing the
//               guest memory, and no agent terminate() can end (issue #43).
//               Before close and before pagehide a looping DirectSound-shaped
//               ring is routed to it through the host's own voice manager;
//               after release the router must have dropped its views at once
//               (synchronously, for pagehide) and every processor must report
//               (RELEASED in its node-owned block) that it dropped its views of
//               the memory. SKIP where the memory is not shared (Rule 4: the
//               worklet never routes there).
//   endpoint    Boids (D3D, Threads mode, software renderer) owns the process
//               render Worker. A real request on the shared D3DIM bridge
//               (render fence 0x20001 through RenderWorker.Endpoint.request)
//               is held unresolved by withholding its render-response in the
//               page, then the app stops. The pending request must reject,
//               the render Worker must retire and be terminated, the guest
//               memory must be released, a late delivery of the withheld
//               response must be harmless, and a relaunch must work.
//
// "Released" is asserted on the owner: the host's memory/instance references
// are null and every Worker it constructed was terminated. Engines expose no
// portable heap probe, so no GC claim is made.
//
// A case an engine cannot run is a SKIP with a reason, never a pass: the
// endpoint case needs cross-origin isolation (SharedArrayBuffer + Threads).
// Exit 1 on any FAIL, 77 if anything was skipped (including a missing
// browser), 0 only when every selected engine ran every case.
//
//   node test/test-browser-lifecycle-engines-web.js [--engines=chromium,firefox,webkit,webkit-mobile]
//        [--json=PATH] [--screenshots=DIR] [--cycles=N] [--no-isolation] [--hold-guest]
//
// --cycles=N repeats pagehide+endpoint N times: closing an app that is still
// booting is a race, and the first bug this test found (late windows left in
// the shared renderer, test/test-release-late-guest-windows.js) showed up in
// roughly one run in four.
//
// --hold-guest: the render Worker never answers a request the *guest's* own
// GPU-stream endpoint is parked on. This used to pin 512 MB for good (the guest
// Worker could not answer the scoped-loader retirement ask, and nothing ever
// killed an owner with retained pins). Fixed by the ownership rule in
// docs/lifecycle.md (issue #43): stop() settles every outstanding render
// request, and a guest Worker that still has not retired at the timeout is
// terminated, its pins void. Reported as guest-forced=true|false.
//
// Chromium is the system Chrome ($CHROME); Firefox and WebKit are Playwright's
// builds (`npx playwright install firefox webkit`). playwright is pinned to
// 1.58.2: newer releases hand macOS 14 a frozen WebKit build whose protocol
// they no longer speak (newPage fails "Unknown setting: PushAPIEnabled").
// The mobile context is Playwright's iPhone 13 (390x664@3, touch events; its
// WebKit still reports maxTouchPoints 0). All run headless; audio is
// muted (Chrome --mute-audio, Firefox media.volume_scale=0, and a zero-gain
// AudioContext destination in every engine).

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { startStaticServer } = require('./static-server');
const { compileSrcWasm } = require('./compile-src');

const ROOT = path.join(__dirname, '..');
const SKIP = 77;
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const arg = name => (process.argv.find(a => a.startsWith(`--${name}=`)) || '').slice(name.length + 3) || null;
const ALL_ENGINES = ['chromium', 'firefox', 'webkit', 'webkit-mobile'];
const ENGINES = (arg('engines') || ALL_ENGINES.join(',')).split(',').filter(Boolean);
for (const e of ENGINES) if (!ALL_ENGINES.includes(e)) { console.error(`unknown engine ${e}`); process.exit(2); }
// --cycles=N repeats pagehide+endpoint (close/relaunch races); any FAIL sticks.
const CYCLES = Math.max(1, Number(arg('cycles') || 1));
// --hold-guest also withholds the guest's own render responses, from before
// the bridge opens its endpoint (see KNOWN DEFECT in the header).
// --no-isolation serves without COOP/COEP: the cooperative (no-Threads) page
// a visitor gets before isolation, where the endpoint case must SKIP.
const NO_ISOLATION = process.argv.includes('--no-isolation');
const HOLD_GUEST = process.argv.includes('--hold-guest');
const CASES = ['launch', 'close', 'relaunch', 'visibility', 'pagehide', 'worklet', 'endpoint'];
const SOL = path.join(ROOT, 'test/binaries/entertainment-pack/sol.exe');
const BOIDS = path.join(ROOT, 'test/binaries/dx-sdk/bin/boids.exe');

let playwright = null;
try { playwright = require('playwright'); } catch (_) {}
if (!playwright) { console.log('SKIP  playwright is not installed (npm install; npx playwright install firefox webkit)'); process.exit(SKIP); }
if (!fs.existsSync(SOL)) { console.log('SKIP  test/binaries/entertainment-pack/sol.exe unavailable'); process.exit(SKIP); }

// Runs in the page before any page script: Worker ownership ledger, error
// capture, withheld render responses, muted audio, and a composite counter.
function pageInstrumentation() {
  const lc = window.__lc = { workers: [], errors: [], held: [], hold: false, composites: 0 };
  window.addEventListener('error', e => lc.errors.push('error: ' + (e.message || e.error)));
  window.addEventListener('unhandledrejection', e =>
    lc.errors.push('unhandledrejection: ' + (e.reason && (e.reason.stack || e.reason.message) || e.reason)));
  // Keep stacks of Errors the page reports itself (console text drops them).
  const consoleError = console.error;
  lc.stacks = [];
  console.error = function (...args) {
    for (const a of args) if (a && a.stack) { lc.stacks.push(String(a.stack).slice(0, 1500)); if (lc.stacks.length > 10) lc.stacks.shift(); }
    return consoleError.apply(this, args);
  };
  const BaseWorker = window.Worker;
  window.Worker = class extends BaseWorker {
    constructor(url, options) {
      super(url, options);
      const rec = { url: String(url).replace(/[?#].*$/, '').split('/').pop(), terminated: false };
      this.__rec = rec; lc.workers.push(rec);
      super.addEventListener('error', e => lc.errors.push(`worker ${rec.url}: ${e.message || 'error event'}`));
    }
    terminate() { if (this.__rec) this.__rec.terminated = true; return super.terminate(); }
    addEventListener(type, fn, options) {
      if (type === 'message' && typeof fn === 'function' && this.__rec && this.__rec.url === 'd3d-render-worker.js') {
        const inner = fn, self = this;
        fn = function (event) {
          const d = event.data;
          // lc.hold(endpointId) selects which endpoint's responses to withhold.
          if (lc.hold && d && d.t === 'render-event' && d.message && d.message.t === 'render-response' &&
              lc.hold(d.endpointId)) {
            const deliver = () => inner.call(self, event);
            deliver.endpointId = d.endpointId;
            lc.held.push(deliver);
            return undefined;
          }
          return inner.call(this, event);
        };
      }
      return super.addEventListener(type, fn, options);
    }
  };
  const Base = window.BaseAudioContext || window.AudioContext || window.webkitAudioContext;
  const desc = Base && Object.getOwnPropertyDescriptor(Base.prototype, 'destination');
  if (desc && desc.get && window.AudioNode) {
    // Anything routed to the real destination goes through a zero gain.
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (target, ...rest) {
      if (target && target === (desc.get.call(this.context))) {
        let mute = this.context.__muteGain;
        if (!mute) {
          mute = this.context.__muteGain = this.context.createGain();
          mute.gain.value = 0;
          connect.call(mute, target);
        }
        return connect.call(this, mute, ...rest);
      }
      return connect.call(this, target, ...rest);
    };
  }
  // <audio>/<video> bypass the AudioNode graph: force them silent at play().
  let mediaMuted = false;
  if (window.HTMLMediaElement) {
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (...args) {
      this.muted = true; this.volume = 0;
      return play.apply(this, args);
    };
    mediaMuted = true;
  }
  // The runner refuses to drive a page whose audio paths were not all muted.
  lc.muted = !!(desc && desc.get && window.AudioNode) && mediaMuted;
  const hookRenderer = () => {
    const R = window.Win98Renderer;
    if (!R || R.prototype.__lcHooked) return !!R;
    const original = R.prototype._repaintOnce;
    R.prototype._repaintOnce = function (...args) { lc.composites++; return original.apply(this, args); };
    R.prototype.__lcHooked = true;
    return true;
  };
  if (!hookRenderer()) document.addEventListener('DOMContentLoaded', hookRenderer);
}

const ENGINE_SETUP = {
  chromium: () => ({ type: 'chromium', launch: { executablePath: CHROME, headless: true,
    args: ['--mute-audio', '--no-first-run', '--no-default-browser-check'] },
  available: fs.existsSync(CHROME) ? null : `Chrome not found at ${CHROME}` }),
  firefox: () => ({ type: 'firefox', launch: { headless: true,
    firefoxUserPrefs: { 'media.volume_scale': '0.0', 'media.autoplay.default': 0 } } }),
  webkit: () => ({ type: 'webkit', launch: { headless: true } }),
  'webkit-mobile': () => ({ type: 'webkit', launch: { headless: true },
    context: { ...playwright.devices['iPhone 13'] } }),
};

function engineAvailable(name, setup) {
  if (setup.available) return setup.available;
  if (name === 'chromium') return null;
  try {
    const exe = playwright[setup.type].executablePath();
    return fs.existsSync(exe) ? null : `Playwright ${setup.type} not installed (npx playwright install ${setup.type})`;
  } catch (error) { return `Playwright ${setup.type} unavailable: ${error.message}`; }
}

async function runEngine(name, base, shotDir) {
  const result = { engine: name, cases: {}, info: {} };
  const mark = (c, status, detail) => { if (result.cases[c] && result.cases[c].status === 'FAIL') return; result.cases[c] = { status, detail }; console.log(`${status.padEnd(4)}  ${name} ${c}${detail ? ': ' + detail : ''}`); };
  const setup = ENGINE_SETUP[name]();
  const missing = engineAvailable(name, setup);
  if (missing) { for (const c of CASES) mark(c, 'SKIP', missing); return result; }
  const browser = await playwright[setup.type].launch(setup.launch);
  result.info.version = browser.version();
  const context = await browser.newContext({ ...(setup.context || {}) });
  await context.addInitScript(pageInstrumentation);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e && e.stack || e)));
  const consoleTail = [];
  page.on('console', m => {
    const t = m.text();
    consoleTail.push(`[${m.type()}] ${t}`.slice(0, 600)); if (consoleTail.length > 40) consoleTail.shift();
    if (/UNIMPLEMENTED API:|RuntimeError|FATAL:|trapped|retirement failed|cleanup reported/i.test(t)) pageErrors.push(t);
  });
  const ev = (fn, a) => page.evaluate(fn, a);
  const waitFor = (fn, a, timeout = 30000) => page.waitForFunction(fn, a, { timeout, polling: 100 });
  const errorsNow = async () => [...pageErrors, ...await ev(() => window.__lc.errors)];
  const shot = async label => { if (shotDir) await page.screenshot({ path: path.join(shotDir, `${name}-${label}.png`) }).catch(() => {}); };
  const state = () => ev(() => {
    const w = window.__lcWine;
    return { apps: wineShell.runningApps.filter(Boolean).map(a => a.name), composites: window.__lc.composites,
      windows: Object.keys(window.sharedRenderer && sharedRenderer.windows || {}).length,
      running: !!(w && w.running), stopped: !!(w && w._stopped), guestWorker: !!(w && w.guestWorker),
      memory: !!(w && w.memory), instance: !!(w && w.instance),
      workers: window.__lc.workers.map(r => `${r.url}:${r.terminated ? 'T' : 'live'}`) };
  });
  const launch = async (app, label, opts = {}) => {
    const before = await ev(() => window.__lc.composites);
    await ev(async app => {
      await wineShell.launchApp(app);
      const entry = wineShell.runningApps.find(a => a && a.name === app);
      if (!entry) throw new Error(`${app} did not launch: ` + (document.getElementById('status') || {}).textContent);
      window.__lcWine = entry.wine;
    }, app);
    // Running means a visible, sized top-level window of this instance...
    await waitFor(([app, before]) => {
      const e = wineShell.runningApps.find(a => a && a.name === app);
      return e && e.wine.running && window.__lc.composites > before &&
        Object.values(sharedRenderer.windows).some(w => w && w.visible && !w.isChild &&
          w.w > 0 && w.h > 0 && w.wasm === e.wine.instance);
    }, [app, before]);
    // ...and a composite that ran after it became visible.
    // A guest parked on a withheld render response (--hold-guest) presents
    // nothing more; its window being shown and composited once is enough.
    if (opts.settled !== false) {
      const shown = await ev(() => { sharedRenderer.scheduleRepaint(); return window.__lc.composites; });
      await waitFor(c => window.__lc.composites > c, shown, 10000);
    }
    await page.waitForTimeout(300);
    await shot(label);
    return state();
  };
  // The host this case launched must have dropped its memory and instance,
  // and every Worker the page constructed must have been terminated.
  const released = async label => {
    try {
      await waitFor(() => { const w = window.__lcWine; return w && !w.memory && !w.instance &&
        window.__lc.workers.every(r => r.terminated); }, null, 20000);
    } catch (_) { throw new Error(`${label}: not released: ${JSON.stringify(await state())}`); }
    return state();
  };
  // Route a looping ring on the current host's voice worklet (muted: the node
  // feeds the voice gain, and the hook above puts a zero gain before the
  // destination). Returns null when the worklet cannot route here.
  const workletChecks = [];
  const armWorklet = async () => {
    const armed = await ev(async () => {
      const w = window.__lcWine, shared = w && w._sharedAudio;
      const voices = shared && shared.voices, router = shared && shared.voiceWorkletRouter;
      const mem = w && w.memory && w.memory.buffer;
      if (!voices || !router) return { skip: 'no voice manager / worklet router on this host' };
      if (typeof SharedArrayBuffer !== 'function' || !(mem instanceof SharedArrayBuffer))
        return { skip: 'guest memory is not shared: the worklet never routes (audio-worklet-host.js Rule 4)' };
      const id = voices.open(22050, 2, 16);
      // Any in-bounds ring will do: the processor only reads it (and the
      // output is muted). Not a region address -- those are allocated.
      const ring = mem.byteLength >>> 1;
      const end = performance.now() + 10000;
      // The first qualifying ring starts the module load; a later Play routes.
      while (performance.now() < end) {
        voices.playRing(id, ring, 8192, 0, 1);
        if (voices._map[id].workletNode) break;
        await new Promise(r => setTimeout(r, 50));
      }
      const v = voices._map[id];
      if (!v.workletNode) return { fail: `ring never routed: module=${router.moduleState} ${router.loadError || ''}` };
      window.__lcRouter = router;
      return { context: v.audioContext && v.audioContext.state, sharesGuestMemory: router.sharesGuestMemory,
        liveNodes: router.liveNodes };
    });
    if (armed.fail) throw new Error('worklet: ' + armed.fail);
    return armed.skip ? null : armed;
  };
  // After a release: every retired processor reported its views dropped.
  const workletReleased = async (label, armed) => {
    if (!armed) return 'worklet=skip';
    const t0 = Date.now();
    try {
      await waitFor(() => { const r = window.__lcRouter, rep = r.releaseReports();
        return r.disposed && !r.controlBuffer && !r.sharesGuestMemory && r.liveNodes === 0 &&
          rep.retired >= 1 && rep.released === rep.retired; }, null, 10000);
    } catch (_) {
      throw new Error(`${label}: worklet processor did not report dropping its views: ` + JSON.stringify(await ev(() => {
        const r = window.__lcRouter;
        return { disposed: r.disposed, control: !!r.controlBuffer, map: r.sharesGuestMemory, live: r.liveNodes, reports: r.releaseReports() };
      })));
    }
    const rep = await ev(() => window.__lcRouter.releaseReports());
    const detail = `worklet released ${rep.released}/${rep.retired} (context ${armed.context}, control-in-guest-memory=${armed.sharesGuestMemory}, ${Date.now() - t0}ms)`;
    workletChecks.push(`${label}: ${detail}`);
    return detail;
  };
  const run = async (c, fn) => {
    const errBefore = (await errorsNow()).length;
    try {
      const detail = await fn();
      const errs = (await errorsNow()).slice(errBefore);
      if (errs.length) throw new Error('errors: ' + errs.join(' | ').slice(0, 1500));
      if (detail && detail.skip) mark(c, 'SKIP', detail.skip); else mark(c, 'PASS', detail || '');
    } catch (error) {
      mark(c, 'FAIL', String(error && error.message || error).slice(0, 2000));
      result.cases[c].console = consoleTail.slice();
      result.cases[c].stacks = await ev(() => window.__lc.stacks).catch(() => []);
      if (process.env.LC_VERBOSE) console.log(result.cases[c].stacks.join('\n---\n'));
      if (process.env.LC_VERBOSE) console.log(consoleTail.join('\n'));
      await shot(`${c}-fail`);
    }
  };
  try {
    await page.goto(`${base}/index.html?debug&no-log&lc=${Date.now()}`, { waitUntil: 'load', timeout: 60000 });
    // Never run audibly: without a verified mute every case fails, untested.
    if (!(await ev(() => !!(window.__lc && window.__lc.muted)))) {
      for (const c of CASES) mark(c, 'FAIL', 'audio mute not installed (AudioNode/HTMLMediaElement hooks missing); refusing to run audibly');
      return result;
    }
    await waitFor(() => window.wineShell && window.wineApps && window.wineApps.APPS.sol && window.Win98Renderer, null, 60000);
    Object.assign(result.info, await ev(() => ({ crossOriginIsolated: !!self.crossOriginIsolated,
      sharedArrayBuffer: typeof SharedArrayBuffer === 'function', threads: !!window.WINE_THREADS,
      touch: navigator.maxTouchPoints, touchEvents: 'ontouchstart' in window, viewport: `${innerWidth}x${innerHeight}@${devicePixelRatio}`,
      ua: navigator.userAgent })));
    const threaded = result.info.crossOriginIsolated && result.info.threads;

    await run('launch', async () => {
      const s = await launch('sol', 'launch');
      if (threaded) assert(s.guestWorker, 'isolated page must run the guest in a Worker');
      return `windows=${s.windows} composites=${s.composites} guestWorker=${s.guestWorker}`;
    });
    let workletSkip = null;
    await run('close', async () => {
      const armed = await armWorklet();
      if (!armed) workletSkip = await ev(() => { const w = window.__lcWine, m = w.memory && w.memory.buffer;
        return typeof SharedArrayBuffer === 'function' && m instanceof SharedArrayBuffer ? 'no router' : 'guest memory is not shared (Rule 4)'; });
      await ev(() => wineShell.stopAllApps());
      const s = await released('close');
      assert.deepStrictEqual(s.apps, []);
      const worklet = await workletReleased('close', armed);
      return `${s.workers.length} Workers ever, all terminated; ${worklet}`;
    });
    await run('relaunch', async () => {
      const s = await launch('sol', 'relaunch');
      return `windows=${s.windows} composites=${s.composites}`;
    });
    await run('visibility', async () => {
      const hidden = await ev(async () => {
        const w = window.__lcWine;
        const set = h => {
          Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
          Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => h ? 'hidden' : 'visible' });
          document.dispatchEvent(new Event('visibilitychange'));
        };
        set(true);
        await new Promise(r => setTimeout(r, 400));
        const paused = !!w._hiddenPaused;
        set(false);
        delete document.hidden; delete document.visibilityState;
        return { paused, resumed: !w._hiddenPaused };
      });
      assert(hidden.resumed, 'guest still paused after becoming visible');
      const before = await ev(() => window.__lc.composites);
      // Proof of life after the edge: a repaint request reaches the compositor.
      await ev(() => { sharedRenderer.scheduleRepaint ? sharedRenderer.scheduleRepaint() : sharedRenderer.repaint(); });
      await waitFor(b => window.__lc.composites > b && window.__lcWine.running, before, 10000);
      return `hidden-pause=${hidden.paused} resumed and compositing`;
    });
    for (let cycle = 0; cycle < CYCLES; cycle++) {
    await run('pagehide', async () => {
      const armed = await armWorklet();
      const sync = await ev(() => {
        const w = window.__lcWine, router = window.__lcRouter;
        window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
        return { apps: wineShell.runningApps.length, stopped: w._stopped, memory: !!w.memory,
          live: window.__lc.workers.filter(r => !r.terminated).map(r => r.url),
          pinned: !!w.memoryPinned,
          // The main-thread half of the worklet release is synchronous too.
          workletMain: !router || (router.disposed && !router.controlBuffer && router.liveNodes === 0) };
      });
      assert(sync.workletMain, 'pagehide must release the worklet router and its nodes synchronously');
      assert.strictEqual(sync.apps, 0, 'pagehide must clear runningApps');
      assert(sync.stopped, 'pagehide must stop the guest');
      // Every host releases inside the listener: a frozen cached page may
      // never run another task (issue #43).
      assert(!sync.memory, `pagehide must release the guest memory synchronously (threaded=${threaded})`);
      assert.deepStrictEqual(sync.live, [], 'pagehide must terminate every Worker synchronously');
      assert(!sync.pinned, 'pagehide reported pinned memory');
      const s = await released('pagehide');
      const worklet = await workletReleased('pagehide', armed);
      const again = await launch('sol', 'pagehide-relaunch');
      await ev(() => wineShell.stopAllApps());
      await released('pagehide-relaunch-close');
      return `sync-release=${!sync.memory} threaded=${threaded}; ${worklet}; ${s.workers.length} Workers ever, all terminated; relaunch composites=${again.composites}`;
    });
    await run('worklet', async () => {
      if (workletSkip) return { skip: workletSkip };
      assert(workletChecks.length >= 2, `worklet release checked on close and pagehide: ${JSON.stringify(workletChecks)}`);
      return workletChecks.join('; ');
    });
    await run('endpoint', async () => {
      if (!result.info.crossOriginIsolated || !result.info.sharedArrayBuffer)
        return { skip: 'not cross-origin isolated / no SharedArrayBuffer: no Threads, no shared render Worker' };
      if (!fs.existsSync(BOIDS)) return { skip: 'test/binaries/dx-sdk/bin/boids.exe unavailable' };
      await ev(() => { window.WINE_THREADS = true; if (window.WineD3D) window.WineD3D.renderer = 'software'; });
      // --hold-guest withholds every render response from before Boids boots,
      // so the guest's own first GPU-stream kick (a request) parks it.
      if (HOLD_GUEST) await ev(() => { window.__lc.hold = () => true; });
      await launch('dx_boids', 'endpoint-boids', { settled: !HOLD_GUEST });
      // The guest's D3D device opens its endpoint on the process render Worker.
      await waitFor(() => { const w = window.__lcWine, m = w && w._renderWorkerManager;
        return m && m.ports.size > 0; }, null, 30000)
        .catch(async () => { throw new Error('Boids opened no render endpoint: ' + JSON.stringify(await ev(() => {
          const w = window.__lcWine, g = w && w.guestWorker;
          return { d3d: g && g.d3dStats, slices: g && g.sliceStats && g.sliceStats.slices,
            manager: !!(w && w._renderWorkerManager), ready: !!(w && w._renderWorkerManagerReady),
            renderer: window.WineD3D && window.WineD3D.renderer, workers: window.__lc.workers };
        }))); });
      const held = await ev(async holdAll => {
        const w = window.__lcWine, lc = window.__lc, bridge = w.hostCtx.sharedD3DIM;
        let own = -1;
        if (holdAll) lc.hold = () => true;
        else {
          // One unheld round trip opens the bridge's own endpoint through the
          // production path and proves the fence answers 1. Then withhold only
          // that endpoint's responses; the guest's D3D endpoint completes normally.
          const first = await bridge.call(0x20001, 0);
          if (first !== 1) throw new Error('render fence answered ' + first);
          own = (await bridge.endpoint).id;
          lc.hold = id => id === own;
        }
        const settled = { state: 'pending' };
        window.__lcPending = w.hostCtx.sharedD3DIM.call(0x20001, 0).then(
          v => { settled.state = 'resolved'; settled.value = v; },
          e => { settled.state = 'rejected'; settled.error = String(e && e.message || e); });
        window.__lcSettled = settled;
        const end = performance.now() + 10000;
        // --hold-guest waits for a guest-owned response too.
        while (lc.held.length < (holdAll ? 2 : 1) && performance.now() < end) await new Promise(r => setTimeout(r, 20));
        await new Promise(r => setTimeout(r, 100));
        return { held: lc.held.length, state: settled.state,
          renderWorkers: lc.workers.filter(r => r.url === 'd3d-render-worker.js' && !r.terminated).length,
          heldApis: lc.held.map(d => (w._renderWorkerManager.ports.get(d.endpointId) || {options: {}}).options.api) };
      }, HOLD_GUEST);
      result.info.heldApis = held.heldApis;
      assert(held.held >= 1, `the render Worker never answered the request (held=${held.held})`);
      assert.strictEqual(held.state, 'pending', 'withheld render-response must leave the request unresolved');
      assert.strictEqual(held.renderWorkers, 1, 'exactly one process render Worker');
      await ev(() => window.__lcWine.stop());
      await waitFor(() => window.__lcSettled.state !== 'pending' && window.__lcWine._renderWorkerRetired, null, 20000)
        .catch(async () => { throw new Error('shutdown did not settle: ' + JSON.stringify(await ev(() => {
          const w = window.__lcWine, m = w._renderWorkerManager;
          return { settled: window.__lcSettled, retired: w._renderWorkerRetired,
            retiring: !!w._renderWorkerRetirement, guestRetired: w._guestRuntimeRetired,
            guestError: String(w._guestRuntimeRetirementError || ''),
            error: String(w._renderWorkerRetirementError || ''), held: window.__lc.held.length,
            manager: m ? { stopped: m.stopped, ports: m.ports.size, closing: [...m.closing.keys()], pending: m.pending.size } : null,
            workers: window.__lc.workers };
        }))); });
      const settled = await ev(() => window.__lcSettled);
      const forced = await ev(() => !!window.__lcWine._guestRuntimeForced);
      // Pinned memory is host state (wine.memoryPinned) plus a status-line
      // warning, not only a log line: a released host must report neither.
      const pinned = await ev(() => ({ flag: window.__lcWine.memoryPinned || null,
        status: document.getElementById('status')?.dataset.memoryPinned || '' }));
      assert(!pinned.flag && !pinned.status, `memory reported pinned: ${JSON.stringify(pinned)}`);
      assert.strictEqual(settled.state, 'rejected', `pending request must reject at shutdown, got ${JSON.stringify(settled)}`);
      const s = await released('endpoint');
      // The withheld response now arrives after retirement.
      const late = await ev(async () => {
        const lc = window.__lc; lc.hold = false;
        const n = lc.held.length; for (const deliver of lc.held.splice(0)) deliver();
        await new Promise(r => setTimeout(r, 200));
        return { delivered: n, settled: window.__lcSettled.state, retirementError: String(window.__lcWine._renderWorkerRetirementError || '') };
      });
      assert.strictEqual(late.settled, 'rejected', 'late response must not resolve a retired request');
      assert.strictEqual(late.retirementError, '', 'render retirement reported an error');
      await ev(() => { window.WINE_THREADS = !!(self.crossOriginIsolated); });
      const again = await launch('sol', 'endpoint-relaunch');
      await ev(() => wineShell.stopAllApps());
      await released('endpoint-relaunch-close');
      return `pending rejected (${settled.error.slice(0, 60)}); guest-forced=${forced}; late=${late.delivered}; ${s.workers.length} Workers ever, all terminated; relaunch composites=${again.composites}`;
    });
    }
  } catch (error) {
    for (const c of CASES) if (!result.cases[c]) mark(c, 'FAIL', 'harness: ' + String(error && error.message || error).slice(0, 1500));
  } finally {
    await browser.close().catch(() => {});
  }
  return result;
}

(async () => {
  const shotDir = arg('screenshots');
  if (shotDir) fs.mkdirSync(shotDir, { recursive: true });
  const wasm = { 'build/wine-assembly.wasm': null, 'build/wine-assembly.compat.wasm': null };
  const server = await startStaticServer({ root: ROOT, cacheControl: 'no-cache', crossOriginIsolated: !NO_ISOLATION,
    // Fixture folders may be symlinks into a shared corpus checkout.
    allowedRealRoots: ['test/binaries', 'test/binaries/dx-sdk', 'test/binaries/entertainment-pack', 'fonts'].map(d => path.join(ROOT, d)).filter(d => fs.existsSync(d)),
    rewritePath: p => p.startsWith('/binaries/') ? '/test' + p : p,
    handleRequest(request, response) {
      const key = Object.keys(wasm).find(k => request.url.startsWith('/' + k));
      if (!key) return false;
      wasm[key] ||= compileSrcWasm(undefined, { tailCalls: key === 'build/wine-assembly.wasm' });
      response.writeHead(200, { 'Content-Type': 'application/wasm', 'Content-Length': wasm[key].length });
      response.end(wasm[key]);
      return true;
    } });
  const base = `http://127.0.0.1:${server.address().port}`;
  const results = [];
  try {
    for (const name of ENGINES) results.push(await runEngine(name, base, shotDir));
  } finally {
    server.closeAllConnections?.();
    server.close();
  }
  const all = results.flatMap(r => Object.values(r.cases).map(c => c.status));
  const summary = { engines: results, fail: all.filter(s => s === 'FAIL').length, skip: all.filter(s => s === 'SKIP').length,
    pass: all.filter(s => s === 'PASS').length };
  if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(summary, null, 2) + '\n');
  console.log('\nengine          ' + CASES.map(c => c.padEnd(10)).join(''));
  for (const r of results) console.log(r.engine.padEnd(16) + CASES.map(c => (r.cases[c] ? r.cases[c].status : '-').padEnd(10)).join(''));
  console.log(`\n${summary.pass} pass, ${summary.skip} skip, ${summary.fail} fail`);
  process.exit(summary.fail ? 1 : summary.skip ? SKIP : 0);
})().catch(error => { console.error(error); process.exit(1); });
