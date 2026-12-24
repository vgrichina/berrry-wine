'use strict';
// Actual Chromium/index route, using the existing authored Windows API fixture.
// This is emulator SendMessage/snapshot compatibility, without guest patches.
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { chromium } = require('playwright');
const { startStaticServer } = require('./static-server');
const fixture = require('./helpers/xthread-send-pe').build();
(async () => {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-send-snap-'));
  console.log(JSON.stringify({kind:'owned-browser-profile',path:profile,pid:process.pid}));
  let server, browser;
  const errors = [];
  try {
    server = await startStaticServer({root:path.join(__dirname,'..'),crossOriginIsolated:true,cacheControl:'no-store'});
    browser = await chromium.launchPersistentContext(profile,{executablePath:'/usr/bin/google-chrome',headless:true,
      args:['--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']});
    const page = browser.pages()[0];
    page.on('pageerror', e => errors.push(e.message));
    const url = `http://127.0.0.1:${server.address().port}/index.html?no-log`;
    await page.goto(url,{waitUntil:'load',timeout:45000});
    const saved = await page.evaluate(async ({bytes,layout}) => {
      window.WINE_THREADS=true; window.WINE_THREADS_SERIAL=true;
      const wine=new WineAssembly(); wine.renderer=new Win98Renderer(document.createElement('canvas'));
      const owner=wine.enableBrowserSnapshots({maxOutputBytes:64*1024**2,maxChunkBytes:32*1024**2,maxChunks:64});
      window.snapshotFixture={wine,owner};
      await wine.init(); await wine.loadExe('xthread-send.exe',{bytes:Uint8Array.from(bytes)}); await owner.boot();
      const awaitSend=owner.awaitMainSend.bind(owner);
      owner.awaitMainSend=async action=>{const result=await awaitSend(action);wine.setFrozen(true);return result;};
      const word=n=>new DataView(wine.memory.buffer).getUint32(wine._guestToWasmAddress(layout[n]),true);
      const broker=wine.renderer._processSendBroker;
      let savePromise=null, entered=null;
      const backend=wine.guestWorker, original=backend._threadSendStep;
      // Observe a real entered receiver frame at its ordinary driver seam.
      // No callback result, frame, instruction or scheduling reply is replaced.
      backend._threadSendStep=async function(rec,ctx) {
        const result=await original.call(this,rec,ctx);
        if (!savePromise && owner.awaitingSends.size && rec.frameToken && rec.r && rec.r.yield===10) {
          entered={active:owner.activeSteps,awaiting:owner.awaitingSends.size,
            slot:rec.slot,frame:rec.frameToken,phase:rec.phase,yield:rec.r.yield,
            counters:Object.fromEntries(Object.keys(layout).map(n=>[n,word(n)]))};
          const chunks=[];
          savePromise=owner.save({write:b=>chunks.push(b.slice()),close(){},abort(){}})
            .then(()=>new Blob(chunks).arrayBuffer()).then(b=>Array.from(new Uint8Array(b)));
        }
        return result;
      };
      const end=performance.now()+20000;
      wine.setFrozen(true);
      wine.run(2000);
      while (!savePromise && performance.now()<end) {
        const credit=await wine.stepFrozen(1,10);
        if(credit.timedOut)throw Error('original controlled step stalled');
      }
      if (!savePromise) throw Error('actual active main send was not observed');
      const snapshot=await savePromise;
      await owner.waitSendStepBoundary();
      if(!backend.sendDisplayLeases().length)throw Error('original continuation did not park at second display wait');
      const credit=await wine.stepFrozen(1,10);
      if(credit.timedOut)throw Error('original completion credit stalled');
      while(owner.activeSteps&&performance.now()<end)await new Promise(r=>setTimeout(r,5));
      if(owner.activeSteps)throw Error('active main send did not finish');
      const state=await owner.boundary(()=>owner.capture());
      const counters=Object.fromEntries(Object.keys(layout).map(n=>[n,word(n)]));
      const settled={active:owner.activeSteps,awaiting:owner.awaitingSends.size,holding:owner.holding,
        requests:broker.requests.size,mainSend:wine._workerMainSend,workers:state.workers.workers.length};
      wine.stop(); await wine._stopGuestRuntime(); await wine._releaseGuestMemory();
      const memory=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',state.memory)));
      return {memoryBytes:Array.from(state.memory),snapshot,entered,counters,settled,signature:{memory,globals:state.globals,digests:state.digests,host:state.host.map(p=>({id:p.id,json:p.json})),main:state.main,workers:state.workers}};
    },{bytes:Array.from(fixture.bytes),layout:fixture.layout});
    const snapshot=saved.snapshot; delete saved.snapshot;
    const savedMemory=saved.memoryBytes;delete saved.memoryBytes;
    const savedSignature=saved.signature;delete saved.signature;
    console.log(JSON.stringify({scope:'actual active main send capture and completion',saved,errors}));
    assert.equal(saved.entered.active,1); assert.equal(saved.entered.awaiting,1);
    assert.equal(saved.settled.active,0); assert.equal(saved.settled.awaiting,0);
    assert.equal(saved.settled.holding,false); assert.equal(saved.settled.mainSend,null);
    await page.goto(url,{waitUntil:'load',timeout:45000});
    const restored=await page.evaluate(async ({bytes,layout,snapshot}) => {
      window.WINE_THREADS=true;window.WINE_THREADS_SERIAL=true;
      const wine=new WineAssembly();wine.renderer=new Win98Renderer(document.createElement('canvas'));
      const owner=wine.enableBrowserSnapshots({maxOutputBytes:64*1024**2,maxChunkBytes:32*1024**2,maxChunks:64});
      await wine.init();await wine.loadExe('xthread-send.exe',{bytes:Uint8Array.from(bytes)});await owner.boot();
      wine.setFrozen(true);
      let rollbackError=null;
      const restore=owner.registry.restore;
      owner.registry.restore=async function(...args){await restore.apply(this,args);throw Error('active-send after-host-restore failure');};
      try{await owner.restore(Uint8Array.from(snapshot));}catch(e){rollbackError=e.message;}finally{owner.registry.restore=restore;}
      const rollback=owner.lastRollback;
      if(!rollback?.verified)throw Error('active-send rollback failed '+JSON.stringify({rollbackError,rollback}));
      let admission;
      try {admission=await owner.restore(Uint8Array.from(snapshot));}
      catch(error){
        const detail=e=>({name:e.name,message:e.message,stack:e.stack,errors:e.errors?.map(detail)});
        const failure={error:detail(error),rollback:owner.lastRollback,mismatch:owner.lastRestoreMismatch,
          bindings:wine.guestWorker.broker.writerBindings()};
        wine.stop();await wine._stopGuestRuntime();await wine._releaseGuestMemory();return failure;
      }
      const root=structuredClone(wine._workerMainSend);
      let dispatches=0; const adapter=wine._processSendEndpoint.adapter, dispatch=adapter.dispatch;
      adapter.dispatch=function(...args){dispatches++;return dispatch.apply(this,args);};
      const awaitSend=owner.awaitMainSend.bind(owner);
      owner.awaitMainSend=async action=>{const result=await awaitSend(action);wine.setFrozen(true);return result;};
      wine.run(2000);
      const end=performance.now()+20000;
      // run() reconnects the saved entered main step without another slice
      // credit. Both routes reach the genuine second wait before the same
      // next public display credit; no clock or guest field is normalized.
      while(!wine.guestWorker.sendDisplayLeases().length&&performance.now()<end)await new Promise(r=>setTimeout(r,5));
      if(!wine.guestWorker.sendDisplayLeases().length)throw Error('restored continuation did not park at second display wait');
      const credit=await wine.stepFrozen(1,10);
      if(credit.timedOut)throw Error('restored completion credit stalled');
      while((wine._workerMainSend||owner.activeSteps)&&performance.now()<end)await new Promise(r=>setTimeout(r,5));
      if(wine._workerMainSend||owner.activeSteps)throw Error('restored active main send did not finish');
      const word=n=>new DataView(wine.memory.buffer).getUint32(wine._guestToWasmAddress(layout[n]),true);
      const counters=Object.fromEntries(Object.keys(layout).map(n=>[n,word(n)]));
      const state=await owner.boundary(()=>owner.capture());
      wine.stop();await wine._stopGuestRuntime();await wine._releaseGuestMemory();
      const memory=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',state.memory)));
      return {memoryBytes:Array.from(state.memory),admission,rollbackError,rollback,root,counters,dispatches,workers:state.workers.workers.length,signature:{memory,globals:state.globals,digests:state.digests,host:state.host.map(p=>({id:p.id,json:p.json})),main:state.main,workers:state.workers}};
    },{bytes:Array.from(fixture.bytes),layout:fixture.layout,snapshot});
    const restoredMemory=restored.memoryBytes;delete restored.memoryBytes;
    const restoredSignature=restored.signature;delete restored.signature;
    console.log(JSON.stringify({scope:'actual active main send fresh restore',restored,errors}));
    const differences=[];const walk=(a,b,p)=>{if(JSON.stringify(a)===JSON.stringify(b))return;if(a&&b&&typeof a==='object'&&typeof b==='object')for(const k of new Set([...Object.keys(a),...Object.keys(b)]))walk(a[k],b[k],p+'.'+k);else differences.push({path:p,saved:a,restored:b});};
    walk(savedSignature,restoredSignature,'active-send-continuation');
    const unpack=bytes=>{const b=Buffer.from(bytes),pages=b.readUInt32LE(0),out=new Map();let off=8+Math.ceil(pages/8);for(let p=0;p<pages;p++)if((b[8+(p>>3)]>>(p&7))&1){for(let j=0;j<4096;j+=4){const n=b.readUInt32LE(off+j);if(n)out.set(p*4096+j,n);}off+=4096;}return out;};
    const memoryChanges=[];if(savedMemory&&restoredMemory){const a=unpack(savedMemory),b=unpack(restoredMemory);for(const address of new Set([...a.keys(),...b.keys()]))if((a.get(address)||0)!==(b.get(address)||0))memoryChanges.push({address,saved:a.get(address)||0,restored:b.get(address)||0});}
    console.log(JSON.stringify({scope:'complete active send continuation',differences,memoryChanges}));
    assert.deepEqual(differences,[]);
    assert(restored.admission,JSON.stringify(restored));
    assert(restored.root);assert.equal(restored.workers,1);
    assert.deepEqual(restored.counters,saved.counters);
    assert.deepEqual(errors,[]);
  } finally {
    try { if(browser) await browser.close(); }
    finally { server?.closeAllConnections?.();if(server)await new Promise(r=>server.close(r));fs.rmSync(profile,{recursive:true,force:true}); }
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
