#!/usr/bin/env node
// Hold one app open in a real browser (Playwright WebKit or Chrome) so it can
// be driven live with tools/ctl.js through the dev-server agent hub, and log
// window.WinePerf snapshots on a fixed cadence while it runs.
//
//   node tools/web-hold.js --origin=http://127.0.0.1:PORT --app=deus_ex_demo \
//        --browser=webkit|chromium [--headful] [--query='debug&perf'] \
//        [--seconds=600] [--every=5] --out=scratch/runs/<id>/webkit-a
//   node tools/ctl.js --hub=http://127.0.0.1:PORT sessions      # find the page
//   node tools/ctl.js --hub=... -s ID key 27 / png F / eval CODE
//
// WHY: profile-web-frames.js is Chrome-only (it needs CDP for its CPU
// profile), and Safari automation is often not enabled, so a WebKit number
// had no harness. Playwright's WebKit is the JavaScriptCore proxy for Safari;
// quote it as that, never as Safari. The walk itself is driven from outside
// (ctl.js), so the same session serves "look, then act" navigation and the
// timed sample; touch OUT/stop to end early.
//
// Output in --out: console.log (page console), perf.ndjson (one line per
// --every seconds: wall time, os.loadavg, per-thread CPU ms of the browser's
// processes (`ps -M`, macOS), WinePerf.snapshot(), the guest main Worker's
// slice/round-trip/gap/RPC split, the render Worker's drain time and the
// page's rAF callback time), and final.png. Audio is zero-gained in the page (WebKit has no --mute-audio).
// Run your own dev server (tools/dev-server.js --port=N --isolate), never the
// shared :8080 one.
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find(x => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const ORIGIN = opt('origin', '');
const APP = opt('app', '');
const BROWSER = opt('browser', 'webkit');
const HEADFUL = argv.includes('--headful');
const QUERY = opt('query', 'debug&perf');
const SECONDS = Number(opt('seconds', '600'));
const EVERY = Number(opt('every', '5'));
const OUT = opt('out', '');
const CHROME = opt('chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
if (!ORIGIN || !APP || !OUT || !['webkit', 'chromium'].includes(BROWSER)) {
  console.error('usage: --origin=URL --app=ID --out=DIR [--browser=webkit|chromium] [--headful] [--query=Q] [--seconds=N] [--every=N]');
  process.exit(2);
}
fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
const load = () => os.loadavg().map(v => +v.toFixed(2));

// Runs in the page: zero-gain every connection to the audio destination.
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
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...a) { this.muted = true; return play.apply(this, a); };
}

// Runs in the page. Cumulative counters; a sample's split is the difference
// of two lines. main = the guest main thread's Worker: sliceMs (wall inside
// slices), rpcWaitMs (Atomics.wait on page answers), gpsSyncWaitMs (waiting
// for the render Worker to drain a SYNC kick). render = the GPU-stream render
// Worker's drainMs (executing records, WebGL calls included). threads = every
// other guest thread's slice wall time.
function workerTime() {
  const perf = window.WinePerf && window.WinePerf.snapshot ? window.WinePerf.snapshot() : null;
  // eslint-disable-next-line no-undef
  const apps = typeof runningApps !== 'undefined' ? runningApps : [];
  const wine = apps[0] && apps[0].wine;
  const raf = window.__holdRaf || null;
  if (!wine) return { perf, raf };
  const s = wine.guestWorker && wine.guestWorker.sliceStats;
  const main = s ? { slices: s.slices, sliceMs: s.guestMs, roundTripMs: s.roundTripMs, gapMs: s.gapMs, rpcSync: s.rpcSync, rpcWaitMs: s.rpcWaitMs || 0,
    gpsSyncs: s.gps ? s.gps.syncs : 0, gpsSyncWaitMs: s.gps ? s.gps.syncWaitMs : 0, ends: s.ends } : null;
  let render = null;
  const ctx = wine.hostCtx;
  for (const name of ['getD3dimBridge', 'getD3d9GpsBridge', 'getGlGpsBridge']) {
    try {
      const b = ctx && typeof ctx[name] === 'function' ? ctx[name]() : null;
      const st = b && b.device && b.device.stats;
      if (st) { render = { bridge: name, drainMs: st.drainMs, draws: st.draws, uploads: st.uploads,
        uploadBytes: st.uploadBytes, presents: st.presents, records: st.records, kicks: st.kicks,
        doorbellDrains: st.doorbellDrains, triangles: st.triangles, programs: st.programs,
        // The executor's own sync points: readPixels (readbacks, copyReads,
        // occlusion queries) and getError calls each stall the GPU pipeline.
        readbacks: st.readbacks, readbackBytes: st.readbackBytes, copyReads: st.copyReads || 0,
        copyDraws: st.copyDraws || 0, copyBlits: st.copyBlits || 0, occlusionQueries: st.occlusionQueries,
        glErrorChecks: st.glErrorChecks, glErrors: st.glErrors, clears: st.clears,
        programReuses: st.programReuses, counts: st.counts }; break; }
    } catch (_) {}
  }
  const tm = wine.threadManager || (wine.hostCtx && wine.hostCtx.threadManager);
  const threads = tm && tm.threads ? [...(tm.threads.values ? tm.threads.values() : tm.threads)]
    .map(t => ({ tid: t.tid, sliceMs: t.workerSliceMs || 0, slices: t.workerSlices || 0 })) : null;
  return { perf, main, render, threads, raf };
}

