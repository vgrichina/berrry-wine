'use strict';
// Independently authored guest loop; no OS/game/media inputs. Live mode must
// be run under finite native-supervise and an admitted emulator slot by caller.
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const {cleanupBrowserGuests} = require('../tools/browser-guest-cleanup.cjs');
const probe = require('../tools/web-input-probe.js');
const {MiniPe} = require('./helpers/mini-pe');
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

async function controls() {
  const rows = [];
  const scope = (...hosts) => ({hosts, requested: new WeakSet()});
  const page = {isClosed: () => false, evaluate: (fn, ...args) => fn(...args)};
  const run = (owned, budgetMs = 100) => cleanupBrowserGuests({page, owned, budgetMs, deadline: Date.now() + 1000});
  assert.equal((await run(scope())).status, 'noGuest'); rows.push('noGuest');
  let stops = 0;
  const host = {_stopped: false, memory: {}, instance: {}, stop() {
    stops++; this._stopped = true;
    this._guestRuntimeStopPromise = wait(5).then(() => {
      this.memory = this.instance = null; return {ok: true};
    });
  }};
  const owned = scope(host, host);
  const first = await run(owned); assert(first.ok); assert.equal(stops, 1);
  assert((await run(owned)).ok); assert.equal(stops, 1); rows.push('deduplicated/alreadyStopped');
  let joins = 0;
  const joined = await run(scope({_stopped: true, memory: null, instance: null,
    whenStopped: async () => { joins++; }}));
  assert(joined.ok); assert.equal(joins, 1); assert.equal(joined.hosts[0].whenStopped, 'joined');
  rows.push('whenStopped joined');
  const broken = {_stopped: false, memory: {}, instance: {}, stop() { stops++; throw Error('Stop trap'); }};
  const failedScope = scope(broken);
  const failed = await run(failedScope); assert(!failed.ok); assert.match(failed.hosts[0].error, /Stop trap/);
  await run(failedScope); assert.equal(stops, 2, 'throwing Stop is never reissued'); rows.push('throw-once');
  const partial = {_stopped: false, memory: {}, instance: {}, stop() {
    this._stopped = true;
    this._guestRuntimeStopPromise = wait(5).then(() => { this.memory = this.instance = null; return {ok: true}; });
    throw Error('Stop failed after dispatch');
  }};
  const partialReceipt = await run(scope(partial));
  assert(!partialReceipt.ok); assert(partialReceipt.hosts[0].memoryReleased);
  assert.equal(partialReceipt.hosts[0].runtimeRetired, true); rows.push('throw after dispatch still joins');
  const reject = await run(scope({_stopped: true, memory: {}, instance: {},
    _guestRuntimeStopPromise: Promise.resolve({ok: false, error: Error('Worker trap')})}));
  assert(!reject.ok); assert.match(reject.hosts[0].error, /Worker trap/); rows.push('retirement failure');
  const unresponsive = await run(scope({_stopped: true, memory: {}, instance: {},
    whenStopped: () => new Promise(() => {})}), 15);
  assert(!unresponsive.ok); rows.push('unresponsive deadline unknown');
  let dispatches = 0;
  const hung = scope({_stopped: false, memory: {}, instance: {}, stop() { dispatches++; this._stopped = true; },
    whenStopped: () => new Promise(() => {})});
  const expired = await run(hung, 15);
  assert(!expired.ok); assert.equal(expired.hosts[0].stopRequested, true);
  assert.notEqual(expired.hosts[0].memoryReleased, true); assert.equal(dispatches, 1);
  rows.push('dispatch receipt survives deadline without ACK');
  let calls = 0;
  const lost = {isClosed: () => false, evaluate: async (fn, ...args) => {
    calls++; if (calls === 2) throw Error('authored page/transport lost');
    return structuredClone(await fn(...args));
  }};
  const lostReceipt = await cleanupBrowserGuests({page: lost, owned: hung, deadline: Date.now() + 1000});
  assert.equal(lostReceipt.status, 'unknown'); assert.equal(calls, 2);
  assert.notEqual(lostReceipt.hosts[0].memoryReleased, true); rows.push('transport lost/no retry');
  const pinned = await run(scope({_stopped: true, memory: null, instance: null,
    memoryPinned: {message: 'retained owner'}})); assert(!pinned.ok); rows.push('pinned fails closed');
  let contacts = 0;
  const gone = {isClosed: () => true, evaluate: () => { contacts++; }};
  assert(!(await cleanupBrowserGuests({page: gone, owned, deadline: Date.now() + 50})).ok);
  assert(!(await cleanupBrowserGuests({page, owned, deadline: Date.now() - 1})).ok);
  assert.equal(contacts, 0); rows.push('pagegone/expired no contact');
  const primary = Error('primary cancel'); let closed = false, receipt;
  await assert.rejects(probe.withProbeCleanup({scope: {page, owned: scope()}, deadline: Date.now() + 4000,
    controller: async () => { throw primary; }, record: r => { receipt = r; }, close: async () => { closed = true; }}), e => e === primary);
  assert(closed && receipt.status === 'noGuest'); rows.push('primary cancellation retained');
  await assert.rejects(probe.withProbeCleanup({scope: {page: gone, owned}, deadline: Date.now() + 4000,
    controller: async () => { throw primary; }, close: async () => {}}), e =>
    e instanceof AggregateError && e.errors[0] === primary && e.errors[1].receipt.status === 'unknown');
  rows.push('both primary and cleanup errors retained');
  const closureError = Error('actual browser EOF missing');
  await assert.rejects(probe.withProbeCleanup({scope: {page, owned: scope()}, deadline: Date.now() + 4000,
    controller: async () => { throw primary; }, close: async () => { throw closureError; }}), e =>
    e instanceof AggregateError && e.errors[0] === primary && e.errors[1] === closureError);
  rows.push('primary and actual closure error retained');
  console.log('PASS cleanup controls ' + JSON.stringify(rows));
  return rows;
}

