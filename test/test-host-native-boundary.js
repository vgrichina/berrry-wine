'use strict';
// Actual Host sources, native decoder calls, native timer delivery and real
// physical Worker creation. This proves supported bridge lifetime semantics;
// it deliberately does not assert complete ordinary-route writer coverage.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const cp = require('node:child_process');
if (!process.execArgv.includes('--experimental-vm-modules')) {
  const child = cp.spawnSync(process.execPath, ['--experimental-vm-modules', __filename],
    {stdio: 'inherit', timeout: 20000});
  if (child.error) throw child.error;
  process.exitCode = child.status === 0 ? 0 : 1;
} else {
  const {create} = require('../tools/wasm-replay/host-native-boundary.cjs');
  const root = path.resolve(__dirname, '..'), sources = {};
  function collect(file) {
    if (Object.hasOwn(sources, file)) return;
    const source = fs.readFileSync(path.join(root, file), 'utf8'); sources[file] = source;
    for (const match of source.matchAll(/require\(['"](\.{1,2}\/[^'"]+)['"]\)/g)) {
      const base = path.posix.normalize(path.posix.join(path.posix.dirname(file), match[1]));
      const next = [base, base + '.js', base + '.cjs', base + '.json']
        .find(n => fs.existsSync(path.join(root, n)) && /\.(js|cjs|json)$/.test(n));
      if (next) collect(next);
    }
  }
  collect('lib/host-imports.js'); collect('lib/guest-thread-host.js');
  (async () => {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-native-boundary-'));
    const workerFile = path.join(temp, 'worker.js');
    fs.writeFileSync(workerFile, "require('node:worker_threads').parentPort.on('message',()=>{});\n");
    const bridge = create({sources, pages: 64, timeoutMs: 3000});
    try {
      // Actual createHostImports and draw_text call the actual native decoder
      // bridge using an offset guest view. Renderer stays inside the realm.
      assert.equal(bridge.run(`
        let drawn='';const renderer={font:'12px sans-serif',ctx:{fillText(text){drawn=text;}}};
        const ctx={getMemory:()=>buffer,renderer};
        const ordinaryHost=require('lib/host-imports.js').createHostImports(ctx);
        bytes.set([0x41,0xc3,0xa9,0x42],123);
        ordinaryHost.host.draw_text(1,2,123,4,0);drawn;
      `), 'AéB');
      assert.equal(bridge.report().nativeCopies, 1);
      console.log('PASS actual ordinary Host offset-view TextDecoder copy');
      // Callback retains the original view in its own realm until delivery;
      // a copy made at registration would lose the mutation before callback.
      assert.equal(await bridge.runAsync(`new Promise(resolve=>{
        const held=new DataView(buffer,160,2);held.setUint8(0,0x41);
        setTimeout(()=>resolve(new TextDecoder().decode(held)),1);
        held.setUint8(1,0x42);
      })`), 'AB');
      console.log('PASS native timer callback retains realm view until actual delivery');
      assert.equal(await bridge.runAsync(`new Promise(resolve=>{
        const id=setTimeout(()=>{bytes[180]=99;},0);clearTimeout(id);
        setTimeout(()=>resolve(bytes[180]),2);
      })`), 0);
      await assert.rejects(bridge.runAsync(`new Promise(()=>{setTimeout(()=>{throw Error('callback fault');},0);})`), /callback fault/);
      bridge.run('const queuedCancel=setTimeout(()=>{bytes[182]=91;},0);null');
      await new Promise(resolve=>setTimeout(resolve,5));
      assert(bridge.report().queued>0);
      bridge.run('clearTimeout(queuedCancel);null');bridge.pump();
      assert.equal(bridge.run('bytes[182]'),0);
      console.log('PASS cancelled/queued callback and callback exception remain distinct');
      // An actual dynamic import loads the unchanged GuestThreadHost CJS body
      // in the same context; no wrapper/source hash grants writer authority.
      assert.equal(await bridge.runAsync(`import('./lib/guest-thread-host.js').then(api=>typeof api.GuestThreadHost)`), 'function');
      console.log('PASS actual async GuestThreadHost module creation');
      // Use the ordinary constructor and WorkerLink.start, not the successful
      // birth-test fixture. Native Worker creation occurs; its raw init bridge
      // refuses BEFORE postMessage and the boundary joins it during cleanup.
      await assert.rejects(bridge.runAsync(`(async()=>{
        const api=await import('./lib/guest-thread-host.js');
        const host=new api.GuestThreadHost({memory,sigs:{},clockIntervalMs:0,workerUrl:${JSON.stringify(workerFile)}});
        const link=host._newLink(1);return await link.start();
      })()`), /uncovered raw Worker buffer\/view\/Memory\/Module transport/);
      const before = bridge.report();
      assert.equal(before.workers.length, 1);
      assert.equal(before.workers[0].joined, false);
      assert.equal(before.fullSyncRequired, true);
      assert.equal(before.rejectedAliases, 1);
      console.log('PASS async ordinary constructor creates physical owner and rejects raw init alias');
      assert.equal(await bridge.runAsync(`import('./not-covered.js').then(()=>0,()=>7)`), 7);
      assert.equal(bridge.report().coverage, 'unknown');
      assert.throws(() => bridge.run('buffer'), /raw\/object result refused/);
      assert.throws(() => bridge.run('throw buffer'), /producer exception contained/);
      console.log('PASS unknown async module and raw results never acquire coverage');
      bridge.run('setTimeout(()=>{bytes[181]=88;},200);null');
    } finally {
      await bridge.close();
      fs.rmSync(temp, {recursive: true, force: true});
    }
    const after = bridge.report();
    assert.equal(after.timers, 0); assert.equal(after.queued, 0);
    assert.equal(after.closed, true); assert.equal(after.fullSyncRequired, true);
    assert(after.workers.every(w => w.joined && Number.isInteger(w.exit)));
    assert.deepEqual(after.history.filter(r=>r.id===after.workers[0].id).map(r=>r.event), ['created','exit','awaited-join']);
    assert.throws(() => bridge.run('1'), /retired/);
    console.log('PASS retirement cancels pending views and records physical exit plus awaited join');
    console.log('LIFETIME ' + JSON.stringify(after));
  })().catch(error => { console.error(error); process.exitCode = 1; });
}
