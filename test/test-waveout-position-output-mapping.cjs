#!/usr/bin/env node
'use strict';
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert=require('node:assert/strict'),path=require('node:path');
const root=process.cwd(),{bootRenderHarness}=require(path.join(root,'test/render-helper'));
const apiTable=require(path.join(root,'src/api_table.json'));
const {makeFixture}=require(path.join(root,'tools/kernel32-native-fixture'));
// MMTIME has UINT wType followed by its union. TIME_BYTES selects DWORD cb.
// Test the existing conversion and policy; only transport is under repair.
// https://learn.microsoft.com/en-us/windows/win32/api/mmeapi/nf-mmeapi-waveoutgetposition
// https://learn.microsoft.com/en-us/previous-versions/ms712191(v=vs.85)
const extraWat=String.raw`
 (func (export "wp_init")
  (global.set $thunk_guest_base (i32.add (global.get $image_base)
   (i32.sub (global.get $THUNK_BASE) (global.get $GUEST_BASE))))
  (call $update_thunk_end))
 (func (export "wp_alias") (param i32 i32) (result i32)
  (call $guest_page_publish_range (local.get 0) (i32.const 4096) (local.get 1) (i32.const 4)))
 (func (export "wp_regs") (result i32) (global.get $reg_base))
 (func (export "wp_error_seed") (global.set $last_error (i32.const 0x1234abcd)))
 (func (export "wp_flag_seed")
  (global.set $flag_op (i32.const 0))
  (global.set $flag_a (i32.const 0x12345678))
  (global.set $flag_b (i32.const 0x23456789))
  (global.set $flag_res (i32.const 0x3456789a))
  (global.set $flag_sign_shift (i32.const 31))
  (global.set $saved_cf (i32.const 1)))
 (func (export "wp_module") (param i32) (result i32)
  (call $handle_GetModuleHandleA (local.get 0) (i32.const 0) (i32.const 0)
   (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
 (func (export "wp_resolve") (param i32 i32) (result i32)
  (call $handle_GetProcAddress (local.get 0) (local.get 1) (i32.const 0)
   (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
`+['flag_op','flag_a','flag_b','flag_res','flag_sign_shift','saved_cf','current_thread_id','yield_reason'].map(n=>`(func (export "wp_${n}") (result i32) (global.get $${n}))`).join('\n');
// Literal returned bit patterns, independently encoded expected union bytes.
const samples=[
 [0,'00000000'],[0x01020304,'04030201'],[0x7fffffff,'ffffff7f'],
 [-2147483648,'00000080'],[-1,'ffffffff'],[0x12345678,'78563412'],
];
async function run(options={}){
 const stats={calls:0,queries:0,comparisons:0,mappingFailures:0,controlFailures:0,hostCalls:0,fieldFailures:{wType:0,bytes:0},examples:[]};
 function compare(a,b,label,mapping=false){stats.comparisons++;if(Buffer.isBuffer(a)?a.equals(b):a===b)return;stats[mapping?'mappingFailures':'controlFailures']++;if(stats.examples.length<24)stats.examples.push({label,actual:Buffer.isBuffer(a)?a.toString('hex').slice(0,96):a,expected:Buffer.isBuffer(b)?b.toString('hex').slice(0,96):b});}
 let active=null,inspectHost;
 const prebuiltModule=options.moduleBytes?await WebAssembly.compile(options.moduleBytes):null;
 const {exports:e,memory}=await bootRenderHarness({extraWat:prebuiltModule?'':extraWat,prebuiltModule,fonts:'none',width:8,height:8,extraHostOverrides:{wave_out_get_pos:handle=>{assert.ok(active,'unexpected host position call');stats.hostCalls++;active.hostCalls++;compare(handle>>>0,active.handle>>>0,active.label+' exact host handle');inspectHost();return active.sample[0];}}});
 // Real PE import descriptor and x86 JMP [IAT], using the public WINMM
 // resolver. Static WINMM has an identity PE header, but no native EAT.
 const fixture=makeFixture(),raw=rva=>rva-0x1000+0x200;
 fixture.fill(0,raw(0x1880),raw(0x1880)+32);fixture.write('winmm.dll\0',raw(0x1880));
 fixture.writeUInt32LE(0x1a00,raw(0x1900));fixture.writeUInt32LE(0,raw(0x1904));
 fixture.writeUInt16LE(0,raw(0x1a00));fixture.write('waveOutGetPosition\0',raw(0x1a02));
 Buffer.from([0xff,0x25,0x00,0x19,0x40,0x00]).copy(fixture,raw(0x2100));
 new Uint8Array(memory.buffer).set(fixture,e.get_staging());
 assert.ok(checkLoadPeEntry(e.load_pe(fixture.length)),'actual PE load');e.wp_init();e.set_api_log(0);
 const mem=new Uint8Array(memory.buffer),dv=new DataView(memory.buffer),regs=e.wp_regs()>>>0;
 const wa=p=>e.guest_to_wasm(p)>>>0,alloc=n=>{const p=e.guest_alloc(n)>>>0;assert.ok(p);return p;};
 const put=(p,b)=>b.forEach((x,i)=>e.guest_write8(p+i,x));
 const read=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
 const text=s=>{const b=Buffer.from(s+'\0'),p=alloc(b.length);put(p,b);return p;};
 const frame=alloc(256),stack=frame+64,direct=alloc(8192),other=alloc(64);
 dv.setUint32(regs+16,stack,true);const mod=e.wp_module(text('WINMM.DLL'))>>>0;assert.ok(mod);
 dv.setUint32(regs+16,stack,true);const entry=e.wp_resolve(mod,text('waveOutGetPosition'))>>>0;
 assert.equal(e.guest_read32(mod)&0xffff,0x5a4d,'WINMM MZ');
 const nt=mod+(e.guest_read32(mod+0x3c)>>>0);assert.equal(e.guest_read32(nt),0x4550,'WINMM PE');
 const imported=e.guest_read32(0x401900)>>>0;assert.ok(entry);assert.ok(imported);
 assert.equal(e.guest_read32(0x402100)>>>0,0x190025ff,'actual x86 JMP [IAT]');
 const thunk=e.guest_read8(entry)===0xe9?(entry+5+(e.guest_read32(entry+1)|0))>>>0:entry;
 const row=apiTable.find(r=>r.name==='waveOutGetPosition');assert.equal(row.nargs,3);assert.equal(row.convention,'stdcall');assert.equal(e.guest_read32(thunk+4),row.id);
 assert.equal(e.guest_read32(imported+4),row.id,'real PE WINMM import has the exact export API ID');
 function call(handle,p,size){
  // Import binding and GetProcAddress may allocate distinct native thunks.
  // Execute both public resolutions through the same real x86 indirect jump.
  e.guest_write32(0x401900,stats.calls&1?entry:imported);
  mem.fill(0x5a,wa(frame),wa(frame)+256);e.guest_write32(stack,0);[handle,p,size].forEach((x,i)=>e.guest_write32(stack+4+i*4,x));
  const before=read(frame,256),untouched=read(other,64),seed=[0xa0123456,0x11223344,0x22334455,0x33445566,stack,0x44556677,0x55667788,0x66778899];seed.forEach((x,i)=>dv.setUint32(regs+i*4,x,true));
  e.clear_yield();e.wp_error_seed();e.wp_flag_seed();const globals=['flag_op','flag_a','flag_b','flag_res','flag_sign_shift','saved_cf','current_thread_id','yield_reason'],state=globals.map(n=>e['wp_'+n]());
  e.set_eip(0x402100);for(let i=0;i<16&&e.get_eip();i++)e.run(32);stats.calls++;
  globals.forEach((n,i)=>compare(e['wp_'+n](),state[i],active.label+' '+n));
  compare(e.get_eax()>>>0,0,active.label+' MMSYSERR_NOERROR');compare(e.get_esp()>>>0,stack+16,active.label+' ESP');compare(e.get_eip()>>>0,0,active.label+' x86 return EIP');
  for(const i of [1,2,3,5,6,7])compare(dv.getUint32(regs+i*4,true),seed[i],active.label+' register '+i);
  compare(read(frame,256),before,active.label+' entire stack');compare(read(other,64),untouched,active.label+' independent allocation');compare(e.test_get_last_error()>>>0,0x1234abcd,active.label+' LastError');
  compare(e.guest_span_cursor_bytes(),0,active.label+' span cursor');compare(e.guest_span_overflow_count(),0,active.label+' span overflow');
 }
 const fragmented=0x30000000,adjacent=0x31000000,alias=0x32000000,reuse=0x33000000,decoys=[0x28000000,0x29000000];
 for(const p of [fragmented,decoys[0],fragmented+4096,decoys[1]])assert.equal(e.test_virtual_map_commit(p,4096)>>>0,p);
 assert.equal(e.test_virtual_map_commit(adjacent,8192)>>>0,adjacent);
 const first=wa(fragmented),second=wa(fragmented+4096),contiguous=wa(adjacent),linear=wa(direct);
 assert.equal(wa(decoys[0]),first+4096);assert.equal(wa(decoys[1]),second+4096);assert.notEqual(second,first+4096);assert.equal(wa(adjacent+4096),contiguous+4096);
 assert.equal(e.wp_alias(alias,first),1);assert.equal(e.wp_alias(alias+4096,first),1);assert.equal(wa(alias),wa(alias+4096));
 const spans=[[linear,8192],[first,4096],[second,4096],...decoys.map(p=>[wa(p),4096]),[contiguous,8192]],views=spans.map(([p,n])=>Buffer.from(memory.buffer,p,n));
 // This address oracle uses the proven physical frames, never guest_read32
 // or the production store helper to construct expected bytes.
 const pages=new Map([[fragmented,first],[fragmented+4096,second],[adjacent,contiguous],[adjacent+4096,contiguous+4096],[alias,first],[alias+4096,first]]);
 function physical(p){if(p>=direct&&p<direct+8192)return linear+p-direct;const page=p-p%4096;assert.ok(pages.has(page));return pages.get(page)+p%4096;}
 function patch(buffers,p,bytes){for(let j=0;j<bytes.length;j++){const at=physical(p+j),i=spans.findIndex(([b,n])=>at>=b&&at<b+n);assert.ok(i>=0);buffers[i][at-spans[i][0]]=bytes[j];}}
 function query(p,sample,label,{mapping=false,type=4,size=12,handle=0x12345678,poison=[0x39,0xda]}={}){
  spans.forEach(([b,n],i)=>mem.fill(i===3?poison[0]:i===4?poison[1]:0x91+i,b,b+n));
  const input=Buffer.from('00000000efbeadde7a6b5c4d','hex');input.writeUInt32LE(type>>>0);for(let j=0;j<input.length;j++)mem[physical(p+j)]=input[j];
  const before=views.map(b=>Buffer.from(b)),during=before.map(b=>Buffer.from(b)),after=before.map(b=>Buffer.from(b));
  patch(during,p,Buffer.from('04000000','hex'));patch(after,p,Buffer.from('04000000'+sample[1],'hex'));
  active={p,sample,label,mapping,handle,hostCalls:0};inspectHost=()=>{for(let i=0;i<views.length;i++)compare(views[i],during[i],label+' host boundary backing '+i,mapping);};
  call(handle,p,size);compare(active.hostCalls,1,label+' exactly one host call');stats.queries++;
  for(let i=0;i<views.length;i++)compare(views[i],after[i],label+' full physical output/guard '+i,mapping);
  for(const [field,offset,want]of [['wType',0,'04000000'],['bytes',4,sample[1]]]){
   const actual=Buffer.from(Array.from({length:4},(_,j)=>mem[physical(p+offset+j)]));
   if(!actual.equals(Buffer.from(want,'hex')))stats.fieldFailures[field]++;
   compare(actual,Buffer.from(want,'hex'),label+' literal '+field,mapping);
  }
  active=null;
 }
 // Every offset includes every byte cut inside each DWORD and between them.
 for(let phase=0;phase<4096;phase++)for(const sample of samples)for(const base of [adjacent,fragmented,alias])query(base+phase,sample,'phase '+[phase,base,sample[1]],{mapping:base!==adjacent,type:phase&1?1:4});
 // Each physical fall-through decoy varies independently, never in lockstep.
 for(let cut=1;cut<8;cut++)for(const poison of [[0,0xda],[0xff,0xda],[0x39,0],[0x39,0xff]])for(const sample of samples)for(const base of [adjacent,fragmented,alias])query(base+4096-cut,sample,'cut '+[cut,base,poison,sample[1]],{mapping:base!==adjacent,poison});
 // Same guest addresses with different real backing must not retain a cached
 // physical pointer. All old and new backing remains in the physical guards.
 for(let generation=0;generation<4;generation++){
  const a=generation&1?second:first,b=generation&1?first:second;
  for(const [g,w]of [[reuse,a],[reuse+4096,b]]){assert.equal(e.wp_alias(g,w),1);pages.set(g,w);assert.equal(wa(g),w);}
  for(let cut=1;cut<8;cut++)for(const sample of samples)query(reuse+4096-cut,sample,'reuse '+[generation,cut,sample[1]],{mapping:true});
 }
 // Observe established handler policy without introducing handle validation,
 // cbInfo validation, requested-unit conversion or additional union writes.
 for(const type of [0,1,2,4,8,16,32,0xffffffff])for(const size of [0,4,8,12,0xffffffff])for(const handle of [0,0x12345678,0xffffffff])for(const sample of samples){
  query(direct+32,sample,'policy direct '+[type,size,handle,sample[1]],{type,size,handle});
  query(fragmented+4093,sample,'policy crossing '+[type,size,handle,sample[1]],{mapping:true,type,size,handle});
 }
 if(options.report)options.report(stats);console.log(JSON.stringify(stats));
 assert.equal(stats.controlFailures,0,'ABI/host count and unchanged contiguous policy controls');if(options.expectParent){for(const field of ['wType','bytes'])assert.ok(stats.fieldFailures[field]>0,'fresh parent independently fails '+field);}else assert.equal(stats.mappingFailures,0,'mapping');return stats;
}
module.exports={run,extraWat};if(require.main===module)run().then(()=>console.log('PASS waveOutGetPosition output mapping')).catch(e=>{console.error(e);process.exitCode=1;});
