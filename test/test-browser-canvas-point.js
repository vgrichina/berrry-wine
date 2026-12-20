'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm');
const {Win98Renderer} = require('../lib/renderer');
const {collectCanvasPoint, reviewCanvasPoint, withCanvasPoint} = require('../tools/browser-canvas-point.cjs');

function fixture() {
  const target = () => ({listeners: {}, addEventListener(k, f) { this.listeners[k] = f; }, removeEventListener() {}});
  const style = {objectFit: 'contain', objectPosition: '50% 50%', opacity: '1', visibility: 'visible', display: 'block', pointerEvents: 'auto'};
  let bounds = {left: 17, top: 34, width: 937, height: 739};
  const canvas = Object.assign(target(), {id: 'screen', tagName: 'CANVAS', isConnected: true,
    width: 803, height: 601, style, parentElement: null, classList: {toggle() {}}, focus() {}, setAttribute() {},
    getBoundingClientRect: () => bounds});
  const renderer = Object.create(Win98Renderer.prototype);
  Object.assign(renderer, {canvas, windows: {}, viewMode: 'fit', _exclusiveTransform: {
    srcX: 7, srcY: 11, srcW: 503, srcH: 347, dstX: 0, dstY: 19, dstW: 803, dstH: 563}});
  const document = Object.assign(target(), {getElementById: () => canvas, activeElement: canvas,
    elementFromPoint: () => canvas, querySelectorAll: () => [], body: {}, documentElement: {}});
  const window = target();
  const ctx = vm.createContext({document, window, sharedRenderer: renderer, innerWidth: 1300, innerHeight: 1000,
    devicePixelRatio: 1, getComputedStyle: n => n.style, module: {exports: {}}, console,
    setTimeout: () => 1, clearTimeout() {}, setInterval: () => 1, clearInterval() {}});
  const read = vm.runInContext('(' + collectCanvasPoint.toString() + ')', ctx);
  vm.runInContext(fs.readFileSync(require.resolve('../lib/browser-input'), 'utf8'), ctx);
  let delivered;
  renderer.handleMouseMove = (x, y) => { delivered = renderer._mapExclusiveInputPoint(x, y); };
  renderer.handleMenuHover = () => {};
  ctx.module.exports.wireCanvasInput(canvas, renderer, {runningApps: [{relativeMouse: false, wine: {running: true}}]});
  return {read, ctx, canvas, renderer, document, style, setBounds: r => { bounds = r; }, getBounds: () => bounds,
    deliver(client) { canvas.onmousemove({clientX: client.x, clientY: client.y, buttons: 0, preventDefault() {}}); return delivered; }};
}

