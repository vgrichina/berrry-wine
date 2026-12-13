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
const fixture = require('./helpers/createprocess-suspended-pe.cjs');
const red = process.argv.includes('--expect-red');
const selected = process.argv.find(a => a.startsWith('--case='))?.slice(7);
const group=process.argv.find(a=>a.startsWith('--group='))?.slice(8);
const observed = !process.argv.includes('--off');
// Mutations and exact function reversions are served only to fresh scopes.
const reverted = new Map();
const variant = process.env.SUSPEND_VARIANT;
if (variant) {
 let source=fs.readFileSync(path.join(root,'host.js'),'utf8');
 if(variant==='count-zero') source=source.replace('suspendCount: (creationFlags & 4) ? 1 : 0','suspendCount: 0');
 else if(variant==='reset-bind') source=source.replace('const suspendCount = this._processObject.mainThread.suspendCount || 0;', 'const suspendCount = 0;');
 else if(variant==='no-init-gate') source=source.replaceAll('await this._awaitPrimaryStartupResume();','/* startup gate mutant */');
 else if(variant==='same-primary-alias') source=source.replace('result = self.threadManager._allocateThreadHandle();','result = source;');
 else if(variant==='revert-spawn') {
  const old=require('node:child_process').execFileSync('git',['show',process.env.SUSPEND_BASE+':host.js'],{cwd:root,encoding:'utf8'});
  const begin='    h.process_spawn =',end='    // E4: ops 0/1/2';
  source=source.slice(0,source.indexOf(begin))+old.slice(old.indexOf(begin),old.indexOf(end))+source.slice(source.indexOf(end));
 } else throw Error('unknown variant');
 reverted.set('host.js',Buffer.from(source));save('variant',{variant,sha256:sha(Buffer.from(source))});
}
if (process.env.QUERY_WASM) {
  const bytes = fs.readFileSync(process.env.QUERY_WASM);
  reverted.set('build/wine-assembly.wasm', bytes);
  save('module-input', { path: process.env.QUERY_WASM, sha256: sha(bytes) });
}
const cases = [
 ...[false,true].flatMap(wide=>[37,259,0xfedcba98].flatMap(code=>[0,4].map(flags=>({name:(wide?'W':'A')+'-'+flags+'-'+code,mode:'parent',wide,code,flags})))),
 {name:'early-resume',mode:'parent',code:37,flags:4,early:true},
 {name:'terminate',mode:'parent',code:0xfedcba98,flags:4,terminate:true},
 {name:'early-terminate',mode:'parent',code:259,flags:4,terminate:true,early:true},
 {name:'sibling',mode:'parent',code:259,flags:4,sibling:true},
 {name:'stop-startup',mode:'parent',code:37,flags:4,hold:true,action:'stop'},
 {name:'cancel-startup',mode:'parent',code:37,flags:4,hold:true,action:'cancel'},
 {name:'dll-init',mode:'parent',code:37,flags:4,dll:true},
 {name:'flag-only',mode:'parent',code:37,flags:4,direct:true,nested:false},
 {name:'resuspend',mode:'parent',code:37,flags:4,resuspend:true},
 {name:'unconfigured',mode:'parent',code:37,flags:4,spawnProcesses:false},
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
  page.on('console', m => { const s = m.text(); if (s.startsWith('[5280-public] ')) literals.push(s.slice(14)); if (/5280|exited|ExitProcess|trapped|stopping|worker loop failed/.test(s)) consoles.push(s); });
  await page.setRequestInterception(true);
  page.on('request', req => { if (req.url().startsWith(origin + '/') || /^(about:|blob:|data:)/.test(req.url())) void req.continue(); else void req.abort(); });
  await page.evaluateOnNewDocument(observed => {
    const R = window.receipts5280 = { hosts: [], rows: [], workers: [], links: [], slices: [], initialized: [], late: null };
    const Native = Worker;
    window.Worker = class extends Native {
      constructor(...args) {
        super(...args); R.workers.push(this);
        this.addEventListener('message', e => {
          const m = e.data;
          if (m?.t === 'sliceDone' && observed && R.slices.length < 128) {
            R.slices.push({ owner: this.owner5280, seq: m.seq, eipZero: !m.eip, yield: m.yield, threadReturned: m.threadReturned, returnedDWORD: m.returnedDWORD, pending: !!m.threadSendPending, trapped: m.trapped || null });
          }
          if (m?.t === 'sliceDone' && m.yield === 2 && this.owner5280?.slot === 0) {
            R.late = { worker: this, data: m };

          }
        });
      }
      postMessage(m, ...args) {
        if (m?.t === 'init') { if (m.forwardGuestLogs || m.forwardGlLogs) throw Error('API/stack tracing must stay off'); this.owner5280 = { slot: m.slot, endpoint: m.endpointIdentity }; }
        if (m?.t === 'initGuestThread') R.initialized.push({ ...this.owner5280, tid: m.tid + 1 });
        return super.postMessage(m, ...args);
      }
      terminate() { this.terminated5280 = true; return super.terminate(); }
    };
  }, observed);
  await page.goto(origin + '/index.html', { waitUntil: 'load', timeout: 45000 });
  await page.waitForFunction(() => typeof launchApp === 'function');
  await page.evaluate(test => {
    const R = receipts5280, init = WineAssembly.prototype.init, stop = WineAssembly.prototype.stop;
    const createEvent = ThreadManager.prototype.createEvent;
    ThreadManager.prototype.createEvent = function(manual, initial, name) {
      const handle = Reflect.apply(createEvent, this, [manual, initial, name]);
      if (name?.startsWith('5280:')) {
        if (!handle) throw Error('public marker allocation failed');
        console.log('[5280-public] ' + name.slice(5));
        const h = R.hosts.find(h => h.threadManager === this);
        if (name.startsWith('5280:continued:') && (!h.running || h._processObject.exited)) throw Error('process completed while sibling live');
      }
      return handle;
    };
    WineAssembly.prototype.init = function(...args) {
      R.hosts.push(this); if (!window.fixture5280) window.fixture5280 = this;
      const log = this.logToUI;
      this.logToUI = function(message, ...rest) {
        if (/exited|fatal:|stopping|worker loop failed|guest main thread is running/.test(message)) R.rows.push({ message, pid: this.processId, root: this === fixture5280, exitCode: this._exitCode ?? null, running: this.running, main: this.threadManager?._mainThreadState.state, threads: [...(this.threadManager?.threads || [])].map(([, t]) => ({ tid: t.tid + 1, state: t.state, exitCode: t.exitCode ?? null })) });
        return Reflect.apply(log, this, [message, ...rest]);
      };
      return Reflect.apply(init, this, args);
    };
    WineAssembly.prototype.stop = function(...args) {
      const backend = this.guestWorker || this.threadManager?.workerBackend;
      for (const link of [backend?.link, ...[...(backend?.threadLinks || [])].map(([, l]) => l), ...[...(backend?._retirementLinks || [])]]) if (link && !R.links.includes(link)) R.links.push(link);
      return Reflect.apply(stop, this, args);
    };
    apps.authored5280 = { expandedWorkerCodeCache: true, exe: 'binaries/' + test.name + '.exe', files: test.mode === 'parent' ? [{ url: 'binaries/child-' + test.name + '.exe', vfsPath: 'c:\\CHILD.EXE' }] : [], requiredFiles: true, spawnProcesses: test.spawnProcesses !== false };
    if(test.dll) apps.authored5280.files.push({url:'binaries/authored5280.dll',vfsPath:'c:\\authored5280.dll'});
    document.querySelector('#app-select').add(new Option('Authored CreateProcess suspension contract', 'authored5280'));
  }, test);
  await page.select('#app-select', 'authored5280');
  await page.evaluate(() => { void launchApp(); });
  try {
    const end = Date.now() + 45000;
    while (!literals.includes('done') && !(test.hold && literals.includes('parent:suspended-hold')) && !literals.some(s=>s.startsWith('FAIL:'))) {
      assert(Date.now()<end, 'public completion missing');
      await new Promise(ok=>setTimeout(ok,20));
    }
    if(test.hold) {
      await until(page,()=>receipts5280.hosts.some(h=>h!==fixture5280&&!!h._processObject.mainThread?._wakeStartup));
      save(test.name+'-parked',await page.evaluate(()=>({hosts:receipts5280.hosts.map(h=>({child:h!==fixture5280,worker:!!h.guestWorker,suspended:h.threadManager?.isMainThreadSuspended(),parked:!!h._processObject.mainThread?._wakeStartup}))})));
      await page.evaluate(action=>{
        const child=receipts5280.hosts.find(h=>h!==fixture5280);
        if(action==='cancel') { if(wineLaunchUi.current?.status!=='pending') throw Error('child pending launch required');wineLaunchUi.current.requestCancel(); }
        else child.stop();
      },test.action);
      await until(page,()=>receipts5280.hosts.filter(h=>h!==fixture5280).every(h=>!h.memory));
    }
    const state = await page.evaluate(() => ({ rows:receipts5280.rows, initialized:receipts5280.initialized,
      rootRunning:fixture5280.running, process:{exited:fixture5280._processObject.exited,code:fixture5280._processObject.exitCode} }));
    save(test.name+'-outcome', {name:test.name,...state,literals,consoles,pageErrors});
    results.push({name:test.name,...state,literals});
    assert.equal(pageErrors.length,0);
    assert(!state.rows.some(r=>/fatal:|trapped|worker loop failed/.test(r.message)), 'no runtime fatal allowed');
    assert(state.rows.some(r=>/guest main thread is running in a Worker/.test(r.message)));
    const failure=literals.find(s=>s.startsWith('FAIL:'));
    if(red) assert(failure || (test.dll && literals.indexOf('child:DllMain') < literals.indexOf('parent:before-resume')), 'independent control must fail on baseline');
    else {
      assert(!failure, literals.join('\n'));
      if(test.hold) assert(!literals.includes('child:entry'));
      else {
        assert(literals.includes('done'));
        assert.equal(literals.filter(s=>s==='child:entry').length,test.terminate?0:1,'entry admitted once');
        if(test.flags&&!test.terminate) assert(literals.indexOf('parent:before-resume')<literals.indexOf('child:entry'));
        if(test.dll) {assert.equal(literals.filter(s=>s==='child:DllMain').length,1);assert(literals.indexOf('parent:before-resume')<literals.indexOf('child:DllMain'));assert(literals.indexOf('child:DllMain')<literals.indexOf('child:entry'));}
      }

    }
  } catch (error) {
    save(test.name + '-failure', { error: error.stack, cause: error.cause?.stack || null, literals, consoles, pageErrors,
      state: await page.evaluate(() => ({ rows: receipts5280.rows, running: fixture5280?.running, stopped: fixture5280?._stopped, main: fixture5280?.threadManager?._mainThreadState.state })) });
    throw error;
  } finally {
    // Closure is performed even when a test assertion closes the runtime scope.
    // After this call there are no new guest commands; late reply replay below
    // is a page-owned delivery to the retired production WorkerLink only.
    const closure = await page.evaluate(async () => {
      const R = receipts5280;
      for (const h of R.hosts) h.stop();
      const end = Date.now() + 20000;
      while ((R.hosts.some(h => h.memory) || R.links.some(l => !l._retirementComplete)) && Date.now() < end) await new Promise(ok => setTimeout(ok, 20));
      const before = R.rows.length;
      if (R.late) R.late.worker.dispatchEvent(new MessageEvent('message', { data: R.late.data }));
      await Promise.resolve();
      return { hosts: R.hosts.map(h => ({ memoryReleased: !h.memory, pinned: !!h.memoryPinned, retirement: h._guestRuntimeStopResult ?? null })), links: R.links.map(l => ({ slot: l.slot, endpoint: l.endpointIdentity, retired: l._retirementComplete, pending: l._pending?.size ?? 0 })), workers: R.workers.map(w => ({ owner: w.owner5280, terminated: !!w.terminated5280 })), lateReplyIgnored: R.rows.length === before };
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
  const chosen = cases.filter(t => (!selected || t.name === selected) && (!group || (group==='controls' ? !/^[AW]-/.test(t.name) : t.name.startsWith(group+'-'))));
  assert(chosen.length);
  for (const t of chosen) {
    inputs.set('binaries/' + t.name + '.exe', fixture(t));
    if (t.mode === 'parent') inputs.set('binaries/child-' + t.name + '.exe', fixture({ ...t, mode: 'child', siblings: 0 }));
    if(t.dll) inputs.set('binaries/authored5280.dll',fixture.dll());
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
  profile = fs.mkdtempSync('/tmp/createprocess-suspended5280-');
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
