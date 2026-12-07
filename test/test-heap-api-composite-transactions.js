#!/usr/bin/env node
'use strict';
// Actual Heap handlers in BOTH native instances, full512MiB and ALL globals.
// Independent expected byte deltas include the complete Toolhelp graph.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
async function cases(c){
 const {e,peer,setup:rawSetup,api:rawApi,check,view,dv,u32,word,wa,base,p,rec,table,control,bin}=c;
 const r=require('../lib/region-map.generated'),directory=r.BASE.TOOLHELP_HEAPS,heap=0xBEEF00;
 const bucketPtr=base+4,record=base+4108,target=base+4132;
 const bucket=ptr=>wa(bucketPtr)+((ptr>>>3)&1023)*4;
 const api=(label,name,args,value,patch=[],globals={},instance=1)=>rawApi(label,'Heap'+name,args,value|0,patch,globals,instance);
 const source=fs.readFileSync(path.join(__dirname,'../src/10-helpers.wat'),'utf8');
 const hh=source.split('  ;; Resident public Heap APIs.')[1].split('  ;; Active resource-lookup')[0];
 assert.doesNotMatch(hh,/\$g2w|\$host_|\$toolhelp_(?:alloc|lock)|\((?:call_indirect|return_call|memory\.grow|[if]\d+\.atomic\.wait)\b/);
 for(const [name,kind]of [['Alloc',0],['Free',1],['ReAlloc',3],['Size',2]]){
  const file=name==='Size'?'09a-handlers4-late.wat':'09a0-handlers-base.wat';
  const body=fs.readFileSync(path.join(__dirname,'../src/'+file),'utf8').split('  (func $handle_Heap'+name+' ')[1].split('\n  (func ')[0];
  assert.equal((body.match(/call \$hh_transition/g)||[]).length,1,name+' actual routing');
  assert(body.includes('(call $hh_transition (i32.const '+kind+')'));
  assert(body.indexOf('$hh_transition')<body.indexOf('$heap_api_handle_valid'));
 }
 const committed=hh.split('    ;; Move commitment:')[1].split('    ;; Allocate metadata')[0];
 assert.doesNotMatch(committed,/\(return \(local.get \$failure\)\)|\$hp_direct_apply|\$hh_live|\$heap_validation_plan/);
 async function setup(blocks=[],live=0,free=0,reserve){await rawSetup(blocks,live,free,reserve);view.fill(0,directory,directory+32);}
 function th(ptr=target,size=28,node=record){
   u32(directory+12,bucketPtr);u32(bucket(ptr),node);
   [0,heap,ptr,size].forEach((v,i)=>u32(wa(node)+i*4,v));
 }
 async function owned(size=28,extent=32){await setup([4104,24,extent],4128+extent);th(target,size);}
 async function refuse(label,ptr=target,h=heap,alloc=true){
   if(alloc)await api(label+' alloc','Alloc',[h,8,28],0);
   await api(label+' free','Free',[h,0,ptr],0);
   await api(label+' size','Size',[h,0,ptr],-1);
   await api(label+' grow','ReAlloc',[h,8,ptr,60],0);
 }
 await check('never-bound Heap behavior retained with real ownership metadata',async()=>{
   // Legacy OOM avoids creating the directory; all expected changes are API only.
   await setup([],0,0,16);await api('legacy wrong handle','Alloc',[0,0,12],0,[],{last_error:6});
   await api('legacy null free','Free',[heap,0,0],0,[],{last_error:6});
   await api('legacy null size','Size',[heap,0,0],-1);
 });
 await setup();assert.equal(e.dw_bind(control),1);assert.equal(await peer('dw_bind',control),1);
 await check('HeapAlloc atomically creates dictionary record and requested zeroed payload on BOTH instances',async()=>{
  for(const instance of [0,1])for(const flags of [0,8])for(const size of [0,1,12,13,28,253,300]){
   await setup();const need=Math.max(16,(size+11)&~7),total=4128+need;
   view.fill(0x59,wa(base),wa(base+total));
   const recordBytes=Buffer.alloc(16);[0,heap,target,size].forEach((v,i)=>recordBytes.writeUInt32LE(v,i*4));
   const buckets=Buffer.alloc(4100);buckets.writeUInt32LE(record,((target>>>3)&1023)*4);
   await api('initial '+size+'/'+flags+'/'+instance,'Alloc',[heap,flags,size],target,
    [word(wa(base),4104),[wa(bucketPtr),buckets],word(wa(base+4104),24),[wa(record),recordBytes],word(wa(base+4128),need),...(flags?[[wa(target),Buffer.alloc(size)]]:[]),word(directory+12,bucketPtr),word(rec+8,base+total),word(rec+12,total)],
    {heap_ptr:base+total,heap_stat_allocs:1},instance);
   await api('requested size','Size',[heap,0,target],size,[],{},instance);
  }
 });
 await check('existing dictionary capacity planned before any public commitment and exact frees release both extents',async()=>{
  await setup([4104],4104);u32(directory+12,bucketPtr);view.fill(0x57,wa(base+4104),wa(base+4160));
  const n=base+4108,t=base+4132,b=Buffer.alloc(16);[0,heap,t,28].forEach((v,i)=>b.writeUInt32LE(v,i*4));
  await api('existing table alloc','Alloc',[heap,8,28],t,
   [word(wa(base+4104),24),[wa(n),b],word(wa(base+4128),32),[wa(t),Buffer.alloc(28)],word(bucket(t),n),word(rec+8,base+4160),word(rec+12,4160)],
   {heap_ptr:base+4160,heap_stat_allocs:1});
  await api('free both','Free',[heap,0,t],1,
   [word(bucket(t),0),word(wa(t),0),word(wa(n),0),word(rec+12,4104)],
   {heap_bin2:bin(base+4128),heap_bin1:bin(base+4104),heap_stat_frees:2});
  await api('double free keeps metadata','Free',[heap,0,t],0);
  await api('free size invalid','Size',[heap,0,t],-1);
  for(const reserve of [16,32,4128,4144]){
   await setup([],0,0,reserve);await api('initial metadata capacity '+reserve,'Alloc',[heap,8,28],0);
  }
  await setup([4104],4104,0,4128);u32(directory+12,bucketPtr);
  await api('record capacity refuses unchanged','Alloc',[heap,8,28],0);
 });
 await check('HeapReAlloc fitting shrink zero NULL and IN_PLACE flags follow Heap semantics',async()=>{
  for(const flags of [0,8,16,24])for(const size of [0,1,12,20,28]){
   await owned(12);view.fill(0x56,wa(target),wa(target)+28);
   const patches=[word(wa(record)+12,size)];
   if((flags&8)&&size>12)patches.push([wa(target)+12,Buffer.alloc(size-12)]);
   await api('fitting '+size+'/'+flags,'ReAlloc',[heap,flags,target,size],target,patches);
   await api('fitting requested size','Size',[heap,0,target],size);
  }
  for(const flags of [16,24]){await owned();await api('in place cannot grow','ReAlloc',[heap,flags,target,60],0);}
  await owned();await api('null realloc invalid','ReAlloc',[heap,8,0,28],0);await api('null free invalid','Free',[heap,0,0],0);
  await api('null size invalid','Size',[heap,0,0],-1);
 });
 await check('Heap move copy and zero uses original requested bytes and publishes one record on BOTH instances',async()=>{
  for(const instance of [0,1])for(const flags of [0,8]){
   await owned(12);view.fill(0x36,wa(target),wa(target)+28);view.fill(0x73,wa(base+4160),wa(base+4224));
   const dest=base+4164,payload=Buffer.alloc(60,flags?0:0x73);payload.fill(0x36,0,12);
   await api('move '+flags+'/'+instance,'ReAlloc',[heap,flags,target,60],dest,
    [word(wa(base+4160),64),[wa(dest),payload],word(wa(target),0),word(bucket(target),0),word(bucket(dest),record),word(wa(record)+8,dest),word(wa(record)+12,60),word(rec+8,base+4224),word(rec+12,4192)],
    {heap_ptr:base+4224,heap_stat_allocs:1,heap_stat_frees:1,heap_bin2:bin(base+4128)},instance);
   await api('old moved pointer invalid','Size',[heap,0,target],-1,[],{},instance);
   await api('new size','Size',[heap,0,dest],60,[],{},instance);
  }
 });
 await check('exact handle and allocation provenance rejects Local Global forged and wrong-heap objects',async()=>{
  for(const raw of [32,33]){await setup([raw],32);await refuse('no Toolhelp record '+raw,p,heap,false);}
  await owned();u32(wa(base+4128),33);await refuse('tagged even with record');
  for(const h of [0,0x1234,base+8196]){await owned();u32(wa(base+8196),0x50414548);await refuse('wrong handle '+h,target,h);}
  await owned();u32(wa(record)+4,0x1234);await refuse('record wrong owner');
  await owned();u32(wa(record)+8,target+8);u32(bucket(target),0);u32(bucket(target+8),record);await refuse('forged interior',target+8);
  await owned();u32(wa(record)+12,0xffffffff);await refuse('overflow requested size');
 });
 await check('complete late metadata aggregate budget tails bins and Toolhelp lock refuse without edits',async()=>{
  const changes=[
   ['late header',async()=>{await owned();u32(wa(base+4104),6);}],
   ['late bucket',async()=>{await owned();u32(wa(bucketPtr)+4092,0xfffffff4);}],
   ['node cycle',async()=>{await owned();u32(wa(record),record);}],
   ['bin half tail',async()=>{await owned();await peer('dw_bin_set',1,BigInt(base+4104));}],
   ['registry ceiling',async()=>{await owned();u32(table,1025);}],
   ['large list',async()=>{await owned();await peer('dw_set_heap_large_free',base);}],
   ['metadata held lock',async()=>{await owned();u32(directory,1);}],
   ['no directory',async()=>{await owned();u32(directory+12,0);}],
   ['record is free',async()=>{await owned();await peer('dw_bin_set',1,bin(base+4104));u32(rec+12,4136);}],
   ['target is free',async()=>{await owned();await peer('dw_bin_set',2,bin(base+4128));u32(rec+12,4128);}],
  ];
  for(const [label,change]of changes){await change();await refuse(label,target,heap,label!=='no directory');}
  await setup(Array(530).fill(16),16,base+16);for(let i=1;i<530;i++)u32(wa(base+i*16)+4,i===529?0:base+(i+1)*16);
  await refuse('aggregate262144 exhausted',p);
 });
 await check('registered private heap identity and separate metadata ownership',async()=>{
  const h=base+4,b=base+20,n=base+4124,t=base+4148;
  await setup([16,4104,24,32],4176);u32(directory+4,h);u32(wa(h),0x50414548);u32(directory+12,b);
  const link=wa(b)+((t>>>3)&1023)*4;u32(link,n);[0,h,t,28].forEach((v,i)=>u32(wa(n)+4*i,v));
  await api('actual registered handle','Size',[h,0,t],28);
  await api('process cannot steal private allocation','Free',[heap,0,t],0);
  await api('process cannot query private allocation','Size',[heap,0,t],-1);
  await api('process cannot move private allocation','ReAlloc',[heap,8,t,60],0);
  await api('private free','Free',[h,0,t],1,[word(link,0),word(wa(t),0),word(wa(n),0),word(rec+12,4120)],
   {heap_bin2:bin(base+4144),heap_bin1:bin(base+4120),heap_stat_frees:2});
 });
 await check('bin and ordinary composite allocation uses one capacity plan and exact split publication',async()=>{
  for(const kind of ['bin','ordinary']){
   const free=kind==='bin'?128:512,size=kind==='bin'?28:300,need=kind==='bin'?56:328,rem=free-need;
   await setup([4104,free,24],4128,kind==='ordinary'?base+4104:0);u32(directory+12,bucketPtr);
   if(kind==='bin')await peer('dw_bin_set',14,bin(base+4104));
   view.fill(0x71,wa(base+4104)+8,wa(base+4104+free));
   const header=base+4104+rem,n=header+4,t=header+28,b=Buffer.alloc(need);
   b.writeUInt32LE(24,0);[0,heap,t,size].forEach((v,i)=>b.writeUInt32LE(v,4+4*i));b.writeUInt32LE(need-24,24);
   const globals={heap_stat_allocs:1,heap_stat_steps:4n};if(kind==='bin'){globals.heap_bin14=0n;globals.heap_bin7=bin(base+4104);}
   await api(kind+' composite','Alloc',[heap,0,size],t,
    [word(wa(base+4104),rem),...(kind==='bin'?[word(wa(base+4104)+4,0)]:[]),[wa(header),b],word(bucket(t),n),word(rec+12,4128+need)],globals);
   await api(kind+' requested size','Size',[heap,0,t],size);
  }
 });
 await check('realloc bin split and noncurrent arena charge publication',async()=>{
  await setup([4104,24,32,128,24],4184);th(target,12);await peer('dw_bin_set',14,bin(base+4160));
  view.fill(0x32,wa(target),wa(target)+28);view.fill(0x75,wa(base+4160)+8,wa(base+4288));
  const dest=base+4228,payload=Buffer.alloc(60);payload.fill(0x32,0,12);
  await api('bin move','ReAlloc',[heap,8,target,60],dest,
   [word(wa(base+4160),64),word(wa(base+4160)+4,0),word(wa(base+4224),64),[wa(dest),payload],word(wa(target),0),word(bucket(target),0),word(bucket(dest),record),word(wa(record)+8,dest),word(wa(record)+12,60),word(rec+12,4216)],
   {heap_bin14:0n,heap_bin6:bin(base+4160),heap_bin2:bin(base+4128),heap_stat_allocs:1,heap_stat_frees:1,heap_stat_steps:6n});
  await owned(12);const other=base+0x10000,rr=rec+16;u32(table,2);[other,other+0x10000,other,0].forEach((v,i)=>u32(rr+4*i,v));
  for(const [f,v]of Object.entries({heap_ptr:other,heap_end:other+0x10000,heap_arena_record:rr}))await peer('dw_set_'+f,v);
  view.fill(0x34,wa(target),wa(target)+28);const b=Buffer.alloc(60);b.fill(0x34,0,12);
  await api('noncurrent old charge','ReAlloc',[heap,8,target,60],other+4,
   [word(wa(other),64),[wa(other+4),b],word(wa(target),0),word(bucket(target),0),word(bucket(other+4),record),word(wa(record)+8,other+4),word(wa(record)+12,60),word(rec+12,4128),word(rr+8,other+64),word(rr+12,64)],
   {heap_ptr:other+64,heap_bin2:bin(base+4128),heap_stat_allocs:1,heap_stat_frees:1});
  await api('free record in another arena','Free',[heap,0,other+4],1,
   [word(bucket(other+4),0),word(wa(other+4),0),word(wa(record),0),word(rec+12,4104),word(rr+12,0)],
   {heap_bin6:bin(other),heap_bin1:bin(base+4104),heap_stat_frees:3});
 });
 await check('unsupported flags large sparse refill lifecycle and metadata aliases refuse unchanged',async()=>{
  for(const flags of [1,2,4,0x10,0x40,-1]){await owned();await api('unsupported alloc '+flags,'Alloc',[heap,flags,28],0);}
  for(const flags of [1,2,4,0x40,-1]){await owned();await api('unsupported realloc '+flags,'ReAlloc',[heap,flags,target,60],0);}
  for(const flags of [1,8,16,-1]){await owned();await api('unsupported free '+flags,'Free',[heap,flags,target],0);await api('unsupported size '+flags,'Size',[heap,flags,target],-1);}
  for(const size of [e.hg_large(),0x7ffffff1,0xffffffff]){await owned();await api('large alloc','Alloc',[heap,8,size],0);await api('large grow','ReAlloc',[heap,8,target,size],0);}
  await owned();await api('resident create unsupported','Create',[0,0,0],0);await api('resident destroy unsupported','Destroy',[heap],0);
  await owned();u32(rec+4,base+4160);await peer('dw_set_heap_end',base+4160);await api('refill move unchanged','ReAlloc',[heap,8,target,60],0);
  await owned();u32(wa(record)+8,record);u32(wa(record)+12,16);u32(bucket(target),0);u32(bucket(record),record);await refuse('metadata is not public object',record);
  await owned();const sparse=0x60000000;[sparse,sparse+0x10000,sparse+4160,4160].forEach((v,i)=>u32(rec+4*i,v));await refuse('sparse arena');
 });
 await check('private HeapAlloc capacity publication and collision predecessor removal are exact',async()=>{
  const h=base+4,b=base+20,n=base+4124,t=base+4148;
  await setup([16],16);u32(directory+4,h);u32(wa(h),0x50414548);view.fill(0x61,wa(base+16),wa(base+4176));
  const buckets=Buffer.alloc(4100);buckets.writeUInt32LE(n,((t>>>3)&1023)*4);
  const rb=Buffer.alloc(16);[0,h,t,28].forEach((v,i)=>rb.writeUInt32LE(v,4*i));
  await api('bound registered private allocation','Alloc',[h,8,28],t,
   [word(wa(base+16),4104),[wa(b),buckets],word(wa(base+4120),24),[wa(n),rb],word(wa(base+4144),32),[wa(t),Buffer.alloc(28)],word(directory+12,b),word(rec+8,base+4176),word(rec+12,4176)],
   {heap_ptr:base+4176,heap_stat_allocs:1});
  await api('private requested size','Size',[h,0,t],28);
  await setup([4104,24,32,24,8136,32],12352);th();
  const n2=base+4164,t2=base+12324;assert.equal((t2>>>3)&1023,(target>>>3)&1023);
  u32(wa(record),n2);[0,heap,t2,28].forEach((v,i)=>u32(wa(n2)+4*i,v));
  await api('collision predecessor free','Free',[heap,0,t2],1,
   [word(wa(record),0),word(wa(t2),0),word(wa(n2),0),word(rec+12,12296)],
   {heap_bin2:bin(base+12320),heap_bin1:bin(base+4160),heap_stat_frees:2});
  await api('surviving collision owner','Size',[heap,0,target],28);
 });
 await check('allocator successor corruption and control aliases refuse before allocator or Toolhelp commitment',async()=>{
  await setup([4104,24,32,24],4184);th();u32(wa(base+4160),6);await refuse('late successor after exact owned target');
  await setup([4104,24,32],4160,0,0x30000);th();
  assert.equal(e.dw_detach(),1);assert.equal(await peer('dw_detach'),1);
  const c2=wa(base)+0x20000;assert.equal(e.dw_bind(c2),1);assert.equal(await peer('dw_bind',c2),1);
  await refuse('arena/control overlap');assert.equal(e.dw_detach(),1);assert.equal(await peer('dw_detach'),1);
  assert.equal(e.dw_bind(control),1);assert.equal(await peer('dw_bind',control),1);
  await setup();assert.equal(e.dw_detach(),1);assert.equal(await peer('dw_detach'),1);
  assert.equal(e.dw_bind(directory),1);assert.equal(await peer('dw_bind',directory),1);
  await refuse('fixed Toolhelp/control overlap');assert.equal(e.dw_detach(),1);assert.equal(await peer('dw_detach'),1);
  assert.equal(e.dw_bind(control),1);assert.equal(await peer('dw_bind',control),1);
 });
 await check('balanced readers writers contention nesting and detached poison retired never fall back',async()=>{
  await owned();assert.equal(e.dw_reader_enter(),1);await refuse('peer reader');assert.equal(e.dw_reader_leave(),1);
  for(const name of ['dw_reader_enter','dw_writer_enter']){
   await owned();assert.equal(await peer(name),1);assert.equal(await peer(name),1);
   await api('nested alloc','Alloc',[heap,8,28],0);await api('nested free','Free',[heap,0,target],0);
   await api('nested realloc','ReAlloc',[heap,8,target,60],0);
   await api('nested size','Size',[heap,0,target],name.includes('reader')?28:-1);
   assert.equal(await peer('dw_depth'),2);const leave=name.replace('enter','leave');assert.equal(await peer(leave),1);assert.equal(await peer(leave),1);
  }
  await owned();assert.equal(e.dw_writer_enter(),1);await api('peer writer checked size','Size',[heap,0,target],-1);assert.equal(e.dw_writer_leave(),1);
  assert.equal(dv.getBigInt64(control,true),0n);
  await owned();assert.equal(await peer('dw_detach'),1);const saved=await peer('globals');await refuse('detached');
  assert.equal(await peer('dw_bind',control),1);assert.equal(await peer('dw_detach'),1);await peer('restoreGlobals',saved);await refuse('restored detached');
  assert.equal(await peer('dw_bind',control),1);await assert.rejects(peer('dw_trap'),/unreachable/);e.dw_abandon();await refuse('poison');
  await peer('dw_abandon');await peer('freshRetired');assert.equal(await peer('dw_bind',control),0);await refuse('retired');
 });
}
require('./test-heap-global-writer-transactions').main(false,cases,'Heap').catch(error=>{console.error(error.stack);process.exitCode=1;});
