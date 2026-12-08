'use strict';
// Hand-built LDX32 programs exercise aliases, wraparound, guard exits and traps.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const b=fs.readFileSync(process.env.UOP_LDX32_WASM||path.resolve(__dirname,'../build/wine-assembly.wasm'));
const m=new WebAssembly.Module(b),host={memory:new WebAssembly.Memory({initial:8192,maximum:8192,shared:true})};let calls=0;
for(const i of WebAssembly.Module.imports(m))if(i.kind==='function')host[i.name]=()=>{calls++;return 0;};
const e=new WebAssembly.Instance(m,{host}).exports,v=new DataView(e.memory.buffer),arena=e.uop_arena(),cell=arena+0x10000,w=cell+64,src=cell+128,end=e.memory.buffer.byteLength;
const put=(p,n)=>v.setUint32(p,n>>>0,true),get=p=>v.getUint32(p,true);
function setup({base=0x1000,index=3,scale=2,disp=4,lo=0x1000,span=32,delta=src-0x1000,dst=cell+8,win=w}={}){
 put(cell,base);put(cell+4,index);put(cell+8,0xdeadbeef);put(w,lo);put(w+4,span);put(w+8,delta);put(w+12,0);
 [33,dst,cell,cell+4,scale,disp,win,arena+64,0,0x1234].forEach((n,i)=>put(arena+i*4,n));[0,0x5678].forEach((n,i)=>put(arena+64+i*4,n));
 return (base+(index<<scale)+disp)>>>0;
}
let checks=0;
for(const hist of [0,1]){
 if(e.set_uop_hist_enabled)e.set_uop_hist_enabled(hist);
 for(const row of [{},{base:0xfffffff0,index:7,scale:2,disp:4,lo:0,span:64,delta:src},{base:0x1000,index:0,disp:28},{base:0x1000,index:0,disp:1},{dst:cell},{dst:w},{dst:arena+4}]){
  const ga=setup(row),address=(ga+get(w+8))>>>0;put(address,0x12345678);a.equal(e.uop_run(arena,7),7);a.equal(get(row.dst??cell+8),0x12345678);a.equal(e.get_eip(),0x1234);checks++;
 }
 // Miss must happen before invalid destination or mapped data accesses.
 setup({base:0x90000000,index:0,disp:0,lo:0,span:4,delta:0,dst:end-2});a.equal(e.uop_run(arena,7),7);a.equal(e.get_eip(),0x5678);checks++;
 // A destination outside memory traps only after a successful guarded source load.
 setup({dst:end-2});put(src+16,77);a.throws(()=>e.uop_run(arena,7),WebAssembly.RuntimeError);checks++;
 // Invalid base/index/window reads and mapped data loads must still trap.
 for(const offset of [8,12,24]){setup();put(arena+offset,end-2);a.throws(()=>e.uop_run(arena,7),WebAssembly.RuntimeError);checks++;}
 setup({delta:end-0x1000});a.throws(()=>e.uop_run(arena,7),WebAssembly.RuntimeError);checks++;
 // A first LDX destination aliases the next arm's window base: refresh each op.
 setup({dst:w});put(src+16,0x1008);[33,cell+8,cell,cell+4,2,4,w,arena+64,0,0x1234].forEach((n,i)=>put(arena+32+i*4,n));a.equal(e.uop_run(arena,7),7);a.equal(get(cell+8),0x1008);checks++;
}
a.equal(calls,0,'LDX semantics may not depend on host stubs');console.log('PASS LDX32',checks,'guard/trap/alias/wrap/hist cases');
