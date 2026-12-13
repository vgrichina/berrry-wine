'use strict';
// Opt-in actual-browser integration. The caller owns finite native custody,
// resource admission and emulator locks. No retained run is a test dependency.
const fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const puppeteer = require('puppeteer');
const root = path.resolve(__dirname, '..'), output = process.env.EVIDENCE_DIR;
assert(output, 'EVIDENCE_DIR required'); fs.mkdirSync(output, { recursive: true });
const save = (name, data) => fs.writeFileSync(path.join(output, name + '.json'), JSON.stringify(data, null, 2));
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const fixture = require('./helpers/input-idle-pe.cjs');
const red = process.argv.includes('--expect-red');
const selected = process.argv.find(a => a.startsWith('--case='))?.slice(7);
const observed = !process.argv.includes('--off');
const reverted = new Map();
if (process.env.QUERY_WASM) {
  const bytes = fs.readFileSync(process.env.QUERY_WASM);
  reverted.set('build/wine-assembly.wasm', bytes);
  save('module-input', { path: process.env.QUERY_WASM, sha256: sha(bytes) });
}
const cases = ['console','gui','window','thread','self'].flatMap(mode => (mode==='self'?[false]:[false,true]).map(wide=>({name:mode+(wide?'-W':'-A'),mode,wide,invalidOnly:mode==='self'})));
let server, browser, profile, chromeClosed, activePage;
const errors = [], served = new Map(), inputs = new Map(), results = [];
async function runCase(test) {
  const page = activePage = await browser.newPage(), origin = 'http://127.0.0.1:' + server.address().port;
  const literals = [], consoles = [], pageErrors = [], apiTraces = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  page.on('console', m => { const s = m.text(); if (s.startsWith('[API] WaitForInputIdle')) apiTraces.push(s); if (s.startsWith('[5336-public] ')) literals.push(s.slice(14)); if (/5336|exited|ExitProcess|trapped|stopping|worker loop failed/.test(s)) consoles.push(s); });
  await page.setRequestInterception(true);
  page.on('request', req => { if (req.url().startsWith(origin + '/') || /^(about:|blob:|data:)/.test(req.url())) void req.continue(); else void req.abort(); });
  await page.evaluateOnNewDocument(observed => {
    window.__waTraceApiNames = observed ? new Set(['WaitForInputIdle','GetMessageA','PeekMessageA']) : new Set();
    const R = window.receipts5336 = { traces:[], hosts: [], rows: [], workers: [], links: [], slices: [], initialized: [], stopped: false };
    const Native = Worker;
    window.Worker = class extends Native {
      constructor(...args) {
        super(...args); R.workers.push(this);
        this.addEventListener('message', e => {
          const m = e.data;
          if (m?.t === 'sliceDone' && observed && R.slices.length < 128) {
            R.slices.push({ owner: this.owner5336, seq: m.seq, eipZero: !m.eip, yield: m.yield, threadReturned: m.threadReturned, returnedDWORD: m.returnedDWORD, pending: !!m.threadSendPending, trapped: m.trapped || null });
          }

        });
      }
      postMessage(m, ...args) {
        if (m?.t === 'init') { if (!!(m.forwardGuestLogs || m.forwardGlLogs) !== observed) throw Error('actual tracing mode mismatch'); this.owner5336 = { slot: m.slot, endpoint: m.endpointIdentity }; }
        if (m?.t === 'initGuestThread') R.initialized.push({ ...this.owner5336, tid: m.tid + 1 });
        return super.postMessage(m, ...args);
      }
      terminate() { this.terminated5336 = true; return super.terminate(); }
    };
  }, observed);
  await page.goto(origin + '/index.html', { waitUntil: 'load', timeout: 45000 });
  await page.waitForFunction(() => typeof launchApp === 'function');
  await page.evaluate(test => {
    const R = receipts5336, init = WineAssembly.prototype.init, stop = WineAssembly.prototype.stop;
    const createEvent = ThreadManager.prototype.createEvent;
    ThreadManager.prototype.createEvent = function(manual, initial, name) {
      const handle = Reflect.apply(createEvent, this, [manual, initial, name]);
      if (name?.startsWith('5336:')) {
        if (!handle) throw Error('public marker allocation failed');

        console.log('[5336-public] ' + name.slice(5));

      }
      return handle;
    };
    WineAssembly.prototype.init = function(...args) {
      R.hosts.push(this); if (!window.fixture5336) window.fixture5336 = this;
      const log = this.logToUI;
      this.logToUI = function(message, ...rest) {
        if (/WaitForInputIdle/.test(message)) R.traces.push(message);
        if (/exited|fatal:|stopping|worker loop failed|guest main thread is running/.test(message)) R.rows.push({ message, pid: this.processId, root: this === fixture5336, exitCode: this._exitCode ?? null, running: this.running, main: this.threadManager?._mainThreadState.state, threads: [...(this.threadManager?.threads || [])].map(([, t]) => ({ tid: t.tid + 1, state: t.state, exitCode: t.exitCode ?? null })) });
        return Reflect.apply(log, this, [message, ...rest]);
      };
      return Reflect.apply(init, this, args);
    };
    WineAssembly.prototype.stop = function(...args) {
      const backend = this.guestWorker || this.threadManager?.workerBackend;
      for (const link of [backend?.link, ...[...(backend?.threadLinks || [])].map(([, l]) => l), ...[...(backend?._retirementLinks || [])]]) if (link && !R.links.includes(link)) R.links.push(link);
      return Reflect.apply(stop, this, args);
    };
    apps.authored5336 = { expandedWorkerCodeCache: true, exe: 'binaries/' + test.name + '.exe', files: !test.invalidOnly ? [{ url: 'binaries/child-' + test.name + '.exe', vfsPath: 'c:\\CHILD.EXE' }] : [], requiredFiles: true, spawnProcesses: true };
    document.querySelector('#app-select').add(new Option('Authored WaitForInputIdle contract', 'authored5336'));
  }, test);
  await page.select('#app-select', 'authored5336');
  await page.evaluate(() => { void launchApp(); });
  try {
    const end = Date.now() + 45000;
    while (!(await page.evaluate(() => fixture5336?._stopped)) && !literals.some(s=>s.startsWith('FAIL:'))) {
      assert(Date.now()<end, 'public completion missing');
      await new Promise(ok=>setTimeout(ok,20));
    }
    const state = await page.evaluate(() => ({ traces:receipts5336.traces, rows:receipts5336.rows, slices:receipts5336.slices, initialized:receipts5336.initialized,
      rootRunning:fixture5336.running, process:{exited:fixture5336._processObject.exited,code:fixture5336._processObject.exitCode} }));
    save(test.name+'-outcome', {name:test.name,...state,literals,consoles,pageErrors,apiTraces});
    results.push({name:test.name,...state,literals});
    assert.equal(pageErrors.length,0);
    assert(observed ? apiTraces.length>0 : apiTraces.length===0, 'actual API trace on/off');
    assert(!state.rows.some(r=>/fatal:|trapped|worker loop failed/.test(r.message)), 'no runtime fatal allowed');
    assert(state.rows.some(r=>r.root && /guest main thread is running in a Worker/.test(r.message)), 'actual root Worker required');
    if (!test.invalidOnly) assert(state.rows.some(r=>!r.root && /guest main thread is running in a Worker/.test(r.message)), 'actual child Worker required');
    const failure=literals.find(s=>s.startsWith('FAIL:'));
    if(red) { assert(!literals.includes('done')); assert.equal(state.process.code,254); assert(failure, 'expected authored failure'); }
    else {
      assert(!failure, literals.join('\n'));
      assert(literals.includes('done')); assert.equal(state.process.code,0);

    }
  } catch (error) {
    save(test.name + '-failure', { error: error.stack, cause: error.cause?.stack || null, literals, consoles, pageErrors,
      state: await page.evaluate(() => ({ rows: receipts5336.rows, running: fixture5336?.running, stopped: fixture5336?._stopped, main: fixture5336?.threadManager?._mainThreadState.state })) });
    throw error;
  } finally {
    // Stop and join every owned runtime before closing this finite page scope.
    const closure = await page.evaluate(async () => {
      const R = receipts5336;
      for (const h of R.hosts) h.stop();
      const end = Date.now() + 20000;
      while ((R.hosts.some(h => h.memory) || R.links.some(l => !l._retirementComplete)) && Date.now() < end) await new Promise(ok => setTimeout(ok, 20));
      return { hosts: R.hosts.map(h => ({ memoryReleased: !h.memory, pinned: !!h.memoryPinned, retirement: h._guestRuntimeStopResult ?? null })), links: R.links.map(l => ({ slot: l.slot, endpoint: l.endpointIdentity, retired: l._retirementComplete, pending: l._pending?.size ?? 0 })), workers: R.workers.map(w => ({ owner: w.owner5336, terminated: !!w.terminated5336 })) };
    });
    save(test.name + '-closure', closure);
    assert(closure.hosts.every(h => h.memoryReleased && !h.pinned), 'Stop memory ACK required');
    assert(closure.links.every(l => l.retired), 'guest link retirement ACK required');
    assert(closure.workers.every(w => w.terminated), 'every created Worker terminated');
    await page.close(); activePage = null;
  }
}
async function main() {
  assert.equal(process.versions.node.split('.')[0], '24');
  const chosen = cases.filter(t => !selected || t.name === selected);
  assert(chosen.length);
  for (const t of chosen) {
    inputs.set('binaries/' + t.name + '.exe', fixture(t));
    if (!t.invalidOnly) inputs.set('binaries/child-' + t.name + '.exe', fixture({ ...t, child: true }));
  }
  for (const [file, pe] of inputs) fs.writeFileSync(path.join(output, path.basename(file)), pe);
  server = http.createServer((req, res) => {
    const file = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).slice(1) || 'index.html';
    const headers = { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cache-Control': 'no-store' };
    try {
      assert(!file.split('/').includes('..'));
      assert(!/(?:^|\/)binaries\//.test(file) || inputs.has(file), 'authored inputs only');
      const bytes = inputs.get(file) || reverted.get(file) || (file === 'api/auth/user' ? Buffer.from('{"user":null}') : fs.readFileSync(path.join(root, file)));
      const hash = sha(bytes); if (served.has(file)) assert.equal(served.get(file), hash, 'source changed during browser scope'); served.set(file, hash);
      res.writeHead(200, { ...headers, 'Content-Type': file.endsWith('.html') ? 'text/html' : file.endsWith('.js') ? 'text/javascript' : file.endsWith('.wasm') ? 'application/wasm' : file.endsWith('.json') ? 'application/json' : 'application/octet-stream' }); res.end(bytes);
    } catch { res.writeHead(404, headers); res.end(); }
  });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok));
  profile = fs.mkdtempSync('/tmp/exitcode-query5336-');
  browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: false, defaultViewport: null, userDataDir: profile,
    handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false, protocolTimeout: 10000,
    args: ['--no-sandbox', '--no-first-run', '--disable-dev-shm-usage', '--disable-background-networking', '--disable-component-update', '--disable-sync'] });
  const child = browser.process(); save('chrome', { pid: child.pid, args: child.spawnargs, profile });
  chromeClosed = new Promise(ok => child.once('close', (code, signal) => { save('chrome-terminal', { code, signal }); ok(); }));
  child.stdout?.resume(); child.stderr?.resume();
  for (const test of chosen) { await runCase(test); console.log('PASS', test.name, observed ? 'observed' : 'ordinary'); }
  save('cases', results.map(r => ({ name: r.name, literals: r.literals, process: r.process, rows: r.rows })));
}
main().catch(error => { save('failure', { error: error.stack, cause: error.cause?.stack || null, errors }); process.exitCode = 1; }).finally(async () => {
  if (activePage && !activePage.isClosed()) await activePage.close();
  if (browser) { await browser.close(); await chromeClosed; }
  if (server) await new Promise(ok => server.close(ok));
  if (profile) fs.rmSync(profile, { recursive: true, force: true });
  save('served', Object.fromEntries(served)); save('closure', { profileRemoved: !profile || !fs.existsSync(profile), errors });
});