// Runs in the page: rAF callbacks timed (frames, total callback ms), the
// page main thread's per-frame work, which competes with the step loop.
function rafInit() {
  if (window.__holdRaf) return;
  const st = window.__holdRaf = { frames: 0, cbMs: 0 };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => raf(t => {
    const t0 = performance.now();
    try { return cb(t); } finally { st.cbMs += performance.now() - t0; st.frames++; }
  });
}

// Per-thread CPU time (user+system ms) of every process this run spawned,
// from `ps -M` (macOS) -- the load-immune half of the split: a Worker's
// slice wall time includes time descheduled on a loaded machine, its CPU
// time does not. Threads are keyed pid#index (ps -M lists them in a stable
// order); only threads past 500 ms are kept.
function threadCpu() {
  if (process.platform !== 'darwin') return null;
  const { execFileSync } = require('node:child_process');
  try {
    const kids = new Map();
    for (const line of execFileSync('ps', ['-A', '-o', 'pid=,ppid='], { encoding: 'utf8' }).trim().split('\n')) {
      const [pid, ppid] = line.trim().split(/\s+/).map(Number);
      if (!kids.has(ppid)) kids.set(ppid, []);
      kids.get(ppid).push(pid);
    }
    const all = [], todo = [process.pid];
    while (todo.length) { const p = todo.pop(); for (const k of kids.get(p) || []) { all.push(k); todo.push(k); } }
    if (!all.length) return null;
    const out = {}; let pid = 0, idx = 0;
    const ms = s => { const m = /^(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)$/.exec(s); return m ? ((+(m[1] || 0)) * 3600 + (+m[2]) * 60 + (+m[3])) * 1000 : 0; };
    const lines = execFileSync('ps', ['-M', '-p', all.join(',')], { encoding: 'utf8' }).split('\n').slice(1);
    for (const line of lines) {
      if (!line.trim()) continue;
      const head = /^\S+\s+(\d+)\s/.exec(line);
      if (head) { pid = +head[1]; idx = 0; } else idx++;
      const t = /\s(\d+:[\d:.]+)\s+(\d+:[\d:.]+)/.exec(line);
      if (!t) continue;
      const cpu = Math.round(ms(t[1]) + ms(t[2]));
      if (cpu > 500) out[`${pid}#${idx}`] = cpu;
    }
    return out;
  } catch (_) { return null; }
}

async function main() {
  const pw = require('playwright');
  const type = BROWSER === 'webkit' ? pw.webkit : pw.chromium;
  const launch = { headless: !HEADFUL };
  if (BROWSER === 'chromium') {
    launch.executablePath = CHROME;
    launch.args = ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--no-first-run', '--window-size=1100,950'];
    // --cdp-port=N lets tools/cdp-cpu-profile.js attach to the held page.
    const cdpPort = (process.argv.find(a => a.startsWith('--cdp-port=')) || '').slice(11);
    if (cdpPort) launch.args.push(`--remote-debugging-port=${cdpPort}`);
  }
  const browser = await type.launch(launch);
  const context = await browser.newContext({ viewport: { width: 1100, height: 820 } });
  await context.addInitScript(muteInit);
  await context.addInitScript(rafInit);
  await context.addInitScript(() => {
    try { if (localStorage.getItem('wine-assembly.threads') === null) localStorage.setItem('wine-assembly.threads', '1'); } catch (_) {}
  });
  const page = await context.newPage();
  const con = fs.createWriteStream(path.join(OUT, 'console.log'));
  const t0 = Date.now();
  const ts = () => ((Date.now() - t0) / 1000).toFixed(1);
  page.on('console', m => con.write(`[${ts()}] ${m.type()}: ${m.text().slice(0, 2000)}\n`));
  page.on('pageerror', e => con.write(`[${ts()}] PAGEERROR ${e.message}\n`));
  const url = `${ORIGIN}/index.html?app=${APP}${QUERY ? '&' + QUERY : ''}`;
  await page.goto(url, { waitUntil: 'load', timeout: 120000 });
  const meta = await page.evaluate(() => ({ ua: navigator.userAgent, isolated: !!self.crossOriginIsolated,
    hc: navigator.hardwareConcurrency }));
  console.log(JSON.stringify({ url, browser: BROWSER, headful: HEADFUL, ...meta, load: load() }));
  const perf = fs.createWriteStream(path.join(OUT, 'perf.ndjson'));
  const stop = path.join(OUT, 'stop');
  while ((Date.now() - t0) / 1000 < SECONDS && !fs.existsSync(stop)) {
    await wait(EVERY * 1000);
    const snap = await page.evaluate(workerTime).catch(e => ({ error: e.message }));
    perf.write(JSON.stringify({ t: +ts(), load: load(), cpu: threadCpu(), ...snap }) + '\n');
  }
  await page.screenshot({ path: path.join(OUT, 'final.png') }).catch(() => {});
  await browser.close();
  con.end(); perf.end();
}
main().catch(e => { console.error(e); process.exit(1); });
