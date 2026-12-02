'use strict';
// Direct micro-op programs test dispatch fetch, service continuation, budget
// exits, lazy flags, and diagnostic-before-fault ordering. No performance claim.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const modulePath=process.env.UOP_ENTRY_WASM||path.resolve(__dirname,'../build/wine-assembly.wasm');
const moduleBytes=fs.readFileSync(modulePath);
const moduleObject=new WebAssembly.Module(moduleBytes);
const host={memory:new WebAssembly.Memory({initial:8192,maximum:8192,shared:true})};
let hostCalls=0;
for(const i of WebAssembly.Module.imports(moduleObject)){
 assert.equal(i.module,'host');
 if(i.kind==='function')host[i.name]=()=>{hostCalls++;return 0;};
 else assert.equal(i.kind,'memory');
}
const e=new WebAssembly.Instance(moduleObject,{host}).exports;
const memory=e.memory;
const v=new DataView(memory.buffer),arena=e.uop_arena(),cell=arena+0x10000;
assert.ok(arena>0&&cell+32<memory.buffer.byteLength);
const get=a=>v.getUint32(a,true),put=(a,n)=>v.setUint32(a,n>>>0,true);
function program(){
 const words=[],labels={},fix=[];
 const emit=(op,...args)=>{words.push(op);for(const x of args){if(typeof x==='string'){fix.push([words.length,x]);words.push(0);}else words.push(x);}};
 const mark=n=>labels[n]=arena+words.length*4;
 emit(1,cell,0x7fffffff);emit(1,cell+4,1);emit(1,cell+8,0x7fffffff);
 emit(8,cell,cell,1);emit(28,1,cell+8,cell+4,cell,31);
 emit(31); // service handoff materializes carry and resumes at next record
 emit(1,'patched',8);mark('patched');emit(0xffffffff,cell+12,cell,1);
 emit(27,1,'paused');mark('resume');emit(1,cell+16,0x77);emit(0,0x1234);
 mark('paused');emit(63,0x5678);
 for(const [i,n]of fix)words[i]=labels[n];
 for(let i=0;i<words.length;i++)put(arena+4*i,words[i]);
 return labels;
}
for(const enabled of [0,1]){
 e.reset_uop_hist();e.set_uop_hist_enabled(enabled);
 for(let i=0;i<6;i++)put(cell+4*i,0);
 const labels=program();
 assert.equal(e.uop_run(arena,1),0);
 assert.equal(e.get_eip(),0x5678);
 assert.equal(get(cell),0x80000000);assert.equal(get(cell+12),0x80000001);
 assert.equal(get(cell+16),0);assert.equal(get(labels.patched),8);
 // ADD 0x7fffffff+1: SF, OF, PF set; CF and ZF clear.
 assert.equal(e.uop_flags(),4|8|16);
 assert.equal(e.uop_hist_stat(0),enabled?10n:0n);
 if(enabled){assert.equal(e.uop_hist_count(31),1n);assert.equal(e.uop_hist_count(8),2n);assert.equal(e.uop_hist_count(63),1n);}
 assert.equal(e.uop_run(labels.resume,2),2);
 assert.equal(e.get_eip(),0x1234);assert.equal(get(cell+16),0x77);
 assert.equal(e.uop_flags(),4|8|16);
 assert.equal(e.uop_hist_stat(0),enabled?12n:0n);
}
// An incomplete opcode fetch must trap before the histogram sees that opcode.
for(const enabled of [0,1]){
 e.reset_uop_hist();e.set_uop_hist_enabled(enabled);put(cell,0);
 [1,cell,0xabc,62,memory.buffer.byteLength-2].forEach((w,i)=>put(arena+4*i,w));
 assert.throws(()=>e.uop_run(arena,7),WebAssembly.RuntimeError);
 assert.equal(get(cell),0xabc);assert.equal(e.uop_hist_stat(0),enabled?2n:0n);
 // A valid fetched opcode with a bad destination counts before its store traps.
 e.reset_uop_hist();[1,memory.buffer.byteLength-2,0xdef].forEach((w,i)=>put(arena+4*i,w));
 assert.throws(()=>e.uop_run(arena,7),WebAssembly.RuntimeError);
 assert.equal(get(cell),0xabc);assert.equal(e.uop_hist_stat(0),enabled?1n:0n);
}
assert.equal(hostCalls,0,'direct dispatch test must not depend on host callback stubs');
console.log('PASS uop dispatch self-modification, service/resume, budget, flags, histogram and fault ordering');
