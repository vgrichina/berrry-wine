'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const path = require('node:path');
const files = ['lib/snapshot/browser-modules.js', 'tools/wasm-replay/wasm-sigs.js', 'tools/wasm-replay/log-format.js',
  'tools/wasm-replay/gexport.js', 'tools/wasm-replay/observe-globals.cjs', 'lib/snapshot/codec.js', 'lib/snapshot/refusals.js',
  'lib/snapshot/registry.js', 'lib/snapshot/wasm-state.js'];
(async () => {
  const realm = vm.createContext({ TextEncoder, TextDecoder, console, WebAssembly, Uint8Array, ArrayBuffer, SharedArrayBuffer,
    atob, btoa, structuredClone, setTimeout, clearTimeout, self: null });
  vm.runInContext('self = globalThis;', realm);
  for (const file of files) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), realm, { filename: file });
  assert.equal(realm.Buffer, undefined); assert.equal(realm.require, undefined);
  const source = fs.readFileSync(path.join(__dirname, '../build/wine-assembly.wasm'));
  const node = require('../lib/snapshot/wasm-state');
  const browser = realm.SnapshotWasmState;
  const twin = browser.prepareModuleBytes(new Uint8Array(source));
  assert.deepEqual(Buffer.from(twin), node.prepareModuleBytes(source));
  assert.deepEqual(JSON.parse(JSON.stringify(browser.mutableGlobals(source))), node.mutableGlobals(source));
  const memory = new WebAssembly.Memory({initial: 2, maximum: 2, shared: true});
  new Uint8Array(memory.buffer).set([1, 7, 9], 8192);
  assert.deepEqual(Buffer.from(browser.saveMemory(memory).data), node.saveMemory(memory).data);
  const saved = browser.saveMemory(memory).data;
  new Uint8Array(memory.buffer).fill(3);
  browser.restoreMemory(memory, saved);
  assert.equal(new Uint8Array(memory.buffer)[8193], 7);
  assert.equal(new Uint8Array(memory.buffer)[0], 0);
  await vm.runInContext(`(async () => {
    const registry = SnapshotRegistry.createSnapshotRegistry(), released = [];
    registry.register({id:'a',version:1,release:()=>{released.push('a'); throw Error('expected');}});
    registry.register({id:'b',version:1,release:()=>released.push('b')});
    let failed = false;
    try { await registry.release(); } catch { failed = true; }
    if (!failed || released.join(',') !== 'a,b') throw Error('release skipped owner');
  })()`, realm);
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../lib/snapshot/browser-owner.js'),'utf8'),realm);
  await vm.runInContext(`(async () => {
    const make = () => {
      const owner = new BrowserSnapshotOwner({running:true,processId:7},
        {maxOutputBytes:1024,maxChunkBytes:1024,maxChunks:4});
      owner.ctx = {};
      return owner;
    };
    const ready = make();
    await ready.boot();
    if (!ready.booted || ready.loopInstalled) throw Error('DLL readiness was confused with an installed loop');
    ready.wrapStep(async () => {});
    await ready.boot(); // Existing boot is idempotent after the loop starts.
    const late = make();
    late.wrapStep(async () => {});
    let rejected = false;
    try { await late.boot(); } catch (e) { rejected = /boot must precede run/.test(e.message); }
    if (!rejected || late.booted) throw Error('first boot after loop installation was accepted');
  })()`, realm);
  await vm.runInContext(`(async () => {
    // Exercise the real restore admission guard, with the codec and transaction
    // seams isolated. DLL-ready running is distinct from an installed loop.
    const make=()=>{
      const o=new BrowserSnapshotOwner({running:true},{maxOutputBytes:1024,maxChunkBytes:1024,maxChunks:4});
      o.instances=[{kind:'main',tid:0}];
      o.readSnapshot=async()=>[];o.admit=()=>({});
      o.boundary=async()=> 'owned-fresh-boundary';
      return o;
    };
    if(await make().restore(new Uint8Array())!=='owned-fresh-boundary')throw Error('DLL-ready restore did not reach its owner');
    for(const mode of ['installed','active','instances','children']){
      const o=make();o.wine.running=false;
      if(mode==='installed')o.wrapStep(async()=>{});
      if(mode==='active')o.activeSteps=1;
      if(mode==='instances')o.instances.push({kind:'coop',tid:1});
      if(mode==='children')o.wine.guestWorker={threadLinks:new Map([[1,{}]])};
      let rejected=false;try{await o.restore(new Uint8Array());}catch(e){rejected=/fresh boot before run/.test(e.message);}
      if(!rejected)throw Error('restore accepted nonfresh owner: '+mode);
    }
  })()`, realm);
  await vm.runInContext(`(async () => {
    // The browser loop's last event keeps a process lifetime as well as a
    // wasm owner. Its process points back at a non-serializable live host.
    SnapshotHostParts={registerHostParts(){}};
    StorageImports={registerSnapshot(){}};
    SnapshotAudioPart={registerAudioPart(){}};
    SnapshotD3dWorkerPart={registerD3dWorkerPart(){}};
    const make=()=>{
      class GuestHost {}
      const wine=new GuestHost();
      wine.instance={};wine.renderer={};wine._audioSchedulerNow=()=>0;
      wine._guestTickState=()=>({});
      const owner=new BrowserSnapshotOwner(wine,{maxOutputBytes:1024,maxChunkBytes:1024,maxChunks:4});
      const ctx={windowLookupLifetime:{wine,exited:false}};
      owner.bindHost(ctx,{host:{},gdi:{}});owner.finishInit();
      return {wine,owner,ctx};
    };
    const a=make(),b=make();
    a.wine._lastInputEvent={type:'mouse',pointerProcess:a.ctx.windowLookupLifetime,
      pointerWasm:a.wine.instance,otherOwner:a.ctx.windowLookupLifetime};
    const part=a.owner.registry.get('browser-loop'),saved=part.save();
    await b.owner.registry.get('browser-loop').restore(saved);
    const event=b.wine._lastInputEvent;
    if(event.pointerProcess!==b.ctx.windowLookupLifetime||event.otherOwner!==event.pointerProcess||
      event.pointerWasm!==b.wine.instance||event.pointerProcess===a.ctx.windowLookupLifetime)
      throw Error('last input event did not bind to the fresh process/instance');
    if(JSON.stringify(saved.json)!==JSON.stringify(b.owner.registry.get('browser-loop').save().json))
      throw Error('process-owner token changed the complete loop state');
    // A foreign process is not silently rebound to the main process.
    a.wine._lastInputEvent.pointerProcess={wine:new (class ForeignHost {})()};
    let rejected=false;try{part.save();}catch(e){rejected=/unlisted class ForeignHost/.test(e.message);}
    if(!rejected)throw Error('foreign process identity was silently accepted');
  })()`,realm);
  await vm.runInContext(`(async () => {
    const tick={wallStartMs:0}, wine={renderer:{},running:true,_audioSchedulerNow:()=>0,
      _guestTickState:()=>tick,guestWorker:{snapshotHoldClock(){},snapshotReleaseClock(){},
        async snapshotSettle(){settled++;},snapshotReleaseSends(){}}};
    const owner=new BrowserSnapshotOwner(wine,{maxOutputBytes:1024,maxChunkBytes:1024,maxChunks:4});
    owner.ctx={};owner.booted=true;
    let finish,returned=false,settled=0;
    const step=owner.wrapStep(async()=>{
      await owner.awaitMainSend(()=>new Promise(resolve=>{finish=resolve;}));returned=true;
    });
    const pending=step();
    await owner.boundary(async()=>{
      if(settled!==1||owner.activeSteps!==1||owner.awaitingSends.size!==1)throw Error('send driver was not settled');
      finish();await Promise.resolve();await Promise.resolve();
      if(returned)throw Error('main continuation ran inside snapshot boundary');
    });
    await pending;
    if(!returned||owner.activeSteps||owner.awaitingSends.size)throw Error('main continuation was lost');
    try {await owner.boundary(()=>{throw Error('injected boundary failure');});throw Error('missing failure');}
    catch(e){if(e.message!=='injected boundary failure')throw e;}
    if(owner.busy||owner.holding)throw Error('failed boundary retained custody');
  })()`,realm);
  console.log('PASS browser shared transforms: exact production snapshot twin and memory framing; Web-only realm, release fanout. Host/Worker execution is a separate Chromium fixture.');
})().catch(error => { console.error(error); process.exitCode = 1; });
