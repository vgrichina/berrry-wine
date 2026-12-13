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
const fixture = require('./helpers/cross-process-named-semaphore-pe.cjs');
const red = process.argv.includes('--expect-red');
const selected = process.argv.find(a => a.startsWith('--case='))?.slice(7);
const selectedApi = process.argv.find(a => a.startsWith('--api='))?.slice(6);
const observed = !process.argv.includes('--off');
const reverted = new Map();
// Mutations are served only within this finite authored test scope.
const mutant = process.env.SEMAPHORE_MUTANT;
if (mutant) {
 const file='lib/thread-manager.js';let source=fs.readFileSync(path.join(root,file),'utf8');
 const mutations={
  'no-consume':['ref.object.count--;','/* mutant: no count consumed */'],
  'wrong-count':['object.count += releaseCount;', 'object.count += 1;'],
  'drop-reference':['handles?.delete(handle);','if (tree.type === 2) handles?.clear(); else handles?.delete(handle);'],
 };
 assert(mutations[mutant]);const [from,to]=mutations[mutant];assert(source.includes(from));
 source=source.replaceAll(from,to);reverted.set(file,Buffer.from(source));save('mutant',{mutant,file,sha256:sha(Buffer.from(source))});
}
if(process.env.SEMAPHORE_REVERT_FUNCTIONS) {
 const cp=require('node:child_process'),file='lib/thread-manager.js',revision=process.env.SEMAPHORE_REVERT_FUNCTIONS;
 assert(/^[a-f0-9]{40}$/.test(revision));const original=cp.execFileSync('git',['show',revision+':'+file],{cwd:root,encoding:'utf8'});
 let source=fs.readFileSync(path.join(root,file),'utf8');const bodies=[];
 for(const name of ['createSemaphore','openSemaphore','_releaseSemaphore']) {
  const extract=s=>{const a=s.indexOf('  '+name+'('),b=s.indexOf('\n  }',a)+4;assert(a>=0&&b>a);return s.slice(a,b);};
  const exact=extract(original);source=source.replace(extract(source),exact);assert.equal(extract(source),exact);
  bodies.push({name,originalSHA256:sha(Buffer.from(exact)),servedSHA256:sha(Buffer.from(exact))});
 }
 reverted.set(file,Buffer.from(source));save('exact-function-reversion',{revision,file,functions:bodies,sha256:sha(Buffer.from(source))});
}
if (process.env.QUERY_WASM) {
  const bytes = fs.readFileSync(process.env.QUERY_WASM);
  reverted.set('build/wine-assembly.wasm', bytes);
  save('module-input', { path: process.env.QUERY_WASM, sha256: sha(bytes) });
}
const cases = ['A','W'].flatMap(api=>[{name:'semaphore'+api,mode:'parent',api,threads:15},{name:'cancel'+api,mode:'parent',api,cancel:true},{name:'isolation'+api,mode:'isolation',api}]);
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
  page.on('console', m => { const s = m.text(); if (s.startsWith('[5332-public] ')) literals.push(s.slice(14)); if (/5332|exited|ExitProcess|trapped|stopping|worker loop failed|worker start failed|worker error|did not become ready/.test(s)) consoles.push(s); });
  await page.setRequestInterception(true);
  page.on('request', req => { if (req.url().startsWith(origin + '/') || /^(about:|blob:|data:)/.test(req.url())) void req.continue(); else void req.abort(); });
  await page.evaluateOnNewDocument((observed, cancel) => {
    const R = window.receipts5332 = { hosts: [], rows: [], workers: [], links: [], slices: [], semaphoreTrace: [], waits: [], semaphoreRefs: [], initialized: [], cancel, stopped: false, late: null };
    const Native = Worker;
    window.Worker = class extends Native {
      constructor(...args) {
        super(...args); R.workers.push(this);
        this.addEventListener('message', e => {
          const m = e.data;
          if(m?.t==='sliceDone' && m.yield===1 && m.waitHandle>0 && (m.waitTimeout===15000 || (observed && m.waitTimeout===10000))) R.waits.push({owner:this.owner5332,handle:m.waitHandle,timeout:m.waitTimeout});
          if (m?.t === 'sliceDone' && observed && R.slices.length < 128) {
            R.slices.push({ owner: this.owner5332, seq: m.seq, eipZero: !m.eip, yield: m.yield, threadReturned: m.threadReturned, returnedDWORD: m.returnedDWORD, pending: !!m.threadSendPending, trapped: m.trapped || null });
          }
          if (m?.t === 'sliceDone' && m.yield === 2 && this.owner5332?.slot === 0) {
            R.late = { worker: this, data: {t:m.t,seq:m.seq,eip:m.eip,yield:m.yield,threadReturned:m.threadReturned,returnedDWORD:m.returnedDWORD} };
          }
        });
      }
      postMessage(m, ...args) {
        if (m?.t === 'init') { if (m.forwardGuestLogs || m.forwardGlLogs) throw Error('API/stack tracing must stay off'); this.owner5332 = { slot: m.slot, endpoint: m.endpointIdentity }; }
        if (m?.t === 'initGuestThread') R.initialized.push({ ...this.owner5332, tid: m.tid + 1 });
        return super.postMessage(m, ...args);
      }
      terminate() { this.terminated5332 = true; return super.terminate(); }
    };
  }, observed, !!test.cancel);
  await page.goto(origin + '/index.html', { waitUntil: 'load', timeout: 45000 });
  await page.waitForFunction(() => typeof launchApp === 'function');
  await page.evaluate(({test,observed}) => {
    const R = receipts5332, init = WineAssembly.prototype.init, stop = WineAssembly.prototype.stop;
    if(observed) {
      const createSemaphore=ThreadManager.prototype.createSemaphore;
      ThreadManager.prototype.createSemaphore=function(...args) {
        if(!this._callbackLifecycleTrace) { let sequence=0; this._callbackLifecycleTrace={nextRelease:()=>++sequence,semaphore:event=>{if(R.semaphoreTrace.length<256)R.semaphoreTrace.push({...event});}}; }
        return Reflect.apply(createSemaphore,this,args);
      };
      const openSemaphore=ThreadManager.prototype.openSemaphore;
      ThreadManager.prototype.openSemaphore=function(name) {
        const handle=Reflect.apply(openSemaphore,this,[name]);
        const host=R.hosts.find(h=>h.threadManager===this);
        if(name==='5332-count'&&handle)R.semaphoreRefs.push({handle:handle>>>0,hostIndex:R.hosts.indexOf(host),endpoint:host?.guestWorker?.link?.endpointIdentity});
        return handle;
      };
    }
    const createEvent = ThreadManager.prototype.createEvent;
    ThreadManager.prototype.createEvent = function(manual, initial, name) {
      const handle = Reflect.apply(createEvent, this, [manual, initial, name]);
      if (name?.startsWith('5332:')) {
        if (!handle) throw Error('public marker allocation failed');
        console.log('[5332-public] ' + name.slice(5));
      }
      return handle;
    };
    WineAssembly.prototype.init = function(...args) {
      R.hosts.push(this); if (!window.fixture5332) window.fixture5332 = this;
      const log = this.logToUI;
      this.logToUI = function(message, ...rest) {
        if (/exited|fatal:|stopping|worker loop failed|worker start failed|worker error|did not become ready|guest main thread is running/.test(message)) R.rows.push({ message, pid: this.processId, root: this === fixture5332, exitCode: this._exitCode ?? null, running: this.running, main: this.threadManager?._mainThreadState.state, threads: [...(this.threadManager?.threads || [])].map(([, t]) => ({ tid: t.tid + 1, state: t.state, exitCode: t.exitCode ?? null })) });
        return Reflect.apply(log, this, [message, ...rest]);
      };
      return Reflect.apply(init, this, args);
    };
    WineAssembly.prototype.stop = function(...args) {
      const backend = this.guestWorker || this.threadManager?.workerBackend;
      for (const link of [backend?.link, ...[...(backend?.threadLinks || [])].map(([, l]) => l), ...[...(backend?._retirementLinks || [])]]) if (link && !R.links.includes(link)) R.links.push(link);
      return Reflect.apply(stop, this, args);
    };
    apps.authored5332 = { expandedWorkerCodeCache: true, exe: 'binaries/' + test.name + '.exe', files: test.mode === 'parent' ? [{ url: 'binaries/child-' + test.name + '.exe', vfsPath: 'c:\\CHILD.EXE' }] : [], requiredFiles: true, spawnProcesses: true };
    if(test.mode==='isolation') apps.authored5332probe={expandedWorkerCodeCache:true,exe:'binaries/probe-'+test.name+'.exe',requiredFiles:true};
    if(test.mode==='isolation') document.querySelector('#app-select').add(new Option('Authored independent root probe','authored5332probe'));
    document.querySelector('#app-select').add(new Option('Authored named semaphore contract', 'authored5332'));
  }, {test,observed});
  await page.select('#app-select', 'authored5332');
  await page.evaluate(() => { void launchApp(); });
  try {
    if(test.mode==='isolation'){
      const seedEnd=Date.now()+45000;while(!literals.includes('isolation:seed-ready')){assert(Date.now()<seedEnd,'seed public ready');await new Promise(ok=>setTimeout(ok,20));}
      await page.select('#app-select','authored5332probe');await page.evaluate(()=>{void launchApp();});
    }
    const end = Date.now() + 45000;
    while (!(test.cancel ? literals.includes('before-wait:child') : literals.includes('done')) && !literals.some(s=>s.startsWith('FAIL:'))) {
      assert(Date.now()<end, 'public completion missing');
      await new Promise(ok=>setTimeout(ok,20));
    }
    if(test.cancel)await until(page,()=>receipts5332.waits.length>0);
    const state = await page.evaluate(() => ({ rows:receipts5332.rows, semaphoreTrace:receipts5332.semaphoreTrace, waits:receipts5332.waits, semaphoreRefs:receipts5332.semaphoreRefs, childEndpoint:receipts5332.semaphoreRefs.find(r=>r.hostIndex===1)?.endpoint, initialized:receipts5332.initialized,
      rootRunning:fixture5332.running, process:{exited:fixture5332._processObject.exited,code:fixture5332._processObject.exitCode} }));
    save(test.name+'-outcome', {name:test.name,...state,literals,consoles,pageErrors});
    results.push({name:test.name,...state,literals});
    assert.equal(pageErrors.length,0);
    assert(state.rows.some(r=>r.root&&/guest main thread is running in a Worker/.test(r.message)), 'actual ROOT Worker required');
    assert(state.rows.some(r=>!r.root&&/guest main thread is running in a Worker/.test(r.message)), 'actual child/unrelated ROOT Worker required');
    const failure=literals.find(s=>s.startsWith('FAIL:'));
    if(red) { assert(failure, 'independent control must fail on baseline'); if(!mutant){assert(literals.includes('child:probe-parent-release')); assert(literals.includes('parent:released-two')); assert.equal(failure,'FAIL:parent-release-visible');} }
    else {
      assert(!failure, literals.join('\n'));
      assert(literals.includes(test.cancel?'before-wait:child':'done'));
      if(test.mode==='isolation')assert(state.rootRunning&&!state.process.exited,'seed must remain live while unrelated root opens');
      if(test.cancel)assert(state.waits.length>0,'cancel while public event wait is parked'); 
      if(observed && test.mode==='parent')assert(state.waits.some(w=>w.owner?.endpoint===state.childEndpoint && state.semaphoreRefs.some(r=>r.endpoint===state.childEndpoint&&r.handle===w.handle)), 'actual child public semaphore wait parked before release/Stop');
      if(test.threads) {
        assert(literals.includes('parent:TID:1')); for(let id=2;id<=16;id++)assert(literals.includes('TID:'+id));
        for(let id=2;id<=16;id++)assert(state.initialized.some(r=>r.tid===id));
      }

    }
  } catch (error) {
    save(test.name + '-failure', { error: error.stack, cause: error.cause?.stack || null, literals, consoles, pageErrors,
      state: await page.evaluate(() => ({ rows: receipts5332.rows, running: fixture5332?.running, stopped: fixture5332?._stopped, main: fixture5332?.threadManager?._mainThreadState.state })) });
    throw error;
  } finally {
    // Closure is performed even when a test assertion closes the runtime scope.
    // After this call there are no new guest commands; late reply replay below
    // is a page-owned delivery to the retired production WorkerLink only.
    const closure = await page.evaluate(async () => {
      const R = receipts5332;
      const eventOwners = R.hosts.map(h => ({manager:h.threadManager,namespace:h.threadManager?._eventTreeNamespace}));
      for (const h of R.hosts) h.stop();
      const end = Date.now() + 20000;
      while ((R.hosts.some(h => h.memory) || R.links.some(l => !l._retirementComplete)) && Date.now() < end) await new Promise(ok => setTimeout(ok, 20));
      const before = R.rows.length;
      if (R.late) R.late.worker.dispatchEvent(new MessageEvent('message', { data: R.late.data }));
      await Promise.resolve();
      return { eventOwners:eventOwners.map(({manager,namespace})=>({semaphoreReferences:manager?._treeSemaphores?.size??0,references:manager?._treeEvents.size??0,names:namespace?.size??0,retired:manager?._treeEventsRetired??true})), hosts: R.hosts.map(h => ({ memoryReleased: !h.memory, pinned: !!h.memoryPinned, retirement: h._guestRuntimeStopResult ?? null })), links: R.links.map(l => ({ slot: l.slot, endpoint: l.endpointIdentity, retired: l._retirementComplete, pending: l._pending?.size ?? 0 })), workers: R.workers.map(w => ({ owner: w.owner5332, terminated: !!w.terminated5332 })), lateReplyIgnored: R.rows.length === before };
    });
    save(test.name + '-closure', closure);
    if(!red)assert(closure.eventOwners.every(o=>o.references===0&&o.semaphoreReferences===0&&o.names===0&&o.retired),'no leaked named references after Stop');
    assert(closure.hosts.every(h => h.memoryReleased && !h.pinned), 'Stop memory ACK required');
    assert(closure.links.every(l => l.retired), 'guest link retirement ACK required');
    assert(closure.workers.every(w => w.terminated), 'every created Worker terminated');
    assert(closure.lateReplyIgnored, 'retired reply cannot complete root');
    await page.close(); activePage = null;
  }
}
async function main() {
  assert.equal(process.versions.node.split('.')[0], '24');
  const chosen = cases.filter(t => (!selected || t.name === selected) && (!selectedApi || t.api === selectedApi));
  assert(chosen.length);
  for (const t of chosen) {
    inputs.set('binaries/' + t.name + '.exe', fixture(t.mode==='isolation'?{...t,mode:'isolation-seed'}:t));
    if(t.mode==='isolation')inputs.set('binaries/probe-'+t.name+'.exe',fixture({...t,mode:'isolation-probe'}));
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
  profile = fs.mkdtempSync('/tmp/exitcode-query5332-');
  browser = await puppeteer.launch({ executablePath: '/opt/google/chrome/chrome', headless: false, defaultViewport: null, userDataDir: profile,
    handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false, protocolTimeout: 10000,
    args: ['--no-sandbox', '--no-first-run', '--disable-dev-shm-usage', '--disable-background-networking', '--disable-component-update', '--disable-sync'] });
  const child = browser.process(); save('chrome', { pid: child.pid, args: child.spawnargs, profile });
  chromeClosed = new Promise(ok => child.once('close', (code, signal) => { save('chrome-terminal', { code, signal }); ok(); }));
  const eof={stdout:!child.stdout,stderr:!child.stderr};
  for(const stream of ['stdout','stderr']) { child[stream]?.once('end',()=>{eof[stream]=true;save('chrome-eof',eof);}); child[stream]?.resume(); }
  child.once('close',()=>save('chrome-eof',eof));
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
