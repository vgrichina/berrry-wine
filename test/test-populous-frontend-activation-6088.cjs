'use strict';
// Independently authored x86 contract, never original game code or a selected1
// surrogate. Guest producer -> 10-byte queue -> normalization -> frontend poll
// -> dynamic text hit latch -> type5 action -> indirect callback -> next draw.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {MiniPe} = require('./helpers/mini-pe');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {createServiceClock} = require('../lib/batch-clock');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const words = a => { const b=Buffer.alloc(a.length*4);a.forEach((v,i)=>b.writeUInt32LE(v>>>0,i*4));return b; };

function fixture(options={}) {
  const o={flag:0,mode:7,phase:3,flags:0,initialIndex:0,input:true,rawType:2,normalizedType:1,x:320,y:143,
    ready:1,latch:true,coalesce:false,tileType:5,disabled:false,capture:0,advances:[18,17,22,9,20,19,21,18],...options};
  const p=new MiniPe({imports:{KERNEL32:['GetCurrentThreadId','GetTickCount']}}),d={};
  const add=(n,b=4)=>d[n]=p.data(n,b);
  add('mode',Buffer.from([o.mode,0x77,o.phase,0xa9]));add('flags',Buffer.from([o.flags,0x9a,0xb7,0x6d]));
  add('branchFlag',Buffer.from([o.flag,0xf3,0xa4,0xe5]));
  for(const n of ['screen','index','pressed','x','y','copyX','copyY','oldX','oldY','mask','hover','action','ready','capture','head','tail','polls','normalized','mouseCalls','callbacks','returns','flagAtEntry','indexAtEntry','nextFrame','tid','tick','finished','beforeUp','afterUp'])add(n);
  add('raw',10*4);add('event',12);add('advances',words(o.advances));
  // tile+4/+6/+8/+10 are signed WORD rectangle; +12 hit; +40 callback.
  add('tile',44);p.dataLabel('tile',40,'newGame');add('tileType',words([o.tileType]));
  const set=(n,v)=>{p.movEax(v);p.storeEax(d[n]??n);};
  const copy=(a,b)=>{p.loadEax(d[a]??a);p.storeEax(d[b]??b);};
  const and=(n,v)=>{p._b(0x81,0x25);p._d(d[n]);p._d(v);};
  const or=(n,v)=>{p._b(0x81,0x0d);p._d(d[n]);p._d(v);};
  const test=(n,v)=>{p._b(0xf7,0x05);p._d(d[n]);p._d(v);};
  const byte=(a)=>{p._b(0x0f,0xb6,0x05);p._d(a);};
  const cmp=(n,v)=>{p.loadEax(d[n]??n);p.cmpEax(v);};
  const jump=(op,label)=>{p._b(0x0f,op);p._rel(label);};
  const cmpMem=(a,b)=>{p.loadEax(d[a]);p._b(0x3b,0x05);p._d(d[b]);};
  const shortWord=(a)=>{p._b(0x66,0xa3);p._d(a);};
  // All stimulus is authored PE code. The host never changes its data after
  // load; original bindings must remain read-only.
  p.label('entry');
  for(const n of ['screen','pressed','mask','hover','action','head','tail','polls','normalized','mouseCalls','callbacks','returns','flagAtEntry','indexAtEntry','nextFrame','finished','beforeUp','afterUp'])set(n,0);
  set('index',o.initialIndex);set('x',320);set('y',240);set('oldX',320);set('oldY',240);
  set('ready',o.ready);set('capture',o.capture);set('mask',0x20);set(d.tile,o.disabled?1:0);
  p.callImport('GetCurrentThreadId');p.storeEax('tid');p.callImport('GetTickCount');p.storeEax('tick');
  copy('x','copyX');copy('y','copyY');p.call('draw');
  if(o.input){
    // Staged relative motion has already been consumed before down is made.
    set('x',o.x);set('y',o.y);p.call('poll');p.call('draw');
    if(!o.latch)and('mask',~0x20);
    p.movEax(1);p.call('producer');
    if(o.coalesce){p.movEax(0);p.call('producer');}
    p.call('poll');copy('callbacks','beforeUp');
    if(!o.coalesce){p.movEax(0);p.call('producer');p.call('poll');}
    copy('callbacks','afterUp');
    // A held/action latch cannot call twice after mask0x5 was consumed.
    p.call('activate');p.call('draw');
  } else {p.call('poll');p.call('draw');}
  set('finished',1);p.ret();

  p.label('producer');p.storeEax('pressed');
  // Queue record {u8 type,u8 source,u8 code,u8 state,i16 x,i16 y,u16 opaque}.
  // 4fb3a0 and 4fb470 copy all ten bytes without changing the type.
  p._b(0x8b,0xd0);p.loadEax('tail');p._b(0x6b,0xc0,10,0x05);p._d(d.raw);p._b(0x8b,0xf0);
  p._b(0xc6,0x06,o.rawType,0xc6,0x46,1,0x6b,0xc6,0x46,2,0xf0,0x88,0x56,3);
  p.loadEax('x');p._b(0x66,0x89,0x46,4);p.loadEax('y');p._b(0x66,0x89,0x46,6);
  p._b(0x66,0xc7,0x46,8,0x19,0xa7);p.incMem('tail');p.ret();

  p.label('poll');p.incMem('polls');
  byte(d.mode);p.cmpEax(7);p.jnz('pollReturn');byte(d.mode+2);p.cmpEax(3);p.jnz('pollReturn');byte(d.flags);p.testEax();p.jnz('pollReturn');
  cmp('ready',0);p.jz('pollReturn');and('mask',~2);
  p.label('drain');cmpMem('head','tail');p.jz('coordinates');
  p.loadEax('head');p._b(0x6b,0xc0,10,0x05);p._d(d.raw);p._b(0x8b,0xf0);p.incMem('head');p.call('normalize');
  byte(d.event);p.cmpEax(1);p.jnz('drain');byte(d.event+1);p.cmpEax(0xf0);p.jnz('drain');
  p.call('mouse');p.jmp('drain');
  p.label('coordinates');copy('x','copyX');copy('y','copyY');cmpMem('copyX','oldX');p.jnz('changed');cmpMem('copyY','oldY');p.jnz('changed');and('mask',~0x10);p.jmp('dispatch');
  p.label('changed');copy('copyX','oldX');copy('copyY','oldY');or('mask',0x30);
  p.label('dispatch');p.call('activate');p.label('pollReturn');p.ret();

  p.label('normalize');p.incMem('normalized');set(d.event,0);
  // Actual type2 table row at4f6918 ->4f68a0, not consumer type2.
  p._b(0x0f,0xb6,0x06);p.cmpEax(2);p.jnz('normalReturn');
  p._b(0xc6,0x05);p._d(d.event);p._b(o.normalizedType);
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
  p.movEcx(o.advances.length);p._b(0xbe);p._d(d.advances);p._b(0x33,0xd2);
  p.label('measure');p._b(0x03,0x16,0x83,0xc6,4);p.decEcx();p.jnz('measure');
  p._b(0x8b,0xc2,0xd1,0xf8,0xf7,0xd8,0x05);p._d(320);shortWord(d.tile+4);
  p._b(0x03,0xc2);shortWord(d.tile+6);p.movEax((480*0x4555)>>16);shortWord(d.tile+8);p._b(0x05);p._d(24);shortWord(d.tile+10);
  test('mask',0x20);p.jz('drawReturn');cmp('capture',0);p.jnz('drawReturn');
  for(const [off,coord,op] of [[4,'copyX',0x8d],[6,'copyX',0x8c],[8,'copyY',0x8d],[10,'copyY',0x8c]]){
    p._b(0x0f,0xbf,0x05);p._d(d.tile+off);p._b(0x3b,0x05);p._d(d[coord]);jump(op,'drawReturn');
  }
  set(d.tile+12,1);set('hover',1);p.label('drawReturn');p.ret();

  p.label('activate');test('mask',0x20);p.jz('actionReturn');test('mask',5);p.jz('actionReturn');cmp('hover',0);p.jz('actionReturn');
  test('tile',1);p.jnz('actionReturn');cmp('tileType',5);p.jnz('actionReturn');cmp(d.tile+12,0);p.jz('actionReturn');
  set('action',3);test('mask',1);p.jz('consume');set('action',1);
  p.label('consume');and('mask',~5);p.call('tileDispatch');p.ret();
  p.label('tileDispatch');cmp('action',1);p.jnz('actionReturn');
  p.push(d.tile);p._b(0xff,0x15);p._d(d.tile+40);p.label('callbackReturn');p._b(0x83,0xc4,4);p.incMem('returns');
  p.label('actionReturn');p.ret();
  p.label('newGame');p.incMem('callbacks');byte(d.branchFlag);p.storeEax('flagAtEntry');copy('index','indexAtEntry');
  byte(d.branchFlag);p._b(0xa8,0x40);p.jnz('indirect');set('screen',2);p.ret();
  p.label('indirect');set('index',2);set('screen',20);p.ret();
  const bytes=p.build('entry'),codeAt=(p.dataCursor+15)&~15;
  return {bytes,data:d,options:o,labels:Object.fromEntries([...p.labels].map(([n,a])=>[n,0x401000+codeAt+a]))};
}

