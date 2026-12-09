#!/usr/bin/env node
'use strict';
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture } = require('../tools/kernel32-native-fixture');
const apiTable = require('../src/api_table.json');

// Setup and inspection only. The public fixture PE exports an x86 JMP to
// USER32's GetProcAddress result. Static USER32 has a readable PE header but
// no EAT; the fixture's real EAT/GPA equality checks the exported guest entry.
const extraWat = String.raw`
 (func (export "md_error") (result i32) (global.get $last_error))
 (func (export "md_seed_error") (param i32) (global.set $last_error (local.get 0)))
 (func (export "md_regs") (result i32) (global.get $reg_base))
 (func (export "md_thread") (result i32) (global.get $current_thread_id))
 (func (export "md_win16") (param i32) (global.set $is_win16 (local.get 0)))
 (func (export "md_font") (param i32) (result i32) (call $dialog_font_get (local.get 0)))
 (func (export "md_configure") (param $h i32) (param $units i32)
  (call $wnd_table_set (local.get $h) (global.get $WNDPROC_DIALOG))
  (call $dialog_font_set (call $wnd_table_find (local.get $h))
   (i32.const 0) (local.get $units)))
 (func (export "md_template") (param $h i32) (param $p i32) (result i32)
  (call $wnd_table_set (local.get $h) (global.get $WNDPROC_DIALOG))
  (global.set $dlg_indirect_template_ptr (local.get $p))
  (call $dlg_load (local.get $h) (i32.const 0)))
 (func (export "md_alias") (param i32 i32) (result i32)
  (call $guest_page_publish_range (local.get 0) (i32.const 4096)
   (local.get 1) (i32.const 4)))
 (func (export "md_module") (param i32) (result i32)
  (call $handle_GetModuleHandleA (local.get 0) (i32.const 0) (i32.const 0)
   (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
 (func (export "md_resolve") (param i32 i32) (result i32)
  (call $handle_GetProcAddress (local.get 0) (local.get 1) (i32.const 0)
   (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
`;

// Each row is [left, top, right, bottom]. Outputs are independently calculated
// literals, including signed nearest rounding and overflow. The arithmetic
// contract was published separately in 31f0a6caaa84a77066abdce861478c0a2a969103:
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-mapdialogrect
// https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-muldiv
const vectors = [
 { input: [1,-1,-3,3], stock: [2,-2,-5,5], win16: [2,-2,-6,6],
   configured: [2,-2,-7,6], template: [2,-2,-6,6] },
 { input: [-7,-9,11,13], stock: [-11,-15,17,21], win16: [-14,-18,22,26],
   configured: [-16,-19,25,28], template: [-14,-18,22,26] },
 { input: [2147483647,-2147483648,715827883,-123456789],
   stock: [-1,-1,1073741825,-200617282], win16: [-1,-1,1431655766,-246913578],
   configured: [-1,-1,1610612737,-262345677],
   template: [-1,-1,1431655766,-246913578] },
];

// Quotient/remainder oracle is independent of the handler's half-divisor bias.
function nearest(n, scale, denominator) {
 const product=BigInt(n)*BigInt(scale),d=BigInt(denominator);
 let q=product/d,r=product%d;if(r<0n)r=-r;
 if(2n*r>=d)q+=product<0n?-1n:1n;
 return q < -2147483648n || q > 2147483647n ? -1 : Number(q);
}

