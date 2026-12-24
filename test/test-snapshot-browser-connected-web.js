'use strict';
// Actual index/DOM/guest and browser device continuations. These are separate
// gates: a visible window, a decoded WAV, or a software GPU fake is insufficient.
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { chromium } = require('playwright');
const { startStaticServer } = require('./static-server');
const { MiniPe } = require('./helpers/mini-pe');
function fixture() {
  const pe = new MiniPe({ imports: { 'KERNEL32.dll': ['Sleep'], 'USER32.dll': [
    'RegisterClassA','CreateWindowExA','ShowWindow','SetFocus','PeekMessageA','DispatchMessageA',
    'DefWindowProcA','GetAsyncKeyState','SetCapture','GetCapture','ReleaseCapture'] } });
  const names = ['hwnd','loops','asyncKey','capture','keyDown','keyUp','mouseDown','mouseUp','mouseMove'];
  for (const n of names) pe.data(n,4);
  pe.data('msg',28); pe.data('class','ConnectedSnapshot'); pe.data('title','Connected snapshot fixture');
  const wc = Buffer.alloc(40); wc.writeUInt32LE(0x400000,16); wc.writeUInt32LE(16,28); wc.writeUInt32LE(pe.addr('class'),36);
  pe.data('wc',wc); pe.dataLabel('wc',4,'proc');
  pe.label('main'); pe.pushData('wc'); pe.callImport('RegisterClassA');
  pe.push(0);pe.push(0x400000);pe.push(0);pe.push(0);pe.push(240);pe.push(320);pe.push(20);pe.push(20);
  pe.push(0x00cf0000);pe.pushData('title');pe.pushData('class');pe.push(0);pe.callImport('CreateWindowExA');pe.storeEax('hwnd');
  pe.push(5);pe.pushEax();pe.callImport('ShowWindow');pe.pushMem('hwnd');pe.callImport('SetFocus');
  pe.label('loop');pe.incMem('loops');pe.push(65);pe.callImport('GetAsyncKeyState');pe.storeEax('asyncKey');
  pe.callImport('GetCapture');pe.storeEax('capture');
  pe.push(1);pe.push(0);pe.push(0);pe.push(0);pe.pushData('msg');pe.callImport('PeekMessageA');pe.testEax();pe.jz('sleep');
  pe.pushData('msg');pe.callImport('DispatchMessageA');pe.jmp('loop');
  pe.label('sleep');pe.push(1);pe.callImport('Sleep');pe.jmp('loop');
  pe.label('proc');
  for (const [msg,n] of [[0x100,'keyDown'],[0x101,'keyUp'],[0x201,'mouseDown'],[0x202,'mouseUp'],[0x200,'mouseMove']]) {
    pe.cmpArg(8,msg);pe.jnz('next-'+n);pe.incMem(n);
    if (n==='mouseDown') { pe._b(0xff,0x74,0x24,4);pe.callImport('SetCapture'); }
    if (n==='mouseUp') pe.callImport('ReleaseCapture');
    pe.movEax(0);pe.ret(16);pe.label('next-'+n);
  }
  pe.jmpImport('DefWindowProcA');
  return { bytes: Array.from(pe.build('main')), layout: Object.fromEntries(names.map(n=>[n,pe.addr(n)])) };
}
async function boot({bytes,layout,phase,wav,snapshot,meta}) {
  window.WINE_THREADS=true;window.WINE_THREADS_SERIAL=true;
  const wine=new WineAssembly(), canvas=document.createElement('canvas');canvas.width=640;canvas.height=480;canvas.tabIndex=0;
  canvas.style.cssText='position:fixed;left:0;top:0;width:640px;height:480px;z-index:2147483647';document.body.appendChild(canvas);
  wine.renderer=new Win98Renderer(canvas);
  const owner=wine.enableBrowserSnapshots({maxOutputBytes:64*1024**2,maxChunkBytes:32*1024**2,maxChunks:64});
  await wine.init();await wine.loadExe('connected-snapshot.exe',{bytes:Uint8Array.from(bytes)});
  if(wav)wine.hostCtx.vfs.files.set('c:\\retained.wav',{data:Uint8Array.from(wav),attrs:32,name:'retained.wav'});
  await owner.boot();wine.setFrozen(true);
  const word=n=>new DataView(wine.memory.buffer).getUint32(wine._guestToWasmAddress(layout[n]),true);
  const check=(on,why)=>{if(!on)throw Error(why);};
  const until=async(test,why)=>{const end=performance.now()+8000;while(!test()){if(performance.now()>end)throw Error(why);await new Promise(r=>setTimeout(r,5));}};
  const b64=bytes=>new Promise((resolve,reject)=>{const f=new FileReader();f.onload=()=>resolve(f.result.split(',')[1]);f.onerror=()=>reject(f.error);f.readAsDataURL(new Blob([bytes]));});
  const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const alloc=async bytes=>{const ptr=await wine.guestWorker.callExport('guest_alloc',bytes.length);const wa=wine._guestToWasmAddress(ptr);new Uint8Array(wine.memory.buffer,wa,bytes.length).set(bytes);return {ptr,wa};};
  const host=owner.base.host, ctx=wine.hostCtx;
  window.connected={wine,owner,word,check,until,b64,phase,meta:meta||{},host,ctx,trace:[]};
  wine.renderer.onInputTrace=line=>connected.trace.push(line);
  const primeAudio = async () => {
    const wavBytes=Uint8Array.from(wav),dv=new DataView(wavBytes.buffer);let off=12,format=null,data=null;
    while(off+8<=wavBytes.length){const tag=String.fromCharCode(...wavBytes.subarray(off,off+4)),len=dv.getUint32(off+4,true);
      if(tag==='fmt ')format={kind:dv.getUint16(off+8,true),channels:dv.getUint16(off+10,true),rate:dv.getUint32(off+12,true),bits:dv.getUint16(off+22,true)};
      if(tag==='data')data=wavBytes.slice(off+8,off+8+len);off+=8+len+(len&1);}
    check(format?.kind===1&&data?.length,'retained WAV must contain original PCM');
    const pcm=await alloc(data),ac=ctx._voices._ensureCtx(format.rate);await ac.resume();
    const router=ctx.sharedAudio.voiceWorkletRouter;
    check(router&&ac.audioWorklet,'actual AudioWorklet host is required');
    router.ensureModule(ac);await until(()=>router.moduleState==='ready'||router.moduleState==='failed','actual worklet module did not load');
    check(router.moduleState==='ready','actual worklet module failed');
    const id=host.voice_open(format.rate,format.channels,format.bits);host.voice_play_ring(id,pcm.wa,data.length,0,1);
    const voice=ctx._voices._map[id];check(!!voice.workletNode,'actual local PCM did not route to a worklet');
    await until(()=>router.progressOf(voice)?.bytes>0,'actual worklet never consumed retained PCM');await ac.suspend();
    const type=await alloc(new TextEncoder().encode('waveaudio\0')),file=await alloc(new TextEncoder().encode('c:\\retained.wav\0'));
    const mci=host.mci_open(type.wa,file.wa,0x2000);check(mci!==0,'actual MCI WAV open failed');
    check(host.mci_command(mci,0x0806,0,0)===0,'actual MCI WAV play failed');
    // MCI_PLAY legitimately resumes its device. Hold the real context again
    // before comparing deterministic frozen guest credits; no wall quanta
    // may advance one route while the other route is being reconstructed.
    await ac.suspend();
    await ctx._audioGraphSnapshot.settleWorklets();
    const graph=ctx._audioGraphSnapshot.capture().data;
    if(!snapshot)connected.meta={voice:id,mci,graph,progress:router.progressOf(voice),cursor:router.cursorOf(voice)};
  };
  connected.adopt = async snapshot => {try{
    console.log(JSON.stringify({kind:'connected-stage',phase,stage:'rollback begin'}));
    const restore=owner.registry.restore.bind(owner.registry);
    owner.registry.restore=async(...args)=>{await restore(...args);throw Error('connected after-host-restore failure');};
    let injected;
    try { await owner.restore(un64(snapshot)); } catch(error) { injected=error; }
    finally { owner.registry.restore=restore; }
    check(injected?.message==='connected after-host-restore failure'&&owner.lastRollback?.verified,
      'connected rollback failed '+JSON.stringify({error:injected?.message,causes:injected?.errors?.map(e=>e.message),rollback:owner.lastRollback,mismatch:owner.lastRollbackMismatch}));
    console.log(JSON.stringify({kind:'connected-stage',phase,stage:'rollback verified',rollback:owner.lastRollback}));
    await owner.restore(un64(snapshot));
    console.log(JSON.stringify({kind:'connected-stage',phase,stage:'adoption complete'}));
  }catch(error){
    const describe=e=>({name:e.name,message:e.message,stack:e.stack,errors:e.errors?Array.from(e.errors,describe):undefined});
    console.log(JSON.stringify({kind:'connected-restore-error',phase,error:describe(error),rollback:owner.lastRollback,mismatch:owner.lastRollbackMismatch}));throw error;
  }};
  if(snapshot && phase==='audio')await primeAudio();
  if(snapshot && phase!=='input')await connected.adopt(snapshot);
  if(snapshot && phase==='input'){
    browserInput.wireCanvasInput(canvas,wine.renderer,{runningApps:[{wine}],debugMode:true});canvas.focus();
    return {pointer:{x:100,y:100}};
  }
  wine.run(2000);
  if(!snapshot || phase==='input'){
    const end=performance.now()+8000;
    while(!word('hwnd')&&performance.now()<end)await wine.stepFrozen(1,10);
    check(word('hwnd')!==0,'actual guest window did not initialize');
  }
  browserInput.wireCanvasInput(canvas,wine.renderer,{runningApps:[{wine}],debugMode:true});canvas.focus();
  if(phase==='audio'&&!snapshot)await primeAudio();
  if(phase==='audio'&&snapshot){
    const v=ctx._voices._map[meta.voice],ac=ctx._voices._ac;
    connected.audioRestored={worklet:!!v?.workletNode,cursor:ctx.sharedAudio.voiceWorkletRouter.cursorOf(v),
      graph:ctx._audioGraphSnapshot.capture().data,mci:ctx._mci.devices.get(meta.mci)?.state,context:ac?.state};
    check(!!v?.workletNode,'restored original PCM worklet lost its live render owner');
    check(connected.audioRestored.cursor===meta.cursor,'restored PCM worklet cursor phase changed '+JSON.stringify({expected:meta.cursor,actual:connected.audioRestored.cursor,initialGraph:meta.graph,restoredGraph:connected.audioRestored.graph}));
    check(connected.audioRestored.mci==='playing','restored MCI WAV continuation stopped');
  }
  const win=wine.renderer.windows[word('hwnd')];
  return {words:Object.fromEntries(Object.keys(layout).map(n=>[n,word(n)])),meta:connected.meta,
    pointer:{x:(win.x||0)+80,y:(win.y||0)+80},windowRect:{x:win.x,y:win.y,w:win.width,h:win.height}};
}
async function save() {
  const s=window.connected,chunks=[];
  // Hold real PCM at the actual save call, after all boot/window work.
  if(s.phase==='audio'){await s.ctx._voices._ac.suspend();await s.ctx._audioGraphSnapshot.settleWorklets();}
  await s.owner.save({write:b=>chunks.push(b.slice()),close(){
    if(s.phase==='audio'){
      s.check(s.ctx._voices._ac.state==='suspended','saved audio boundary must be suspended');
      const setupCursor=s.meta.cursor;
      s.meta.cursor=s.ctx.sharedAudio.voiceWorkletRouter.cursorOf(s.ctx._voices._map[s.meta.voice]);
      s.meta.graph=s.ctx._audioGraphSnapshot.capture().data;
      s.check(s.meta.graph.context.running===false,'deterministic audio save must retain suspended running intent');
      console.log(JSON.stringify({kind:'connected-audio-save-phase',setupCursor,savedCursor:s.meta.cursor}));
    }
  },abort(){}});
  return s.b64(await new Blob(chunks).arrayBuffer());
}
async function capture(layout) {
  const s=window.connected,state=await s.owner.boundary(()=>s.owner.capture());
  return {words:Object.fromEntries(Object.keys(layout).map(n=>[n,s.word(n)])),signature:{
    memory:await s.b64(state.memory),globals:state.globals,digests:state.digests,
    host:state.host.map(p=>({id:p.id,json:p.json})),main:state.main,workers:state.workers},audio:s.audioRestored||null};
}
// The producer uses real guest allocations and the maintained record layouts.
// READBACK.dst is an arena position, never a guest/wasm absolute pointer.
async function setupGps(meta) {
  const s=connected,GS=GpuStream,L=GS.LAYOUTS,field=n=>L.GpsRing.fields.find(f=>f.name===n).offset;
  let a=meta?.header;
  if(!a){
    const ptr=await s.wine.guestWorker.callExport('guest_alloc',65552);
    a=(s.wine._guestToWasmAddress(ptr)+15)&~15;
    const p=GpsFixture.makeProducer({buffer:s.wine.memory.buffer,headerAddr:a,ringData:a+4096,arenaData:a+8192,ringBytes:1024,arenaBytes:1024});
    p.dv.setUint32(a+field('api'),GS.CONST.API_GL,true);
  }
  const emit=(op,fields)=>{
    const b=s.wine.memory.buffer,dv=new DataView(b),i32=new Int32Array(b),h=n=>(a+field(n))>>>2;
    const wp=Atomics.load(i32,h('write_pos'))>>>0,ring=dv.getUint32(a+field('ring_data'),true);
    const payload=GpsFixture.packLayout(GS.OP_LAYOUT[op],fields),size=12+payload.length,total=(size+7)&~7,phys=wp&1023;
    if(phys+total>1024||wp-(Atomics.load(i32,h('read_pos'))>>>0)+total>1024)throw Error('bounded real ring producer overflow');
    const seq=Atomics.add(i32,dv.getUint32(a+field('seq_counter'),true)>>>2,1)+1;
    dv.setUint16(ring+phys,GS.OP[op],true);dv.setUint16(ring+phys+2,0,true);dv.setUint32(ring+phys+4,size,true);dv.setUint32(ring+phys+8,seq,true);
    new Uint8Array(b,ring+phys+12,payload.length).set(payload);Atomics.store(i32,h('submit_seq'),seq);Atomics.store(i32,h('write_pos'),wp+total);
  };
  const kick=async()=>{const r=await s.host.gpu_stream_kick(a,GS.CONST.KICK_SYNC);if(r!==1)throw Error('actual GPS sync kick failed '+r);};
  s.gps={header:a,emit,kick};
  if(!meta){
    emit('CREATE',{id:1,kind:GS.KIND.RT,fmt:GS.FMT.A8B8G8R8,levels:1,width:4,height:4});emit('TARGETS',{color:1,depth:0});
    emit('CLEAR',{mask:1,colormask:15,rgba:0xff0000ff,z:1,right:4,bottom:4});emit('PRESENT',{rt:1,w:4,h:4,surface:s.word('hwnd')});await kick();
  }
  const bridge=s.ctx.getGlGpsBridge();
  if(!bridge?.device?.glRenderer||!bridge.endpoint)throw Error('actual WebGL render Worker absent');
  return {header:a};
}
async function continueGps() {
  const s=connected,g=s.gps,GS=GpuStream;
  const field=n=>GS.LAYOUTS.GpsRing.fields.find(f=>f.name===n).offset;
  const dv=new DataView(s.wine.memory.buffer),arena=dv.getUint32(g.header+field('arena_data'),true),bytes=dv.getUint32(g.header+field('arena_bytes'),true);
  const position=128,destination=arena+(position&(bytes-1));
  new Uint8Array(s.wine.memory.buffer,destination,64).fill(0x5a);
  g.emit('CLEAR',{mask:1,colormask:15,rgba:0xff00ff00,z:1,right:4,bottom:4});g.emit('PRESENT',{rt:1,w:4,h:4,surface:s.word('hwnd')});
  g.emit('READBACK',{rt:1,w:4,h:4,fmt:GS.FMT.A8B8G8R8,dst:position,pitch:16,slot:0});await g.kick();
  const pixels=Array.from(new Uint8Array(s.wine.memory.buffer,destination,64));
  if(pixels.some((n,i)=>n!==[0,255,0,255][i%4]))throw Error('real GPU readback pixels differ '+JSON.stringify({arena,position,destination,pixels}));
  return {arena,position,destination,pixels};
}
(async()=>{
  const phase=process.argv.find(s=>s.startsWith('--phase='))?.slice(8)||'input';
  assert(['input','audio','gpu'].includes(phase),'use --phase=input, --phase=audio or --phase=gpu');
  const localWav='test/binaries/candidates/simgolf-demo-installer/installed/Sounds/Female/Tricky Shot FM.Wav';
  const wav=phase==='audio'?fs.readFileSync(localWav):null;
  if(wav)console.log(JSON.stringify({kind:'existing-local-audio',path:localWav,bytes:wav.length,sha256:require('node:crypto').createHash('sha256').update(wav).digest('hex')}));
  const f=fixture(),profile=fs.mkdtempSync(path.join(os.tmpdir(),'wine-connected-snap-'));
  console.log(JSON.stringify({kind:'owned-browser-profile',path:profile,pid:process.pid,phase}));
  let server,browser;const errors=[];
  try{
    server=await startStaticServer({root:path.join(__dirname,'..'),crossOriginIsolated:true,cacheControl:'no-store'});
    browser=await chromium.launchPersistentContext(profile,{executablePath:'/usr/bin/google-chrome',headless:true,
      args:['--no-sandbox','--disable-dev-shm-usage','--autoplay-policy=no-user-gesture-required']});
    const page=browser.pages()[0];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.text().includes('connected-')||m.text().includes('[snapshot]'))console.log(m.text());});
    const url=`http://127.0.0.1:${server.address().port}/index.html?debug&threads&no-log`;
    await page.goto(url,{waitUntil:'load',timeout:45000});
    const installGps=async()=>{
      const library=fs.readFileSync(path.join(__dirname,'gpu-stream-fixture.js'),'utf8');
      await page.addScriptTag({content:`(function(){var module={exports:{}};var require=function(){return globalThis.GpuStream;};${library}\nglobalThis.GpsFixture=module.exports;})();`});
    };
    if(phase==='gpu')await installGps();
    const initial=await page.evaluate(boot,{...f,phase,wav:wav?Array.from(wav):null});
    if(phase==='gpu')initial.meta=await page.evaluate(setupGps,null);
    if(phase==='input'){
      console.log(JSON.stringify({scope:'actual connected window geometry',initial}));
      await page.keyboard.down('a');await page.mouse.move(initial.pointer.x,initial.pointer.y);await page.mouse.down();
      const credits=await page.evaluate(async()=>{
        const samples=[],sample=()=>({now:connected.wine.renderer._inputNowMs?.(),steps:connected.wine._frozenSteps,
          words:Object.fromEntries(['loops','capture','mouseDown','mouseMove'].map(n=>[n,connected.word(n)])),
          moves:Object.fromEntries(Object.entries(connected.wine.renderer._pointerMoves||{}).map(([k,v])=>[k,{at:v.at,polled:v.polled,pending:v.pending}]))});
        samples.push(sample());for(let i=0;i<4;i++){await connected.wine.stepFrozen(1,10);samples.push(sample());}return samples;
      });
      console.log(JSON.stringify({scope:'input public credit clock phases',credits}));
      const held=await page.evaluate(()=>({key:connected.word('asyncKey'),capture:connected.word('capture'),hwnd:connected.word('hwnd'),down:connected.word('mouseDown'),keyDown:connected.word('keyDown'),
        queue:connected.wine.renderer.inputQueue.map(e=>({type:e.type,x:e.x,y:e.y,button:e.button,hwnd:e.hwnd,msg:e.msg,processOwned:e.pointerProcess===connected.ctx.windowLookupLifetime,processExited:e.pointerProcess?.exited})),trace:connected.trace,clock:{domain:typeof connected.wine.renderer._inputNowMs,wall:performance.now(),guest:connected.wine._audioSchedulerNow(),pointerMoves:Object.fromEntries(Object.entries(connected.wine.renderer._pointerMoves||{}).map(([id,m])=>[id,{at:m.at,polled:m.polled,pending:m.pending,nativePump:m.nativePump,x:m.x,y:m.y}])),buttonPress:Object.fromEntries(Object.entries(connected.wine.renderer._buttonPress||{}).map(([id,m])=>[id,{at:m.at,polled:m.polled}]))},mouse:{x:connected.wine.renderer._mouseX,y:connected.wine.renderer._mouseY}}));
      console.log(JSON.stringify({scope:'actual DOM to guest held key/pointer capture',held}));
      assert(held.key&0x8000);assert(held.keyDown>0);
      assert.equal(held.down,0);assert.equal(held.capture,0);
      assert(Object.values(held.clock.pointerMoves).some(m=>m.polled&&m.pending));
      if(!process.argv.includes('--input-boundary=hover')){
        await page.evaluate(async()=>{await connected.wine.stepFrozen(2,10);});
        const captured=await page.evaluate(()=>({capture:connected.word('capture'),hwnd:connected.word('hwnd'),down:connected.word('mouseDown')}));
        assert.equal(captured.capture,captured.hwnd);assert(captured.down>0);
      }
    }
    if(phase==='input')assert.equal(await page.evaluate(()=>connected.wine._lastInputEvent===null?'drained':connected.wine._lastInputEvent?.pointerProcess===connected.ctx.windowLookupLifetime?'owned':'foreign'),
      process.argv.includes('--input-boundary=hover')?'owned':'drained','actual input boundary must retain its exact last-event state');
    const snapshot=await page.evaluate(save);
    if(phase==='audio')initial.meta=await page.evaluate(()=>connected.meta);
    console.log(JSON.stringify({kind:'connected-stage',phase,stage:'save complete'}));
    const continueRoute=async()=>{
      const creditTrace=async(label,n)=>page.evaluate(async({label,n})=>{
        const sample=()=>({label,steps:connected.wine._frozenSteps,now:connected.wine.renderer._inputNowMs(),loops:connected.word('loops'),down:connected.word('mouseDown'),move:connected.word('mouseMove'),sleep:connected.wine._workerMainSleepUntil,burst:connected.wine._workerInputBurstSlices,adaptive:connected.wine._workerAdaptiveSteps,tick:{...connected.wine._guestTickState(connected.ctx.sharedAudio)},queue:connected.wine.renderer.inputQueue.map(e=>({type:e.type,msg:e.msg})),last:connected.wine._workerLastSlice});
        const trace=[sample()];for(let i=0;i<n;i++){const r=await connected.wine.stepFrozen(1,10);if(r.timedOut)throw Error('connected public continuation stalled');trace.push(sample());}console.log(JSON.stringify({kind:'connected-credit-trace',trace}));
      },{label,n});
      if(phase==='input')await creditTrace('before',0);
      const gpu=phase==='gpu'?await page.evaluate(continueGps):null;
      if(phase==='input'&&process.argv.includes('--input-boundary=hover')){
        await creditTrace('capture',2);
        const captured=await page.evaluate(()=>({capture:connected.word('capture'),hwnd:connected.word('hwnd'),down:connected.word('mouseDown')}));
        assert.equal(captured.capture,captured.hwnd);assert(captured.down>0);
      }
      if(phase==='input'){await page.keyboard.up('a');await page.mouse.move(700,600);await page.mouse.up();}
      if(phase==='input')await creditTrace('release',6);else await page.evaluate(async()=>{const r=await connected.wine.stepFrozen(6,10);if(r.timedOut)throw Error('connected public continuation stalled');});
      const result=await page.evaluate(capture,f.layout);
      if(gpu)result.gpu=gpu;
      if(phase==='audio')result.liveAudioResumed=await page.evaluate(async()=>{
        const v=connected.ctx._voices._map[connected.meta.voice],router=connected.ctx.sharedAudio.voiceWorkletRouter,ac=connected.ctx._voices._ac;
        const before=router.progressOf(v).bytes;await ac.resume();
        await connected.until(()=>router.progressOf(v).bytes>before,'restored live worklet did not resume real PCM consumption');
        await ac.suspend();return !!v.workletNode&&!v.currentSrc;
      });
      await page.evaluate(async()=>{connected.wine.stop();await connected.wine._stopGuestRuntime();await connected.wine._releaseGuestMemory();});
      return result;
    };
    const original=await continueRoute();
    console.log(JSON.stringify({kind:'connected-stage',phase,stage:'original continuation complete'}));
    await page.goto(url,{waitUntil:'load',timeout:45000});
    if(phase==='gpu')await installGps();
    const fresh=await page.evaluate(boot,{...f,phase,wav:wav?Array.from(wav):null,snapshot,meta:initial.meta});
    if(phase==='input'){
      // Physical host devices are outside guest memory. Establish the same
      // real held DOM devices before adoption, so the subsequent actual UP
      // belongs to the bridge that accepted DOWN, including outside canvas.
      await page.keyboard.down('a');await page.mouse.move(fresh.pointer.x,fresh.pointer.y);await page.mouse.down();
      await page.evaluate(async snapshot=>{await connected.adopt(snapshot);connected.wine.run(2000);},snapshot);
      assert.equal(await page.evaluate(()=>connected.wine._lastInputEvent===null?'drained':connected.wine._lastInputEvent?.pointerProcess===connected.ctx.windowLookupLifetime?'owned':'foreign'),
        process.argv.includes('--input-boundary=hover')?'owned':'drained','restored input boundary must retain its exact last-event state');
    }
    if(phase==='gpu')await page.evaluate(setupGps,initial.meta);
    const restored=await continueRoute();
    const differences=[];const walk=(a,b,p)=>{if(JSON.stringify(a)===JSON.stringify(b))return;if(a&&b&&typeof a==='object'&&typeof b==='object')for(const k of new Set([...Object.keys(a),...Object.keys(b)]))walk(a[k],b[k],p+'.'+k);else differences.push({path:p,original:a,restored:b});};
    walk(original.signature,restored.signature,'connected-'+phase);
    const summarize=v=>typeof v==='string'&&v.length>256?{length:v.length,sha256:require('node:crypto').createHash('sha256').update(v).digest('hex')}:v;
    const differenceSummary=differences.map(d=>({path:d.path,original:summarize(d.original),restored:summarize(d.restored)}));
    console.log(JSON.stringify({phase,differences:differenceSummary,original:original.words,restored:restored.words,errors}));
    assert.equal(differences.length,0,JSON.stringify(differenceSummary));assert.deepEqual(restored.words,original.words);
    if(phase==='gpu')assert.deepEqual(restored.gpu,original.gpu);
    if(phase==='audio'){assert.equal(original.liveAudioResumed,true);assert.equal(restored.liveAudioResumed,true);}
    if(phase==='input'){assert.equal(restored.words.asyncKey&0x8000,0);assert.equal(restored.words.capture,0);assert(restored.words.keyUp>0&&restored.words.mouseUp>0);}
    assert.deepEqual(errors,[]);
  }finally{
    try{if(browser)await browser.close();}finally{server?.closeAllConnections?.();if(server)await new Promise(r=>server.close(r));fs.rmSync(profile,{recursive:true,force:true});}
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