// Observer has one fresh installation and eight one-shot sites. It touches
// count diagnostics only, never guest bytes/registers/calls or the clock.
function observe({enabled=false,host,getExports,spec}) {
  const names=['poll','normalize','mouse','activate','tileDispatch','newGame','callbackReturn','nextDraw'];
  let e,previous,wrapper,closed=false;const rows=[];
  function close(){if(!closed){closed=true;if(enabled){e.set_count_probe_mask(0);for(let i=0;i<8;i++)e.set_count(i,0);e.clear_counts();if(host.log_eip===wrapper)host.log_eip=previous;}}
    return {closed,restored:!enabled||host.log_eip===previous,rows:rows.slice()};}
  if(enabled){e=getExports();previous=host.log_eip;wrapper=function(tag,...args){
    const n=-256-(tag|0);if(n>=0&&n<8){assert.equal(e.get_eip()>>>0,spec.labels[names[n]]);assert(rows.length<8);e.set_count(n,0);
      const esp=e.get_esp()>>>0;
      if(names[n]==='newGame'){assert.equal(e.guest_read32(esp)>>>0,spec.labels.callbackReturn);assert.equal(e.guest_read32(esp+4)>>>0,spec.data.tile);}
      rows.push({kind:names[n],tid:e.get_current_thread_id()>>>0,pc:e.get_eip()>>>0,source:e.guest_read32(esp)>>>0,arg:e.guest_read32(esp+4)>>>0,
        flag:e.guest_read8(spec.data.branchFlag)>>>0,action:e.guest_read32(spec.data.action)>>>0,mask:e.guest_read32(spec.data.mask)>>>0,screen:e.guest_read32(spec.data.screen)>>>0,index:e.guest_read32(spec.data.index)>>>0});
    }return Reflect.apply(previous,this,[tag,...args]);};
    host.log_eip=wrapper;names.forEach((n,i)=>e.set_count(i,spec.labels[n]));e.set_count_probe_mask(255);
  }
  return {close};
}

