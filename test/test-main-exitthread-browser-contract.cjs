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
const fixture = require('./helpers/main-exitthread-pe.cjs');
const red = process.argv.includes('--expect-red'), children = process.argv.includes('--children');
const selected = process.argv.find(a => a.startsWith('--case='))?.slice(7);
const observed = !process.argv.includes('--off');
// Serve the exact committed production files without mutating the shared tree.
// This is an independently authored PE control of the production reversion.
const revert = process.argv.find(a => a.startsWith('--revert='))?.slice(9);
const reverted = new Map();
if (revert) {
  assert(/^[a-f0-9]{40}$/.test(revert), 'exact Git revision required');
  for (const file of ['host.js', 'lib/thread-manager.js']) reverted.set(file,
    require('node:child_process').execFileSync('git', ['show', revert + ':' + file], { cwd: root }));
  save('reversion', { revision: revert, files: Object.fromEntries([...reverted].map(([f, b]) => [f, sha(b)])) });
}
const cases = children ? [
  { name: 'child0', code: 0, mode: 'parent' }, { name: 'child37', code: 37, mode: 'parent' },
  { name: 'child259', code: 259, mode: 'parent' },
  { name: 'child-sibling', code: 37, siblings: 1, mode: 'parent' },
] : [
  { name: 'main0', code: 0 }, { name: 'main37', code: 37 }, { name: 'main259', code: 259 },
  { name: 'one', siblings: 1 }, { name: 'fifteen', siblings: 15 },
  { name: 'late-spawn', siblings: 1, mode: 'spawn', lateSpawn: true },
  { name: 'return', siblings: 1, mode: 'return' }, { name: 'last259', siblings: 1, lastCode: 259 },
  { name: 'secondary-exit', siblings: 1, mode: 'secondary' },
  { name: 'secondary-return', siblings: 1, mode: 'secondary-return' },
  { name: 'process0', code: 0, mode: 'process' }, { name: 'process23', code: 23, mode: 'process' },
  { name: 'terminate29', code: 29, mode: 'terminate' },
  { name: 'process-sibling', code: 23, siblings: 1, mode: 'process' },
  { name: 'stop', siblings: 1, mode: 'pending', stop: true },
  { name: 'cancel', siblings: 1, mode: 'pending', cancel: true },
];
let server, browser, profile, chromeClosed, activePage;
const errors = [], served = new Map(), inputs = new Map(), results = [];
// Keep each CDP evaluation synchronous: Puppeteer's waitForFunction awaits a
// poller promise under the shorter protocol timeout, even when its own public
// completion timeout is 45s. Poll the same scalar condition within that bound.
async function until(page, predicate) {
  const end = Date.now() + 45000;
  while (!(await page.evaluate(predicate))) {
    assert(Date.now() < end, 'public lifecycle condition timed out');
    await new Promise(ok => setTimeout(ok, 20));
  }
}
async function runCase(test) {
  const page = activePage = await browser.newPage(), origin = 'http://127.0.0.1:' + server.address().port;
  const literals = [], consoles = [], pageErrors = [];
  page.on('pageerror', e => pageErrors.push(String(e)));
  page.on('console', m => { const s = m.text(); if (s.startsWith('[5232-public] ')) literals.push(s.slice(14)); if (/5232|exited|ExitProcess|trapped|stopping|worker loop failed/.test(s)) consoles.push(s); });
  await page.setRequestInterception(true);
  page.on('request', req => { if (req.url().startsWith(origin + '/') || /^(about:|blob:|data:)/.test(req.url())) void req.continue(); else void req.abort(); });
  await page.evaluateOnNewDocument((observed, cancel) => {
    const R = window.receipts5232 = { hosts: [], rows: [], workers: [], links: [], slices: [], initialized: [], cancel, stopped: false, late: null };
    const Native = Worker;
    window.Worker = class extends Native {
      constructor(...args) {
        super(...args); R.workers.push(this);
        this.addEventListener('message', e => {
          const m = e.data;
          if (m?.t === 'sliceDone' && observed && R.slices.length < 128) {
            R.slices.push({ owner: this.owner5232, seq: m.seq, eipZero: !m.eip, yield: m.yield, threadReturned: m.threadReturned, returnedDWORD: m.returnedDWORD, pending: !!m.threadSendPending, trapped: m.trapped || null });
          }
          if (m?.t === 'sliceDone' && m.yield === 2 && this.owner5232?.slot === 0) {
            R.late = { worker: this, data: m };
            if (R.cancel && !R.stopped) { R.stopped = true; fixture5232.stop(); }
          }
        });
      }
      postMessage(m, ...args) {
        if (m?.t === 'init') { if (m.forwardGuestLogs || m.forwardGlLogs) throw Error('API/stack tracing must stay off'); this.owner5232 = { slot: m.slot, endpoint: m.endpointIdentity }; }
        if (m?.t === 'initGuestThread') R.initialized.push({ ...this.owner5232, tid: m.tid + 1 });
        return super.postMessage(m, ...args);
      }
      terminate() { this.terminated5232 = true; return super.terminate(); }
    };
  }, observed, !!test.cancel);
  await page.goto(origin + '/index.html', { waitUntil: 'load', timeout: 45000 });
  await page.waitForFunction(() => typeof launchApp === 'function');
  await page.evaluate(test => {
    const R = receipts5232, init = WineAssembly.prototype.init, stop = WineAssembly.prototype.stop;
    const createEvent = ThreadManager.prototype.createEvent;
    ThreadManager.prototype.createEvent = function(manual, initial, name) {
      const handle = Reflect.apply(createEvent, this, [manual, initial, name]);
      if (name?.startsWith('5232:')) {
        if (!handle) throw Error('public marker allocation failed');
        console.log('[5232-public] ' + name.slice(5));
        const h = R.hosts.find(h => h.threadManager === this);
        if (name.startsWith('5232:continued:') && (!h.running || h._processObject.exited)) throw Error('process completed while sibling live');
      }
      return handle;
    };
    WineAssembly.prototype.init = function(...args) {
      R.hosts.push(this); if (!window.fixture5232) window.fixture5232 = this;
      const log = this.logToUI;
      this.logToUI = function(message, ...rest) {
        if (/exited|fatal:|stopping|worker loop failed|guest main thread is running/.test(message)) R.rows.push({ message, pid: this.processId, root: this === fixture5232, exitCode: this._exitCode ?? null, running: this.running, main: this.threadManager?._mainThreadState.state, threads: [...(this.threadManager?.threads || [])].map(([, t]) => ({ tid: t.tid + 1, state: t.state, exitCode: t.exitCode ?? null })) });
        return Reflect.apply(log, this, [message, ...rest]);
      };
      return Reflect.apply(init, this, args);
    };
    WineAssembly.prototype.stop = function(...args) {
      const backend = this.guestWorker || this.threadManager?.workerBackend;
      for (const link of [backend?.link, ...[...(backend?.threadLinks || [])].map(([, l]) => l), ...[...(backend?._retirementLinks || [])]]) if (link && !R.links.includes(link)) R.links.push(link);
      return Reflect.apply(stop, this, args);
    };
    apps.authored5232 = { expandedWorkerCodeCache: true, exe: 'binaries/' + test.name + '.exe', files: test.mode === 'parent' ? [{ url: 'binaries/child-' + test.name + '.exe', vfsPath: 'c:\\CHILD.EXE' }] : [], requiredFiles: true, spawnProcesses: true };
    document.querySelector('#app-select').add(new Option('Authored ExitThread contract', 'authored5232'));
  }, test);
  await page.select('#app-select', 'authored5232');
  await page.evaluate(() => { void launchApp(); });
  try {
    if (test.cancel) await until(page, () => receipts5232.stopped);
    else if (test.stop) {
      await until(page, () => fixture5232.threadManager?._mainThreadState.state === 'exited' && fixture5232.threadManager.hasLiveThreads());
      const pending = await page.evaluate(() => ({ running: fixture5232.running, exited: fixture5232._processObject.exited, code: fixture5232._exitCode ?? null }));
      assert.deepEqual(pending, { running: true, exited: false, code: null }); save(test.name + '-pending', pending);
    } else if (test.mode === 'parent' || test.mode?.startsWith('secondary')) {
      const end = Date.now() + 45000;
      while (!literals.includes(test.mode === 'parent' ? 'parent:done' : 'secondary:done')) {
        assert(Date.now() < end, 'public completion literal missing');
        const failed = await page.evaluate(() => receipts5232.rows.some(r => r.root && /fatal:|stopping|Program exited|Process exited/.test(r.message)));
        assert(!failed, 'root completed before independent control');
        await new Promise(ok => setTimeout(ok, 20));
      }
    } else await until(page, () => receipts5232.rows.some(r => r.root && /fatal:|stopping|Program exited|Process exited/.test(r.message)));
    const state = await page.evaluate(() => ({ rows: receipts5232.rows, slices: receipts5232.slices, initialized: receipts5232.initialized, rootRunning: fixture5232.running, process: { exited: fixture5232._processObject.exited, code: fixture5232._processObject.exitCode }, main: fixture5232.threadManager?._mainThreadState.state }));
    const result = { name: test.name, observed, ...state, literals, consoles, pageErrors }; save(test.name + '-outcome', result); results.push(result);
    assert.equal(pageErrors.length, 0, pageErrors.join('\n'));
    assert(state.rows.some(r => /guest main thread is running in a Worker/.test(r.message)), 'actual browser Worker required');
    assert(literals.includes('TID:1'), 'actual main TID literal');
    assert(!literals.some(s => s.startsWith('FAIL:') || s.startsWith('ERROR:')), literals.join('\n'));
    if (red) assert(state.rows.some(r => /yield 2 .*stopping/.test(r.message)), 'baseline unsupported yield2 reproduced');
    else if (!test.cancel) {
      assert(!state.rows.some(r => /fatal:|stopping|worker loop failed/.test(r.message)), JSON.stringify(state.rows));
      if (test.mode === 'parent' || test.mode?.startsWith('secondary') || test.stop) assert(state.rootRunning, 'root must remain live');
      else {
        assert.equal(state.process.code, test.siblings && !['process', 'terminate'].includes(test.mode) ? test.lastCode ?? 41 : test.code ?? 37);
        if (!['process', 'terminate'].includes(test.mode)) {
          const terminal = state.rows.find(r => r.root && /Process exited \(last thread\)/.test(r.message));
          assert(terminal && terminal.main === 'exited', 'explicit main exit completed');
          assert(terminal.threads.every(t => t.state === 'exited'), 'no root completion while siblings live');
        }
      }
      if (test.siblings) {
        const count = test.siblings + (test.lateSpawn ? 1 : 0);
        for (let tid = 2; tid <= count + 1; tid++) assert(literals.includes('TID:' + tid), 'actual guest TID ' + tid);
        assert.deepEqual(state.initialized.map(r => r.tid).sort((a,b) => a-b), Array.from({ length: count }, (_, i) => i + 2));
        if (test.lateSpawn) assert(literals.includes('late:joined'));
      }
    }
  } catch (error) {
    save(test.name + '-failure', { error: error.stack, cause: error.cause?.stack || null, literals, consoles, pageErrors,
      state: await page.evaluate(() => ({ rows: receipts5232.rows, running: fixture5232?.running, stopped: fixture5232?._stopped, main: fixture5232?.threadManager?._mainThreadState.state })) });
    throw error;
  } finally {
    // Closure is performed even when a test assertion closes the runtime scope.
    // After this call there are no new guest commands; late reply replay below
    // is a page-owned delivery to the retired production WorkerLink only.
    const closure = await page.evaluate(async () => {
      const R = receipts5232;
      for (const h of R.hosts) h.stop();
      const end = Date.now() + 20000;
      while ((R.hosts.some(h => h.memory) || R.links.some(l => !l._retirementComplete)) && Date.now() < end) await new Promise(ok => setTimeout(ok, 20));
      const before = R.rows.length;
      if (R.late) R.late.worker.dispatchEvent(new MessageEvent('message', { data: R.late.data }));
      await Promise.resolve();
      return { hosts: R.hosts.map(h => ({ memoryReleased: !h.memory, pinned: !!h.memoryPinned, retirement: h._guestRuntimeStopResult ?? null })), links: R.links.map(l => ({ slot: l.slot, endpoint: l.endpointIdentity, retired: l._retirementComplete, pending: l._pending?.size ?? 0 })), workers: R.workers.map(w => ({ owner: w.owner5232, terminated: !!w.terminated5232 })), lateReplyIgnored: R.rows.length === before };
    });
    save(test.name + '-closure', closure);
    assert(closure.hosts.every(h => h.memoryReleased && !h.pinned), 'Stop memory ACK required');
    assert(closure.links.every(l => l.retired), 'guest link retirement ACK required');
    assert(closure.workers.every(w => w.terminated), 'every created Worker terminated');
    assert(closure.lateReplyIgnored, 'retired reply cannot complete root');
    await page.close(); activePage = null;
  }
}
async function main() {
  assert.equal(process.versions.node.split('.')[0], '24');
  const chosen = cases.filter(t => (!red || t.name === 'main37') && (!selected || t.name === selected));
  assert(chosen.length);
  for (const t of chosen) {
    inputs.set('binaries/' + t.name + '.exe', fixture(t));
    if (t.mode === 'parent') inputs.set('binaries/child-' + t.name + '.exe', fixture({ ...t, mode: 'child' }));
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
  profile = fs.mkdtempSync('/tmp/main-exitthread5232-');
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