async function controls() {
  const f = fixture(), rows = [];
  const check = (space, x, y, label, unit) => {
    const snapshot = f.read({space, x, y, ...(unit ? {unit} : {})}, null);
    const r = snapshot.receipt;
    assert.deepEqual(f.deliver(r.client), {...r.guest}, label + ' actual DOM bridge');
    assert.deepEqual(JSON.parse(JSON.stringify(f.read({space, x, y, ...(unit ? {unit} : {})}, snapshot))), JSON.parse(JSON.stringify(r)));
    rows.push(label); return r;
  };
  const trigger = check('guest', 231, 173, '937x739 CSS, 803x601 backing, toolbar offset and renderer fit');
  assert.equal(trigger.geometry.input.width, 937); assert.equal(trigger.geometry.input.top, 34);
  assert.notEqual(trigger.geometry.input.backingWidth, 640);
  check('client', trigger.client.x, trigger.client.y, 'client');
  check('css-canvas', trigger.cssCanvas.x, trigger.cssCanvas.y, 'CSS canvas');
  check('backing', trigger.backing.x, trigger.backing.y, 'integer backing');
  check('css-canvas', 0.5, 0.5, 'CSS fractions', 'fraction');
  for (const fit of ['fill', 'contain']) for (const dpr of [1, 1.5, 2]) {
    f.style.objectFit = fit; f.ctx.devicePixelRatio = dpr;
    f.setBounds({left: 37, top: 83, width: 700, height: 800});
    check('guest', 231, 173, fit + ' scale/DPR ' + dpr);
  }
  const presenter = {...f.canvas, id: 'screen-present', width: 1200, height: 900,
    style: {...f.style, opacity: '1'}, getBoundingClientRect: f.canvas.getBoundingClientRect};
  f.renderer.presentationFilter = {}; f.renderer.presentationCanvas = presenter; f.style.opacity = '0';
  f.renderer._exclusivePresentationViewport = {nativeX: 7, nativeY: 11, nativeW: 503, nativeH: 347,
    outputW: 1200, outputH: 900, dstX: 30, dstY: 70, dstW: 1140, dstH: 760};
  check('guest', 231, 173, 'filtered presentation output/viewport');
  function rejects(mutator, request, pattern, label) {
    const restore = mutator();
    try { assert.throws(() => f.read(request || {space: 'guest', x: 231, y: 173}, null), pattern, label); rows.push(label); }
    finally { restore(); }
  }
  rejects(() => { f.document.elementFromPoint = () => ({}); return () => { f.document.elementFromPoint = () => f.canvas; }; }, null, /covered/, 'covered before input');
  rejects(() => { presenter.style.opacity = '0'; return () => { presenter.style.opacity = '1'; }; }, null, /hidden/, 'hidden');
  rejects(() => { f.canvas.width = 0; return () => { f.canvas.width = 803; }; }, null, /nonzero/, 'zero backing');
  rejects(() => { f.renderer._exclusiveTransform.srcW = 0; return () => { f.renderer._exclusiveTransform.srcW = 503; }; }, null, /noninvertible/, 'singular transform');
  rejects(() => () => {}, {space: 'client', x: 38, y: 84}, /letterbox|play area/, 'letterbox outside');
  rejects(() => () => {}, {space: 'guest', x: 900, y: 173}, /outside/, 'outside guest');
  rejects(() => () => {}, {space: 'client', x: Infinity, y: 1}, /finite/, 'unsafe point');
  rejects(() => () => {}, {space: 'css-canvas', unit: 'fraction', x: 1, y: 0.5}, /fraction/, 'fraction endpoint');
  rejects(() => () => {}, {space: 'backing', x: 803, y: 0}, /outside/, 'backing endpoint');
  rejects(() => () => {}, {space: 'guest', x: 231.5, y: 173}, /outside/, 'fractional guest');
  rejects(() => { f.document.pointerLockElement = f.canvas; return () => { delete f.document.pointerLockElement; }; },
    null, /pointer lock/, 'pointer locked');
  rejects(() => { f.style.pointerEvents = 'none'; return () => { f.style.pointerEvents = 'auto'; }; },
    null, /inactive/, 'input disabled');
  rejects(() => { presenter.style.objectFit = 'cover'; return () => { presenter.style.objectFit = 'contain'; }; },
    null, /unsupported/, 'unsupported fit');
  rejects(() => { f.canvas.parentElement = {style: {...f.style, opacity: '0'}}; return () => { f.canvas.parentElement = null; }; },
    null, /hidden/, 'hidden ancestor');
  const original = {space: 'guest', x: 231, y: 173};
  const snapshot = f.read(original, null);
  f.setBounds({left: 38, top: 83, width: 700, height: 800});
  assert.throws(() => f.read(original, snapshot), /stale/); rows.push('resize stale');
  f.setBounds({left: 37, top: 83, width: 700, height: 800});
  const replacement = {...f.canvas}; f.document.getElementById = () => replacement; f.renderer.canvas = replacement;
  assert.throws(() => f.read(original, snapshot), /stale/); rows.push('replacement stale');
  f.document.getElementById = () => f.canvas; f.renderer.canvas = f.canvas;
  for (const [object, key, value] of [[f.ctx, 'devicePixelRatio', 3], [f.canvas, 'height', 602],
    [f.renderer._exclusiveTransform, 'srcX', 8], [f.renderer._exclusivePresentationViewport, 'dstX', 31]]) {
    const before = object[key]; object[key] = value;
    assert.throws(() => f.read(original, snapshot), /stale/); rows.push(key + ' stale'); object[key] = before;
  }
  presenter.style.objectPosition = '25% 75%';
  check('guest', 231, 173, 'noncenter object position');
  presenter.style.objectPosition = '50% 50%';
  const plain = fixture(); plain.renderer._exclusiveTransform = null;
  const plainReceipt = plain.read({space: 'guest', x: 231, y: 173}, null).receipt;
  assert.deepEqual(plain.deliver(plainReceipt.client), {...plainReceipt.guest}); rows.push('desktop without exclusive transform');
  // Real helper orchestration against this realm, including inactive guards.
  let inputs = 0, handles = 0;
  const page = {isClosed: () => false, evaluateHandle: async (fn, req) => { handles++; return {...f.read(req, null), dispose: async () => { handles--; }}; },
    evaluate: async (fn, ...args) => fn === collectCanvasPoint ? f.read(...args) : fn(...args)};
  const review = await reviewCanvasPoint(page, original);
  f.document.elementFromPoint = () => ({});
  await assert.rejects(review.verify(), /covered/); assert.equal(inputs, 0);
  await review.dispose(); await assert.rejects(review.verify(), /inactive/); assert.equal(handles, 0);
  f.document.elementFromPoint = () => f.canvas;
  await withCanvasPoint(page, original, () => { inputs++; }); assert.equal(inputs, 1); assert.equal(handles, 0);
  rows.push('review/dispose/inactive and overlap before dispatch');
  const mutable = {...original}, fixed = await reviewCanvasPoint(page, mutable);
  mutable.x = 232;
  assert.equal((await fixed.verify()).request.x, 231); await fixed.dispose(); rows.push('caller request mutation isolated');
  await assert.rejects(withCanvasPoint(page, original, () => { throw Error('dispatch failed'); }), /dispatch failed/);
  assert.equal(handles, 0); rows.push('dispatch failure disposes guard');
  // RED and exact old inverse reversion use this same current real mapper.
  const oldClient = {x: 37 + (231 + 0.5) * 700 / 803, y: 83 + (173 + 0.5) * 800 / 601};
  assert.notDeepEqual(f.deliver(oldClient), {...snapshot.receipt.guest}); rows.push('old rect-ratio inverse RED');
  assert.throws(() => assert.equal(trigger.geometry.input.width, 640), /937 !== 640/); rows.push('exact sealed trigger assertion RED');
  console.log('PASS canvas point controls ' + JSON.stringify(rows));
  return rows;
}

