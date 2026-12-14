'use strict';
// Authored guest input compatibility: actual DI producer and independently
// scheduled frontend. Producer only queues raw records; frontend snapshots N
// and drains exactly N before activation. No original game bytes are used.
const assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const {MiniPe}=require('./helpers/mini-pe');
const {template}=require('./test-populous-menu-frame-controller-6048.cjs');
const {install}=require('../tools/populous-menu-frame-controller.cjs');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function fixture({finite=false,flag=0,snapshotOnly=false,concurrent=false,coalesce=false,input=true,target}={}){
 const image=template(),p=new MiniPe({imports:{KERNEL32:['Sleep','CreateThread','ExitProcess','GetCurrentThreadId'],USER32:['ChangeDisplaySettingsA','RegisterClassA','CreateWindowExA','GetDC','PeekMessageA','DispatchMessageA','DefWindowProcA'],GDI32:['SetDIBitsToDevice','PatBlt'],DINPUT:['DirectInputCreateA']}});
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
 const dimensions=Buffer.alloc(4);dimensions.writeUInt16LE(640);dimensions.writeUInt16LE(target ? target.start[1]*2 : 480,2);
 add('dimensions',dimensions);add('records',160);add('lastRecords',160);add('lastCount');add('trace',24);
 const dm=Buffer.alloc(156);dm.writeUInt16LE(156,36);dm.writeUInt32LE(0x1c0000,40);dm.writeUInt32LE(32,104);dm.writeUInt32LE(640,108);dm.writeUInt32LE(480,112);add('dm',dm);
 const d=data;
 for(const n of ['mask','hover','action','head','tail','polls','normalized','mouseCalls','callbacks','returns','flagAtEntry','indexAtEntry','nextFrame','copyX','copyY','oldX','oldY','ready','capture','budget','drained','injected','firstBudget','firstHead','firstTail','firstCallbacks','realTid'])add(n);
 add('branchFlag',Buffer.from([flag,0xf3,0xa4,0xe5]));add('tile',44);p.dataLabel('tile',40,'newGame');add('tileType',words([5]));add('raw',80);add('event',12);add('advances',words([18,17,22,9,20,19,21,18]));
 const bmi=Buffer.alloc(40);bmi.writeUInt32LE(40);bmi.writeInt32LE(640,4);bmi.writeInt32LE(-480,8);bmi.writeUInt16LE(1,12);bmi.writeUInt16LE(24,14);add('bmi',bmi);
 const pixels=Buffer.alloc(640*480*3);for(let i=0;i<640*480;i++){pixels[i*3]=image.data[i*4+2];pixels[i*3+1]=image.data[i*4+1];pixels[i*3+2]=image.data[i*4];}add('pixels',pixels);
 add('guid',Buffer.from('602b1d6fa0d5cf11bfc7444553540000','hex'));
 const objs=Buffer.alloc(112);for(let i=0;i<7;i++){objs.writeUInt32LE(i<3?i*4:i+9,i*16+4);objs.writeUInt32LE(i<3?3:12,i*16+8);}add('objs',objs);add('format',words([24,16,2,16,7,data.objs]));add('property',words([20,16,0,0,64]));
 p.dataLabel('wc',4,'proc');const wc=p.blobs.find(b=>b.at===data.wc-0x401000).bytes;wc.writeUInt32LE(0x400000,16);wc.writeUInt32LE(data.class,36);
 const m=n=>({m:data[n]??n}),call=(n,args=[])=>{if(finite&&n==='Sleep'){const label='burn'+p.code.length;p.movEcx(10000);p.label(label);p.decEcx();p.jnz(label);return;}for(const a of [...args].reverse())a?.m?p.pushMem(a.m):a?.label?p.pushLabel(a.label):p.push(a);p.callImport(n);};
 const set=(a,v)=>{p.movEax(v);p.storeEax(data[a]??a);};
 const com=(slot,args)=>{for(const a of [...args].reverse())a?.m?p.pushMem(a.m):p.push(a);p.pushMem('mouse');p.loadEax('mouse');p.movEcxFromEaxPtr();p.callEcxDisp8(slot*4);p.testEax();p.jnz('failed');};
 p.label('entry');set(data.mask,0x20);set(data.ready,1);
 if(snapshotOnly){
  for(const n of ['screen','index','pressed','head','tail','polls','normalized','mouseCalls','callbacks','returns','flagAtEntry','indexAtEntry','nextFrame','action','hover','injected','budget','drained'])set(data[n],0);
  set(object+32,320);set(object+36,143);set(data.copyX,320);set(data.copyY,143);set(data.oldX,320);set(data.oldY,143);p.call('draw');call('GetCurrentThreadId');p.storeEax('realTid');
  if(input){p.movEax(1);p.call('producer');if(coalesce){p.movEax(0);p.call('producer');}}
  p.call('frontendPoll');p.label('snapshotReturn');
  for(const [a,b]of [['budget','firstBudget'],['head','firstHead'],['tail','firstTail'],['callbacks','firstCallbacks']]){p.loadEax(a);p.storeEax(b);}
  if(input&&!coalesce&&!concurrent){p.movEax(0);p.call('producer');}
  p.call('frontendPoll');p.ret();
 }
 call('ChangeDisplaySettingsA',[data.dm,0]);call('RegisterClassA',[data.wc]);call('CreateWindowExA',[0,data.class,data.title,0x90000000,0,0,640,480,0,0,0x400000,0]);p.storeEax('hwnd');call('GetDC',[m('hwnd')]);p.storeEax('dc');
 // Real main-thread initialization, no diagnostic break/watch or host writes.
 set(object+32,100);set(object+36,100);set(data.trace,100);set(data.trace+4,100);call('Sleep',[40]);
 for(const [a,dest] of [[data.dimensions,object+32],[data.dimensions+2,object+36]]){p._b(0x0f,0xbf,0x05);p._d(a);p._b(0x99,0x2b,0xc2,0xd1,0xf8);p.storeEax(dest);p.storeEax(data.trace+(dest===object+32?8:12));}
 set(data.phase,1);call('CreateThread',[0,0,{label:'worker'},object,0,data.tid]);call('Sleep',[400]);
 call('SetDIBitsToDevice',[m('dc'),0,0,640,480,0,0,0,480,data.pixels,data.bmi,0]);set(data.phase,2);
 p.label('pump');p.call('frontendPoll');p.label('frontendReturn');p.call('draw');if(finite){p.incMem('iterations');p.loadEax('iterations');p.cmpEax(10);p.jnz('continuePump');call('ExitProcess',[37]);p.label('continuePump');}p.loadEax('callbacks');p.testEax();p.jz('menu');call('PatBlt',[m('dc'),0,0,640,480,0x42]);p.jmp('messages');p.label('menu');call('SetDIBitsToDevice',[m('dc'),0,0,640,480,0,0,0,480,data.pixels,data.bmi,0]);p.label('messages');call('PeekMessageA',[data.msg,0,0,0,1]);p.testEax();p.jz('sleep');call('DispatchMessageA',[data.msg]);p.label('sleep');call('Sleep',[5]);p.jmp('pump');
 p.label('worker');call('DirectInputCreateA',[0x400000,0x700,data.di,0]);p.testEax();p.jnz('failed');p.push(0);p.push(data.mouse);p.push(data.guid);p.pushMem('di');p.loadEax('di');p.movEcxFromEaxPtr();p.callEcxDisp8(12);p.testEax();p.jnz('failed');
 com(11,[data.format]);com(13,[0,10]);com(6,[1,data.property]);com(7,[]);
 // Mirror the real consumer: button snapshot precedes end-of-record motion commit.
 p.label('poll');set(data.dx,0);set(data.dy,0);set(data.count,10);com(10,[16,data.records,data.count,0]);p.loadEax('count');p.testEax();p.jz('again');p.storeEax('lastCount');p._b(0x01,0x05);p._d(data.consumed);p._b(0x8b,0xc8,0xbe);p._d(data.records);p._b(0xbf);p._d(data.lastRecords);p._b(0xc1,0xe1,4,0xf3,0xa4);p.loadEax('count');p._b(0x8b,0xc8,0xbe);p._d(data.records);
 p.label('record');p._b(0x8b,0x06);p.cmpEax(0);p.jz('x');p.cmpEax(4);p.jz('y');p.cmpEax(12);p.jnz('next');p._b(0x8b,0x46,4);p.testEax();p.jz('up');p.incMem('downs');set(data.pressed,1);p.loadEax(object+32);p.storeEax('buttonX');p.loadEax(object+36);p.storeEax('buttonY');p.movEax(1);p.call('producer');p.jmp('next');p.label('up');p.incMem('ups');set(data.pressed,0);p.movEax(0);p.call('producer');p.jmp('next');
 p.label('x');p._b(0x8b,0x46,4,0x01,0x05);p._d(data.dx);p.jmp('next');p.label('y');p._b(0x8b,0x46,4,0x01,0x05);p._d(data.dy);
 p.label('next');p._b(0x83,0xc6,16);p.decEcx();p.jnz('record');p.loadEax('dx');p._b(0x01,0x05);p._d(object+32);p.loadEax('dy');p._b(0x01,0x05);p._d(object+36);p.label('again');call('Sleep',[1]);p.jmp('poll');
 const copy=(a,b)=>{p.loadEax(d[a]??a);p.storeEax(d[b]??b);};
 const and=(n,v)=>{p._b(0x81,0x25);p._d(d[n]);p._d(v);};
 const or=(n,v)=>{p._b(0x81,0x0d);p._d(d[n]);p._d(v);};
 const test=(n,v)=>{p._b(0xf7,0x05);p._d(d[n]);p._d(v);};
 const byte=a=>{p._b(0x0f,0xb6,0x05);p._d(a);};
 const cmp=(n,v)=>{p.loadEax(d[n]??n);p.cmpEax(v);};
 const jump=(op,label)=>{p._b(0x0f,op);p._rel(label);};
 const cmpMem=(a,b)=>{p.loadEax(d[a]);p._b(0x3b,0x05);p._d(d[b]);};
 const shortWord=a=>{p._b(0x66,0xa3);p._d(a);};
  p.label('producer');p._b(0x56,0x52);
  // Queue record {u8 type,u8 source,u8 code,u8 state,i16 x,i16 y,u16 opaque}.
  // 4fb3a0 and 4fb470 copy all ten bytes without changing the type.
  p._b(0x8b,0xd0);p.loadEax('tail');p._b(0x6b,0xc0,10,0x05);p._d(d.raw);p._b(0x8b,0xf0);
  p._b(0xc6,0x06,2,0xc6,0x46,1,0x6b,0xc6,0x46,2,0xf0,0x88,0x56,3);
  p.loadEax(object+32);p._b(0x66,0x89,0x46,4);p.loadEax(object+36);p._b(0x66,0x89,0x46,6);
  p._b(0x66,0xc7,0x46,8,0x19,0xa7);p.incMem('tail');p._b(0x5a,0x5e);p.ret();

  p.label('frontendPoll');p.incMem('polls');
  byte(d.frontend);p.cmpEax(7);p.jnz('pollReturn');byte(d.frontend+2);p.cmpEax(3);p.jnz('pollReturn');byte(d.frontendFlags);p.testEax();p.jnz('pollReturn');
  cmp('ready',0);p.jz('pollReturn');and('mask',~2);
  p.loadEax('tail');p._b(0x2b,0x05);p._d(d.head);p.storeEax('budget');p.storeEax('drained');p._b(0x8b,0xc8);p.testEax();p.jz('coordinates');
 p.label('drain');
  if(concurrent){p.loadEax('injected');p.testEax();p.jnz('alreadyInjected');set('injected',1);p.movEax(0);p.call('producer');p.label('alreadyInjected');}
  p.loadEax('head');p._b(0x6b,0xc0,10,0x05);p._d(d.raw);p._b(0x8b,0xf0);p.incMem('head');p.call('normalize');
  byte(d.event);p.cmpEax(1);p.jnz('drainNext');byte(d.event+1);p.cmpEax(0xf0);p.jnz('drainNext');
  p.call('mouse');p.label('mouseReturn');p.label('drainNext');p.decEcx();p.jnz('drain');
  p.label('coordinates');p.loadEax(object+32);p.storeEax('copyX');p.loadEax(object+36);p.storeEax('copyY');cmpMem('copyX','oldX');p.jnz('changed');cmpMem('copyY','oldY');p.jnz('changed');and('mask',~0x10);p.jmp('dispatch');
  p.label('changed');copy('copyX','oldX');copy('copyY','oldY');or('mask',0x30);
  p.label('dispatch');p.call('activate');p.label('pollReturn');p.loadEax('drained');p.ret();

  p.label('normalize');p.incMem('normalized');set(d.event,0);
  // Actual type2 table row at4f6918 ->4f68a0, not consumer type2.
  p._b(0x0f,0xb6,0x06);p.cmpEax(2);p.jnz('normalReturn');
  p._b(0xc6,0x05);p._d(d.event);p._b(1);
  p._b(0x8a,0x46,2,0xa2);p._d(d.event+1);
  p._b(0x0f,0xb6,0x46,3);shortWord(d.event+2);
  p._b(0x8b,0x46,4);p.storeEax(d.event+4);p._b(0x0f,0xb6,0x46,1);p.storeEax(d.event+8);
  p.label('normalReturn');p.ret();
  p.label('mouse');p.incMem('mouseCalls');p._b(0x0f,0xb7,0x05);p._d(d.event+2);p.testEax();p.jz('mouseUp');or('mask',1);p.ret();
  p.label('mouseUp');and('mask',~1);p.ret();

  p.label('draw');
  cmp('screen',0);p.jz('text');p.label('nextDraw');p.incMem('nextFrame');p.ret();
  p.label('text');set('hover',0);set(d.tile+12,0);
  // Authored text metrics are data, summed each draw. No fixed ROI hit box.
  p.movEcx(8);p._b(0xbe);p._d(d.advances);p._b(0x33,0xd2);
  p.label('measure');p._b(0x03,0x16,0x83,0xc6,4);p.decEcx();p.jnz('measure');
  p._b(0x8b,0xc2,0xd1,0xf8,0xf7,0xd8,0x05);p._d(320);shortWord(d.tile+4);
  p._b(0x03,0xc2);shortWord(d.tile+6);p.movEax(target ? target.point[1]-14 : (480*0x4555)>>16);shortWord(d.tile+8);p._b(0x05);p._d(24);shortWord(d.tile+10);
  test('mask',0x20);p.jz('drawReturn');cmp('capture',0);p.jnz('drawReturn');
  for(const [off,coord,op] of [[4,'copyX',0x8d],[6,'copyX',0x8c],[8,'copyY',0x8d],[10,'copyY',0x8c]]){
    p._b(0x0f,0xbf,0x05);p._d(d.tile+off);p._b(0x3b,0x05);p._d(d[coord]);jump(op,'drawReturn');
  }
  set(d.tile+12,1);set('hover',1);p.label('drawReturn');p.ret();

  p.label('activate');test('mask',0x20);p.jz('actionReturn');test('mask',5);p.jz('actionReturn');cmp('hover',0);p.jz('actionReturn');
  test('tile',1);p.jnz('actionReturn');cmp('tileType',5);p.jnz('actionReturn');cmp(d.tile+12,0);p.jz('actionReturn');
  set('action',3);test('mask',1);p.jz('consume');set('action',1);
  p.label('consume');and('mask',~5);p.call('tileDispatch');p.label('dispatchReturn');p.ret();
  p.label('tileDispatch');cmp('action',1);p.jnz('actionReturn');
  p.push(d.tile);p._b(0xff,0x15);p._d(d.tile+40);p.label('callbackReturn');p._b(0x83,0xc4,4);p.incMem('returns');
  p.label('actionReturn');p.ret();
  p.label('newGame');p.incMem('callbacks');byte(d.branchFlag);p.storeEax('flagAtEntry');copy('index','indexAtEntry');
  byte(d.branchFlag);p._b(0xa8,0x40);p.jnz('indirect');set('screen',2);p.ret();
  p.label('indirect');set('index',2);set('screen',20);p.ret();

 p.label('proc');p.jmpImport('DefWindowProcA');p.label('failed');call('ExitProcess',[254]);
 const bytes=p.build('entry'),codeAt=(p.dataCursor+15)&~15;
 return {bytes,data,snapshotOnly,object,vtable:0x12345678,mouseStartLabel:'worker',image,labels:Object.fromEntries([...p.labels].map(([n,a])=>[n,0x401000+codeAt+a]))};
}

