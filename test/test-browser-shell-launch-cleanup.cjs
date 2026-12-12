'use strict';

// Whole shell launch with real VirtualFS/overlay/store and host.stop/memory
// retirement. Only initialization, image loading and guest execution are
// boundaries: these inert bytes are never presented as a PE or run as x86.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {createBrowserShell} = require('../lib/browser-shell');
const {VirtualFS} = require('../lib/filesystem');
const OverlayStore = require('../lib/overlay-store');
const VfsOverlay = require('../lib/vfs-overlay');
const processBoot = require('../lib/process-boot');
const dllRegistry = require('../lib/dll-registry');
const keys = ['document', 'window', 'location', 'Win98Renderer', 'WineAssembly', 'DllLoader', 'setInterval', 'clearInterval'];
const saved = keys.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
const elements = {'app-select': {value: ''}, screen: {focus() {}}, log: {textContent: ''}, status: {textContent: ''}};
const hosts = [], overlays = [], intervals = new Set();
let mode, gate, store, shell;
const fixture = Buffer.from('inert launch boundary');
const exe = 'C:\\Probe\\child.exe', output = 'C:\\Probe\\output.ini';
function deferred() {
  let resolve, reject;
  const promise = new Promise((a, b) => {resolve = a; reject = b;});
  return {promise, resolve, reject};
}
function put(vfs, name, text) {
  const h = vfs.createFile(name, 0x40000000, 2), bytes = Buffer.from(text);
  assert(h); assert(vfs.writeFile(h, bytes, bytes.length).ok); assert(vfs.closeHandle(h));
}
const tick = () => new Promise(resolve => setImmediate(resolve));
const watchdog = setTimeout(() => {console.error('launch cleanup fixture deadline'); process.exit(2);}, 10000);