function authoredPE() {
  const {MiniPe} = require('./helpers/mini-pe');
  const pe = new MiniPe({imports: {'KERNEL32.dll': ['Sleep'], 'USER32.dll': [
    'RegisterClassA', 'CreateWindowExA', 'PeekMessageA', 'DispatchMessageA', 'DefWindowProcA', 'SetWindowTextA']}});
  pe.data('class', 'CanvasPoint5604'); pe.data('waiting', 'Canvas point waiting');
  pe.data('pass', 'Canvas point 231,173 PASS'); pe.data('fail', 'Canvas point unexpected');
  const wc = Buffer.alloc(40); wc.writeUInt32LE(0x400000, 16);
  pe.data('wc', wc); pe.dataLabel('wc', 4, 'wndproc');
  const classAt = pe.addr('class'); pe.blobs.find(b => b.at + 0x401000 === pe.addr('wc')).bytes.writeUInt32LE(classAt, 36);
  pe.data('hwnd', 4); pe.data('msg', 28);
  pe.label('entry'); pe.pushData('wc'); pe.callImport('RegisterClassA');
  for (const arg of [0, 0x400000, 0, 0, 347, 503, 0, 0, 0x90000000, pe.addr('waiting'), classAt, 0]) pe.push(arg);
  pe.callImport('CreateWindowExA'); pe.storeEax('hwnd');
  pe.label('loop');
  pe.push(1); pe.push(0); pe.push(0); pe.push(0); pe.pushData('msg'); pe.callImport('PeekMessageA');
  pe.testEax(); pe.jz('sleep'); pe.pushData('msg'); pe.callImport('DispatchMessageA');
  pe.label('sleep'); pe.push(10); pe.callImport('Sleep'); pe.jmp('loop');
  pe.label('wndproc'); pe.cmpArg(8, 0x200); pe.jnz('def');
  pe.cmpArg(16, (173 << 16) | 231); pe.jnz('wrong');
  pe.pushData('pass'); pe.jmp('title');
  pe.label('wrong'); pe.pushData('fail');
  pe.label('title'); pe.pushMem('hwnd'); pe.callImport('SetWindowTextA'); pe.movEax(0); pe.ret(16);
  pe.label('def'); for (let i = 0; i < 4; i++) pe._b(0xff, 0x74, 0x24, 16);
  pe.callImport('DefWindowProcA'); pe.ret(16);
  return pe.build('entry');
}