function authoredPE() {
  const pe = new MiniPe({imports: {'KERNEL32.dll': ['Sleep']}});
  pe.data('ticks', 4); pe.label('loop'); pe.incMem('ticks');
  pe.push(10); pe.callImport('Sleep'); pe.jmp('loop');
  return pe.build('loop');
}

// Exact behavioral reversion: Stop remains on the success path, while finally
// still physically closes the browser (the sealed 5580/probe defect).
async function successOnly({controller, scope, deadline, close, record}) {
  try {
    const value = await controller();
    record(await cleanupBrowserGuests({...scope, deadline: deadline - 3000}));
    return value;
  } finally { await close(deadline); }
}

function exactReversion() {
  const file = require.resolve('../tools/web-input-probe.js');
  const source = fs.readFileSync(file, 'utf8');
  const from = 'try { value = await controller(); } catch (error) { primaryError = error; }';
  const to = 'try { value = await controller(); } catch (error) { await close(deadline); throw error; }';
  assert.equal(source.split(from).length, 2);
  const Module = require('node:module'), mod = new Module(file, module);
  mod.filename = file; mod.paths = module.paths;
  mod._compile(source.replace(from, to), file);
  return {run: mod.exports.withProbeCleanup, from, to, sourceSHA256: sha(source), revertedSHA256: sha(source.replace(from, to))};
}

