'use strict';
// Reuse extraction/signature scaffolding, never a JS copy of queue/fetch logic.
// The complete production fetch, shared queue producer/reader/predicates,
// wnd_is_child and MSG tail run in an isolated tiny WATX closure.
// Host seams: synchronous locks/window metadata, identity guest translation,
// memory copy, deterministic heap and clock. Other input/paint sources disabled.
// Late arrival is a synchronous paint-drain hook; re-entry is explicit, not a
// concurrent producer or live scheduler/Windows reference run.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {closure}=require('./test-user-timer-getmessage-filter.js');
const {compile}=require('../tools/watx');
const A=0x10001,B=0x20001,C=0x30001,F=0x40001,MSG=1024,REGS=512,Q=16384,S=1040;
function fixture(module){
 let e,depth=0,late=null,idleLate=null,heap=100000;const calls={},idleScopes=[];
 const read=p=>new DataView(e.memory.buffer).getUint32(p,true);
 const write=(p,v)=>new DataView(e.memory.buffer).setUint32(p,v,true);
 // No hardware, paint or timer registrations; queue observation is production.
  const disabled=new Set(['paint_flag_any','nc_flags_scan','vsock_pump','tme_poll','host_check_input',
 'host_check_input_token','input_route_to_owner','keyboard_hook_from_queue',
 'present_pump','mciavi_tick_all','paint_select_next_dirty','host_input_pump_idle','mm_timer_thread_owned','mm_timer_due_slot']);
 const impl={paint_scratch_take:()=>90500,
 host_process_ctl:op=>{assert.equal(op,11);assert.equal(depth,0);return 0;},
 getmessage_hook_take:()=>{assert.equal(depth,0);return 0;},host_input_pump_idle:(...scope)=>{assert.equal(depth,0);idleScopes.push(scope);
 if(idleLate){const fn=idleLate;idleLate=null;fn();}},gs32:write,gl32:read,g2w:p=>p,
 memcpy:(d,s,n)=>new Uint8Array(e.memory.buffer).copyWithin(d,s,s+n),
 heap_alloc:n=>{const p=heap;heap+=(n+7)&~7;assert.ok(heap<131072);return p;},heap_free:()=>{},
 lock_wnd_acquire:()=>{assert.equal(depth,0);depth=1;},lock_wnd_release:()=>{assert.equal(depth,1);depth=0;},
 host_get_ticks:()=>{assert.equal(depth,0);return 1150;},
 paint_drain_native_control_paints:()=>{if(late){const f=late;late=null;f();}return 0;},
 wnd_get_thread:h=>h===F?2:h?1:0,wnd_table_find:h=>[A,B,C,F].includes(h)?0:-1,
 wnd_get_style:h=>h===C?0x40000000:0,wnd_get_parent:h=>h===C?B:0};
 const seam=Object.fromEntries(WebAssembly.Module.imports(module).map(({name})=>[name,(...args)=>{
 calls[name]=(calls[name]||0)+1;if(impl[name])return impl[name](...args);
 assert.ok(disabled.has(name),'unexpected seam '+name);return 0;
 }]));e=new WebAssembly.Instance(module,{seam}).exports;
 const message=()=>Array.from({length:7},(_,i)=>read(MSG+i*4));
 return {e,calls,idleScopes,read,write,message,late:f=>late=f,afterIdle:f=>idleLate=f,
 count:(tid=1)=>read(Q+(tid-1)*S),
 snapshot:()=>Buffer.from(new Uint8Array(e.memory.buffer,Q,8*S)),
 post:(h,m,id)=>assert.equal(e.enqueue(h,m,id,0x8000+id),1),
 get:(h=0,min=0,max=0,publicCall=false)=>{write(REGS,0xdead);write(REGS+16,2048);write(2048,0x9999);
 new Uint8Array(e.memory.buffer,MSG,28).fill(0xa5);e.yield_flag.value=0;e.yield_reason.value=0;e.steps.value=123;
 (publicCall?e.publicGet:e.get)(MSG,h,min,max,0,0);assert.equal(depth,0);assert.equal(read(REGS+16),e.yield_flag.value?2048:2068);return read(REGS);}
 };
}
function run(artifacts,overrides){
 const extracted=closure(overrides);const wat=extracted.wat+'\n(export "quit" (global $quit_flag))';
 const bytes=compile(wat,new Map(),{mode:'production'}).wasmBinary,module=new WebAssembly.Module(bytes),cases=[];
 const check=(name,fn)=>{try{fn();cases.push({name,pass:true});}catch(e){cases.push({name,pass:false,error:e.stack});}};
 const blocked=f=>{assert.equal(f.e.yield_flag.value,1);assert.equal(f.e.yield_reason.value,7);
 assert.equal(f.e.steps.value,0);assert.equal(f.e.message_wait_msg_ptr.value,MSG);assert.equal(f.read(REGS),0xdead);
 assert.deepEqual(f.message(),Array(7).fill(0xa5a5a5a5));};
 const delivered=(f,h,m,id)=>{assert.equal(f.e.yield_flag.value,0);assert.equal(f.read(REGS),m===0x12?0:1);
 assert.deepEqual(f.message(),[h,m,id,0x8000+id,1150,23,45]);};
 for(const phase of ['early','late']){
  const seed=(f,fn)=>phase==='early'?fn():f.late(fn);
  for(const [label,h,min,max,expected] of [
   ['HWND',B,0x400,0x400,[B,0x400,2]],['child',B,0x401,0x401,[C,0x401,3]],
   ['NULL',0,0x401,0x401,[C,0x401,3]],['thread-only',-1,0,0,[0,0x402,4]],
   ['inclusive lower',0,0x400,0x401,[B,0x400,2]],['inclusive upper',0,0x3ff,0x400,[B,0x400,2]],
   ['zero min',0,0,0x400,[B,0x400,2]],['default',0,0,0,[A,0x500,1]]]){
   check(`${phase} ${label}: first included removal and excluded FIFO`,()=>{
    const f=fixture(module);const rows=[[A,0x500,1],[B,0x400,2],[C,0x401,3],[0,0x402,4],[A,0x500,5]];
    seed(f,()=>rows.forEach(r=>f.post(...r)));f.get(h,min,max);delivered(f,...expected);assert.equal(f.count(),4);
    for(const row of rows.filter(r=>r[2]!==expected[2])){f.get();delivered(f,...row);}
    assert.equal(f.count(),0);f.get();blocked(f);
   });
  }
  for(const [label,h,min,max] of [['HWND',B,0x400,0x400],['range',0,0x501,0x600],
    ['thread-only',-1,0,0],['child excludes parent',C,0,0]]){
   check(`${phase} no-match ${label}: unchanged queue/MSG, block/re-entry then match`,()=>{
    const f=fixture(module);let before;
    seed(f,()=>{f.post(label==='child excludes parent'?B:A,0x500,1);before=f.snapshot();});
    f.get(h,min,max);blocked(f);assert.deepEqual(f.snapshot(),before);
    f.get(h,min,max);blocked(f);assert.deepEqual(f.snapshot(),before);
    assert.deepEqual(f.idleScopes,[[1,h,min,max],[1,h,min,max]],'exact empty query scopes');
    const target=h===-1?0:h||B,number=min||0x400;f.post(target,number,2);
    f.get(h,min,max);delivered(f,target,number,2);assert.equal(f.count(),1);
    f.get();delivered(f,label==='child excludes parent'?B:A,0x500,1);assert.equal(f.count(),0);
   });
  }
  check(`${phase} wrong-thread queue untouched, owner later consumes`,()=>{
   const f=fixture(module);f.e.thread.value=2;f.post(F,0x400,9);const before=f.snapshot();f.e.thread.value=1;
   seed(f,()=>f.post(B,0x400,2));f.get(B,0x400,0x400);delivered(f,B,0x400,2);
   assert.deepEqual(f.snapshot().subarray(S,2*S),before.subarray(S,2*S));assert.equal(f.count(2),1);
   f.e.thread.value=2;f.get();delivered(f,F,0x400,9);assert.equal(f.count(2),0);
  });
  check(`${phase} posted WM_QUIT bypasses range and returns zero`,()=>{
   const f=fixture(module);seed(f,()=>{f.post(A,0x500,1);f.post(0,0x12,9);});
   f.get(0,0x400,0x400);delivered(f,0,0x12,9);assert.equal(f.count(),1);f.get();delivered(f,A,0x500,1);
  });
 }
 check('quit flag bypasses HWND/range and is consumed',()=>{const f=fixture(module);f.e.quit.value=2;
 assert.equal(f.get(B,0x400,0x400),0);assert.equal(f.message()[1],0x12);assert.equal(f.e.quit.value,0);f.get(B,0x400,0x400);blocked(f);});
 check('wrapped ring middle removal preserves order',()=>{const f=fixture(module);f.write(Q+4,62);f.write(Q+8,62);
 for(let i=0;i<8;i++)f.post(i===4?B:A,0x400,i);f.get(B,0x400,0x400);delivered(f,B,0x400,4);
 for(let i=0;i<8;i++)if(i!==4){f.get();delivered(f,A,0x400,i);}assert.equal(f.count(),0);});
 check('overflow filtered removal and ring refill preserve excluded order',()=>{const f=fixture(module);
 for(let i=0;i<67;i++)f.post(i===65?B:A,0x400,i);f.get(B,0x400,0x400);delivered(f,B,0x400,65);
 for(let i=0;i<67;i++)if(i!==65){f.get();delivered(f,A,0x400,i);}assert.equal(f.count(),0);});
 for(const prefix of [0,64])check(`actual posted metadata and removal/refill prefix=${prefix}`,()=>{
  const f=fixture(module);for(let i=0;i<prefix;i++)f.post(A,0x500,i);
  assert.equal(f.e.enqueueMetadata(B,0x400,71,0x8047,2,0,0xfedcba98),1);
  assert.equal(f.e.enqueueMetadata(C,0x401,72,0x8048,0,0,0x87654321),1);
  assert.equal(f.e.status(0x108),0x1080108,'actual posts publish both status epochs');
  assert.equal(f.e.status(0x108),0x1080000,'status observation retains posts');
  f.get(B,0x400,0x400,true);delivered(f,B,0x400,71);
  assert.equal(f.e.user_queue_raw_flags.value,2,'menu provenance survives queue selection');
  assert.equal(f.e.user_queue_input_flags.value,0,'menu post is not hardware');
  assert.equal(f.e.msg_extra_info.value>>>0,0xfedcba98);
  f.get(B,0x402,0x402,true);blocked(f);
  assert.equal(f.e.msg_extra_info.value>>>0,0xfedcba98,'pending public Get preserves last extra information');
  f.get(C,0x401,0x401,true);delivered(f,C,0x401,72);
  assert.equal(f.e.user_queue_raw_flags.value,0);
  assert.equal(f.e.msg_extra_info.value>>>0,0x87654321);
  for(let i=0;i<prefix;i++){f.get(0,0,0,true);delivered(f,A,0x500,i);assert.equal(f.e.msg_extra_info.value,0);}
  assert.equal(f.count(),0);
 });
 for(const filtered of [false,true])check(`late observation precedes selection filtered=${filtered}`,()=>{
  const f=fixture(module);f.late(()=>f.post(A,0x500,7));
  f.get(B,filtered?0x400:0,filtered?0x400:0,true);blocked(f);
  const p=f.e.newness(1),u64=p=>new DataView(f.e.memory.buffer).getBigUint64(p,true);
  assert.equal(u64(p),1n);assert.equal(u64(p+8),1n,'late selector observes newness before scan');
  const row=f.e.statusRow(1);
  assert.equal(u64(row+3*16+8),1n,'late selector observes POSTMESSAGE');
  assert.equal(u64(row+8*16+8),filtered?0n:1n,'filtered scan retains ALLPOSTMESSAGE newness');
  assert.equal(f.e.status(0x108),0x1080000+(filtered?0x100:0));
  assert.equal(f.count(),1);f.get(0,0,0,true);delivered(f,A,0x500,7);
 });
 check('post after final selector stays new at idle boundary',()=>{
  const f=fixture(module);f.afterIdle(()=>f.post(A,0x500,7));
  f.get(B,0x400,0x400,true);blocked(f);assert.equal(f.count(),1);
  const p=f.e.newness(1),u64=p=>new DataView(f.e.memory.buffer).getBigUint64(p,true);
  assert.equal(u64(p),1n);assert.equal(u64(p+8),0n,'idle callback post follows final observation');
  assert.equal(f.e.status(0x108),0x1080108,'idle callback cannot be acknowledged by earlier selector');
  f.get(0,0,0,true);delivered(f,A,0x500,7);
 });
 if(artifacts){fs.mkdirSync(artifacts,{recursive:true});fs.writeFileSync(path.join(artifacts,'closure.wat'),wat);
 fs.writeFileSync(path.join(artifacts,'closure.wasm'),bytes);fs.writeFileSync(path.join(artifacts,'cases.json'),JSON.stringify(cases,null,2)+'\n');}
 console.log(JSON.stringify(cases,null,2));assert.equal(cases.filter(c=>!c.pass).length,0,'posted GetMessage filters');
}
if(require.main===module)run(process.argv[2]);module.exports={run};
