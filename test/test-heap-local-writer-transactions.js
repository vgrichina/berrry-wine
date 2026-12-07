#!/usr/bin/env node
'use strict';

// Actual Local handlers, full shared512MiB and ALL globals in BOTH native
// instances. Reuse the same digest/delta oracle as Global without aliasing
// Local's flags, tags, NULL, zero-size or failure semantics to Global's.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
async function cases(c) {
  const { e, peer, setup, api: sharedApi, unchanged, check, view, dv, u32, word,
    wa, base, p, rec, table, control, bin } = c;
  const api=(label,name,args,expected,...rest)=>sharedApi(label,'Local'+name,args,expected|0,...rest);
  const source=fs.readFileSync(path.join(__dirname,'../src/10-helpers.wat'),'utf8');
  const tx=source.split('  (func $hl_transition ')[1].split('  (func $hl_apply ')[0];
  assert.deepEqual([...tx.matchAll(/\(call\s+(\$[^\s()]+)/g)].map(m=>m[1]),
    ['$hx_reader_enter','$hl_apply','$hx_reader_leave','$hx_publication_enter','$hl_apply','$hx_publication_leave']);
  const apply=source.split('  (func $hl_apply ')[1].split('  ;; Resident public Heap APIs.')[0].split('  ;; Active resource-lookup')[0];
  assert.deepEqual([...new Set([...apply.matchAll(/\(call\s+(\$[^\s()]+)/g)].map(m=>m[1]))].sort(),
    ['$heap_validation_plan','$hp_direct_apply','$hp_direct_span','$hp_bin_push'].sort());
  assert.doesNotMatch(apply,/\$g2w|\$host_|\$hx_|\$heap_global_|\((?:call_indirect|return_call|memory\.grow|[if]\d+\.atomic\.wait)\b/);
  const committed=apply.split('    ;; Reallocation committed.')[1];assert(committed);
  assert.doesNotMatch(committed,/\(return\b|\$heap_validation_plan|\$hp_direct_apply|\$hp_direct_span/);
  // The actual handler legacy bodies are separately retained byte for byte.
  await check('never-bound Local family preserves untagged allocation NULL realloc and legacy flags',async()=>{
    await setup([],0);view.fill(0x5a,wa(base),wa(base+32));
    await api('legacy nonzero fixed alloc','Alloc',[0,28],p,
      [word(wa(base),32),word(rec+8,base+32),word(rec+12,32)],
      {heap_ptr:base+32,heap_stat_allocs:1,heap_stat_misses:1});
    await api('legacy LocalSize','Size',[p],28);await api('legacy LocalHandle','Handle',[p],p,[],{heap_arena_hint:rec});
    await api('legacy raw LocalLock','Lock',[p],p);await api('legacy LocalUnlock','Unlock',[p],0);
    await api('legacy NULL realloc allocation','ReAlloc',[0,28,64],base+36,
      [word(wa(base+32),32),word(rec+8,base+64),word(rec+12,64)],
      {heap_ptr:base+64,heap_stat_allocs:2,heap_stat_misses:2});
    await api('legacy free','Free',[p],0,[word(wa(base)+4,0),word(rec+12,32)],
      {heap_bin2:bin(base),heap_stat_frees:1});
  });
  await setup([],0);assert.equal(e.dw_bind(control),1);assert.equal(await peer('dw_bind',control),1);
  await check('actual Local handlers execute in BOTH native instances with exact full deltas',async()=>{
    await setup([],0);view.fill(0x6a,wa(base),wa(base+32));
    await api('main instance LocalAlloc','Alloc',[64,28],p,
      [word(wa(base),32),[wa(p),Buffer.alloc(28)],word(rec+8,base+32),word(rec+12,32)],
      {heap_ptr:base+32,heap_stat_allocs:1},0);
    await api('main instance LocalSize','Size',[p],28,[],{},0);
    await api('main instance LocalHandle','Handle',[p],p,[],{},0);
    await api('main instance LocalFree','Free',[p],0,
      [word(wa(base)+4,0),word(rec+12,0)],{heap_bin2:bin(base),heap_stat_frees:1},0);
    await setup([32],32);view.fill(0x38,wa(p),wa(base+32));view.fill(0x69,wa(base+32),wa(base+96));
    const payload=Buffer.alloc(60);payload.fill(0x38,0,28);
    await api('main instance LocalReAlloc','ReAlloc',[p,60,66],base+36,
      [word(wa(base)+4,0),word(wa(base+32),64),[wa(base+36),payload],word(rec+8,base+96),word(rec+12,64)],
      {heap_ptr:base+96,heap_bin2:bin(base),heap_stat_allocs:1,heap_stat_frees:1},0);
    await setup([32,24],56);u32(wa(base+32),6);
    await api('main instance late corrupt metadata','Size',[p],0,[],{last_error:6},0);
  });
  async function refuse(label,ptr=p) {
    await api(label+' alloc','Alloc',[64,28],0);
    await api(label+' free','Free',[ptr],ptr,[],{last_error:6});
    await api(label+' size','Size',[ptr],0,[],{last_error:6});
    await api(label+' handle','Handle',[ptr],0,[],{last_error:6});
    for(const size of [0,28,60])await api(label+' realloc '+size,'ReAlloc',[ptr,size,66],0,[],{last_error:6});
  }
  await check('bound LocalAlloc requested zeroing stays in writer and never tags',async()=>{
    for(const flags of [0,64])for(const size of [0,1,12,13,28,253,300]){
      await setup([],0);const need=Math.max(16,(size+11)&~7);view.fill(0x5a,wa(base),wa(base+need));
      await api('fixed alloc '+size+'/'+flags,'Alloc',[flags,size],p,
        [word(wa(base),need),...(flags?[[wa(p),Buffer.alloc(size)]]:[]),word(rec+8,base+need),word(rec+12,need)],
        {heap_ptr:base+need,heap_stat_allocs:1});
      await api('checked size '+size+'/'+flags,'Size',[p],need-4);
      await api('checked handle '+size+'/'+flags,'Handle',[p],p);
      await unchanged('Local never Global tagged '+size+'/'+flags,'hg_query',[p,0]);
    }
    await setup([128,24],24);await peer('dw_bin_set',14,bin(base));view.fill(0x63,wa(base)+8,wa(base+128));
    await api('Local bin split','Alloc',[64,28],base+100,
      [word(wa(base),96),word(wa(base)+4,0),word(wa(base+96),32),[wa(base+100),Buffer.alloc(28)],word(rec+12,56)],
      {heap_bin14:0n,heap_bin10:bin(base),heap_stat_allocs:1,heap_stat_steps:3n});
    await setup([512,24,24],24,base);await peer('dw_bin_set',1,bin(base+512));view.fill(0x64,wa(base)+8,wa(base+512));
    await api('Local ordinary split and flush','Alloc',[0,300],base+212,
      [word(wa(base),208),word(wa(base+208),304),[wa(base+212),Buffer.alloc(300)],word(wa(base+512)+4,base),word(rec+12,328)],
      {free_list:base+512,heap_bin1:0n,heap_stat_allocs:1,heap_stat_steps:7n});
  });
  await check('Local fixed fitting zero realloc preserves whole extent and payload',async()=>{
    for(const flags of [0,2,64,66])for(const size of [0,1,20,28]){
      await setup([32,24],56);view.fill(0x37,wa(p),wa(base+32));
      await api('fitting '+size+'/'+flags,'ReAlloc',[p,size,flags],p);
    }
    for(const flags of [0,64]){
      await setup([32],32);await api('fixed cannot relocate '+flags,'ReAlloc',[p,60,flags],0,[],{last_error:6});
    }
    await setup([32],32);await api('bound NULL realloc is invalid','ReAlloc',[0,28,66],0,[],{last_error:6});
    await api('NULL free is no-op','Free',[0],0);
  });
  await check('Local allowed fixed relocation copies zeroes and frees in one untagged writer interval',async()=>{
    for(const flags of [2,66]){
      await setup([32],32);view.fill(0x58,wa(p),wa(base+32));view.fill(0x77,wa(base+32),wa(base+112));
      const payload=Buffer.alloc(60,flags&64?0:0x77);payload.fill(0x58,0,28);
      await api('bump growth '+flags,'ReAlloc',[p,60,flags],base+36,
        [word(wa(base)+4,0),word(wa(base+32),64),[wa(base+36),payload],word(rec+8,base+96),word(rec+12,64)],
        {heap_ptr:base+96,heap_bin2:bin(base),heap_stat_allocs:1,heap_stat_frees:1});
      await api('moved-from size invalid','Size',[p],0,[],{last_error:6});
      await api('moved-from handle invalid','Handle',[p],0,[],{last_error:6});
      await api('new size','Size',[base+36],60);
      await unchanged('new is untagged','hg_query',[base+36,0]);
      await api('same address explicit new Local ownership','Alloc',[64,28],p,
        [[wa(p),Buffer.alloc(28)],word(rec+12,96)],{heap_bin2:0n,heap_stat_allocs:2,heap_stat_steps:3n});
    }
    await setup([24,128,16],24);await peer('dw_bin_set',14,bin(base+24));await peer('dw_bin_set',0,bin(base+152));
    view.fill(0x29,wa(p),wa(base+24));view.fill(0x86,wa(base+24)+8,wa(base+152));
    const payload=Buffer.alloc(60);payload.fill(0x29,0,20);
    await api('larger bin split','ReAlloc',[p,60,66],base+92,
      [word(wa(base)+4,0),word(wa(base+24),64),word(wa(base+24)+4,0),word(wa(base+88),64),[wa(base+92),payload],word(rec+12,64)],
      {heap_bin14:0n,heap_bin6:bin(base+24),heap_bin1:bin(base),heap_stat_allocs:1,heap_stat_frees:1,heap_stat_steps:9n});
    await setup([320,1024,24],320,base+320);await peer('dw_bin_set',1,bin(base+1344));
    view.fill(0x41,wa(p),wa(base+320));view.fill(0x82,wa(base+320)+8,wa(base+1344));
    const ordinary=Buffer.alloc(700);ordinary.fill(0x41,0,316);
    await api('ordinary split and flush','ReAlloc',[p,700,66],base+644,
      [word(wa(base)+4,base+1344),word(wa(base+320),320),word(wa(base+640),704),[wa(base+644),ordinary],word(wa(base+1344)+4,base+320),word(rec+12,704)],
      {free_list:base,heap_bin1:0n,heap_stat_allocs:1,heap_stat_frees:1,heap_stat_steps:9n});
  });
  await check('LocalFree preserves exact bin tails ordinary links noncurrent charges and successors',async()=>{
    for(const size of [16,24,32,256,264,512]){
      await setup([size,24],size+24);view.fill(0x39,wa(p),wa(base+size));
      const changed={heap_stat_frees:1};if(size<=256)changed['heap_bin'+((size>>3)-2)]=bin(base);else changed.free_list=base;
      await api('free '+size,'Free',[p],0,[word(wa(base)+4,0),word(rec+12,24)],changed);
      await api('doublefree '+size,'Free',[p],p,[],{last_error:6});
      await api('freed handle '+size,'Handle',[p],0,[],{last_error:6});
    }
    await setup([32],32);const other=base+0x10000,rr=rec+16;u32(table,2);
    [other,other+0x10000,other,0].forEach((v,i)=>u32(rr+i*4,v));
    for(const [f,v]of Object.entries({heap_ptr:other,heap_end:other+0x10000,heap_arena_record:rr}))await peer('dw_set_'+f,v);
    view.fill(0x36,wa(p),wa(base+32));const payload=Buffer.alloc(300);payload.fill(0x36,0,28);
    await api('noncurrent old arena realloc charge','ReAlloc',[p,300,66],other+4,
      [word(wa(base)+4,0),word(wa(other),304),[wa(other+4),payload],word(rec+12,0),word(rr+8,other+304),word(rr+12,304)],
      {heap_ptr:other+304,heap_bin2:bin(base),heap_stat_allocs:1,heap_stat_frees:1});
    await api('free from actual other charge','Free',[other+4],0,[word(wa(other)+4,0),word(rr+12,0)],{free_list:other,heap_stat_frees:2});
  });
  await check('unsupported flags invalid pointers tags capacity and large requests refuse unchanged',async()=>{
    for(const flags of [1,2,0x42,0x80,0x100,0x8000,-1]){
      await setup([32],32);await api('bad alloc flags '+flags,'Alloc',[flags,28],0);
    }
    for(const flags of [1,0x80,0x82,0x100,0x8000,-1])for(const size of [0,28,60]){
      await setup([32],32);await api('bad realloc flags '+flags+'/'+size,'ReAlloc',[p,size,flags],0,[],{last_error:6});
    }
    for(const ptr of [0,1,p+1,p+8,base,0xfffffff4]){
      await setup([32],32);await api('bad size pointer '+ptr,'Size',[ptr],0,[],{last_error:6});
      await api('bad handle pointer '+ptr,'Handle',[ptr],0,[],{last_error:6});
      await api('bad realloc pointer '+ptr,'ReAlloc',[ptr,60,66],0,[],{last_error:6});
      if(ptr)await api('bad free pointer '+ptr,'Free',[ptr],ptr,[],{last_error:6});
    }
    await setup([33],32);await api('LocalSize retains broad checked tag acceptance','Size',[p],28);
    await api('LocalHandle retains broad checked tag acceptance','Handle',[p],p);
    await api('LocalFree cannot steal Global tag','Free',[p],p,[],{last_error:6});
    await api('LocalReAlloc cannot steal Global tag','ReAlloc',[p,60,66],0,[],{last_error:6});
    for(const size of [0x7ffffff1,0xffffffff,e.hg_large()]){
      await setup([32],32);await api('large alloc '+size,'Alloc',[64,size],0);
      await api('large realloc '+size,'ReAlloc',[p,size,66],0,[],{last_error:6});
    }
    const large=e.hg_large();await setup([large],large,0,large);await refuse('large target');
    await setup([32],32,0,32);await api('refill allocation refused','Alloc',[64,60],0);
    await api('refill realloc refused before old free','ReAlloc',[p,60,66],0,[],{last_error:6});
  });
  await check('Local complete proof rejects late metadata bin tails cycles aliases and charges',async()=>{
    const changes=[
      ['late header',async()=>u32(wa(base+48),6)],
      ['half bin',async()=>peer('dw_bin_set',1,BigInt(base+24))],
      ['wrong tail',async()=>peer('dw_bin_set',1,bin(base+24,base+48))],
      ['wrong class',async()=>peer('dw_bin_set',2,bin(base+24))],
      ['bin cycle',async()=>{u32(wa(base+24)+4,base+24);await peer('dw_bin_set',1,bin(base+24));}],
      ['ordinary cycle',async()=>{await peer('dw_set_free_list',base+24);u32(wa(base+24)+4,base+24);}],
      ['ordinary bin alias',async()=>{await peer('dw_set_free_list',base+24);await peer('dw_bin_set',1,bin(base+24));}],
      ['late bin invalid',async()=>{u32(wa(base+48),6);u32(wa(base+24)+4,base+48);await peer('dw_bin_set',1,bin(base+24,base+48));}],
      ['incomplete charge',async()=>u32(rec+12,24)],['excess charge',async()=>u32(rec+12,80)],
      ['registry limit',async()=>u32(table,1025)],['large list',async()=>peer('dw_set_heap_large_free',base+24)],
      ['overlap',async()=>{u32(table,2);[base+24,base+80,base+72,48].forEach((v,i)=>u32(rec+16+i*4,v));}],
      ['late second arena',async()=>{u32(table,2);const b=base+0x20000;[b,b+64,b+24,24].forEach((v,i)=>u32(rec+16+i*4,v));u32(wa(b),6);}],
      ['sparse',async()=>{const b=0x60000000;[b,b+64,b+24,24].forEach((v,i)=>u32(rec+i*4,v));}],
    ];
    for(const [label,change]of changes){await setup([24,24,24],72);await change();await refuse(label);}
    for(const kind of ['bin','ordinary']){
      await setup([32],0,kind==='ordinary'?base:0);if(kind==='bin')await peer('dw_bin_set',2,bin(base));
      await api('free member size '+kind,'Size',[p],0,[],{last_error:6});
      await api('free member handle '+kind,'Handle',[p],0,[],{last_error:6});
      await api('free member realloc '+kind,'ReAlloc',[p,60,66],0,[],{last_error:6});
    }
    const n=530;await setup(Array(n).fill(16),16,base+16);
    for(let i=1;i<n;i++)u32(wa(base+i*16)+4,i===n-1?0:base+(i+1)*16);
    await refuse('aggregate acyclic262144 exhausted');
  });
  await check('balanced Local readers exclude writers and preserve nested depth while writers refuse upgrades',async()=>{
    await setup([32],32);assert.equal(e.dw_reader_enter(),1);await refuse('peer reader');assert.equal(e.dw_reader_leave(),1);
    for(const owner of ['dw_reader_enter','dw_writer_enter']){
      assert.equal(await peer(owner),1);assert.equal(await peer(owner),1);
      await api('nested caller alloc '+owner,'Alloc',[64,28],0);
      await api('nested caller free '+owner,'Free',[p],p,[],{last_error:6});
      await api('nested caller realloc '+owner,'ReAlloc',[p,60,66],0,[],{last_error:6});
      const read=owner==='dw_reader_enter';
      await api('nested checked size '+owner,'Size',[p],read?28:0,[],read?{}:{last_error:6});
      await api('nested checked handle '+owner,'Handle',[p],read?p:0,[],read?{}:{last_error:6});
      assert.equal(await peer('dw_depth'),2);const leave=owner.replace('enter','leave');assert.equal(await peer(leave),1);assert.equal(await peer(leave),1);
    }
    assert.equal(e.dw_writer_enter(),1);
    await api('peer writer checked size','Size',[p],0,[],{last_error:6});
    await api('peer writer checked handle','Handle',[p],0,[],{last_error:6});
    // Peer writers do not lock one another. Only fitting private ownership is
    // tested here; this is NOT a shared ownership or peer-writer-lock claim.
    await api('peer writer fitting owned Local realloc','ReAlloc',[p,28,0],p);
    assert.equal(e.dw_writer_leave(),1);
    await api('raw LocalLock returns pointer without lease','Lock',[p],p);
    assert.equal(e.dw_writer_enter(),1);assert.equal(e.dw_writer_leave(),1);
    assert.equal(dv.getBigInt64(control,true),0n);
  });
  await check('previously bound detached restored alias poison retired refuse without legacy escape',async()=>{
    const c2=wa(base)+0x20000;assert.equal(e.dw_detach(),1);assert.equal(await peer('dw_detach'),1);
    await setup([32],32,0,0x30000);assert.equal(e.dw_bind(c2),1);assert.equal(await peer('dw_bind',c2),1);
    await refuse('control overlap');assert.equal(e.dw_detach(),1);assert.equal(await peer('dw_detach'),1);
    assert.equal(e.dw_bind(control),1);assert.equal(await peer('dw_bind',control),1);
    await setup([32],32);assert.equal(await peer('dw_detach'),1);const saved=await peer('globals');
    await refuse('detached');assert.equal(await peer('dw_bind',control),1);assert.equal(await peer('dw_detach'),1);
    await peer('restoreGlobals',saved);await refuse('restored detached');assert.equal(await peer('dw_bind',control),1);
    await assert.rejects(peer('dw_trap'),/unreachable/);e.dw_abandon();await refuse('poison');
    await peer('dw_abandon');await peer('freshRetired');assert.equal(await peer('dw_bind',control),0);await refuse('retired');
  });
}
require('./test-heap-global-writer-transactions').main(false,cases).catch(error=>{
  console.error(error.stack);process.exitCode=1;
});
