'use strict';
const fs=require('fs'),path=require('path'),root=path.resolve(__dirname,'..');
const {MiniPe}=require(root+'/test/helpers/mini-pe');
const PNG=require(root+'/node_modules/pngjs').PNG;
function template(){
 const image=new PNG({width:640,height:480});
 for(let y=0;y<480;y++)for(let x=0;x<640;x++){const i=(y*640+x)*4;image.data.set([30+(x%11),45+(y%7),55,255],i);}
 const glyphs={N:['10001','11001','10101','10011','10001'],E:['11111','10000','11110','10000','11111'],W:['10001','10001','10101','11011','10001'],G:['01111','10000','10111','10001','01111'],A:['01110','10001','11111','10001','10001'],M:['10001','11011','10101','10001','10001'],T:['11111','00100','00100','00100','00100'],U:['10001','10001','10001','10001','01110'],O:['01110','10001','10001','10001','01110'],R:['11110','10001','11110','10010','10001'],I:['11111','00100','00100','00100','11111'],L:['10000','10000','10000','10000','11111'],Q:['01110','10001','10101','10010','01101'],D:['11110','10001','10001','10001','11110'],P:['11110','10001','11110','10000','10000'],S:['01111','10000','01110','00001','11110'],B:['11110','10001','11110','10001','11110'],H:['10001','10001','11111','10001','10001']};
 const text=(s,y,scale=3)=>{let x=Math.floor((640-(s.length*6-1)*scale)/2);for(const c of s){const g=glyphs[c];if(g)for(let j=0;j<5;j++)for(let k=0;k<5;k++)if(g[j][k]==='1')for(let a=0;a<scale;a++)for(let b=0;b<scale;b++)image.data.set([255,235,150,255],((y+j*scale+b)*640+x+k*scale+a)*4);x+=6*scale;}};
 text('POPULOUS',20,7);text('THE BEGINNING',80,3);text('NEW GAME',135);text('TUTORIAL',165);text('LOAD GAME',195);text('QUIT',315);return image;
}
function fixture({finite=false}={}){
 const image=template(),p=new MiniPe({imports:{KERNEL32:['Sleep','CreateThread','ExitProcess'],USER32:['ChangeDisplaySettingsA','RegisterClassA','CreateWindowExA','GetDC','PeekMessageA','DispatchMessageA','DefWindowProcA'],GDI32:['SetDIBitsToDevice','PatBlt'],DINPUT:['DirectInputCreateA']}});
 const words=v=>{const b=Buffer.alloc(v.length*4);v.forEach((x,i)=>b.writeUInt32LE(x>>>0,i*4));return b;};
 const data={};const add=(n,b=4)=>data[n]=p.data(n,b);
 add('wc',40);add('class','AuthoredMenuFrame6048');add('title','Authored post init GDI and ordinary DI');for(const n of ['hwnd','dc','msg','di','mouse','tid','phase','selected','downs','ups','consumed','count','dx','dy','pressed','buttonX','buttonY','iterations'])add(n,n==='msg'?32:4);
 const object=add('object',words([0x12345678,1,0,0,0,0,0,0,17,29,0,0,0,0,0,0,640,480,0]));
 // Literal original mode DWORD 198407: mode BYTE 7, nonzero neighbor 7,
 // phase BYTE 3. Neither the observer nor input may normalize these bytes.
 add('frontend',Buffer.from([7,7,3,0]));
 add('frontendFlags',Buffer.from([0,0x9a,0xb7,0x6d]));
 add('screen',words([0]));add('index',words([0]));
 add('stageA',words([0x40000001]));add('stageB',words([0x80000100]));add('stageC',words([0x40080000]));
 add('dimensions',Buffer.from([128,2,224,1]));add('records',160);add('lastRecords',160);add('lastCount');add('trace',24);
 const dm=Buffer.alloc(156);dm.writeUInt16LE(156,36);dm.writeUInt32LE(0x1c0000,40);dm.writeUInt32LE(32,104);dm.writeUInt32LE(640,108);dm.writeUInt32LE(480,112);add('dm',dm);
 const bmi=Buffer.alloc(40);bmi.writeUInt32LE(40);bmi.writeInt32LE(640,4);bmi.writeInt32LE(-480,8);bmi.writeUInt16LE(1,12);bmi.writeUInt16LE(24,14);add('bmi',bmi);
 const pixels=Buffer.alloc(640*480*3);for(let i=0;i<640*480;i++){pixels[i*3]=image.data[i*4+2];pixels[i*3+1]=image.data[i*4+1];pixels[i*3+2]=image.data[i*4];}add('pixels',pixels);
 add('guid',Buffer.from('602b1d6fa0d5cf11bfc7444553540000','hex'));
 const objs=Buffer.alloc(112);for(let i=0;i<7;i++){objs.writeUInt32LE(i<3?i*4:i+9,i*16+4);objs.writeUInt32LE(i<3?3:12,i*16+8);}add('objs',objs);add('format',words([24,16,2,16,7,data.objs]));add('property',words([20,16,0,0,64]));
 p.dataLabel('wc',4,'proc');const wc=p.blobs.find(b=>b.at===data.wc-0x401000).bytes;wc.writeUInt32LE(0x400000,16);wc.writeUInt32LE(data.class,36);
 const m=n=>({m:data[n]??n}),call=(n,args=[])=>{if(finite&&n==='Sleep'){const label='burn'+p.code.length;p.movEcx(10000);p.label(label);p.decEcx();p.jnz(label);return;}for(const a of [...args].reverse())a?.m?p.pushMem(a.m):a?.label?p.pushLabel(a.label):p.push(a);p.callImport(n);};
 const set=(a,v)=>{p.movEax(v);p.storeEax(a);};
 const com=(slot,args)=>{for(const a of [...args].reverse())a?.m?p.pushMem(a.m):p.push(a);p.pushMem('mouse');p.loadEax('mouse');p.movEcxFromEaxPtr();p.callEcxDisp8(slot*4);p.testEax();p.jnz('failed');};
 p.label('entry');call('ChangeDisplaySettingsA',[data.dm,0]);call('RegisterClassA',[data.wc]);call('CreateWindowExA',[0,data.class,data.title,0x90000000,0,0,640,480,0,0,0x400000,0]);p.storeEax('hwnd');call('GetDC',[m('hwnd')]);p.storeEax('dc');
 // Real main-thread initialization, no diagnostic break/watch or host writes.
 set(object+32,100);set(object+36,100);set(data.trace,100);set(data.trace+4,100);call('Sleep',[40]);
 for(const [a,dest] of [[data.dimensions,object+32],[data.dimensions+2,object+36]]){p._b(0x0f,0xbf,0x05);p._d(a);p._b(0x99,0x2b,0xc2,0xd1,0xf8);p.storeEax(dest);p.storeEax(data.trace+(dest===object+32?8:12));}
 set(data.phase,1);call('CreateThread',[0,0,{label:'worker'},object,0,data.tid]);call('Sleep',[400]);
 call('SetDIBitsToDevice',[m('dc'),0,0,640,480,0,0,0,480,data.pixels,data.bmi,0]);set(data.phase,2);
 p.label('pump');if(finite){p.incMem('iterations');p.loadEax('iterations');p.cmpEax(10);p.jnz('continuePump');call('ExitProcess',[37]);p.label('continuePump');}p.loadEax('selected');p.testEax();p.jz('menu');call('PatBlt',[m('dc'),0,0,640,480,0x42]);p.jmp('messages');p.label('menu');call('SetDIBitsToDevice',[m('dc'),0,0,640,480,0,0,0,480,data.pixels,data.bmi,0]);p.label('messages');call('PeekMessageA',[data.msg,0,0,0,1]);p.testEax();p.jz('sleep');call('DispatchMessageA',[data.msg]);p.label('sleep');call('Sleep',[5]);p.jmp('pump');
 p.label('worker');call('DirectInputCreateA',[0x400000,0x700,data.di,0]);p.testEax();p.jnz('failed');p.push(0);p.push(data.mouse);p.push(data.guid);p.pushMem('di');p.loadEax('di');p.movEcxFromEaxPtr();p.callEcxDisp8(12);p.testEax();p.jnz('failed');
 com(11,[data.format]);com(13,[0,10]);com(6,[1,data.property]);com(7,[]);
 // Mirror the real consumer: button snapshot precedes end-of-record motion commit.
 p.label('poll');set(data.dx,0);set(data.dy,0);set(data.count,10);com(10,[16,data.records,data.count,0]);p.loadEax('count');p.testEax();p.jz('again');p.storeEax('lastCount');p._b(0x01,0x05);p._d(data.consumed);p._b(0x8b,0xc8,0xbe);p._d(data.records);p._b(0xbf);p._d(data.lastRecords);p._b(0xc1,0xe1,4,0xf3,0xa4);p.loadEax('count');p._b(0x8b,0xc8,0xbe);p._d(data.records);
 p.label('record');p._b(0x8b,0x06);p.cmpEax(0);p.jz('x');p.cmpEax(4);p.jz('y');p.cmpEax(12);p.jnz('next');p._b(0x8b,0x46,4);p.testEax();p.jz('up');p.incMem('downs');set(data.pressed,1);p.loadEax(object+32);p.storeEax('buttonX');p.cmpEax(320);p.jnz('next');p.loadEax(object+36);p.storeEax('buttonY');p.cmpEax(143);p.jnz('next');set(data.selected,1);p.jmp('next');p.label('up');p.incMem('ups');set(data.pressed,0);p.jmp('next');
 p.label('x');p._b(0x8b,0x46,4,0x01,0x05);p._d(data.dx);p.jmp('next');p.label('y');p._b(0x8b,0x46,4,0x01,0x05);p._d(data.dy);
 p.label('next');p._b(0x83,0xc6,16);p.decEcx();p.jnz('record');p.loadEax('dx');p._b(0x01,0x05);p._d(object+32);p.loadEax('dy');p._b(0x01,0x05);p._d(object+36);p.label('again');call('Sleep',[1]);p.jmp('poll');
 p.label('proc');p.jmpImport('DefWindowProcA');p.label('failed');call('ExitProcess',[254]);
 return {bytes:p.build('entry'),data,object,vtable:0x12345678,mouseStartLabel:'worker',image};
}