(async () => {
  try {
    globalThis.document = {getElementById: id => elements[id] || null, querySelector: () => null};
    globalThis.location = {search: '?debug', href: 'http://localhost/?debug'};
    globalThis.window = {processBoot, dllRegistry, browserInput: {wireCanvasInput() {}},
      mediaImport: {overlayScopeFor: () => ({kind: 'kept', scope: 'authored'})},
      OverlayStore: {...OverlayStore, opfsStore: () => store},
      VfsOverlay: {...VfsOverlay, attach(vfs, options) {
        const originalWrite = vfs.writeFile, overlay = VfsOverlay.attach(vfs, options);
        const detach = overlay.detach;
        const record = {vfs, overlay, originalWrite, calls: 0};
        overlay.detach = () => {record.calls++; return record.pending = detach();};
        overlays.push(record);
        return overlay;
      }},
    };
    globalThis.Win98Renderer = class {constructor() {this.windows = {};} repaint() {}};
    globalThis.DllLoader = {detectRequiredDlls: () => []};
    globalThis.setInterval = (fn, ms) => {const id = saved.find(([k]) => k === 'setInterval')[1].value(fn, ms); intervals.add(id); return id;};
    globalThis.clearInterval = id => {intervals.delete(id); saved.find(([k]) => k === 'clearInterval')[1].value(id);};
    const context = {window, console, TextEncoder, TextDecoder, URLSearchParams, setTimeout, clearTimeout, AbortController};
    vm.runInNewContext(fs.readFileSync(require.resolve('../host.js'), 'utf8') + '\nglobalThis.Host = WineAssembly;', context, {filename: 'host.js'});
    class BoundaryHost extends context.Host {
      constructor() {
        if (mode === 'constructor') throw new Error('controlled constructor failure');
        super(); hosts.push(this); this.stopOptions = []; this.runs = 0;
        this._helpCtx = this.hostCtx = {vfs: new VirtualFS()};
        this.vfsAtStart = this.hostCtx.vfs;
        this.memory = {buffer: new ArrayBuffer(16)};
        this.instance = {exports: {}};
      }
      hasGuestExport() {return false;}
      primeAudio() {}
      async init() {
        if (mode === 'init') throw new Error('controlled initialization failure');
        if (mode === 'pending-init') await gate.promise;
      }
      async loadExe(file, options) {assert.deepEqual(Buffer.from(options.bytes), fixture); return mode !== 'load-declined';}
      async loadDlls() {if (mode === 'dll') throw new Error('controlled DLL failure');}
      run() {assert(!this._stopped); this.runs++; this.running = true;}
      startBackgroundAssets() {}
      stop(options) {
        this.stopOptions.push(options);
        const result = super.stop(options);
        if (mode === 'stop-error') throw new Error('controlled stop error');
        return result;
      }
    }
    globalThis.WineAssembly = BoundaryHost;
    const apps = {};
    const parentVfs = new VirtualFS(); put(parentVfs, exe, fixture);
    const parent = {_helpCtx: {vfs: parentVfs}, memory: {}, running: true, processId: 900};
    const launches = [];
    shell = createBrowserShell({apps, singleApp: false, debugMode: true, screenCanvasSize: () => ({w: 640, h: 480})});
    shell.runningApps.push({wine: parent, name: 'parent'});
    const launch = shell.launchApp;
    shell.launchApp = (...args) => {const p = launch(...args); launches.push(p); return p;};
    function freshStore() {store = {...OverlayStore.memoryStore(), kind: 'opfs'};}
    function entry(extra = {}) {
      return {dynamic: true, exe, workingDirectory: 'C:\\Probe', mounts: [vfs => {put(vfs, exe, fixture);}],
        exeBytes: () => fixture, dlls: [], files: [], ...extra};
    }
    function checkClosed(h, record) {
      assert(h._stopped); assert.equal(h.memory, null, 'real host memory retirement');
      assert.equal(h.instance, null); assert.equal(h.hostCtx, null);
      assert(h.stopOptions.some(o => o && o.releaseNow === true));
      assert.equal(h.runs, 0);
      assert(!shell.runningApps.some(r => r.wine === h));
      if (record) {
        assert.equal(record.calls, 1, 'one actual detach');
        assert.equal(record.vfs.writeFile, record.originalWrite, 'actual wrappers restored');
        assert.equal(h._vfsOverlay, null); assert.equal(h._flushVfsOverlay, null);
        assert.equal(h._vfsOverlayTimer, null);
      }
      assert.equal(intervals.size, 0, 'no checkpoint timer remains');
      assert.equal(parent._helpCtx.vfs, parentVfs); assert(!parent._stopped);
    }
    // Both ShellExecute and tracked CreateProcess callbacks follow real host
    // stop, which drops _helpCtx/memory before asynchronous detach finishes.
    for (const tracked of [false, true]) {
      freshStore(); mode = 'beforeRun'; const exits = [];
      assert(shell.launchVfsExe(exe, parent, 'C:\\Probe', '', {bypassSingleApp: tracked, showCmd: 0,
        beforeRun: async h => {put(h._helpCtx.vfs, output, 'partial output'); throw new Error('controlled beforeRun failure');},
        onExit: child => {assert.equal(hosts.at(-1).memory, null); exits.push(child);},
      }));
      await launches.at(-1);
      const failed = hosts.at(-1), record = overlays.at(-1);
      checkClosed(failed, record); assert.deepEqual(exits, [null]);
      assert(!parentVfs.files.has(parentVfs._normPath(output)), 'failed child cannot merge');
      failed.onStopped(parent); failed.onStopped(failed); failed.onStopped(failed);
      assert.deepEqual(exits, [null]); assert.equal(record.calls, 1);
    }
    for (mode of ['constructor', 'init', 'mount', 'hydrate', 'load-declined', 'dll', 'declared-dll']) {
      freshStore(); const exits = [], priorHosts = hosts.length, priorOverlays = overlays.length;
      if (mode === 'hydrate') store.list = () => {
        // attachDynamicOverlay probes availability once before wrapping.
        store.list = async () => {throw new Error('controlled hydration failure');};
        return Promise.resolve([]);
      };
      apps.probe = entry(mode === 'mount' ? {mounts: [() => {throw new Error('controlled mount failure');}]} :
        mode === 'declared-dll' ? {dlls: ['C:\\Probe\\missing.dll']} : {});
      await shell.launchApp('probe', {showCmd: 0, onExit: child => exits.push(child)});
      assert.deepEqual(exits, [null], mode);
      if (mode === 'constructor') assert.equal(hosts.length, priorHosts);
      else checkClosed(hosts.at(-1), overlays.length > priorOverlays ? overlays.at(-1) : null);
      if (mode === 'declared-dll') assert.match(elements.status.textContent, /declared DLL not found/);
    }
    // Loading is allowed to remain pending. A real stop during that await
    // wins over its eventual resolution and never permits a guest slice.
    freshStore(); mode = 'pending-init'; gate = deferred(); apps.probe = entry();
    const pendingExits = [], pending = shell.launchApp('probe', {onExit: child => pendingExits.push(child)});
    await tick(); const loading = hosts.at(-1);
    assert.equal(loading.stopOptions.length, 0); assert.deepEqual(pendingExits, []);
    assert.equal(loading.runs, 0); assert(loading.memory);
    loading.stop(); gate.resolve(); await pending;
    checkClosed(loading); assert.deepEqual(pendingExits, [null]);

    freshStore(); mode = 'success'; gate = deferred(); let listCalls = 0;
    store.list = () => ++listCalls === 1 ? Promise.resolve([]) : gate.promise;
    const hydrateExits = [], hydrating = shell.launchApp('probe', {onExit: child => hydrateExits.push(child)});
    await tick(); const interrupted = hosts.at(-1), interruptedOverlay = overlays.at(-1);
    assert.equal(interrupted._vfsOverlay, interruptedOverlay.overlay, 'pending hydration has an owner');
    interrupted.stop(); assert.deepEqual(hydrateExits, []);
    gate.resolve([]); await hydrating;
    checkClosed(interrupted, interruptedOverlay); assert.deepEqual(hydrateExits, [null]);

    // Await the real journal's pending store publication before reporting
    // the failed process. Detach must restore wrappers, not merely be called.
    freshStore(); mode = 'success'; gate = deferred(); const batch = deferred();
    const writeBatch = store.writeBatch;
    store.writeBatch = async records => {batch.resolve(); await gate.promise; return writeBatch(records);};
    const detachExits = [];
    const detaching = shell.launchApp('probe', {beforeRun: h => {put(h._helpCtx.vfs, output, 'queued output'); throw new Error('setup rejection before async store');}, onExit: child => detachExits.push(child)});
    await batch.promise; await tick(); const flushing = hosts.at(-1), flushingOverlay = overlays.at(-1);
    assert.deepEqual(detachExits, []); assert.equal(flushingOverlay.calls, 1);
    assert.notEqual(flushingOverlay.vfs.writeFile, flushingOverlay.originalWrite);
    gate.resolve(); await detaching;
    checkClosed(flushing, flushingOverlay); assert.deepEqual(detachExits, [null]);

    freshStore(); mode = 'stop-error'; const stopExits = [];
    await assert.rejects(shell.launchApp('probe', {beforeRun() {throw new Error('setup rejection before stop error');}, onExit: child => stopExits.push(child)}), /controlled stop error/);
    checkClosed(hosts.at(-1), overlays.at(-1)); assert.deepEqual(stopExits, [null]);

    // A real terminal callback during beforeRun competes with a later reject.
    // It must not publish the half-started machine as a successful child.
    freshStore(); mode = 'success'; const competingExits = [];
    await shell.launchApp('probe', {beforeRun: async h => {h.stop(); throw new Error('late setup reject');}, onExit: child => competingExits.push(child)});
    checkClosed(hosts.at(-1), overlays.at(-1)); assert.deepEqual(competingExits, [null]);

    // Consumer callback errors are observable after actual close, not hidden
    // in the launch error guard (or host.stop's defensive callback boundary).
    freshStore(); mode = 'init'; const callbackError = new Error('controlled consumer callback error'); let calls = 0;
    await assert.rejects(shell.launchApp('probe', {onExit() {calls++; throw callbackError;}}), error => error === callbackError);
    assert.equal(calls, 1); checkClosed(hosts.at(-1));

    // Normal stop retains the overlay and publishes child deltas. A stale or
    // foreign callback cannot touch this replacement instance or its journal.
    freshStore(); mode = 'success'; const exits = [];
    const stale = hosts[0].onStopped;
    assert(shell.launchVfsExe(exe, parent, 'C:\\Probe', '', {showCmd: 0, onExit: child => exits.push(child)}));
    await launches.at(-1); const live = hosts.at(-1), record = overlays.at(-1);
    assert.equal(live.runs, 1); assert(intervals.has(live._vfsOverlayTimer));
    stale(live); stale(hosts[0]); live.onStopped(parent);
    assert.equal(shell.currentWine, live); assert.equal(live._vfsOverlay, record.overlay); assert(live.running);
    put(live._helpCtx.vfs, output, 'successful output');
    live.stop(); live.onStopped(live);
    await new Promise(resolve => setTimeout(resolve, 120));
    assert.deepEqual(exits, [live]); assert.equal(intervals.size, 0);
    assert.equal(record.calls, 0, 'normal stop retains saved-VFS journal');
    assert(parentVfs.files.has(parentVfs._normPath(output)), 'normal exit merges child delta');
    assert((await store.list()).some(r => r.path === parentVfs._normPath(output)), 'durable normal-stop flush');

    // Direct/tracked launches have no ShellExecute merge wrapper to mask a
    // duplicate shell notification. Stop-all closes both real hosts normally.
    freshStore(); apps.one = entry(); apps.two = entry(); const trackedExits = [];
    await shell.launchApp('one', {onExit: child => trackedExits.push(child)});
    const one = hosts.at(-1);
    await shell.launchApp('two', {onExit: child => trackedExits.push(child)});
    const two = hosts.at(-1);
    assert(one.running && two.running);
    shell.stopAllApps();
    one.onStopped(one); two.onStopped(two); one.stop(); two.stop();
    await new Promise(resolve => setTimeout(resolve, 120));
    assert.equal(trackedExits.length, 2, 'direct/tracked terminal callbacks exactly once');
    assert.equal(trackedExits[0], one); assert.equal(trackedExits[1], two);
    assert.equal(shell.runningApps.length, 0); assert.equal(intervals.size, 0);
    assert.equal(one.memory, null); assert.equal(two.memory, null);
    console.log('PASS production launch cleanup: constructor/init/mount/hydrate/DLL/beforeRun, real host memory release, competing stop, callback errors, pending loading, durable normal stop and stale/foreign isolation');
  } finally {
    for (const record of overlays) {if (record.pending) await record.pending; else await record.overlay.detach();}
    for (const h of hosts) if (h.memory) h.stop({releaseNow: true});
    for (const id of [...intervals]) clearInterval(id);
    clearTimeout(watchdog);
    for (const [k, descriptor] of saved) {if (descriptor) Object.defineProperty(globalThis, k, descriptor); else delete globalThis[k];}
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