async function runContract(wasm) {
  const {createHostImports}=require('../lib/host-imports');
  const module=new WebAssembly.Module(fs.readFileSync(wasm)),clock=createServiceClock();
  const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  let exports;const ctx={getMemory:()=>memory.buffer,wasmMemory:memory,guestNowMs:()=>clock.getTicks()};
  const imp=createHostImports(ctx);imp.host.memory=memory;clock.wrapImports(imp.host);
  const owner=new WebAssembly.Instance(module,imp);exports=owner.exports;ctx.exports=exports;ctx.instance=owner;
  const cases=[
    ['direct',{},[1,2,0]],['flag40',{flag:0x40},[1,20,2]],
    ['direct-nonzero-index',{initialIndex:0x123400},[1,2,0x123400]],
    ['oldindex1',{initialIndex:1,input:false},[0,0,1]],
    ['wrongtype',{rawType:3},[0,0,0]],['wrong-normalized-type',{normalizedType:2},[0,0,0]],
    ['coalesced-down-up',{coalesce:true},[0,0,0]],['stale-latch',{latch:false},[0,0,0]],
    ['not-ready',{ready:0},[0,0,0]],['wrong-mode-byte',{mode:2},[0,0,0]],
    ['wrong-phase-byte',{phase:5},[0,0,0]],['flags-byte',{flags:0x80},[0,0,0]],['disabled-tile',{disabled:true},[0,0,0]],
    ['wrong-tile-type',{tileType:4},[0,0,0]],['capture',{capture:1},[0,0,0]],
    ['strict-left',{x:248},[0,0,0]],['strict-top',{y:129},[0,0,0]],
    ['inclusive-right',{x:392},[1,2,0]],['inclusive-bottom',{y:153},[1,2,0]],
    ['outside-right',{x:393},[0,0,0]],['outside-bottom',{y:154},[0,0,0]],
    ['different-metrics',{advances:[11,10,9,8,7,6,5,4]},[1,2,0]],
  ];
  const results=[];
  for(const [name,options,expected]of cases){
    const spec=fixture(options),e=exports;new Uint8Array(memory.buffer).set(spec.bytes,e.get_staging());checkLoadPeEntry(e.load_pe(spec.bytes.length));e.set_api_log(0);
    for(let tid=1;tid<=16;tid++){
      const localCtx={...ctx},localImp=createHostImports(localCtx);localImp.host.memory=memory;clock.wrapImports(localImp.host);
      const hook={log_eip:localImp.host.log_eip};localImp.host.log_eip=function(...a){return Reflect.apply(hook.log_eip,this,a);};
      const instance=new WebAssembly.Instance(module,localImp),t=instance.exports;localCtx.exports=t;localCtx.instance=instance;
      t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);
      const stack=t.guest_alloc(16384)>>>0;t.guest_write32(stack+12288,0);t.set_esp(stack+12288);t.set_eip(spec.labels.entry);t.clear_yield();
      const observer=observe({enabled:true,host:hook,getExports:()=>t,spec});
      const wrapped=clock.wrapInstance(instance);
      for(let n=0;n<100&&t.get_eip();n++){assert.equal(t.get_yield_reason(),0);wrapped.exports.run(1000);}
      assert.equal(t.get_eip(),0,name);const retirement=observer.close();assert(retirement.closed&&retirement.restored);assert(retirement.rows.length>0&&retirement.rows.length<=8);
      const rd=n=>t.guest_read32(spec.data[n])>>>0;
      assert.deepEqual([rd('callbacks'),rd('screen'),rd('index')],expected,name+' TID'+tid);
      assert.equal(rd('tid'),tid);assert.equal(rd('finished'),1);assert.equal(rd('returns'),expected[0]);
      assert.equal(rd('pressed'),0);assert.equal(rd('afterUp'),expected[0]);assert.equal(rd('beforeUp'),expected[0]);
      assert.equal(rd('nextFrame'),expected[0]);
      assert.deepEqual([0,1,2,3].map(i=>t.guest_read8(spec.data.mode+i)),[spec.options.mode,0x77,spec.options.phase,0xa9]);
      assert.deepEqual([0,1,2,3].map(i=>t.guest_read8(spec.data.flags+i)),[spec.options.flags,0x9a,0xb7,0x6d]);
      assert.deepEqual([0,1,2,3].map(i=>t.guest_read8(spec.data.branchFlag+i)),[options.flag||0,0xf3,0xa4,0xe5]);
      if(expected[0]){assert.deepEqual(retirement.rows.map(r=>r.kind),['poll','activate','normalize','mouse','tileDispatch','newGame','callbackReturn','nextDraw']);assert.equal(rd('flagAtEntry'),options.flag||0);assert.equal(rd('indexAtEntry'),options.initialIndex||0);assert.equal(rd('head'),2);assert.equal(rd('tail'),2);assert.equal(rd('mouseCalls'),2);assert.equal(rd('mask')&5,0);assert.equal(rd('action'),1);}
      if(tid===1)results.push({name,expected,retirement,peSHA256:hash(spec.bytes)});
    }
  }
  // Disabled input: OFF/ON/default must have identical entire memory,
  // architecture, API counter and production service clock, including all
  // sixteen actual initialized register banks above (not a selected1 model).
  const equality=[];
  for(const mode of ['off','on','default']){
    const spec=fixture({input:false}),clock=createServiceClock(),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
    const ctx={getMemory:()=>memory.buffer,wasmMemory:memory,guestNowMs:()=>clock.getTicks()},imp=createHostImports(ctx);imp.host.memory=memory;clock.wrapImports(imp.host);
    const hook={log_eip:imp.host.log_eip};imp.host.log_eip=function(...a){return Reflect.apply(hook.log_eip,this,a);};
    const instance=new WebAssembly.Instance(module,imp),e=instance.exports;ctx.exports=e;ctx.instance=instance;
    new Uint8Array(memory.buffer).set(spec.bytes,e.get_staging());checkLoadPeEntry(e.load_pe(spec.bytes.length));e.set_api_log(0);
    const threads=[],retirements=[];
    for(let tid=1;tid<=16;tid++){
      let t=e,active=instance,forward=hook;
      if(tid>1){
        const c={...ctx},i=createHostImports(c);i.host.memory=memory;clock.wrapImports(i.host);forward={log_eip:i.host.log_eip};i.host.log_eip=function(...a){return Reflect.apply(forward.log_eip,this,a);};
        active=new WebAssembly.Instance(module,i);t=active.exports;c.exports=t;c.instance=active;
        t.init_thread(tid-1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());t.set_api_log(0);
        const stack=t.guest_alloc(16384)>>>0;t.guest_write32(stack+12288,0);t.set_esp(stack+12288);t.set_eip(spec.labels.entry);t.clear_yield();
      }
      const ob=observe({enabled:mode==='on',host:forward,getExports:()=>t,spec}),wrapped=clock.wrapInstance(active);
      for(let n=0;n<100&&t.get_eip();n++)wrapped.exports.run(1000);
      assert.equal(t.get_eip(),0);const retirement=ob.close();assert(retirement.restored);assert.equal(retirement.rows.length,mode==='on'?2:0);retirements.push(retirement);
      threads.push({tid,registers:Object.fromEntries(['eip','esp','ebp','eax','ebx','ecx','edx','esi','edi','eflags'].map(k=>[k,t['get_'+k]()>>>0])),api:t.get_api_calls()});
    }
    const architecture={threads,memory:hash(new Uint8Array(memory.buffer)),clock:clock.getTicks()};
    equality.push({mode,architecture,retirements});
  }
  assert.deepEqual(equality[0].architecture,equality[1].architecture);assert.deepEqual(equality[0].architecture,equality[2].architecture);
  return {pass:true,moduleSHA256:hash(fs.readFileSync(wasm)),cases:results,realTIDs:16,equality,originalAdmitted:false,limitation:'finite authored frontend only; no physical DirectInput/CLI/original qualification'};
}
module.exports={fixture,observe,runContract};
if(require.main===module)runContract(process.argv.find(a=>a.startsWith('--wasm='))?.slice(7)||'build/wine-assembly.wasm').then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(e.stack);process.exitCode=1;});