const assert = require('node:assert/strict');
const {Win98Renderer} = require('../lib/renderer');
const {createCanvas} = require('../lib/raster-canvas');
const {install} = require('../tools/populous-menu-frame-controller.cjs');
async function controls() {
 const results=[];
 for (const kind of ['default','off','positive','premature','loading','rolling','shifted','stale-frame','stale-instance','foreign-hook','foreign-retirement','cap0','cap64','unsafe','observe-only','unconsumed-motion','unconsumed-down','pressed-reset','exclusive-source','foreign-source']) {
  const renderer=new Win98Renderer(createCanvas(640,480)), image=template(), tasks=[], calls=[], owner={};
  let state={valid:true,live:true,postInit:true,debugClear:true,instance:owner,bounds:[0,0,640,480],
   x:320,y:240,buttons:0,queueEmpty:true,keysEmpty:true,ringHead:0,ringTail:0,
   motionConsumed:false,downConsumed:false,upConsumed:false,guestPressed:0};
  const paint=p=>{const c=renderer.canvas.getContext('2d'),d=c.createImageData(640,480);d.data.set(p.data);c.putImageData(d,0,0);};
  paint(image);
  let reads=0;
  // Unit controls model receipts only. The separate checked-PE CLI gate must
  // establish actual guest parsing and selected-frame behavior before an original.
  renderer.handleRelativeMouseMove=(dx,dy)=>calls.push(['move',dx,dy]);
  renderer.handleMouseDown=()=>calls.push(['down']);
  renderer.handleMouseUp=()=>calls.push(['up']);
  const before=renderer.observePresentationPublication;
  const options={renderer,template:image,readState:()=>{reads++;return {...state};},safeBoundary:()=>kind!=='unsafe',defer:f=>tasks.push(f)};
  if(kind!=='default')options.enabled=kind!=='off';
  if(kind==='cap0')options.maxCandidates=0;
  if(kind==='observe-only')options.inputEnabled=false;
  const control=install(options);
  if(kind==='exclusive-source') {renderer._exclusivePresentationSource=createCanvas(640,480);renderer._exclusivePresentationSource.getContext('2d').putImageData(image,0,0);}

  const publish=async seq=>{const display={source:kind==='foreign-source'?createCanvas(640,480):(renderer._exclusivePresentationSource||renderer.canvas),output:renderer.canvas};
   renderer._immutablePublicationSequence=seq;renderer._currentDisplayRecord={display};
   renderer.observePresentationPublication(display,seq);while(tasks.length)tasks.shift()();};
  if(kind==='premature')state.postInit=false;
  if(['loading','rolling','cap64'].includes(kind))renderer.canvas.getContext('2d').fillRect(0,0,640,480);
  if(kind==='shifted'){
   const p={data:new Uint8ClampedArray(image.data.length)};
   for(let y=0;y<480;y++)p.data.set(image.data.subarray(y*640*4,(y*640+639)*4),(y*640+1)*4);paint(p);
  }
  if(kind==='stale-frame'){
   const display={source:renderer.canvas,output:renderer.canvas};
   renderer._immutablePublicationSequence=1;renderer._currentDisplayRecord={display};
   renderer.observePresentationPublication(display,1);renderer._immutablePublicationSequence=2;tasks.shift()();
  } else if(kind==='foreign-hook'){
   const display={source:renderer.canvas,output:renderer.canvas};
   renderer._immutablePublicationSequence=1;renderer._currentDisplayRecord={display};
   renderer.observePresentationPublication(display,1);renderer.observePresentationPublication=()=>{};tasks.shift()();
  } else await publish(1);
  if(['positive','exclusive-source','stale-instance','unconsumed-motion','unconsumed-down','pressed-reset'].includes(kind)){
   state={...state,y:143,ringHead:1,ringTail:1,motionConsumed:kind!=='unconsumed-motion'};
   if(kind==='stale-instance')state.instance={};
   await publish(2);
  }
  if(kind==='positive'||kind==='exclusive-source'){
   state={...state,buttons:1,ringHead:2,ringTail:2,downConsumed:true,guestPressed:1};
   await publish(3);
   state={...state,buttons:0,ringHead:3,ringTail:3,upConsumed:true,guestPressed:0};
   await publish(4);
   assert.deepEqual(calls,[['move',0,-97],['down'],['up']]);
   assert.equal(control.snapshot().phase,'done');
   await publish(5);assert.equal(calls.length,3);
  } else if(['unconsumed-motion','unconsumed-down','pressed-reset'].includes(kind)){
   if(kind==='unconsumed-motion')assert.deepEqual(calls,[['move',0,-97]]);
   else {state={...state,buttons:1,ringHead:2,ringTail:2,downConsumed:false,guestPressed:1};await publish(3);assert.deepEqual(calls,[['move',0,-97],['down']]);}
  } else {
   assert.equal(calls.filter(x=>x[0]==='down').length,0);
   if(!['stale-instance','foreign-retirement'].includes(kind))assert.equal(calls.length,0);
  }
  if(kind==='cap64'){for(let i=2;i<=70;i++)await publish(i);assert.equal(control.snapshot().candidates,64);assert.equal(control.snapshot().reason,'candidate-cap');}
  const foreign=()=>{};
  if(kind==='foreign-retirement')renderer.observePresentationPublication=foreign;
  const result=control.close();if(['unconsumed-down','pressed-reset'].includes(kind))assert.deepEqual(calls,[['move',0,-97],['down'],['up']]);assert(result.candidates<=64&&result.matched<=8);
  if(kind==='foreign-retirement')assert.equal(renderer.observePresentationPublication,foreign);
  else if(kind!=='foreign-hook')assert.equal(renderer.observePresentationPublication,before);
  if(['default','off'].includes(kind))assert.equal(reads,0);
  results.push({kind,...result,calls});
 }
 console.log(JSON.stringify({pass:true,unitOnly:true,results}));
}
// The caller supplies live CLI evidence. No tracked test opens a run folder.
function qualifyActual({observer, workers, terminal}) {
 assert.equal(terminal.native.exit,0);assert.equal(terminal.native.signal,null);
 assert.equal(terminal.native.terminated,null);assert.equal(terminal.native.leaked,false);
 assert(terminal.join.closed&&terminal.join.stdoutEOF&&terminal.join.stderrEOF);
 assert(workers.length>0&&workers.every(w=>w.exit&&w.join));
 assert(Object.values(observer.restored).every(Boolean));
 assert(observer.retirement.closed&&observer.retirement.restored);
 const s=observer.before.state,c=observer.before.controller;
 assert(s.publication>0);assert.deepEqual(s.trace,[100,100,320,240]);
 assert.equal(s.actualConsumer.publicTid,2);assert.equal(s.selected,1);
 assert.equal(s.downs,1);assert.equal(s.ups,1);assert.equal(s.guestPressed,0);
 assert.equal(s.buttons,0);assert.equal(s.ringHead,s.ringTail);assert(s.queueEmpty&&s.keysEmpty);
 assert.equal(c.phase,'done');assert.deepEqual(c.events.map(e=>e.kind),['motion','down','up']);
 assert(c.events[0].sequence<c.events[1].sequence&&c.events[1].sequence<c.events[2].sequence);
 assert.equal(c.frames[1].state.y,143);assert(c.frames[1].state.motionConsumed);
 assert(c.frames[2].state.downConsumed);assert(c.frames[3].state.upConsumed);
 assert.equal(c.frames[3].menu,false);assert.equal(c.frames[3].state.selected,1);
 assert(c.candidates<=64&&c.matched<=8);
 const records=s.reads.flatMap(q=>q.records.map(r=>[r[0],r[1]|0]));
 assert.deepEqual(records,[[4,-97],[12,128],[12,0]]);
 assert.equal(s.buttonX,320);assert.equal(s.buttonY,143);
 assert.deepEqual(s.typed.neighbors,[7,7,3,0]);
 assert.deepEqual(s.typed.flagsNeighbors,[0,0x9a,0xb7,0x6d]);
 assert.equal(s.typed.mode,7);assert.equal(s.typed.phase,3);assert.equal(s.typed.flags,0);
 for(const f of c.frames){
  assert.equal(f.state.typed.modeRaw,198407);assert.equal(f.state.typed.oldReaderAdmits,false);
  assert.equal(f.state.typed.correctReaderAdmits,true);
  assert.deepEqual(f.state.typed.neighbors,s.typed.neighbors);
  assert.deepEqual(f.state.typed.flagsNeighbors,s.typed.flagsNeighbors);
 }
 assert.deepEqual(observer.before.readerComparison,{acceptedFrames:c.frames.length,oldAdmitted:0,correctAdmitted:c.frames.length});
 for(const r of observer.consumerRetirement)for(const e of [...r.epochs,r.closed]){
  assert(Object.values(e.restored).every(Boolean));assert.deepEqual(e.errors,[]);assert(!e.ambiguous);
 }
 return {pass:true,actualLivePublication:true,stagedConsumer:true,selectedNextFrame:true,closed:true};
}
async function actualEquivalence(wasm, readFields) {
 const {createHostImports}=require('../lib/host-imports'),{ThreadManager}=require('../lib/thread-manager');
 const {createServiceClock}=require('../lib/batch-clock'),{checkLoadPeEntry}=require('../lib/process-boot');
 const {createHash}=require('node:crypto'),module=new WebAssembly.Module(fs.readFileSync(wasm)),runs=[];
 for(const kind of ['off','on','default']){
  const spec=fixture({finite:true}),clock=createServiceClock(),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const renderer=new Win98Renderer(createCanvas(640,480));let manager,native,exit=null;
  function imports(){const ctx={renderer,getMemory:()=>memory.buffer,wasmMemory:memory,guestNowMs:()=>clock.getTicks(),onExit:c=>{exit=c;}};
   const imp=createHostImports(ctx);imp.host.memory=memory;
   Object.assign(imp.host,{create_thread:(...a)=>manager.createThread(...a),wait_single:(...a)=>manager.waitSingle(...a),exit_thread:c=>manager.exitThread(c)});
   clock.wrapImports(imp.host);imp.__setInstance=i=>{ctx.exports=i.exports;ctx.instance=i;};return imp;}
  const imp=imports();native=new WebAssembly.Instance(module,imp);imp.__setInstance(native);const e=native.exports;
  renderer.wasm=e;renderer.wasmMemory=memory;
  new Uint8Array(memory.buffer).set(spec.bytes,e.get_staging());checkLoadPeEntry(e.load_pe(spec.bytes.length));e.set_api_log(0);
  const main=clock.wrapInstance(native);manager=new ThreadManager(module,memory,main,imports,{instantiateCooperative:(m,i)=>clock.wrapInstance(new WebAssembly.Instance(m,i))});manager._log=()=>{};
  const controller=install({...(kind==='default'?{}:{enabled:kind==='on'}),inputEnabled:false,renderer,template:spec.image,
   readState:()=>({valid:readFields?readFields(e,spec).mode===7:true,live:true,postInit:true,debugClear:true,instance:native,bounds:[0,0,640,480]}),safeBoundary:()=>true});
  try{
   for(let n=0;n<1000&&exit===null;n++){
    if(e.get_yield_reason()===1)manager.checkMainYield();
    if(!e.get_yield_reason())main.exports.run(1000);
    await manager.spawnPending();manager.runSlice(10);renderer.flushRepaint();
    // Normal host scheduling only; the service clock is never advanced by the test.
    await new Promise(resolve=>setTimeout(resolve,35));
   }
   assert.equal(exit,37);const regs=t=>Object.fromEntries(['eip','esp','ebp','eax','ebx','ecx','edx','esi','edi','eflags'].map(k=>[k,t['get_'+k]()>>>0]));
   const architecture={main:regs(e),threads:[...manager.threads.values()].map(t=>({tid:t.tid,regs:regs(t.instance.exports),api:t.instance.exports.get_api_calls()})),api:e.get_api_calls(),memory:createHash('sha256').update(new Uint8Array(memory.buffer)).digest('hex'),clock:clock.getTicks()};
   const state=controller.close();assert.equal(state.events.length,0);assert(state.closed);
   if(kind==='on')assert(state.candidates>0);else assert.equal(state.candidates,0);
   const typed=readFields?.(e,spec);
   if(typed){assert.equal(typed.mode,7);assert.equal(typed.phase,3);assert.equal(typed.flags,0);}
   runs.push({kind,architecture,controller:state,typed});
  }finally{controller.close();manager.closeNamedEventAuthority();}
 }
 assert.deepEqual(runs[0].architecture,runs[1].architecture);assert.deepEqual(runs[0].architecture,runs[2].architecture);
 return {pass:true,wholeAuthoredMemory:true,allGPRFlagsAndAPI:true,runs};
}
// The task-local caller supplies its actual getter. Tests never open run data.
function widthControls(readFields, admits = (s,p) => s.mode===7&&s.screen===0&&s.flags===0&&s.vtable===p.vtable) {
 const spec=fixture(),bytes=Buffer.alloc(1024),base=spec.object;
 const slots=new Map();let next=0;
 const put=(a,v,width=4)=>{if(!slots.has(a))slots.set(a,next+=8);const at=slots.get(a);if(width===1)bytes.writeUInt8(v,at);else bytes.writeUInt32LE(v>>>0,at);};
 const d=spec.data;
 const reset=()=>{put(base,spec.vtable);put(base+32,320);put(base+36,240);[0,0,640,480].forEach((v,i)=>put(base+56+i*4,v));put(base+72,0);put(d.pressed,0);put(d.frontend,198407);put(d.frontendFlags,0x6db79a00);put(d.screen,0);put(d.index,0);put(d.stageA,0x40000001);put(d.stageB,0x80000100);put(d.stageC,0x40080000);};
 reset();
 const location=a=>{for(const [start,at] of slots)if(a>=start&&a<start+4)return at+a-start;throw Error('unmapped fixture scalar');};
 const e={guest_read8:a=>bytes.readUInt8(location(a)),guest_read32:a=>bytes.readUInt32LE(location(a)),guest_to_wasm:a=>256+location(a)};
 const positive=[];
 for(const raw of [67335,198407,328199]){put(d.frontend,raw);const s=readFields(e,spec);assert.equal(s.mode,7);assert.equal(s.phase,(raw>>>16)&255);assert.notEqual(e.guest_read32(d.frontend),7);assert.equal(s.flags,0);positive.push(raw);}
 reset();put(d.frontend,197122);assert.equal(readFields(e,spec).mode,2);
 reset();put(d.frontend,0xff030707);assert.equal(readFields(e,spec).mode,7);assert.equal(readFields(e,spec).phase,3);
 put(d.frontendFlags,0x6db79a80);assert.equal(readFields(e,spec).flags,128);
 reset();put(d.screen,256);assert.equal(readFields(e,spec).screen,256);
 reset();put(base+32,-97);assert.equal(readFields(e,spec).x,-97);
 reset();put(base+64,0x1000280);assert.equal(readFields(e,spec).xmax,0x1000280);
 assert.equal(readFields(e,spec).stageB,0x80000100);
 put(d.pressed,256);assert.equal(readFields(e,spec).pressed,256);
 const noClick=[];
 for(const kind of ['wrong-low-byte','invalid-screen','flags-set','invalid-vtable','no-menu']){
  reset();if(kind==='wrong-low-byte')put(d.frontend,197122);
  if(kind==='invalid-screen')put(d.screen,256);
  if(kind==='flags-set')put(d.frontendFlags,0x6db79a80);
  if(kind==='invalid-vtable')put(base,spec.vtable+256);
  const renderer=new Win98Renderer(createCanvas(640,480)),image=template(),calls=[];
  if(kind!=='no-menu')renderer.canvas.getContext('2d').putImageData(image,0,0);
  for(const name of ['handleRelativeMouseMove','handleMouseDown','handleMouseUp'])renderer[name]=()=>calls.push(name);
  const c=install({enabled:true,renderer,template:image,defer:f=>f(),safeBoundary:()=>true,
   readState:()=>({valid:admits(readFields(e,spec),spec),live:true,postInit:true,debugClear:true,instance:e,bounds:[0,0,640,480],x:320,y:240,buttons:0,queueEmpty:true,keysEmpty:true,ringHead:0,ringTail:0})});
  const display={source:renderer.canvas,output:renderer.canvas};renderer._currentDisplayRecord={display};renderer._immutablePublicationSequence=1;
  renderer.observePresentationPublication(display,1);assert.deepEqual(calls,[]);c.close();noClick.push(kind);
 }
 return {pass:true,positive,wrongLowByte:true,phaseNeighbor:true,flagsByte:true,screenDWORD:true,signedCoordinates:true,boundsDWORD:true,packedDWORD:true,noClick};
}
module.exports={template,fixture,controls,qualifyActual,actualEquivalence,widthControls};
if(require.main===module)(process.argv.includes('--actual-equivalence')?actualEquivalence(process.argv.find(a=>a.startsWith('--wasm='))?.slice(7)||'build/wine-assembly.wasm').then(r=>console.log(JSON.stringify(r))):controls()).catch(e=>{console.error(e);process.exitCode=1;});