// Read-only repeated receipts. These are fixture label entries, not claims
// about interior instruction coverage in the original PE.
function observe({e,hook,spec,renderer,memory,limit=32,enabled=true}) {
 const names=['frontendPoll','normalize','mouseReturn','frontendReturn','activate','tileDispatch','newGame','callbackReturn'];
 if(!enabled)return{rows:[],close:()=>({closed:true,restored:true,rows:[]})};
 const slots=new Uint32Array(memory.buffer,require('../lib/region-map.generated').BASE.HIT_COUNT_BASE,32);
 assert(slots.every(v=>v===0),'foreign count slots');
 const previous=hook.log_eip,rows=[];let closed=false,overflow=false,cycle=0,entry=null;
 for(let i=0;i<8;i++)assert.equal(e.get_count(i),0,'fresh count slots required');
 const u=a=>e.guest_read32(a)>>>0,b=a=>e.guest_read8(a)>>>0;
 function scalar(){return Object.fromEntries(['mask','hover','action','head','tail','budget','drained','screen','index','callbacks','returns'].map(n=>[n,u(spec.data[n]) ]));}
 const wrapper=function(tag,...args){const n=-256-(tag|0);if(n>=0&&n<8&&!closed){
  if(rows.length===limit){overflow=true;e.set_count_probe_mask(0);throw Error('frontend receipt overflow');}
  assert.equal(e.get_eip()>>>0,spec.labels[names[n]==='frontendReturn'&&spec.snapshotOnly?'snapshotReturn':names[n]]);
  const pc=e.get_eip()>>>0;for(let j=0;j<8;j++)assert.equal(b(pc+j),spec.bytes[0x200+pc-0x401000+j],'checked fixture code bytes');
  if(n===0)cycle++;
  const esp=e.get_esp()>>>0,kind=names[n],r={kind,sequence:rows.length+1,cycle,tid:e.get_current_thread_id()>>>0,pc:e.get_eip()>>>0,esp,stack:[0,4,8].map(o=>u(esp+o)),publication:renderer._immutablePublicationSequence||0,state:scalar()};
  if(n===1){const raw=u(spec.data.head)-1;r.raw=Array.from({length:10},(_,i)=>b(spec.data.raw+raw*10+i));}
  if(n===5){assert.equal(r.state.action,1);assert.equal(u(spec.data.tileType),5);assert.equal(u(spec.data.tile)&1,0);assert.equal(u(spec.data.tile+12),1);}
  if(n===6){assert(rows.some(x=>x.kind==='tileDispatch'&&x.cycle===cycle&&x.state.action===1));assert.equal(r.stack[2],spec.labels.dispatchReturn);assert.equal(r.stack[0],spec.labels.callbackReturn);assert.equal(r.stack[1],spec.data.tile);entry=r;r.flag=b(spec.data.branchFlag);r.indexAtEntry=u(spec.data.index);}
  if(n===7){assert(entry);assert.equal(r.stack[0],spec.data.tile);assert.equal(r.stack[1],spec.labels.dispatchReturn);assert.equal(entry.cycle,cycle);r.entrySequence=entry.sequence;r.flagAtEntry=entry.flag;r.indexAtEntry=entry.indexAtEntry;}
  rows.push(r);
 }return Reflect.apply(previous,this,[tag,...args]);};
 hook.log_eip=wrapper;names.forEach((n,i)=>e.set_count(i,spec.labels[n==='frontendReturn'&&spec.snapshotOnly?'snapshotReturn':n]));e.set_count_probe_mask(255);
 return {rows,ack(instance,downSequence){const r=rows.findLast(r=>r.kind==='callbackReturn');return r&&{authenticated:true,instance,downSequence,cycle:r.cycle,type:5,action:r.state.action,tile:spec.data.tile,callback:spec.labels.newGame,entrySequence:r.entrySequence,returnSequence:r.sequence,flagAtEntry:r.flagAtEntry,indexAtEntry:r.indexAtEntry,screen:r.state.screen,index:r.state.index};},close(){if(!closed){closed=true;e.set_count_probe_mask(0);for(let i=0;i<8;i++){assert.equal(slots[i*2],spec.labels[names[i]==='frontendReturn'&&spec.snapshotOnly?'snapshotReturn':names[i]],'owned count slot replaced');e.set_count(i,0);}e.clear_counts();if(hook.log_eip===wrapper)hook.log_eip=previous;}return{rows,overflow,closed,restored:hook.log_eip===previous,counts:Array.from({length:8},(_,i)=>e.get_count(i))};}};
}

