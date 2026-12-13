'use strict';
const fs=require('fs'),path=require('path'),a=require('assert/strict');
const {MiniPe}=require('./helpers/mini-pe'),{makeInitialMissObserver}=require('./helpers/initial-miss-observer.cjs'),{checkLoadPeEntry}=require('../lib/process-boot'),RM=require('../lib/region-map.generated');
function fixture(disposition,commit=true,protection=2){
 const p=new MiniPe({imports:{KERNEL32:['VirtualAlloc','VirtualProtect','ExitProcess']}});
 for(const n of ['reserve','target','committed','done','old','protected'])p.data(n,4);
 const call=(n,args)=>{for(const v of [...args].reverse())typeof v==='string'?p.pushMem(v):p.push(v);p.callImport(n);};
 p.label('entry');call('VirtualAlloc',[0,0x20000,0x2000,1]);p.storeEax('reserve');call('VirtualAlloc',['reserve',0x10000,0x1000,4]);p.loadEax('reserve');p._b(0x05);p._d(0x10000);p.storeEax('target');
 if(disposition!==null){p.pushLabel('handler');p._b(0x64,0xff,0x35);p._d(0);p._b(0x64,0x89,0x25);p._d(0);}
 p.loadEax('target');p.movEcxFromEaxPtr();
 if(disposition!==null){p._b(0x64,0x8f,0x05);p._d(0);p._b(0x83,0xc4,4);}
 p.movEax(1);p.storeEax('done');call('ExitProcess',[0]);p.label('handler');
 if(commit){call('VirtualAlloc',['target',4096,0x1000,protection]);p.storeEax('committed');call('VirtualProtect',['target',4096,protection,p.addr('old')]);p.storeEax('protected');}
 p.movEax(disposition||0);p.ret();return {bytes:p.build('entry'),p};
}
function run(moduleBytes=fs.readFileSync(process.env.WINE_ASSEMBLY_WASM||path.join(__dirname,'../build/wine-assembly.wasm'))){
 const mod=new WebAssembly.Module(moduleBytes),out=[];
 for(const [disposition,commit,protection] of [[0,true,2],[1,true,2],[null,false,2],[1,false,2],[0,false,2],[0,true,1]])for(const enabled of [false,true]){
  const f=fixture(disposition,commit,protection),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const ctx={getMemory:()=>memory.buffer},h=require('../lib/host-imports').createHostImports(ctx).host;h.memory=memory;
  let observer,forwarded=0,traces=0,exits=[];const old=h.log_i32;
  h.log_i32=function(...args){observer?.read(...args);forwarded++;return Reflect.apply(old,this,args);};
  h.unmapped_trace=()=>traces++;h.exit=code=>exits.push(code>>>0);
  const e=new WebAssembly.Instance(mod,{host:h}).exports;ctx.exports=e;
  observer=makeInitialMissObserver({memory,exports:()=>e,regions:RM.REGIONS});
  new Uint8Array(memory.buffer).set(f.bytes,e.get_staging());a(checkLoadPeEntry(e.load_pe(f.bytes.length)));
  if(enabled)e.miss_observe_configure(0x08000000,0x80000000,128);
  for(let i=0;i<100&&e.get_eip();i++){e.clear_yield();e.run(10000);}
  a.equal(e.guest_read32(f.p.addr('done')),1);a.deepEqual(exits,[0]);
  const rows=observer.snapshot().rows,target=e.guest_read32(f.p.addr('target'))>>>0;
  if(!enabled)a.equal(rows.length,0);else{
   const initial=rows.find(x=>x.stage===1&&x.address===target);a(initial,'actual initial miss captured '+JSON.stringify({target,rows}));a.equal(initial.pte,0);a.equal(initial.lookupPte,0);a(initial.reserve.length);a.equal(initial.reserve[0].allocationProtect,1);a.equal(initial.width,null);a.equal(initial.accessKind,null);
   a(rows.some(x=>x.stage===2&&x.result===1));a(rows.some(x=>x.stage===6));
   if(disposition!==null)a(rows.some(x=>x.stage===4&&x.result===disposition));else a(!rows.some(x=>x.stage===4));
   const recovered=disposition===0&&commit;
   a(rows.some(x=>x.stage===(recovered?7:8)),JSON.stringify({disposition,commit,protection,recovered,rows}));a.equal(traces,recovered?0:1);
   const final=rows.find(x=>x.stage===(recovered?7:8));a(final.sequence>initial.sequence);a.equal(!!(final.pte&0x800),commit);
   if(commit){const ret=rows.find(x=>x.stage===11&&x.address===target);a.equal(ret.result,target);a(ret.pte&0x800);a.equal(ret.pte&0x7ff,protection);a(rows.some(x=>x.stage===13&&x.result===1));}
   for(const row of rows)a.equal(row.tid,1);
  }
  out.push({disposition,commit,protection,enabled,traces,forwarded,rows});
 }
 // Real initialized TIDs, one shared memory and distinct per-instance globals.
 const f=fixture(null,false),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
 let active;function instance(){const ctx={getMemory:()=>memory.buffer},h=require('../lib/host-imports').createHostImports(ctx).host;h.memory=memory;h.log_i32=v=>active?.read(v);h.unmapped_trace=()=>{};const e=new WebAssembly.Instance(mod,{host:h}).exports;ctx.exports=e;return e;}
 const main=instance();new Uint8Array(memory.buffer).set(f.bytes,main.get_staging());a(checkLoadPeEntry(main.load_pe(f.bytes.length)));for(let i=0;i<10&&main.get_eip();i++){main.clear_yield();main.run(10000);}const target=main.guest_read32(f.p.addr('target'))>>>0;
 const meta=[main.get_image_base(),main.get_code_start(),main.get_code_end(),main.get_thunk_base(),main.get_thunk_end(),main.get_num_thunks()];
 for(let slot=0;slot<16;slot++){
  const e=instance();e.init_thread(slot,...meta);a.equal(e.get_current_thread_id(),slot+1);active=makeInitialMissObserver({memory,exports:()=>e,regions:RM.REGIONS});
  for(let i=0;i<4;i++)e.guest_read32(target);a.equal(active.snapshot().rows.length,0);
  e.miss_observe_configure(target,target+4096,3);for(let i=0;i<8;i++)e.guest_read32(target);
  a.equal(active.snapshot().rows.length,3);a.equal(e.miss_observe_remaining(),0);a(active.snapshot().rows.every(x=>x.tid===slot+1));
  e.miss_observe_configure(target,target+4096,129);e.guest_read32(target);a.equal(active.snapshot().rows.length,3);
 }
 return {passed:true,out,actualTids:'1..16',finiteCap:true,defaultOff:true};
}
if(require.main===module){const result=run();if(process.env.MISS_OBSERVE_OUTPUT)fs.writeFileSync(process.env.MISS_OBSERVE_OUTPUT,JSON.stringify(result,null,2));console.log('PASS initial miss BEFORE mutation / SEH disposition / permission / sentinel vs recovered / default-off / cap / initialized TIDs1..16');}
module.exports={run,fixture};
