'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const cp = require('node:child_process'), http = require('node:http');
const vm = require('node:vm');
const {enumerateStaticPins, createStaticPinnedReader} = require('../tools/browser-static-pins.cjs');
const {hash, createPinnedReader, createPinnedHandler} = require('../tools/browser-pinned-media.cjs');
const {MiniPe} = require('./helpers/mini-pe');
const repository = path.resolve(__dirname, '..');
const commit = process.env.STATIC_PINS_COMMIT || cp.execFileSync('git', ['rev-parse', 'HEAD'], {cwd: repository, encoding: 'utf8'}).trim();
const pin = (p, b, file) => ({path: p, bytes: b.length, sha256: hash(b), ...(file ? {file} : {})});
const missing = 'fonts/System.fon';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// Execute the actual entry's loader, rather than mirroring its list in the
// test. This also proves absent deployment metadata takes the dev fallback.
function entryScripts(read) {
  const html = read('index.html').toString();
  const source = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map(m => m[1]).find(s => s.includes('const WINE_RUNTIME_SCRIPTS'));
  assert(source, 'actual canonical loader');
  let written = '';
  const window = {};
  vm.runInNewContext(source, {window, document: {readyState: 'loading', write: s => {written += s;}}}, {timeout: 1000});
  assert.equal(window.WINE_SOURCE_VERSION, 'dev');
  const scripts = [...written.matchAll(/src="([^"?]+)\?v=dev"/g)].map(m => m[1]);
  assert.deepEqual(scripts, Array.from(window.WINE_RUNTIME_SCRIPTS));
  return scripts;
}

function snapshotEntry(read, scripts) {
  const context = vm.createContext({TextEncoder, TextDecoder});
  // The actual browser byte adapter, four shared transforms and their first
  // consuming entry. No require/module or global Buffer masks missing globals.
  for (const p of scripts.filter(p => p === 'lib/snapshot/browser-modules.js' ||
      p.startsWith('tools/wasm-replay/') || p === 'lib/snapshot/wasm-state.js'))
    vm.runInContext(read(p).toString(), context, {filename: p, timeout: 1000});
  assert.equal(typeof context.SnapshotWasmState.prepareModuleBytes, 'function');
}

function authoredGuest() {
  const pe = new MiniPe({imports: {'KERNEL32.dll': ['Sleep']}});
  const counter = pe.data('progress5608', 4);
  pe.label('tick5608'); pe.incMem('progress5608'); pe.push(7); pe.callImport('Sleep'); pe.jmp('tick5608');
  return {bytes: pe.build('tick5608'), counter};
}

