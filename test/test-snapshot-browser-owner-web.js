'use strict';
// Actual index.html + WineAssembly + real guest Worker fixture. It uses an
// authored PE, never downloaded game media. Unit byte-transform tests are not
// counted as host initialization/execution coverage. A successful container
// capture is distinct from full restore/continuation parity.
const assert = require('node:assert/strict'), fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { chromium } = require('playwright');
const { startStaticServer } = require('./static-server');
const { MiniPe } = require('./helpers/mini-pe');
function fixture(custody = false) {
  const pe = new MiniPe({ imports: { 'KERNEL32.dll': ['CreateThread', 'Sleep', ...(custody ? ['CreateFileA','ReadFile','CloseHandle'] : [])], 'USER32.dll': ['PeekMessageA', ...(custody ? ['RegisterClassA','CreateWindowExA','ShowWindow','DefWindowProcA'] : [])] } });
  pe.data('mainCount', 4); pe.data('childCount', 4); pe.data('msg', 28);
  if(custody){
    pe.data('path','c:\\fixture.dat');pe.data('readValue',4);pe.data('readBytes',4);pe.data('file',4);
    pe.data('class','SnapshotFixture');pe.data('title','Snapshot custody fixture');
    const wc=Buffer.alloc(40);wc.writeUInt32LE(0x400000,16);wc.writeUInt32LE(16,28);wc.writeUInt32LE(pe.addr('class'),36);
    pe.data('wc',wc);pe.dataLabel('wc',4,'wndproc');
  }
  pe.label('main');
  if(custody){
    pe.pushData('wc');pe.callImport('RegisterClassA');
    pe.push(0);pe.push(0x400000);pe.push(0);pe.push(0);pe.push(120);pe.push(240);pe.push(30);pe.push(30);
    pe.push(0x00cf0000);pe.pushData('title');pe.pushData('class');pe.push(0);pe.callImport('CreateWindowExA');
    pe.push(5);pe.pushEax();pe.callImport('ShowWindow');
    pe.push(0);pe.push(0);pe.push(3);pe.push(0);pe.push(1);pe.push(0x80000000);pe.pushData('path');pe.callImport('CreateFileA');pe.storeEax('file');
    pe.push(0);pe.pushData('readBytes');pe.push(4);pe.pushData('readValue');pe.pushEax();pe.callImport('ReadFile');
    pe.pushMem('file');pe.callImport('CloseHandle');
  }
  pe.push(0); pe.push(0); pe.push(0); pe.pushLabel('child'); pe.push(0); pe.push(0); pe.callImport('CreateThread');
  pe.label('loop'); pe.incMem('mainCount');
  pe.push(1); pe.push(0); pe.push(0); pe.push(0); pe.pushData('msg'); pe.callImport('PeekMessageA');
  pe.push(1); pe.callImport('Sleep'); pe.jmp('loop');
  pe.label('child'); pe.incMem('childCount'); pe.push(1); pe.callImport('Sleep'); pe.jmp('child');
  if(custody){pe.label('wndproc');pe.jmpImport('DefWindowProcA');}
  return { read: custody ? pe.addr('readValue') : null, bytes: pe.build('main'), main: pe.addr('mainCount'), child: pe.addr('childCount') };
}
(async () => {
  console.log(JSON.stringify({kind:'actual-browser-fixture-entry',pid:process.pid,at:new Date().toISOString(),disabled:process.argv.includes('--disabled')}));
  const root = path.join(__dirname, '..');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'wine-snap-'));
  console.log(JSON.stringify({kind:'owned-browser-profile',path:profile}));
  let server, browser;
  const errors = [];
  try {
    server = await startStaticServer({root, cacheControl: 'no-store', crossOriginIsolated: true});
    browser = await chromium.launchPersistentContext(profile, { executablePath: '/usr/bin/google-chrome', headless: true,
      args: ['--no-sandbox', '--disable-dev-shm-usage', '--no-first-run', '--no-default-browser-check', '--autoplay-policy=no-user-gesture-required'] });
    const page = browser.pages()[0];
    page.setDefaultTimeout(20000);
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/index.html?no-log`, {waitUntil:'load', timeout:45000});
    const custody=process.argv.includes('--custody');
    const f = fixture(custody);
    const enabled = !process.argv.includes('--disabled');
    const continuation = process.argv.includes('--continuation');
    const audioPath = process.argv.find(a=>a.startsWith('--audio-file='))?.slice(13);
    const audio = audioPath ? Array.from(fs.readFileSync(audioPath)) : null;
    if(audio) console.log(JSON.stringify({scope:'authorized existing local audio',path:audioPath,bytes:audio.length,sha256:require('node:crypto').createHash('sha256').update(Buffer.from(audio)).digest('hex')}));
    const result = await page.evaluate(async ({ bytes, main, child, enabled, continuation, audio, custody, read }) => {
      const wine = new WineAssembly();
      const canvas=document.createElement('canvas');if(custody){canvas.id='snapshot-real-canvas';canvas.width=640;canvas.height=480;document.body.appendChild(canvas);}
      wine.renderer = new Win98Renderer(canvas);
      window.WINE_THREADS = true;
      const owner = enabled ? wine.enableBrowserSnapshots({maxOutputBytes: 64 * 1024 ** 2, maxChunkBytes: 32 * 1024 ** 2, maxChunks:64}) : null;
      window.snapshotFixture = { wine, owner };
      await wine.init();
      await wine.loadExe('browser-owner-fixture.exe', {bytes: Uint8Array.from(bytes)});
      if(custody){
        const vfs=wine.hostCtx.vfs;
        await Promise.all(['fixture.dat','other.dat'].map((name,i)=>new Promise(resolve=>setTimeout(()=>{vfs.files.set('c:\\'+name,{data:Uint8Array.from(i?[9,8,7,6]:[0x44,0x33,0x22,0x11]),attrs:32,name});resolve();},i?1:5))));
      }
      if (owner) await owner.boot();
      if (!wine.guestWorker) throw Error('actual main Worker did not start');
      if (continuation) { window.WINE_THREADS_SERIAL=true; wine.setFrozen(true); }
      wine.run(2000);
      const word = address => new DataView(wine.memory.buffer).getUint32(wine._guestToWasmAddress(address), true);
      const until = performance.now() + 15000;
      while ((!word(main) || !word(child)) && performance.now() < until) {
        if (continuation) await wine.stepFrozen(1,10);
        else await new Promise(r=>setTimeout(r,10));
      }
      if (!word(main) || !word(child)) throw Error('actual main/child guest execution did not progress');
      const originalModule = await WebAssembly.compileStreaming(fetch(WineAssembly.versionedUrl('build/wine-assembly.wasm')));
      const moduleExports = WebAssembly.Module.exports(wine._wasmModule).map(e => e.name);
      const originalExports = WebAssembly.Module.exports(originalModule).map(e => e.name);
      if(custody && word(read)!==0x11223344)throw Error('real guest VFS ReadFile did not consume mounted baseline');
      const before = [word(main), word(child)];
      // Exercise the real host-owned context without scheduling any sound.
      // This establishes failure-release of the context, not voice/MCI restore.
      const ac = wine.hostCtx._voices?._ensureCtx(22050);
      if (!ac) throw Error('actual host AudioContext was not created');
      await ac.resume();
      const audioBefore = ac.state;
      let audioVoice=null,decodeCancelled=null;
      if(audio){
        const ptr=await wine.guestWorker.callExport('guest_alloc',audio.length);
        const wa=wine._guestToWasmAddress(ptr);new Uint8Array(wine.memory.buffer,wa,audio.length).set(audio);
        const discarded=owner.base.host.play_sound(wa,audio.length,1);
        wine.hostCtx._voices.close(discarded);
        await wine.hostCtx._audioGraphSnapshot.settleDecodes();
        decodeCancelled=!wine.hostCtx._voices._map[discarded];
        audioVoice=owner.base.host.play_sound(wa,audio.length,1);
        await wine.guestWorker.callExport('guest_free',ptr);
      }
      const chunks = [];
      let closed = false, aborted = false;
      let failure = null, cancelled = false, heldInput = null, inputOwners = [];
      if (enabled) {
        const sink = {write: b => chunks.push(b.slice()), close:()=>{closed=true;},abort:()=>{aborted=true;chunks.length=0;}};
        const abort = new AbortController(); abort.abort(new DOMException('fixture cancellation', 'AbortError'));
        try { await owner.save(sink,{signal:abort.signal}); } catch (e) { cancelled = e.name === 'AbortError'; }
        const incoming = new Promise(resolve => setTimeout(() => {
          const q = wine.renderer.inputQueue.length;
          wine.renderer.handleKeyDown(65); wine.renderer.handleKeyUp(65);
          heldInput = { holding: owner.holding, before:q, after:wine.renderer.inputQueue.length, deferred:owner.pendingInput.length };
          resolve();
        },0));
        try { await owner.save(sink); } catch (e) { failure = e.message; }
        await incoming;
        inputOwners = wine.renderer.inputQueue.filter(e=>e.type === 'key').map(e=>({main:e.keyboardOwner === wine.instance, keys:Object.keys(e)}));
      }
      let continued=null;
      if (continuation) {
        const bounds=[word(main),word(child)];
        const steps=await wine.stepFrozen(6,10);
        const captured=await owner.boundary(()=>owner.capture());
        const memory=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',captured.memory))).map(b=>b.toString(16).padStart(2,'0')).join('');
        continued={bounds,steps,after:[word(main),word(child)],memory:Array.from(captured.memory),signature:{memory,globals:captured.globals,digests:captured.digests,host:captured.host.map(p=>({id:p.id,json:p.json})),main:captured.main,workers:captured.workers}};
      } else await new Promise(r=>setTimeout(r,50));
      const after = [word(main), word(child)];
      const audioAfter = ac.state;
      const audioState=audioVoice ? {id:audioVoice,decodeCancelled,live:!!wine.hostCtx._voices._map[audioVoice]?.currentSrc,graph:wine.hostCtx._audioGraphSnapshot.capture().data.voices.find(v=>v.id===audioVoice)} : null;
      if(audioState?.graph?.decoded) audioState.graph.decoded={rate:audioState.graph.decoded.rate,channels:audioState.graph.decoded.channels.map(c=>({length:c.length}))};
      const custodyState=custody ? {read:word(read),files:[...wine.hostCtx.vfs.files.keys()],windows:Object.values(wine.renderer.windows).map(w=>({hwnd:w.hwnd,title:w.title,visible:w.visible})),pixels:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data))),keyReleased:!wine.renderer.peekKeyDownState(65),taskButtonsBound:[...(wine.renderer._taskButtons||[])].every(([hwnd,b])=>b._taskWin===wine.renderer.windows[hwnd]&&typeof b.onclick==='function')} : null;
      wine.stop();
      await wine._stopGuestRuntime();
      await wine._releaseGuestMemory();
      return { moduleSha:owner?.moduleSha || null, enabled, closed, aborted, before, after, failure, cancelled, heldInput, inputOwners, audioBefore, audioAfter,
        state: owner ? {busy:owner.busy,holding:owner.holding,pendingInput:owner.pendingInput.length,clockHeldAt:owner.clockHeldAt} : null,
        threads: owner?.instances.map(n=>[n.kind,n.tid]) || [],
        transformed: moduleExports.some(n=>n.startsWith('__wrg')),
        originalExportsMatch: JSON.stringify(moduleExports) === JSON.stringify(originalExports),
        custody:custodyState, audioState, continued, snapshot: enabled ? Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer())) : null, liveWorkers: wine.guestWorker !== null, bytesWritten:chunks.reduce((n,b)=>n+b.length,0) };
    }, { bytes: Array.from(f.bytes), main:f.main, child:f.child, enabled, continuation, audio, custody, read:f.read });
    const snapshot = result.snapshot; delete result.snapshot;
    const continued=result.continued; delete result.continued;
    console.log(JSON.stringify({scope:'actual Chromium capture and release / disabled original defaults',result,errors}));
    if (enabled) {
      await page.goto(`http://127.0.0.1:${server.address().port}/index.html?no-log`, {waitUntil:'load', timeout:45000});
      const restored = await page.evaluate(async ({bytes,snapshot,main,child,continuation,audioVoice,custody,read}) => {
        window.WINE_THREADS=true;
        const wine=new WineAssembly();const canvas=document.createElement('canvas');if(custody){canvas.id='snapshot-real-canvas';canvas.width=640;canvas.height=480;document.body.appendChild(canvas);}
        wine.renderer=new Win98Renderer(canvas);
        const owner=wine.enableBrowserSnapshots({maxOutputBytes:64*1024**2,maxChunkBytes:32*1024**2,maxChunks:64});
        window.snapshotFixture={wine,owner};
        await wine.init(); await wine.loadExe('browser-owner-fixture.exe',{bytes:Uint8Array.from(bytes)});
        if(custody){const vfs=wine.hostCtx.vfs;await Promise.all(['fixture.dat','other.dat'].map((name,i)=>new Promise(resolve=>setTimeout(()=>{vfs.files.set('c:\\'+name,{data:Uint8Array.from(i?[9,8,7,6]:[0x44,0x33,0x22,0x11]),attrs:32,name});resolve();},i?5:1))));}
        await owner.boot();
        if (continuation) { window.WINE_THREADS_SERIAL=true; wine.setFrozen(true); }
        const ac=wine.hostCtx._voices._ensureCtx(22050); await ac.resume();
        const data=Uint8Array.from(snapshot), bad=data.slice(); bad[bad.length-1]^=1;
        let rejection=null; try { await owner.restore(bad); } catch(e) { rejection=e.message; }
        const admissionUnchanged=owner.instances.length===1 && wine.guestWorker.threadLinks.size===0 && !owner.busy;
        const originalRestore=owner.registry.restore;
        const diagnostic=e=>({name:e.name,message:e.message,stack:e.stack,errors:e.errors?.map(diagnostic)});
        let rollbackFailure=null;
        owner.registry.restore=async function(...args) { await originalRestore.apply(this,args); throw Error('fixture after-host-restore failure'); };
        try { await owner.restore(data); } catch(e) { rollbackFailure=diagnostic(e); }
        finally { owner.registry.restore=originalRestore; }
        const rollback=owner.lastRollback||null;
        const rollbackReleased=!owner.busy&&!owner.holding&&owner.clockHeldAt===null&&wine.guestWorker.threadLinks.size===0&&owner.instances.length===1;
        let admission=null,restoreError=null;
        if (rollback?.verified) { try { admission=await owner.restore(data); } catch(e) { restoreError=diagnostic(e); } }
        if (!admission) { wine.stop(); await wine._stopGuestRuntime(); await wine._releaseGuestMemory(); return {rejection,admissionUnchanged,rollbackFailure,rollback,rollbackReleased,restoreError}; }
        const word=a=>new DataView(wine.memory.buffer).getUint32(wine._guestToWasmAddress(a),true);
        const before=[word(main),word(child)];
        const captured=await owner.boundary(()=>owner.capture());
        if (continuation) { wine.renderer.handleKeyDown(65); wine.renderer.handleKeyUp(65); }
        wine.run(2000);
        let continued=null;
        if (continuation) {
          const steps=await wine.stepFrozen(6,10);
          const state=await owner.boundary(()=>owner.capture());
          const memory=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',state.memory))).map(b=>b.toString(16).padStart(2,'0')).join('');
          continued={bounds:before,steps,after:[word(main),word(child)],memory:Array.from(state.memory),signature:{memory,globals:state.globals,digests:state.digests,host:state.host.map(p=>({id:p.id,json:p.json})),main:state.main,workers:state.workers}};
        } else await new Promise(r=>setTimeout(r,80));
        const after=[word(main),word(child)], audio=ac.state;
        const audioState=audioVoice ? {id:audioVoice,live:!!wine.hostCtx._voices._map[audioVoice]?.currentSrc,graph:wine.hostCtx._audioGraphSnapshot.capture().data.voices.find(v=>v.id===audioVoice)} : null;
        if(audioState?.graph?.decoded) audioState.graph.decoded={rate:audioState.graph.decoded.rate,channels:audioState.graph.decoded.channels.map(c=>({length:c.length}))};
        const custodyState=custody ? {read:word(read),files:[...wine.hostCtx.vfs.files.keys()],windows:Object.values(wine.renderer.windows).map(w=>({hwnd:w.hwnd,title:w.title,visible:w.visible})),pixels:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data))),keyReleased:!wine.renderer.peekKeyDownState(65),taskButtonsBound:[...(wine.renderer._taskButtons||[])].every(([hwnd,b])=>b._taskWin===wine.renderer.windows[hwnd]&&typeof b.onclick==='function')} : null;
        wine.stop(); await wine._stopGuestRuntime(); await wine._releaseGuestMemory();
        return {custody:custodyState,audioState,continued,rejection,admissionUnchanged,rollbackFailure,rollback,rollbackReleased,admission,before,after,audio,instances:captured.instances,workers:captured.workers.workers.length,state:{busy:owner.busy,holding:owner.holding,pendingInput:owner.pendingInput.length,clockHeldAt:owner.clockHeldAt}};
      },{bytes:Array.from(f.bytes),snapshot,main:f.main,child:f.child,continuation,audioVoice:result.audioState?.id,custody,read:f.read});
      const restoredContinued=restored.continued; delete restored.continued;
      console.log(JSON.stringify({scope:'actual Chromium fresh-boot restore',restored,errors}));
      assert.match(restored.rejection,/trailer/); assert.equal(restored.admissionUnchanged,true);
      assert(restored.admission,JSON.stringify(restored));
      assert.match(restored.rollbackFailure.message,/fixture after-host-restore failure/); assert.equal(restored.rollback?.verified,true); assert.equal(restored.rollbackReleased,true);
      assert.equal(restored.workers,1); assert(restored.after[0]>restored.before[0]); assert(restored.after[1]>restored.before[1]);
      if(custody){assert.deepEqual(restored.custody,result.custody);assert(result.custody.windows.some(w=>w.title==='Snapshot custody fixture'));assert.equal(result.custody.keyReleased,true);}
      if(audio){assert.equal(result.audioState.decodeCancelled,true);assert.equal(result.audioState.live,true);assert.equal(restored.audioState.live,true);assert.deepEqual(restored.audioState.graph.decoded,result.audioState.graph.decoded);assert(restored.audioState.graph.ringSec>=0);}
      assert.equal(restored.audio,'running'); assert.deepEqual(restored.state,{busy:false,holding:false,pendingInput:0,clockHeldAt:null});
      if (continuation) {
        const differences=[];
        const walk=(a,b,p)=>{if(JSON.stringify(a)===JSON.stringify(b))return;if(a&&b&&typeof a==='object'&&typeof b==='object')for(const k of new Set([...Object.keys(a),...Object.keys(b)]))walk(a[k],b[k],p+'.'+k);else differences.push({path:p,saved:a,restored:b});};
        walk(continued.signature,restoredContinued.signature,'continuation');
        const unpack=bytes=>{const b=Buffer.from(bytes),pages=b.readUInt32LE(0),out=new Map();let off=8+Math.ceil(pages/8);for(let p=0;p<pages;p++)if((b[8+(p>>3)]>>(p&7))&1){for(let j=0;j<4096;j+=4){const n=b.readUInt32LE(off+j);if(n)out.set(p*4096+j,n);}off+=4096;}return out;};
        const a=unpack(continued.memory),b=unpack(restoredContinued.memory),memoryChanges=[];
        for(const address of new Set([...a.keys(),...b.keys()]))if((a.get(address)||0)!==(b.get(address)||0))memoryChanges.push({address,saved:a.get(address)||0,restored:b.get(address)||0});
        console.log(JSON.stringify({scope:'exact complete continuation',save:{bounds:continued.bounds,after:continued.after,steps:continued.steps},restore:{bounds:restoredContinued.bounds,after:restoredContinued.after,steps:restoredContinued.steps},differences,memoryChanges}));
        assert.deepEqual(differences,[]);
      }
    }
    assert.equal(result.aborted, false);
    if (enabled) {
      assert.equal(result.failure,null);
      assert.equal(result.closed,true);
      assert(result.bytesWritten > 0);
      assert.equal(result.cancelled,true);
      assert.deepEqual(result.state,{busy:false,holding:false,pendingInput:0,clockHeldAt:null});
      assert.equal(result.heldInput.holding,true);
      assert.equal(result.heldInput.before,result.heldInput.after);
      assert.equal(result.heldInput.deferred,2);
      assert.equal(result.transformed,true);
      assert(result.inputOwners.length >= 2);
      assert(result.inputOwners.every(e=>e.main));
    } else { assert.equal(result.closed,false); assert.equal(result.bytesWritten,0); assert.equal(result.originalExportsMatch,true); assert.equal(result.transformed,false); }

    assert.equal(result.audioBefore,'running'); assert.equal(result.audioAfter,'running');
    assert(result.after[0] > result.before[0]); assert(result.after[1] > result.before[1]);
    assert.equal(result.liveWorkers, false);
    assert.deepEqual(errors, []);
  } finally {
    try { if (browser) await browser.close(); }
    finally {
      try {
        server?.closeAllConnections?.();
        if (server) await new Promise(resolve => server.close(resolve));
      } finally { fs.rmSync(profile,{recursive:true,force:true}); }
    }
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