async function run({ expectParent = false, moduleBytes = null } = {}) {
 const prebuiltModule = moduleBytes ? await WebAssembly.compile(moduleBytes) : null;
 const { exports: e, memory, hostCtx } = await bootRenderHarness({
  extraWat: prebuiltModule ? '' : extraWat, prebuiltModule, width: 64, height: 64 });
 const fixture = makeFixture();fixture.fill(0,0x390,0x3b0);fixture.write('MapDialogRect\0',0x390);
 new Uint8Array(memory.buffer).set(fixture, e.get_staging());
 assert.ok(checkLoadPeEntry(e.load_pe(fixture.length))); e.set_api_log(0);
 const mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
 const regs = e.md_regs() >>> 0, wa = p => e.guest_to_wasm(p >>> 0) >>> 0;
 const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert.ok(p); return p; };
 const put = (p,b) => b.forEach((v,i) => e.guest_write8(p+i,v));
 const str = s => { const b = Buffer.from(s+'\0'),p = alloc(b.length); put(p,b); return p; };
 const stackBase = alloc(256), stack = stackBase+64, entries = new Map();
 const stats = { calls:0, queries:0, mappingFailures:0, controlFailures:0, examples:[] };
 for (const [dll,names] of [['USER32.DLL',['MapDialogRect']],
  ['KERNEL32.DLL',['VirtualAlloc','VirtualFree']]]) {
  dv.setUint32(regs+16,stack,true); const mod=e.md_module(str(dll))>>>0; assert.ok(mod);
  assert.equal(e.guest_read32(mod)&65535,0x5a4d);
  const nt=mod+(e.guest_read32(mod+60)>>>0); assert.equal(e.guest_read32(nt),0x4550);
  if(dll==='USER32.DLL') {
   assert.equal(e.guest_read32(nt+120),0,'static USER32 has no EAT');
   dv.setUint32(regs+16,stack,true);const thunk=e.md_resolve(mod,str('MapDialogRect'))>>>0;
   assert.ok(thunk);const row=apiTable.find(r=>r.name==='MapDialogRect');assert.equal(e.guest_read32(thunk+4),row.id);
   const image=e.get_image_base()>>>0,pe=image+(e.guest_read32(image+60)>>>0),dir=image+(e.guest_read32(pe+120)>>>0);
   const funcs=image+(e.guest_read32(dir+28)>>>0),entry=image+(e.guest_read32(funcs)>>>0);
   dv.setUint32(regs+16,stack,true);assert.equal(e.md_resolve(image,str('MapDialogRect'))>>>0,entry,'public fixture EAT == GPA');
   put(entry,Buffer.from([0xe9,0,0,0,0]));e.guest_write32(entry+1,(thunk-entry-5)>>>0);
   entries.set('MapDialogRect',{entry,nargs:2});continue;
  }
  const dir=mod+(e.guest_read32(nt+120)>>>0),count=e.guest_read32(dir+24)>>>0;
  assert.ok(count>0&&count<4096);
  const funcs=mod+(e.guest_read32(dir+28)>>>0),ns=mod+(e.guest_read32(dir+32)>>>0),os=mod+(e.guest_read32(dir+36)>>>0);
  for(const name of names) {
   dv.setUint32(regs+16,stack,true); const entry=e.md_resolve(mod,str(name))>>>0;
   const row=apiTable.find(r=>r.name===name); assert.equal(row.convention,'stdcall');
   let eat=0;
   for(let i=0;i<count;i++) {
    const p=mod+(e.guest_read32(ns+4*i)>>>0); let s='';
    for(let j=0;j<128;j++){const c=e.guest_read8(p+j);if(!c)break;s+=String.fromCharCode(c);}
    if(s===name){const o=e.guest_read8(os+2*i)|(e.guest_read8(os+2*i+1)<<8);eat=mod+(e.guest_read32(funcs+o*4)>>>0);break;}
   }
   assert.equal(entry,eat,name+' public EAT == GPA');assert.ok(entry);
   const thunk=e.guest_read8(entry)===0xe9?(entry+5+(e.guest_read32(entry+1)|0))>>>0:entry;
   assert.equal(e.guest_read32(thunk+4),row.id,name+' thunk ID');entries.set(name,{entry,nargs:row.nargs});
  }
 }
 function call(name,args) {
  const row=entries.get(name);assert.equal(args.length,row.nargs);
  mem.fill(0x6d,wa(stackBase),wa(stackBase)+256);e.guest_write32(stack,0);
  args.forEach((v,i)=>e.guest_write32(stack+4+i*4,v));
  const before=Buffer.from(mem.subarray(wa(stackBase),wa(stackBase)+256));
  const seed=[0x81234567,0x12345678,0x23456789,0x3456789a,stack,0x456789ab,0x56789abc,0x6789abcd];
  seed.forEach((v,i)=>dv.setUint32(regs+i*4,v,true));const thread=e.md_thread();
  e.clear_yield();e.set_eip(row.entry);for(let i=0;i<16&&e.get_eip();i++)e.run(32);stats.calls++;
  assert.equal(e.get_eip()>>>0,0,name+' x86 return');
  assert.equal(e.get_esp()>>>0,stack+4+args.length*4,name+' ESP (MapDialogRect +12)');
  assert.equal(e.md_thread(),thread);for(const i of [1,2,3,5,6,7])assert.equal(dv.getUint32(regs+i*4,true),seed[i],name+' register '+i);
  assert.deepEqual(mem.subarray(wa(stackBase),wa(stackBase)+256),new Uint8Array(before),'full stack guards');
  return e.get_eax()>>>0;
 }
 // Explicit configured dimensions (9x17) and a real DS_SETFONT 10pt MS Sans
 // Serif template (bundled strike: 8x16). Neither expectation calls a units
 // measuring function or reads production base-unit results.
 const configured=0x20001,templated=0x20002,stock=0x20003;
 e.md_configure(configured,0x00110009);e.md_configure(stock,0);
 const template=Buffer.alloc(80);template.writeUInt32LE(0x40,0);
 template.writeUInt16LE(30,14);template.writeUInt16LE(20,16);
 template.writeUInt16LE(10,24);template.write('MS Sans Serif\0',26,'utf16le');
 const tp=alloc(template.length);put(tp,template);assert.equal(e.md_template(templated,tp),0,'zero template controls');
 assert.ok(e.md_font(templated),'DS_SETFONT owns actual font');
 const pages=new Map(),spans=[];
 const register=(g,n)=>{for(let i=0;i<n;i+=4096)pages.set(g+i,wa(g+i));spans.push([wa(g),n]);};
 const commit=(p,n)=>{assert.equal(call('VirtualAlloc',[p,n,0x3000,4]),p);register(p,n);};
 const separate=0x30000000,adjacent=0x31000000,alias=0x32000000,reuse=0x33000000;
 const decoys=[0x28000000,0x28010000];
 for(let i=0;i<2;i++){commit(separate+i*4096,4096);commit(decoys[i],4096);}
 commit(adjacent,8192);commit(reuse,4096);
 for(let i=0;i<2;i++)assert.equal(wa(decoys[i]),wa(separate+i*4096)+4096);
 assert.notEqual(wa(separate+4096),wa(separate)+4096);assert.equal(wa(adjacent+4096),wa(adjacent)+4096);
 const direct=(alloc(12288)+4095)&~4095;register(direct,8192);spans.push([0xb0,160]);
 const views=spans.map(([p,n])=>Buffer.from(memory.buffer,p,n)),expected=views.map(b=>Buffer.alloc(b.length));
 const physical=g=>{const p=pages.get(g&~4095);assert.notEqual(p,undefined);return p+(g&4095);};
 const publish=(g,b)=>{assert.equal(e.md_alias(g,pages.get(b)),1);pages.set(g,pages.get(b));assert.equal(wa(g),pages.get(g));};
 publish(alias,separate);publish(alias+4096,separate);
 function query(p,kind,vector,label,mapped) {
  const hwnd=kind==='configured'?configured:kind==='template'?templated:kind==='stock'?stock:0xdeadbeef;
  e.md_win16(kind==='win16'?1:0);views.forEach(b=>b.fill(0xa7));
  if(p)vector.input.forEach((v,i)=>{const b=Buffer.alloc(4);b.writeInt32LE(v);b.forEach((x,j)=>mem[physical(p+i*4+j)]=x);});
  views.forEach((b,i)=>b.copy(expected[i]));
  // Model load-then-store in original left/right/top/bottom order. Independent
  // physical map deliberately handles aliases; no production memory oracle.
  const get=a=>{const j=spans.findIndex(([s,n])=>a>=s&&a<s+n);assert.ok(j>=0);return expected[j][a-spans[j][0]];};
  const set=(a,x)=>{const j=spans.findIndex(([s,n])=>a>=s&&a<s+n);assert.ok(j>=0);expected[j][a-spans[j][0]]=x;};
  if(p)for(const field of [0,2,1,3]) {
   const b=Buffer.from([0,1,2,3].map(j=>get(physical(p+field*4+j))));
   const n=b.readInt32LE(),scale=field%2===0?(kind==='configured'?9:kind==='stock'||kind==='fallback'?6:8):(kind==='configured'?17:kind==='stock'||kind==='fallback'?13:16);
   const value=nearest(n,scale,field%2===0?4:8);
   b.writeInt32LE(value);b.forEach((x,j)=>set(physical(p+field*4+j),x));
  }
  // Literal vectors additionally pin the arithmetic oracle on nonaliased data.
  if(p&&label!=='alias'&&!label.startsWith('remap')) {
   const literal=vector[kind==='fallback'?'stock':kind];
   for(let i=0;i<4;i++){const b=Buffer.from([0,1,2,3].map(j=>get(physical(p+i*4+j))));assert.equal(b.readInt32LE(),literal[i],'independent literal '+kind+'/'+i);}
  }
  e.md_seed_error(0x87654321);assert.equal(call('MapDialogRect',[hwnd,p]),p?1:0,'BOOL');stats.queries++;
  let failed=(e.md_error()>>>0)!==0x87654321;
  for(let i=0;i<views.length;i++)if(!views[i].equals(expected[i]))failed=true;
  if(failed){stats[mapped?'mappingFailures':'controlFailures']++;if(stats.examples.length<8)stats.examples.push({p,kind,label});}
  assert.equal(e.guest_span_cursor_bytes(),0);assert.equal(e.guest_span_overflow_count(),0);
 }
 for(const kind of ['stock','fallback','configured','template','win16']) {
  for(const [base,mapped,label] of [[direct,false,'direct'],[adjacent,false,'adjacent'],[separate,true,'separate'],[alias,true,'alias']])
   for(let phase=0;phase<4096;phase++)query(base+phase,kind,vectors[phase%vectors.length],label,mapped);
  query(0,kind,vectors[0],'NULL',false);
 }
 e.md_win16(0);
 for(const [a,b] of [[reuse,separate],[separate+4096,reuse],[separate,reuse]]) {
  publish(alias,a);publish(alias+4096,b);
  for(let phase=0;phase<4096;phase++)query(alias+phase,'configured',vectors[phase%3],'remap',true);
 }
 const old=wa(reuse);assert.equal(call('VirtualFree',[reuse,4096,0x4000]),1);
 assert.equal(call('VirtualAlloc',[reuse,4096,0x1000,4]),reuse);assert.equal(wa(reuse),old);
 assert.equal(call('VirtualFree',[reuse,0,0x8000]),1);commit(reuse,4096);assert.equal(wa(reuse),old);
 publish(alias,reuse);publish(alias+4096,separate+4096);
 for(let phase=0;phase<4096;phase++)query(alias+phase,'configured',vectors[phase%3],'remap reuse',true);
 e.set_fault_unmapped(2);query(reuse+4080,'stock',vectors[1],'terminal',false);e.set_fault_unmapped(0);e.md_win16(0);
 hostCtx.stopAudio();
 console.log(JSON.stringify(stats));assert.equal(stats.controlFailures,0,'literals, base-unit selection, NULL, ABI, lastError and guards');
 if(expectParent)assert.ok(stats.mappingFailures>0,'published parent exposes mapping corruption');
 else assert.equal(stats.mappingFailures,0,'all guest phases, aliases and full backing guards');
 return stats;
}
if(require.main===module)run({expectParent:process.argv.includes('--expect-parent')}).catch(error=>{console.error(error);process.exitCode=1;});
module.exports={run,extraWat};