async function controls(options) {
  const {inventory} = options;
  const mutate = fn => { const inv = structuredClone(inventory); fn(inv); return {...options, inventory: inv}; };
  assert.throws(() => createStaticPinnedReader(mutate(i => { i.files = i.files.filter(f => f.path !== missing); })),
    /missing required static asset: fonts\/System.fon/);
  assert.throws(() => createStaticPinnedReader(mutate(i => { i.files.find(f => f.path === missing).sha256 = '0'.repeat(64); })), /static pinned SHA: fonts\/System.fon/);
  assert.throws(() => createStaticPinnedReader(mutate(i => { i.files.find(f => f.path === missing).bytes++; })), /static pinned length: fonts\/System.fon/);
  assert.throws(() => createStaticPinnedReader(mutate(i => { i.commit = '0'.repeat(40); })), /stale static inventory commit/);
  assert.throws(() => createStaticPinnedReader(mutate(i => { i.files[0].path = 'fonts\/..\/System.fon'; })), /noncanonical/);
  assert.throws(() => createStaticPinnedReader(mutate(i => { i.files.push(pin('unknown.ttf', Buffer.alloc(0))); })), /unknown static inventory paths/);
  const records = [];
  const good = createStaticPinnedReader(options);
  const scripts = entryScripts(good);
  const replay = scripts.filter(p => p.startsWith('tools/wasm-replay/'));
  assert.equal(replay.length, 4, 'four actual shared replay entries');
  snapshotEntry(good, scripts);
  const host = good('host.js').toString();
  assert(host.includes("fetch(WineAssembly.versionedUrl('src/api_table.json'))"), 'actual ordinal table fetch');
  for (const p of [...scripts, 'src/api_table.json', 'manifest.webmanifest', 'icons/favicon-32.png',
      'icons/apple-touch-icon.png', 'icons/icon-192.png', 'icons/icon-512.png', 'sw-coi.js']) {
    const bytes = cp.execFileSync('git', ['show', commit + ':' + p], {cwd: repository});
    assert.deepEqual(good(p), bytes, 'exact entry Git bytes: ' + p);
  }
  for (const p of [...replay, 'src/api_table.json', 'manifest.webmanifest']) {
    assert.throws(() => createStaticPinnedReader(mutate(i => {i.files = i.files.filter(f => f.path !== p);})),
      /missing required static asset/);
  }
  for (const field of ['sha256', 'bytes'])
    assert.throws(() => createStaticPinnedReader(mutate(i => {
      const row = i.files.find(f => f.path === replay.find(p => p.includes('/observe-globals.')));
      row[field] = field === 'sha256' ? '0'.repeat(64) : row.bytes + 1;
    })), /static pinned SHA|static pinned length/);
  const historical = createPinnedReader({...options, files: inventory.files.filter(f => !replay.includes(f.path))});
  assert.throws(() => snapshotEntry(historical, scripts.filter(p => !replay.includes(p))), /gexport/,
    'actual first consumer reproduces missing SnapshotGexport');
  for (const p of ['build-info.js', 'tools/wasm-replay/replay.js', 'tools/browser-static-pins.cjs',
      'src/main.watx', 'src/01-memory.wat', 'test/binaries/not-authorized.exe',
      '../index.html', '/index.html', 'lib\\host.js', 'index.html?x=1'])
    assert.throws(() => good(p), /unauthorized|noncanonical/);
  assert.throws(() => createStaticPinnedReader(mutate(i => {i.files.push({...i.files[0]});})), /duplicate static pin/);
  const bad = createPinnedReader({...options, files: inventory.files.filter(f => f.path !== missing)});
  let activeRead = good;
  // The actual shared handler is used for controls, preflight and live UI.
  const server = http.createServer(createPinnedHandler(p => activeRead(p), r => records.push(r)));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  async function get(url, status) {
    const r = await fetch('http://127.0.0.1:' + server.address().port + url);
    const b = Buffer.from(await r.arrayBuffer()); assert.equal(r.status, status, url); return b;
  }
  try {
    for (const p of [...scripts, 'src/api_table.json', 'manifest.webmanifest', 'icons/icon-512.png', 'sw-coi.js'])
      assert.deepEqual(await get('/' + p + '?v=dev', 200), good(p), 'actual handler entry: ' + p);
    // Encode the slash so fetch cannot normalize away the dot segments before
    // the actual handler's pre-normalization traversal refusal.
    for (const p of ['build-info.js', 'tools/wasm-replay/replay.js', 'tools/browser-static-pins.cjs',
        'fonts%2f..%2findex.html', 'fonts%5cSystem.fon']) await get('/' + p, 404);
    activeRead = historical;
    for (const p of replay) await get('/' + p, 404);
    activeRead = good;
    const expected = inventory.files.find(f => f.path === missing);
    assert.equal(hash(await get('/' + missing, 200)), expected.sha256);
    assert.equal((await get('/' + missing, 200)).length, expected.bytes);
    const b = await get('/__bundle?f=fonts/System.fon&f=optional-catalog-icon.ico', 200);
    const end = 8 + b.readUInt32LE(4), rows = JSON.parse(b.subarray(8, end));
    assert.deepEqual(rows, [{f: missing, size: expected.bytes}, {f: 'optional-catalog-icon.ico', status: 404}]);
    assert.equal(hash(b.subarray(end)), expected.sha256);
    await get('/optional-catalog-icon.ico', 404);
    await get('/fonts%5cSystem.fon', 404);
    activeRead = bad; await get('/' + missing, 404);
    for (const change of [f => ({...f, sha256: '0'.repeat(64)}), f => ({...f, bytes: f.bytes + 1})]) {
      activeRead = createPinnedReader({...options, files: inventory.files.map(f => f.path === missing ? change(f) : f)});
      await get('/' + missing, 404);
    }
    // Force an actual Git read: exact physical bytes are an authenticated
    // optimization in the lower-level reader, not commit authentication.
    activeRead = createPinnedReader({...options, repository: options.root, files: inventory.files, commit: '0'.repeat(40)});
    await get('/' + missing, 404);
    activeRead = good; await get('/' + missing, 200);
    const payload = options.media[0], diskPath = path.join(options.root, payload.file);
    const original = fs.readFileSync(diskPath);
    fs.writeFileSync(diskPath, Buffer.alloc(original.length));
    await get('/' + payload.path, 404);
    fs.writeFileSync(diskPath, original); await get('/' + payload.path, 200);
    // Historical omission: exact shared reader + handler yields 404 for this
    // one required font. Reversion only drops this inventory row.
    assert.throws(() => bad(missing), /unauthorized pinned path/);
    assert(records.some(r => r.kind === '404' && /pinned SHA/.test(r.error)));
    assert(records.some(r => r.kind === '404' && /pinned length/.test(r.error)));
    console.log('PASS actual canonical loader + snapshot consumer, replay omission reproduction, metadata/isolation closure and refusal controls');
    console.log('PASS static inventory controls: missing/font SHA/length/commit/path/unknown/HTTP/bundle/optional/mutation');
    console.log(JSON.stringify({commit, exactMissingFont: expected, records}));
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
  return records;
}

async function live(options, guest, output) {
  const primary = Number(process.env.STATIC_PINS_PRIMARY), deadline = Number(process.env.STATIC_PINS_DEADLINE);
  assert(Number.isFinite(primary) && primary > Date.now() && primary - Date.now() <= 90000);
  assert(deadline > primary && deadline - primary <= 20000);
  const probe = require('../tools/web-input-probe.js');
  const save = (name, value) => fs.writeFileSync(path.join(output, name + '.json'), JSON.stringify(value, null, 2) + '\n');
  save('inventory', options.inventory);
  const results = [], events = [];
  let activeRead;
  const server = http.createServer(createPinnedHandler(p => activeRead(p), r => events.push({at: Date.now(), ...r})));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let profile, browser, observed;
  try {
    assert(Number(fs.statfsSync('/home').bavail) * Number(fs.statfsSync('/home').bsize) > 1500000000);
    assert(Number(/MemAvailable:\s+(\d+)/.exec(fs.readFileSync('/proc/meminfo', 'utf8'))[1]) >= 2560000);
    profile = fs.mkdtempSync('/tmp/static-font5608-');
    browser = await require('puppeteer').launch({executablePath: '/opt/google/chrome/chrome', headless: true,
      defaultViewport: null, userDataDir: profile, protocolTimeout: 5000, timeout: 15000,
      handleSIGTERM: false, handleSIGINT: false, handleSIGHUP: false,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking', '--disable-component-update', '--disable-sync']});
    observed = probe.observeBrowserExit(browser);
    save('browser-identity', {pid: browser.process().pid, startStat: fs.readFileSync('/proc/' + browser.process().pid + '/stat', 'utf8')});
    for (const name of ['missing-font-red', 'complete-fixed', 'exact-omission-reversion']) {
      assert(Date.now() < primary, 'fixed primary deadline');
      const inv = name === 'complete-fixed' ? options.inventory : {...options.inventory,
        files: options.inventory.files.filter(f => f.path !== missing)};
      activeRead = name === 'complete-fixed' ? createStaticPinnedReader({...options, inventory: inv})
        : createPinnedReader({...options, files: inv.files});
      const start = events.length, row = {name, expectedMissing: name !== 'complete-fixed', moduleLoaded: false};
      results.push(row);
      const preflight = async () => {
        const checks = [];
        for (const f of [...options.inventory.files.filter(f => f.path.startsWith('fonts/')), ...options.media, options.module]) {
          const response = await fetch('http://127.0.0.1:' + server.address().port + '/' + f.path);
          const b = Buffer.from(await response.arrayBuffer());
          const omitted = row.expectedMissing && f.path === missing;
          assert.equal(response.status, omitted ? 404 : 200, f.path);
          if (!omitted) {assert.equal(b.length, f.bytes); assert.equal(hash(b), f.sha256);}
          checks.push({path:f.path,status:response.status,bytes:b.length,sha256:hash(b)});
        }
        return checks;
      };
      row.httpBefore = await preflight();
      if (row.expectedMissing) {
        try {createStaticPinnedReader({...options, inventory: inv}); assert.fail('omission admitted');}
        catch(e) {assert.match(String(e), /missing required static asset: fonts\/System.fon/); row.preflightFailure = String(e);}
      }
      const page = await browser.newPage(), workers = new Set();
      page.on('console', m => events.push({kind: 'console', name, level: m.type(), text: m.text()}));
      page.on('pageerror', e => events.push({kind: 'pageerror', name, error: String(e)}));
      page.on('workercreated', w => {workers.add(w); events.push({kind: 'worker-created', name, url: w.url()});});
      page.on('workerdestroyed', w => {workers.delete(w); events.push({kind: 'worker-destroyed', name, url: w.url()});});
      page.on('close', () => events.push({kind: 'page-close', name}));
      await page.evaluateOnNewDocument(() => {
        window.staticCompile5608 = [];
        const compile = WebAssembly.compile;
        WebAssembly.compile = async function(bytes, ...args) {
          const b = bytes instanceof ArrayBuffer ? bytes : bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
          const sha256 = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), x => x.toString(16).padStart(2, '0')).join('');
          const mod = await Reflect.apply(compile, this, [bytes, ...args]);
          staticCompile5608.push({sha256, bytes: b.byteLength, completed: true}); return mod;
        };
      });
      const scope = {page};
      try {
        await page.goto('http://127.0.0.1:' + server.address().port + '/index.html?debug', {waitUntil: 'load', timeout: Math.min(12000, primary - Date.now())});
        await page.waitForFunction(() => typeof launchApp === 'function', {timeout: 8000});
        scope.owned = await page.evaluateHandle(() => {
          const owned = {hosts: [], requested: new WeakSet()};
          window.proof5608 = {hosts: owned.hosts, stops: [], joins: [], errors: []};
          const init = WineAssembly.prototype.init, stop = WineAssembly.prototype.stop;
          WineAssembly.prototype.init = async function(...args) {
            owned.hosts.push(this);
            try { return await Reflect.apply(init, this, args); }
            catch (e) { proof5608.errors.push(String(e)); throw e; }
          };
          WineAssembly.prototype.stop = function(...args) {
            proof5608.stops.push({at: Date.now(), releaseNow: !!args[0]?.releaseNow});
            const backend = this.guestWorker || this.threadManager?.workerBackend;
            if (backend?.link) proof5608.joins.push(backend.link);
            return Reflect.apply(stop, this, args);
          };
          return owned;
        });
        const controller = async () => {
          // Explicit authored app, canonical launchApp, real host font loading.
          await page.evaluate(() => {
            apps.authored5608 = {exe: 'binaries/authored5608/loop.exe', files: [], requiredFiles: true,
              localFileManifest: 'binaries/authored5608/.wine-assembly-browser.json'};
            document.querySelector('#app-select').add(new Option('Authored static-font proof', 'authored5608'));
            document.querySelector('#app-select').value = 'authored5608'; void launchApp();
          });
          if (row.expectedMissing) {
            await page.waitForFunction(() => proof5608.errors.length > 0, {timeout: Math.min(10000, primary - Date.now())});
            row.initErrors = await page.evaluate(() => proof5608.errors);
            assert(row.initErrors.some(e => e.includes('fonts/System.fon') && e.includes('HTTP 404')), JSON.stringify(row.initErrors));
            row.running = await page.evaluate(() => proof5608.hosts.some(h => h.running));
            assert.equal(row.running, false);
          } else {
            await page.waitForFunction(() => proof5608.hosts.some(h => h.running && h.guestWorker && h._workerLastSlice),
              {timeout: Math.min(16000, primary - Date.now())});
            const sample = () => page.evaluate(address => proof5608.hosts.map(h => ({running: h.running, stopped: h._stopped,
              counter: new DataView(h.memory.buffer).getUint32(h._guestToWasmAddress(address), true), memoryBytes: h.memory.buffer.byteLength,
              blocks: h._workerLastSlice?.blocks, yield: h._workerLastSlice?.yield,
              trapped: String(h._workerLastSlice?.trapped || ''), worker: !!h.guestWorker?.link,
              geometry: {width: innerWidth, height: innerHeight, canvas: [...document.querySelectorAll('canvas')].map(c => ({width:c.width,height:c.height}))}})), guest.counter);
            row.before = await sample(); await wait(180); row.after = await sample();
            assert(row.after[0].counter > row.before[0].counter, 'actual authored guest progress');
            assert(row.after[0].running && row.after[0].worker && !row.after[0].trapped);
            row.compile = await page.evaluate(() => staticCompile5608);
            assert(row.compile.some(c => c.sha256 === options.module.sha256 && c.completed), 'actual pinned module compile completed');
            row.moduleLoaded = true;
            await page.screenshot({path: path.join(output, 'authored-fixed.png')});
          }
          row.compile = await page.evaluate(() => staticCompile5608);
        };
        await probe.withProbeCleanup({controller, scope, deadline,
          record: r => {row.cleanup = r; events.push({kind: 'cleanup', name, at: Date.now(), receipt: r});},
          close: async () => {
            row.terminal = await page.evaluate(async () => {
              const joins = [];
              for (const l of proof5608.joins) {
                for (const [label, p] of [['cpu-terminate', l._cpuRetirement], ['legacy-render-terminate', l._renderLegacyRetirement]])
                  if (p) {await p; joins.push({label, joined: true});}
              }
              return {stops: proof5608.stops, joins, links: proof5608.joins.map(l => ({retired: l._retirementComplete})),
                hosts: proof5608.hosts.map(h => ({stopped:h._stopped,memoryReleased:h.memory===null&&h.instance===null,
                  forced:!!h._guestRuntimeForced, pinned:!!h.memoryPinned,
                  renderAudioAck: 'UNKNOWN'}))};
            });
            const end = Math.min(deadline - 3000, Date.now() + 1000);
            while(workers.size && Date.now() < end) await wait(10);
            row.workersBeforeClose = workers.size;
            await page.close();
          }});
        assert(row.cleanup.ok, JSON.stringify(row.cleanup));
        if (!row.expectedMissing) {
          assert(row.cleanup.hosts[0].stopRequested && row.cleanup.hosts[0].memoryReleased && row.cleanup.hosts[0].runtimeRetired);
          assert(row.terminal.joins.some(j => j.label === 'cpu-terminate'));
          assert(row.terminal.links.every(l => l.retired)); assert.equal(row.workersBeforeClose, 0);
        }
        row.httpAfter = await preflight();
        assert.deepEqual(row.httpAfter, row.httpBefore, 'HTTP pin identity before/after');
        row.responses = events.slice(start).filter(e => e.kind === 'served' || e.kind === '404');
        console.log('PASS live ' + name);
      } catch (e) { row.error = String(e.stack || e); throw e; }
      finally {
        // A pre-controller setup failure still gets the same owned normal Stop
        // barrier before physical closure; no failed scope is revisited.
        if (!page.isClosed()) {
          if (!row.cleanup) row.cleanup = await require('../tools/browser-guest-cleanup.cjs').cleanupBrowserGuests({...scope, deadline});
          await page.close();
        }
        save('live-cases', results); save('http-browser-events', events);
      }
    }
  } finally {
    if (browser) save('browser-close', await probe.closeBrowser(browser, observed, deadline));
    if (profile) fs.rmSync(profile, {recursive: true, force: true});
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
    save('server-profile-close', {serverClosed: !server.listening, profileRemoved: !profile || !fs.existsSync(profile)});
    save('live-cases', results); save('http-browser-events', events);
  }
}

(async () => {
  const isLive = process.argv.includes('--live');
  const output = isLive ? process.env.STATIC_PINS_OUT : fs.mkdtempSync(path.join(os.tmpdir(), 'static-pins5608-'));
  assert(output, 'explicit live output directory required'); fs.mkdirSync(output, {recursive: true});
  const guest = authoredGuest();
  const manifest = Buffer.from(JSON.stringify({schemaVersion: 1, files: []}) + '\n');
  fs.writeFileSync(path.join(output, 'authored-loop.exe'), guest.bytes);
  fs.writeFileSync(path.join(output, 'authored-manifest.json'), manifest);
  const moduleBytes = isLive ? fs.readFileSync(process.env.STATIC_PINS_MODULE) : Buffer.from([0,97,115,109,1,0,0,0]);
  fs.writeFileSync(path.join(output, 'tested.wasm'), moduleBytes);
  const options = {root: output, repository, commit, inventory: enumerateStaticPins({repository, commit}),
    media: [pin('test/binaries/authored5608/loop.exe', guest.bytes, 'authored-loop.exe'),
      pin('test/binaries/authored5608/.wine-assembly-browser.json', manifest, 'authored-manifest.json')],
    module: pin('build/wine-assembly.wasm', moduleBytes, 'tested.wasm')};
  try {
    if (isLive) {
      fs.writeFileSync(path.join(output, 'launch-inputs.json'), JSON.stringify({...options, inventory: undefined, counter: guest.counter}, null, 2));
      await live(options, guest, output);
    } else await controls(options);
  } finally { if (!isLive) fs.rmSync(output, {recursive: true, force: true}); }
})().catch(error => {console.error(error); process.exitCode = 1;});