async function live() {
  const output = process.env.BROWSER_CLEANUP_OUT;
  const primaryDeadline = Number(process.env.BROWSER_CLEANUP_PRIMARY);
  const cleanupDeadline = Number(process.env.BROWSER_CLEANUP_DEADLINE);
  assert(output && Number.isFinite(primaryDeadline) && Number.isFinite(cleanupDeadline));
  assert(cleanupDeadline - primaryDeadline <= 20000);
  assert(primaryDeadline - Date.now() <= 90000);
  fs.mkdirSync(output, {recursive: true});
  const save = (name, value) => fs.writeFileSync(path.join(output, name + '.json'), JSON.stringify(value, null, 2) + '\n');
  const root = path.resolve(__dirname, '..');
  const pe = authoredPE(); fs.writeFileSync(path.join(output, 'authored-loop.exe'), pe);
  const reversion = exactReversion();
  save('exact-reversion', {...reversion, run: undefined});
  const served = new Map(), cache = new Map();
  // Freeze each served source on first use and record its actual bytes, including
  // the existing physical module. This makes no clean-tree/module parity claim.
  const server = require('node:http').createServer((req, res) => {
    const file = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).slice(1) || 'index.html';
    const headers = {'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cache-Control': 'no-store'};
    try {
      assert(!file.split('/').includes('..'));
      assert(!/(?:^|\/)binaries\//.test(file) || file === 'binaries/authored5588.exe');
      if (!cache.has(file)) cache.set(file, file === 'binaries/authored5588.exe' ? pe : file === 'api/auth/user'
        ? Buffer.from('{"user":null}') : fs.readFileSync(path.join(root, file)));
      const bytes = cache.get(file); served.set(file, {bytes: bytes.length, sha256: sha(bytes)});
      save('served', Object.fromEntries(served));
      if (file.endsWith('.wasm')) fs.writeFileSync(path.join(output, path.basename(file)), bytes);
      res.writeHead(200, {...headers, 'Content-Type': file.endsWith('.html') ? 'text/html' : file.endsWith('.js') ? 'text/javascript'
        : file.endsWith('.wasm') ? 'application/wasm' : file.endsWith('.json') ? 'application/json' : 'application/octet-stream'});
      res.end(bytes);
    } catch { res.writeHead(404, headers); res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const results = [];
  const selected = (process.argv.find(arg => arg.startsWith('--cases='))?.slice(8) ||
    'red,controller-error,success').split(',');
  try {
    for (const name of selected) {
      assert(['red', 'controller-error', 'controller-error-nonzero', 'success', 'preguest-failure', 'already-stopped', 'primary-cancel', 'pagegone', 'reversion'].includes(name));
      assert(Date.now() < primaryDeadline, 'fixed primary deadline');
      const disk = fs.statfsSync('/home');
      assert(Number(disk.bavail) * Number(disk.bsize) > 1500000000, 'disk floor before Chrome');
      assert(Number(/MemAvailable:\s+(\d+)/.exec(fs.readFileSync('/proc/meminfo', 'utf8'))[1]) >= 2560000,
        'RAM floor before Chrome');
      const profile = fs.mkdtempSync('/tmp/browser-cleanup5588-');
      const events = [], workerURLs = new Set();
      let browser, waited, scope = {}, receipt = null, closeReceipt, caught, liveBefore = false, liveWitness, terminalBeforeClose, primary;
      const fail = () => {
        try {
          if (name === 'primary-cancel') throw Error('authored primary cancellation');
          assert.fail('authored controller assertion');
        } catch (error) { primary = error; throw error; }
      };
      const note = (kind, fields = {}) => events.push({kind, at: Date.now(), ...fields});
      try {
        browser = await require('puppeteer').launch({executablePath: process.env.CHROME || '/opt/google/chrome/chrome',
          headless: true, defaultViewport: null, userDataDir: profile, protocolTimeout: 5000,
          timeout: Math.min(20000, primaryDeadline - Date.now()),
          handleSIGTERM: false, handleSIGINT: false, handleSIGHUP: false,
          args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking', '--disable-component-update', '--disable-sync']});
        waited = probe.observeBrowserExit(browser);
        const pid = browser.process().pid;
        note('browser-start', {pid, startToken: fs.readFileSync('/proc/' + pid + '/stat', 'utf8').split(') ').at(-1).split(' ')[19]});
        const page = scope.page = await browser.newPage();
        page.on('workercreated', worker => { workerURLs.add(worker.url()); note('actual-worker-created', {url: worker.url()}); });
        page.on('workerdestroyed', worker => { workerURLs.delete(worker.url()); note('actual-worker-destroyed', {url: worker.url()}); });
        page.on('close', () => note('page-close'));
        await page.goto('http://127.0.0.1:' + server.address().port + '/index.html?debug', {waitUntil: 'load', timeout: 10000});
        await page.waitForFunction(() => typeof launchApp === 'function', {timeout: 10000});
        scope.owned = await page.evaluateHandle(() => {
          const owned = {hosts: [], requested: new WeakSet()};
          window.proof5588 = {hosts: owned.hosts, stops: 0, links: [], events: []};
          const init = WineAssembly.prototype.init, stop = WineAssembly.prototype.stop;
          WineAssembly.prototype.init = function(...args) { owned.hosts.push(this); return Reflect.apply(init, this, args); };
          WineAssembly.prototype.stop = function(...args) {
            proof5588.stops++; proof5588.events.push({kind: 'normal-stop-request', at: Date.now(), releaseNow: !!args[0]?.releaseNow});
            const backend = this.guestWorker || this.threadManager?.workerBackend;
            if (backend?.link) proof5588.links.push(backend.link);
            return Reflect.apply(stop, this, args);
          };
          return owned;
        });
        const close = async deadline => {
          if (!page.isClosed()) {
            terminalBeforeClose = await page.evaluate(async () => {
              // These are the real production WorkerLink termination joins,
              // independently awaited after the helper's memory observation.
              await Promise.all(proof5588.links.flatMap(l => [l._cpuRetirement, l._renderLegacyRetirement].filter(Boolean)));
              return {
              stops: proof5588.stops, events: proof5588.events,
              hosts: proof5588.hosts.map(h => ({running: h.running, stopped: h._stopped, memoryReleased: h.memory === null && h.instance === null, pinned: !!h.memoryPinned})),
              links: proof5588.links.map(l => ({retired: l._retirementComplete === true,
                cpuRetirementJoined: !!l._cpuRetirement, legacyRetirementJoined: !!l._renderLegacyRetirement})),
            }; });
            note('before-page-close', {liveWorkers: workerURLs.size});
            // Browser target destruction is independent of page-side Stop state.
            if (!['red', 'reversion'].includes(name)) {
              const end = Math.min(deadline - 2000, Date.now() + 1000);
              while (workerURLs.size && Date.now() < end) await wait(10);
            }
          }
          note('browser-close-request');
          closeReceipt = await probe.closeBrowser(browser, waited, deadline);
          note('browser-actual-close', closeReceipt);
        };
        const controller = async () => {
          if (name === 'preguest-failure') fail();
          await page.evaluate(() => {
            apps.authored5588 = {exe: 'binaries/authored5588.exe', files: [], requiredFiles: true};
            document.querySelector('#app-select').add(new Option('Authored cleanup loop', 'authored5588'));
            document.querySelector('#app-select').value = 'authored5588';
            void launchApp();
          });
          await page.waitForFunction(() => proof5588.hosts.some(h => h.running && h.guestWorker && h._workerLastSlice), {timeout: 12000});
          liveBefore = await page.evaluate(() => proof5588.hosts.some(h => h.running && !h._stopped && h.memory?.buffer.byteLength === 536870912 && !h._workerLastSlice?.trapped));
          liveWitness = await page.evaluate(() => proof5588.hosts.map(h => ({
            running: h.running, stopped: h._stopped, memoryBytes: h.memory?.buffer.byteLength,
            endpoint: h.guestWorker?.link?.endpointIdentity ?? null,
            blocks: h._workerLastSlice?.blocks ?? null, yield: h._workerLastSlice?.yield ?? null,
            trapped: h._workerLastSlice?.trapped ? String(h._workerLastSlice.trapped) : null,
          })));
          assert(liveBefore && workerURLs.size > 0, 'real guest Worker live before controller failure');
          note('guest-live');
          if (name === 'already-stopped') await page.evaluate(() => proof5588.hosts[0].stop());
          if (name === 'pagegone') { await page.close(); fail(); }
          if (!['success', 'already-stopped'].includes(name)) { note('controller-throw'); fail(); }
          return 23;
        };
        try {
          const runner = name === 'red' ? successOnly : name === 'reversion' ? reversion.run : probe.withProbeCleanup;
          const result = await runner({controller, scope, deadline: cleanupDeadline, close,
            record: r => { receipt = r; note('cleanup-result', {status: r.status, ok: r.ok}); }});
          assert.equal(result, 23);
        } catch (error) { caught = error; }
        if (['red', 'reversion'].includes(name)) {
          assert.equal(caught, primary); assert.equal(receipt, null);
          assert.equal(terminalBeforeClose.stops, 0); assert(terminalBeforeClose.hosts[0].running);
        } else if (name === 'pagegone') {
          assert(caught instanceof AggregateError); assert.equal(caught.errors[0], primary);
          assert.equal(receipt.status, 'unknown'); assert(!receipt.ok);
        } else {
          assert(receipt.ok, JSON.stringify(receipt));
          if (['controller-error', 'controller-error-nonzero', 'preguest-failure', 'primary-cancel'].includes(name)) assert.equal(caught, primary);
          else assert.equal(caught, undefined);
          assert.equal(terminalBeforeClose.stops, name === 'preguest-failure' ? 0 : 1);
          assert(terminalBeforeClose.hosts.every(h => h.stopped && h.memoryReleased && !h.pinned));
          assert(terminalBeforeClose.links.every(l => l.retired && l.cpuRetirementJoined && l.legacyRetirementJoined));
          assert(terminalBeforeClose.events.every(e => !e.releaseNow));
          const ack = events.findIndex(e => e.kind === 'cleanup-result');
          assert(ack >= 0 && ack < events.findIndex(e => e.kind === 'browser-close-request'));
          if (name !== 'preguest-failure') assert(events.some(e => e.kind === 'actual-worker-destroyed'));
        }
        assert(closeReceipt.actualWait && closeReceipt.stdoutEOF && closeReceipt.stderrEOF);
        results.push({name, liveBefore, liveWitness, receipt, terminalBeforeClose,
          error: caught ? {name: caught.name, message: caught.message, errors: caught.errors?.map(e => String(e))} : null, closeReceipt, events});
        console.log('PASS live ' + name);
        // A separate authored process control retains the actual nonzero exit
        // after successful Stop and physical cleanup, rather than only testing
        // error identity inside a successful test runner.
        if (name === 'controller-error-nonzero') throw caught;
      } finally {
        // This is physical fallback only; failed/unknown scopes are never
        // contacted again. The outer supervisor owns final deadline custody.
        if (browser?.connected) { browser.process().kill('SIGKILL'); if (waited) await waited; }
        fs.rmSync(profile, {recursive: true, force: true});
        save('live-cases', results);
        save('case-' + name, {receipt, terminalBeforeClose, closeReceipt, liveBefore, liveWitness, events});
      }
    }
  } finally {
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
    save('served', Object.fromEntries(served));
    for (const [file, bytes] of cache) if (file.endsWith('.wasm')) fs.writeFileSync(path.join(output, path.basename(file)), bytes);
  }
}

(async () => { await controls(); if (process.argv.includes('--live')) await live(); })()
  .catch(error => { console.error(error); process.exitCode = 1; });