async function asynchronousGate(wasm,{requireAck=true,flag=0,timeout=false,target,filtered=false,corruptAck}={}) {
 const {createHostImports}=require('../lib/host-imports'),{ThreadManager}=require('../lib/thread-manager');
 const {Win98Renderer}=require('../lib/renderer'),{createCanvas}=require('../lib/raster-canvas');
 const {createServiceClock}=require('../lib/batch-clock'),{checkLoadPeEntry}=require('../lib/process-boot');
 const diBase=require('../lib/region-map.generated').BASE.DI_MOUSE_INPUT_STATE;
 const module=new WebAssembly.Module(fs.readFileSync(wasm)),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true}),clock=createServiceClock();
 const spec=fixture({flag,target}),renderer=new Win98Renderer(createCanvas(640,480)),tasks=[];
 let manager,native,controller,observer,depth=0,closed=false;
 function imports(){const ctx={renderer,getMemory:()=>memory.buffer,wasmMemory:memory,guestNowMs:()=>clock.getTicks()};const imp=createHostImports(ctx);imp.host.memory=memory;
  let lastInput=null;Object.assign(imp.host,{check_input:()=>{lastInput=renderer.checkInput();return lastInput?((lastInput.wParam<<16)|(lastInput.msg&65535)):0;},check_input_lparam:()=>lastInput?.lParam||0,check_input_wparam:()=>lastInput?.wParam||0,check_input_hwnd:()=>lastInput?.hwnd||0,create_thread:(...a)=>manager.createThread(...a),wait_single:(...a)=>manager.waitSingle(...a),exit_thread:c=>manager.exitThread(c)});
  clock.wrapImports(imp.host);imp.__setInstance=i=>{ctx.exports=i.exports;ctx.instance=i;};return imp;}
 const imp=imports(),hook={log_eip:imp.host.log_eip};imp.host.log_eip=function(...a){return Reflect.apply(hook.log_eip,this,a);};
 native=new WebAssembly.Instance(module,imp);imp.__setInstance(native);const e=native.exports;
 renderer.wasm=e;renderer.wasmMemory=memory;
 new Uint8Array(memory.buffer).set(spec.bytes,e.get_staging());checkLoadPeEntry(e.load_pe(spec.bytes.length));e.init_dx_com_thunks();e.set_api_log(0);
 const main=clock.wrapInstance(native);manager=new ThreadManager(module,memory,main,imports,{instantiateCooperative:(m,i)=>clock.wrapInstance(new WebAssembly.Instance(m,i))});const schedulerLogs=[];manager._log=(...a)=>{if(schedulerLogs.length<30)schedulerLogs.push(a);};
 const u=n=>e.guest_read32(spec.data[n])>>>0;
 function state(){const words=new Int32Array(memory.buffer),base=diBase/4,downSequence=controller?.snapshot().events.find(r=>r.kind==='down')?.sequence;
  return{valid:e.get_image_base()===0x400000,live:[...manager.threads.values()].some(t=>t.state==='active'),postInit:u('phase')>=2,debugClear:e.get_bp_addr()===0&&e.get_watch_addr()===0,instance:native,bounds:[0,0,640,480],x:e.guest_read32(spec.object+32)|0,y:e.guest_read32(spec.object+36)|0,
   buttons:renderer._mouseButtonsMask||0,queueEmpty:renderer.inputQueue.length===0,keysEmpty:!Object.values(renderer._asyncKeys||{}).some(Boolean),ringHead:Atomics.load(words,base+2)>>>0,ringTail:Atomics.load(words,base+3)>>>0,motionConsumed:u('consumed')>=1&&u('copyY')===(target?.point[1]??143)&&e.guest_read32(spec.data.tile+12)===1,downConsumed:u('downs')===1,upConsumed:u('ups')===1,guestPressed:u('pressed'),frontendAck:(()=>{const a=observer?.ack(native,downSequence);return a&&corruptAck?{...a,...corruptAck}:a;})()};}
 controller=install({enabled:true,requireFrontendAck:requireAck,frontendAckTimeoutMs:timeout?30:3000,target,frontendTarget:filtered?{tile:spec.data.tile,callback:spec.labels.newGame}:undefined,renderer,template:spec.image,readState:state,safeBoundary:()=>depth===0&&!renderer._repainting,defer:f=>tasks.push(f)});
 const runMain=()=>{depth++;try{if(e.get_yield_reason()===1)manager.checkMainYield();if(!e.get_yield_reason())main.exports.run(1000);}finally{depth--;}};
 const workers=async()=>{await manager.spawnPending();depth++;try{manager.runSlice(10);}finally{depth--;}};
 const flush=()=>{renderer.flushRepaint();while(tasks.length)tasks.shift()();};
 const publish=()=>{const display={source:renderer._exclusivePresentationSource||renderer.canvas,output:renderer.canvas};renderer._immutablePublicationSequence=(renderer._immutablePublicationSequence||0)+1;renderer._currentDisplayRecord={display};renderer.observePresentationPublication(display,renderer._immutablePublicationSequence);while(tasks.length)tasks.shift()();};
 async function until(predicate,allowMain=true){const end=Date.now()+10000;while(!predicate()){assert(Date.now()<end,'finite authored scheduling window '+JSON.stringify({eip:e.get_eip()>>>0,yield:e.get_yield_reason(),phase:u('phase'),schedulerLogs,threads:[...manager.threads.values()].map(t=>({tid:t.tid,state:t.state,exitCode:t.exitCode,eip:t.instance?.exports.get_eip()>>>0})),state:{...state(),instance:undefined},controller:controller.snapshot()}));if(allowMain)runMain();await workers();flush();await new Promise(r=>setTimeout(r,5));}}
 try{
  await until(()=>controller.snapshot().events.some(r=>r.kind==='down'));
  // Deliberately withhold the frontend. The independently scheduled actual DI
  // worker must acknowledge down and enqueue it before any frontend poll.
  await until(()=>u('downs')===1,false);
  assert.equal(u('callbacks'),0);assert.equal(u('head'),0);assert.equal(u('tail'),1);
  const physicalDown=state();assert.equal(physicalDown.guestPressed,1);assert.equal(physicalDown.ringHead,physicalDown.ringTail);
  // Same actual maintained controller, renderer and live guest state. This
  // publication isolates the physical-receipt predicate while main is withheld.
  publish();
  if(requireAck)assert(!controller.snapshot().events.some(r=>r.kind==='up'));
  else {assert(controller.snapshot().events.some(r=>r.kind==='up'),JSON.stringify({controller:controller.snapshot(),state:{...state(),instance:undefined}}));await until(()=>u('ups')===1,false);assert.equal(u('tail'),2);}
  if(timeout){await new Promise(r=>setTimeout(r,40));assert.equal(controller.snapshot().reason,'frontend-ack-timeout');assert.equal(controller.snapshot().events.filter(r=>r.kind==='cleanup-up').length,1);await until(()=>u('ups')===1,false);}
  observer=observe({e,hook,spec,renderer,memory});
  if(corruptAck){
   await until(()=>u('callbacks')===1);
   publish();assert(!controller.snapshot().events.some(r=>r.kind==='up'));
   assert.equal(state().buttons,1);
   const retired=controller.close();assert.equal(retired.events.filter(r=>r.kind==='cleanup-up').length,1);
   controller.close();await until(()=>u('ups')===1);
   await until(()=>u('head')===u('tail'));
   assert.equal(u('pressed'),0);assert.equal(state().buttons,0);
   const receipt=observer.close();assert(receipt.restored&&!receipt.overflow);
   return {pass:true,target,corruptAck,callbacks:u('callbacks'),controller:retired,receipts:receipt};
  }
  await until(()=>requireAck&&!timeout?controller.snapshot().phase==='done':u('head')===u('tail'));
  const expected=requireAck&&!timeout?1:0;assert.equal(u('callbacks'),expected);assert.equal(u('returns'),expected);
  assert.equal(u('pressed'),0);assert.equal(state().buttons,0);assert.equal(u('head'),2);assert.equal(u('tail'),2);assert.equal(u('mask')&5,0);
  const rows=observer.rows;
  const firstReturn=rows.find(r=>r.kind==='frontendReturn');assert(firstReturn);
  assert.equal(firstReturn.state.budget,expected?1:2);
  if(expected){assert.equal(u('action'),1);assert.equal(u('screen'),flag&64?20:2);assert.equal(u('index'),flag&64?2:0);const ack=state().frontendAck;assert(ack.returnSequence>ack.entrySequence);assert(rows.some(r=>r.kind==='mouseReturn'));assert.equal(controller.snapshot().phase,'done');}
  const retire=observer.close();assert(retire.restored&&!retire.overflow&&retire.counts.every(n=>n===0));
  return{pass:true,requireAck,flag,timeout,peSHA256:hash(spec.bytes),physicalDown:{...physicalDown,instance:undefined},state:{...state(),instance:undefined,frontendAck:undefined},callbacks:u('callbacks'),screen:u('screen'),index:u('index'),controller:controller.close(),receipts:retire,publicationOrigin:'synthetic maintained renderer publication at withheld main boundary; physical records consumed by actual guest DI'};
 }finally{controller.close();observer?.close();manager.closeNamedEventAuthority();closed=true;assert(closed);}
}