async function live() {
  const path = require('node:path'), crypto = require('node:crypto');
  const probe = require('../tools/web-input-probe.js');
  const output = process.env.CANVAS_POINT_OUT, primary = Number(process.env.CANVAS_POINT_PRIMARY), end = Number(process.env.CANVAS_POINT_DEADLINE);
  assert(output && primary > Date.now() && primary - Date.now() <= 90000 && end > primary && end - primary <= 20000);
  const beforePrimary = async work => {
    let timer;
    try { return await Promise.race([work(), new Promise((_, reject) => {
      timer = setTimeout(() => reject(Error('canvas point primary deadline')), Math.max(0, primary - Date.now()));
    })]); } finally { clearTimeout(timer); }
  };
  const save = (name, value) => fs.writeFileSync(path.join(output, name + '.json'), JSON.stringify(value, null, 2) + '\n');
  const sha = b => crypto.createHash('sha256').update(b).digest('hex');
  const pe = authoredPE(); fs.writeFileSync(path.join(output, 'authored-point.exe'), pe);
  const served = new Map(), cache = new Map(), root = path.resolve(__dirname, '..');
  const server = require('node:http').createServer((req, res) => {
    const file = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).slice(1) || 'index.html';
    const headers = {'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cache-Control': 'no-store'};
    try {
      assert(!file.split('/').includes('..'));
      assert(!/(?:^|\/)binaries\//.test(file) || file === 'binaries/authored5604.exe');
      if (!cache.has(file)) cache.set(file, file === 'binaries/authored5604.exe' ? pe : file === 'api/auth/user'
        ? Buffer.from('{"user":null}') : fs.readFileSync(path.join(root, file)));
      const b = cache.get(file); served.set(file, {bytes: b.length, sha256: sha(b)});
      if (file.endsWith('.wasm')) fs.writeFileSync(path.join(output, path.basename(file)), b);
      res.writeHead(200, {...headers, 'Content-Type': file.endsWith('.js') ? 'text/javascript' : file.endsWith('.html') ? 'text/html'
        : file.endsWith('.wasm') ? 'application/wasm' : file.endsWith('.json') ? 'application/json' : 'application/octet-stream'}); res.end(b);
    } catch { res.writeHead(404, headers); res.end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const profile = fs.mkdtempSync('/tmp/canvas-point5604-'), events = [], workerURLs = new Set();
  let browser, waited, scope = {}, receipt, closeReceipt, terminals, error, pointReceipt, negatives, proof;
  const note = (kind, fields = {}) => events.push({kind, at: Date.now(), ...fields});
  try {
    assert(Number(fs.statfsSync('/home').bavail) * Number(fs.statfsSync('/home').bsize) > 1500000000);
    assert(Number(/MemAvailable:\s+(\d+)/.exec(fs.readFileSync('/proc/meminfo', 'utf8'))[1]) >= 2560000);
    browser = await require('puppeteer').launch({executablePath: '/opt/google/chrome/chrome', headless: true,
      defaultViewport: null, userDataDir: profile, protocolTimeout: 5000, timeout: Math.min(15000, primary - Date.now()),
      handleSIGINT: false, handleSIGTERM: false, handleSIGHUP: false,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-background-networking', '--disable-component-update', '--disable-sync']});
    waited = probe.observeBrowserExit(browser);
    const pid = browser.process().pid;
    note('browser-start', {pid, startToken: fs.readFileSync('/proc/' + pid + '/stat', 'utf8').split(') ').at(-1).split(' ')[19]});
    const page = scope.page = await browser.newPage();
    page.on('workercreated', w => { workerURLs.add(w.url()); note('actual-worker-created', {url: w.url()}); });
    page.on('workerdestroyed', w => { workerURLs.delete(w.url()); note('actual-worker-destroyed', {url: w.url()}); });
    const close = async deadline => {
      if (!page.isClosed()) terminals = await page.evaluate(async () => {
        await Promise.all(pointProof.links.flatMap(l => [l._cpuRetirement, l._renderLegacyRetirement].filter(Boolean)));
        return {stops: pointProof.stops, links: pointProof.links.map(l => ({retired: l._retirementComplete === true,
          cpuJoined: !!l._cpuRetirement, legacyJoined: !!l._renderLegacyRetirement})),
          hosts: pointProof.hosts.map(h => ({stopped: h._stopped, released: h.memory === null && h.instance === null, pinned: !!h.memoryPinned}))};
      });
      note('before-browser-close', {liveWorkerCount: workerURLs.size});
      closeReceipt = await probe.closeBrowser(browser, waited, deadline); note('actual-browser-close', closeReceipt);
    };
    await page.goto('http://127.0.0.1:' + server.address().port + '/index.html?debug', {waitUntil: 'load', timeout: 10000});
    await page.waitForFunction(() => typeof launchApp === 'function', {timeout: 10000});
    scope.owned = await page.evaluateHandle(() => {
      const owned = {hosts: [], requested: new WeakSet()};
      window.pointProof = {hosts: owned.hosts, links: [], stops: 0, moves: 0, bridge: []};
      const init = WineAssembly.prototype.init, stop = WineAssembly.prototype.stop;
      WineAssembly.prototype.init = function(...args) { owned.hosts.push(this); return Reflect.apply(init, this, args); };
      WineAssembly.prototype.stop = function(...args) {
        pointProof.stops++; const backend = this.guestWorker || this.threadManager?.workerBackend;
        if (backend?.link) pointProof.links.push(backend.link);
        return Reflect.apply(stop, this, args);
      };
      return owned;
    });
    await probe.withProbeCleanup({scope, deadline: end, record: r => { receipt = r; note('normal-stop-memory-receipt', r); }, close,
      controller: () => beforePrimary(async () => {
        await page.evaluate(() => {
          apps.authored5604 = {exe: 'binaries/authored5604.exe', files: [], requiredFiles: true, relativeMouse: false};
          document.querySelector('#app-select').add(new Option('Authored coordinate fixture', 'authored5604'));
          document.querySelector('#app-select').value = 'authored5604'; void launchApp();
        });
        await page.waitForFunction(() => pointProof.hosts.some(h => h.running && h.guestWorker && h._workerLastSlice) &&
          Object.values(sharedRenderer.windows).some(w => w.title === 'Canvas point waiting'), {timeout: 15000});
        assert(workerURLs.size > 0);
        // A visible authored CSS layout, not a viewport override or a guest
        // coordinate oracle. Backing and renderer state remain production-owned.
        await page.evaluate(() => {
          const c = document.getElementById('screen');
          c.style.setProperty('width', '937px', 'important'); c.style.setProperty('height', '739px', 'important');
          c.style.setProperty('position', 'fixed', 'important'); c.style.setProperty('left', '17px', 'important');
          c.style.setProperty('top', '34px', 'important'); c.style.setProperty('object-fit', 'contain', 'important');
          c.addEventListener('mousemove', () => { pointProof.moves++; }, true);
          const move = sharedRenderer.handleMouseMove;
          sharedRenderer.handleMouseMove = function(x, y, ...rest) {
            const p = this.mapCanvasPoint(x, y); pointProof.bridge.push({backingX: x, backingY: y, guestX: p.x, guestY: p.y});
            return Reflect.apply(move, this, [x, y, ...rest]);
          };
        });
        const request = {space: 'guest', x: 231, y: 173};
        const stale = await reviewCanvasPoint(page, request);
        await page.evaluate(() => document.getElementById('screen').style.setProperty('left', '18px', 'important'));
        await assert.rejects(stale.verify(), /stale/); await stale.dispose();
        assert.equal(await page.evaluate(() => pointProof.moves), 0);
        await page.evaluate(() => document.getElementById('screen').style.setProperty('left', '17px', 'important'));
        const covered = await reviewCanvasPoint(page, request);
        await page.evaluate(p => {
          const el = document.createElement('div'); el.id = 'authored-cover';
          Object.assign(el.style, {position: 'fixed', left: p.x - 4 + 'px', top: p.y - 4 + 'px', width: '8px', height: '8px', zIndex: '2147483647'});
          document.body.append(el);
        }, covered.receipt.client);
        await assert.rejects(covered.verify(), /covered/); await covered.dispose();
        assert.equal(await page.evaluate(() => pointProof.moves), 0);
        await page.evaluate(() => document.getElementById('authored-cover').remove());
        negatives = {staleRefusedBeforeInput: true, overlapRefusedBeforeInput: true, moves: 0};
        await withCanvasPoint(page, request, async r => { pointReceipt = r; await page.mouse.move(r.client.x, r.client.y); });
        await page.waitForFunction(() => Object.values(sharedRenderer.windows).some(w => w.title === 'Canvas point 231,173 PASS'), {timeout: 5000});
        proof = await page.evaluate(() => ({moves: pointProof.moves, bridge: pointProof.bridge,
          titles: Object.values(sharedRenderer.windows).map(w => String(w.title)),
          live: pointProof.hosts.map(h => ({running: h.running, stopped: h._stopped,
            blocks: h._workerLastSlice?.blocks ?? null, trapped: h._workerLastSlice?.trapped ? String(h._workerLastSlice.trapped) : null}))}));
        assert(proof.moves >= 1); assert(proof.bridge.some(p => p.guestX === 231 && p.guestY === 173));
        assert.equal(pointReceipt.geometry.input.width, 937); assert.equal(pointReceipt.geometry.input.height, 739);
        assert.equal(pointReceipt.geometry.input.top, 34);
        assert(Date.now() < primary, 'fixed primary deadline');
      })});
    assert(receipt.ok); assert.equal(terminals.stops, 1);
    assert(terminals.hosts.every(h => h.stopped && h.released && !h.pinned));
    assert(terminals.links.length && terminals.links.every(l => l.retired && l.cpuJoined && l.legacyJoined));
    assert(closeReceipt.actualWait && closeReceipt.stdoutEOF && closeReceipt.stderrEOF);
    assert(events.some(e => e.kind === 'actual-worker-destroyed'));
    console.log('PASS actual browser + authored PE Worker coordinates, stale/overlap no-input, Stop/memory/joins/EOF');
  } catch (e) { error = {name: e.name, message: e.message, stack: e.stack}; throw e; }
  finally {
    if (browser?.connected) { browser.process().kill('SIGKILL'); if (waited) await waited; }
    fs.rmSync(profile, {recursive: true, force: true});
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
    save('live', {primaryDeadline: primary, cleanupDeadline: end, pointReceipt, negatives, proof, receipt, terminals, closeReceipt, events, error});
    save('served', Object.fromEntries(served));
  }
}

module.exports = {controls, authoredPE, fixture};
if (require.main === module) (async () => { await controls(); if (process.argv.includes('--live')) await live(); })()
  .catch(e => { console.error(e); process.exitCode = 1; });
