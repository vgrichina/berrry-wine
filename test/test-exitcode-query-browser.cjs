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
const fixture = require('./helpers/exitcode-query-pe.cjs');
const red = process.argv.includes('--expect-red'), children = process.argv.includes('--children');
const selected = process.argv.find(a => a.startsWith('--case='))?.slice(7);
const observed = !process.argv.includes('--off');
// Serve the exact committed production files without mutating the shared tree.
// This is an independently authored PE control of the production reversion.
const revert = process.argv.find(a => a.startsWith('--revert='))?.slice(9);
const reverted = new Map();
// Test-only, exact query mutations; never write production source.
const mutant = process.env.QUERY_MUTANT;
if (mutant) {
  const file = mutant === 'caller-main' ? 'host.js' : 'lib/thread-manager.js';
  let source = fs.readFileSync(path.join(root, file), 'utf8');
  if (mutant === 'caller-main') {
    const from = 'self.threadManager?.queryExitCodeThread(pid, arg)';
    assert.equal(source.split(from).length, 2);
    source = source.replace(from, 'self.threadManager?.queryExitCodeThread(pid, 1)');
  } else if (mutant === 'ignore-close') {
    const from = 'const closed = handle !== 0xfffffffe && !this._threadHandleAliases.has(handle) && t?.handleClosed;';
    assert.equal(source.split(from).length, 2);
    source = source.replace(from, 'const closed = false;');
  } else {
    assert.equal(mutant, 'truncate-code');
    const from = "code: t.state === 'exited' ? t.exitCode >>> 0 : 259";
    assert.equal(source.split(from).length, 2);
    source = source.replace(from, "code: t.state === 'exited' ? (t.exitCode & 255) : 259");
  }
  reverted.set(file, Buffer.from(source));
  save('mutant', { mutant, file, sha256: sha(Buffer.from(source)) });
}
if (process.env.QUERY_WASM) {
  const bytes = fs.readFileSync(process.env.QUERY_WASM);
  reverted.set('build/wine-assembly.wasm', bytes);
  save('module-input', { path: process.env.QUERY_WASM, sha256: sha(bytes) });
}
if (revert) {
  assert(/^[a-f0-9]{40}$/.test(revert), 'exact Git revision required');
  for (const file of ['host.js', 'lib/thread-manager.js']) reverted.set(file,
    require('node:child_process').execFileSync('git', ['show', revert + ':' + file], { cwd: root }));
  save('reversion', { revision: revert, files: Object.fromEntries([...reverted].map(([f, b]) => [f, sha(b)])) });
}
const cases = children ? [0,37,259,0xfedcba98].map(code => ({ name:'child'+code, code, mode:'parent' })) : [
  ...['process-pseudo','thread-pseudo','process-invalid','thread-invalid'].map(mode=>({name:mode,mode})),
  {name:'matrix', mode:'matrix', siblings:15, code:0xfedcba98},
  {name:'reuse', mode:'reuse'},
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
  page.on('console', m => { const s = m.text(); if (s.startsWith('[5252-public] ')) literals.push(s.slice(14)); if (/5252|exited|ExitProcess|trapped|stopping|worker loop failed/.test(s)) consoles.push(s); });
  await page.setRequestInterception(true);
  page.on('request', req => { if (req.url().startsWith(origin + '/') || /^(about:|blob:|data:)/.test(req.url())) void req.continue(); else void req.abort(); });
  await page.evaluateOnNewDocument((observed, cancel) => {
    const R = window.receipts5252 = { hosts: [], rows: [], workers: [], links: [], slices: [], initialized: [], cancel, stopped: false, late: null };
    const Native = Worker;
    window.Worker = class extends Native {
      constructor(...args) {
        super(...args); R.workers.push(this);
        this.addEventListener('message', e => {
          const m = e.data;
          if (m?.t === 'sliceDone' && observed && R.slices.length < 128) {
            R.slices.push({ owner: this.owner5252, seq: m.seq, eipZero: !m.eip, yield: m.yield, threadReturned: m.threadReturned, returnedDWORD: m.returnedDWORD, pending: !!m.threadSendPending, trapped: m.trapped || null });
          }
          if (m?.t === 'sliceDone' && m.yield === 2 && this.owner5252?.slot === 0) {
            R.late = { worker: this, data: m };
            if (R.cancel && !R.stopped) { R.stopped = true; fixture5252.stop(); }
          }
        });
      }
      postMessage(m, ...args) {
        if (m?.t === 'init') { if (m.forwardGuestLogs || m.forwardGlLogs) throw Error('API/stack tracing must stay off'); this.owner5252 = { slot: m.slot, endpoint: m.endpointIdentity }; }
        if (m?.t === 'initGuestThread') R.initialized.push({ ...this.owner5252, tid: m.tid + 1 });
        return super.postMessage(m, ...args);
      }
      terminate() { this.terminated5252 = true; return super.terminate(); }
    };
  }, observed, !!test.cancel);
  await page.goto(origin + '/index.html', { waitUntil: 'load', timeout: 45000 });
  await page.waitForFunction(() => typeof launchApp === 'function');
  await page.evaluate(test => {
    const R = receipts5252, init = WineAssembly.prototype.init, stop = WineAssembly.prototype.stop;
    const createEvent = ThreadManager.prototype.createEvent;
    ThreadManager.prototype.createEvent = function(manual, initial, name) {
      const handle = Reflect.apply(createEvent, this, [manual, initial, name]);
      if (name?.startsWith('5252:')) {
        if (!handle) throw Error('public marker allocation failed');
        console.log('[5252-public] ' + name.slice(5));
        const h = R.hosts.find(h => h.threadManager === this);
        if (name.startsWith('5252:continued:') && (!h.running || h._processObject.exited)) throw Error('process completed while sibling live');
      }
      return handle;
    };
    WineAssembly.prototype.init = function(...args) {
      R.hosts.push(this); if (!window.fixture5252) window.fixture5252 = this;
      const log = this.logToUI;
      this.logToUI = function(message, ...rest) {
        if (/exited|fatal:|stopping|worker loop failed|guest main thread is running/.test(message)) R.rows.push({ message, pid: this.processId, root: this === fixture5252, exitCode: this._exitCode ?? null, running: this.running, main: this.threadManager?._mainThreadState.state, threads: [...(this.threadManager?.threads || [])].map(([, t]) => ({ tid: t.tid + 1, state: t.state, exitCode: t.exitCode ?? null })) });
        return Reflect.apply(log, this, [message, ...rest]);
      };
      return Reflect.apply(init, this, args);
    };
    WineAssembly.prototype.stop = function(...args) {
      const backend = this.guestWorker || this.threadManager?.workerBackend;
      for (const link of [backend?.link, ...[...(backend?.threadLinks || [])].map(([, l]) => l), ...[...(backend?._retirementLinks || [])]]) if (link && !R.links.includes(link)) R.links.push(link);
      return Reflect.apply(stop, this, args);
    };
    apps.authored5252 = { expandedWorkerCodeCache: true, exe: 'binaries/' + test.name + '.exe', files: test.mode === 'parent' ? [{ url: 'binaries/child-' + test.name + '.exe', vfsPath: 'c:\\CHILD.EXE' }] : [], requiredFiles: true, spawnProcesses: true };
    document.querySelector('#app-select').add(new Option('Authored ExitThread contract', 'authored5252'));
  }, test);
  await page.select('#app-select', 'authored5252');
  await page.evaluate(() => { void launchApp(); });
  try {
    const end = Date.now() + 45000;
    while (!literals.includes('done') && !literals.some(s=>s.startsWith('FAIL:'))) {
      assert(Date.now()<end, 'public completion missing');
      await new Promise(ok=>setTimeout(ok,20));
    }
    if (!red && test.mode === 'matrix' && !literals.some(s=>s.startsWith('FAIL:')))
      await until(page, () => fixture5252._processObject.exited);
    const state = await page.evaluate(() => ({ rows:receipts5252.rows, initialized:receipts5252.initialized,
      rootRunning:fixture5252.running, process:{exited:fixture5252._processObject.exited,code:fixture5252._processObject.exitCode} }));
    save(test.name+'-outcome', {name:test.name,...state,literals,consoles,pageErrors});
    results.push({name:test.name,...state,literals});
    assert.equal(pageErrors.length,0);
    assert(state.rows.some(r=>/guest main thread is running in a Worker/.test(r.message)));
    const failure=literals.find(s=>s.startsWith('FAIL:'));
    if(red) assert(failure, 'independent control must fail on baseline');
    else {
      assert(!failure, literals.join('\n'));
      assert(literals.includes('done'));
      if(test.mode==='matrix') {
        assert.equal(state.process.code, test.code >>> 0);
        for(let tid=1;tid<=16;tid++) assert(literals.includes('TID:'+tid));
        for(let tid=2;tid<=16;tid++) assert(literals.includes('own-current:'+tid));
        assert.deepEqual(state.initialized.map(r=>r.tid).sort((a,b)=>a-b),Array.from({length:15},(_,i)=>i+2));
      }
      if(test.mode==='reuse') {
        assert.equal(state.initialized.length,3);
        assert.equal(new Set(state.initialized.map(r=>r.slot)).size,1,'retired Worker slot must actually be reused');
        assert.equal(new Set(state.initialized.map(r=>r.endpoint)).size,3,'each generation needs a fresh Worker endpoint');
      }
    }
  } catch (error) {
    save(test.name + '-failure', { error: error.stack, cause: error.cause?.stack || null, literals, consoles, pageErrors,
      state: await page.evaluate(() => ({ rows: receipts5252.rows, running: fixture5252?.running, stopped: fixture5252?._stopped, main: fixture5252?.threadManager?._mainThreadState.state })) });
    throw error;
  } finally {
    // Closure is performed even when a test assertion closes the runtime scope.
    // After this call there are no new guest commands; late reply replay below
    // is a page-owned delivery to the retired production WorkerLink only.
    const closure = await page.evaluate(async () => {
      const R = receipts5252;
      for (const h of R.hosts) h.stop();
      const end = Date.now() + 20000;
      while ((R.hosts.some(h => h.memory) || R.links.some(l => !l._retirementComplete)) && Date.now() < end) await new Promise(ok => setTimeout(ok, 20));
      const before = R.rows.length;
      if (R.late) R.late.worker.dispatchEvent(new MessageEvent('message', { data: R.late.data }));
      await Promise.resolve();
      return { hosts: R.hosts.map(h => ({ memoryReleased: !h.memory, pinned: !!h.memoryPinned, retirement: h._guestRuntimeStopResult ?? null })), links: R.links.map(l => ({ slot: l.slot, endpoint: l.endpointIdentity, retired: l._retirementComplete, pending: l._pending?.size ?? 0 })), workers: R.workers.map(w => ({ owner: w.owner5252, terminated: !!w.terminated5252 })), lateReplyIgnored: R.rows.length === before };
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
  const chosen = cases.filter(t => (!selected || t.name === selected));
  assert(chosen.length);
  for (const t of chosen) {
    inputs.set('binaries/' + t.name + '.exe', fixture(t));
    if (t.mode === 'parent') inputs.set('binaries/child-' + t.name + '.exe', fixture({ ...t, mode: 'child', siblings: 0 }));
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
  profile = fs.mkdtempSync('/tmp/exitcode-query5252-');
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