async function snapshotContract(wasm){
 const {createHostImports}=require('../lib/host-imports'),{createServiceClock}=require('../lib/batch-clock'),{checkLoadPeEntry}=require('../lib/process-boot');
 const module=new WebAssembly.Module(fs.readFileSync(wasm)),results=[];
 for(const options of [{},{flag:64},{coalesce:true},{concurrent:true}]){
  const spec=fixture({snapshotOnly:true,...options}),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true}),clock=createServiceClock();
  const ctx={getMemory:()=>memory.buffer,wasmMemory:memory,guestNowMs:()=>clock.getTicks()},imp=createHostImports(ctx);imp.host.memory=memory;clock.wrapImports(imp.host);
  const main=new WebAssembly.Instance(module,imp),e=main.exports;ctx.exports=e;ctx.instance=main;
  new Uint8Array(memory.buffer).set(spec.bytes,e.get_staging());checkLoadPeEntry(e.load_pe(spec.bytes.length));e.set_api_log(0);
  const tids=[];
  for(let tid=1;tid<=16;tid++){
   const c={...ctx},i=createHostImports(c);i.host.memory=memory;clock.wrapImports(i.host);const hook={log_eip:i.host.log_eip};i.host.log_eip=function(...a){return Reflect.apply(hook.log_eip,this,a);};
   const instance=new WebAssembly.Instance(module,i),t=instance.exports;c.exports=t;c.instance=instance;
   t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);
   const stack=t.guest_alloc(16384)>>>0;t.guest_write32(stack+12288,0);t.set_esp(stack+12288);t.set_eip(spec.labels.entry);t.clear_yield();
   const observer=observe({e:t,hook,spec,renderer:{},memory}),wrapped=clock.wrapInstance(instance);
   for(let n=0;n<100&&t.get_eip();n++)wrapped.exports.run(1000);
   assert.equal(t.get_eip(),0);const rd=n=>t.guest_read32(spec.data[n])>>>0;
   assert.equal(rd('realTid'),tid);assert.equal(rd('firstBudget'),options.coalesce?2:1);assert.equal(rd('firstHead'),options.coalesce?2:1);assert.equal(rd('firstTail'),options.coalesce||options.concurrent?2:1);
   assert.equal(rd('firstCallbacks'),options.coalesce?0:1);assert.equal(rd('callbacks'),options.coalesce?0:1);assert.equal(rd('returns'),options.coalesce?0:1);assert.equal(rd('head'),2);assert.equal(rd('tail'),2);assert.equal(rd('mask')&5,0);
   assert.equal(rd('screen'),options.coalesce?0:options.flag?20:2);assert.equal(rd('index'),options.flag?2:0);
   if(options.concurrent){assert.equal(rd('budget'),1);assert.equal(rd('mouseCalls'),2);assert.equal(rd('injected'),1);}
   for(const [field,expected]of [['frontend',[7,7,3,0]],['frontendFlags',[0,0x9a,0xb7,0x6d]],['branchFlag',[options.flag||0,0xf3,0xa4,0xe5]]])assert.deepEqual([0,1,2,3].map(n=>t.guest_read8(spec.data[field]+n)),expected);
   const retirement=observer.close();assert(retirement.restored&&!retirement.overflow);tids.push({tid,firstBudget:rd('firstBudget'),firstHead:rd('firstHead'),firstTail:rd('firstTail'),firstCallbacks:rd('firstCallbacks'),retirement});
  }
  results.push({options,peSHA256:hash(spec.bytes),tids});
 }
 // New snapshot fixture: disabled input equality through all sixteen actual
 // register banks, full 512MiB, API counters and unmodified production clock.
 const equality=[];
 for(const mode of ['off','on','default']){
  const spec=fixture({snapshotOnly:true,input:false}),clock=createServiceClock(),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const ctx={getMemory:()=>memory.buffer,wasmMemory:memory,guestNowMs:()=>clock.getTicks()},imp=createHostImports(ctx);imp.host.memory=memory;clock.wrapImports(imp.host);const main=new WebAssembly.Instance(module,imp),e=main.exports;ctx.exports=e;ctx.instance=main;
  new Uint8Array(memory.buffer).set(spec.bytes,e.get_staging());checkLoadPeEntry(e.load_pe(spec.bytes.length));e.set_api_log(0);const threads=[],retirements=[];
  const {Win98Renderer}=require('../lib/renderer'),{createCanvas}=require('../lib/raster-canvas');
  const renderer=new Win98Renderer(createCanvas(640,480));renderer.canvas.getContext('2d').putImageData(spec.image,0,0);
  const before=renderer.observePresentationPublication;
  const controller=install({...(mode==='default'?{}:{enabled:mode==='on'}),inputEnabled:false,requireFrontendAck:true,renderer,template:spec.image,readState:()=>({valid:e.get_image_base()===0x400000,live:true,postInit:true,debugClear:true,instance:main,bounds:[0,0,640,480]}),safeBoundary:()=>true});
  for(let tid=1;tid<=16;tid++){
   const c={...ctx},i=createHostImports(c);i.host.memory=memory;clock.wrapImports(i.host);const hook={log_eip:i.host.log_eip};i.host.log_eip=function(...a){return Reflect.apply(hook.log_eip,this,a);};const instance=new WebAssembly.Instance(module,i),t=instance.exports;c.exports=t;c.instance=instance;
   t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);const stack=t.guest_alloc(16384)>>>0;t.guest_write32(stack+12288,0);t.set_esp(stack+12288);t.set_eip(spec.labels.entry);t.clear_yield();
   const observer=observe({enabled:mode==='on',e:t,hook,spec,renderer:{},memory}),wrapped=clock.wrapInstance(instance);for(let n=0;n<100&&t.get_eip();n++)wrapped.exports.run(1000);assert.equal(t.get_eip(),0);retirements.push(observer.close());
   const display={source:renderer.canvas,output:renderer.canvas};renderer._currentDisplayRecord={display};renderer._immutablePublicationSequence=tid;renderer.observePresentationPublication(display,tid);
   threads.push({tid,registers:Object.fromEntries(['eip','esp','ebp','eax','ebx','ecx','edx','esi','edi','eflags'].map(k=>[k,t['get_'+k]()>>>0])),api:t.get_api_calls()});
  }
  const retired=controller.close();assert.equal(renderer.observePresentationPublication,before);assert.equal(retired.events.length,0);assert.equal(retired.candidates>0,mode==='on');
  equality.push({mode,architecture:{threads,memory:hash(new Uint8Array(memory.buffer)),clock:clock.getTicks()},retirements,controller:retired});
 }
 assert.deepEqual(equality[0].architecture,equality[1].architecture);assert.deepEqual(equality[0].architecture,equality[2].architecture);
 return{pass:true,realTIDs:16,results,equality};
}
module.exports={fixture,observe,asynchronousGate,snapshotContract};
if(require.main===module){const wasm=process.argv.find(a=>a.startsWith('--wasm='))?.slice(7)||'build/wine-assembly.wasm';(async()=>{const snapshot=await snapshotContract(wasm),results=[];for(const options of [{requireAck:false},{flag:0},{flag:64},{timeout:true}])results.push(await asynchronousGate(wasm,options));console.log(JSON.stringify({pass:true,moduleSHA256:hash(fs.readFileSync(wasm)),snapshot,results,originalAdmitted:false}));})().catch(e=>{console.error(e.stack);process.exitCode=1;});}
