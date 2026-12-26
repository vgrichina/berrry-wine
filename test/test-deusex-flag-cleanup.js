'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {createCleanup}=require('../lib/deusex-flag-origin');
// Authored address banks and original instruction shapes. No original media,
// retained run, native process or guest execution is needed by these controls.
function fixture(){
  const ext=0x22000000,core=0x24000000,memory={buffer:new ArrayBuffer(0x10000)},v=new DataView(memory.buffer),bytes=new Map(),calls=[];
  const put=(p,n)=>{for(let i=0;i<4;i++)bytes.set(p+i,n>>>(8*i)&255);};
  const hex=(p,h)=>{for(let i=0;i<h.length/2;i++)bytes.set(p+i,parseInt(h.slice(i*2,i*2+2),16));};
  const read=p=>{let n=0;for(let i=0;i<4;i++){a(bytes.has(p+i),'missing authored word '+(p+i).toString(16));n+=bytes.get(p+i)*2**(8*i);}return n>>>0;};
  for(const [i,base,size,preferred]of [[0,ext,0xba000,0x10000000],[1,core,0x1b8000,0x10100000]]){
    v.setUint32(256+32*i,base,true);v.setUint32(260+32*i,size,true);v.setUint32(512+8*i,2,true);v.setUint32(516+8*i,7,true);
    put(base+0x3c,0x80);put(base+0x80,0x4550);put(base+0x80+52,preferred);
  }
  const shapes=[
    [ext,0x2386e,'8bf18965f0c745fc00000000'],[ext,0x23880,'8b4e3085c9740656'],
    [ext,0x239ee,'8bf18965f0c745fc00000000'],[ext,0x23a00,'33ff83ff407d45'],
    [ext,0x2388d,'8b4df45f5e64890d00000000'],[ext,0x23a4c,'8b4df45f5e64890d00000000'],
    [ext,0x23a60,'558bec6aff'],[ext,0x23a9c,'3bc7740e8b55088b4e34890a897e34897e30'],
    [core,0x52500,'558bec6aff'],[core,0x52538,'8b46488b1603c78bce50ff9294000000'],
    [core,0x52548,'8b765489750cebe4'],[core,0x68dd0,'538b5c2408568b715c57'],
    [core,0x68e1d,'33c05f89038943088943045e5bc20400'],
    [core,0x67dc0,'578b793485ff7e17538b5938568b7424108bce'],[core,0x67dd8,'03f34f75f45e5b5fc20400'],
    [core,0x7590,'6aff'],[core,0x75af,'33db6a02895c241c895e04895e08'],[core,0x760d,'8b4c2410891e895e08895e045f5e5b'],
    [core,0x75c2,'8b7e04c7442418010000003bfb'],[core,0x657b0,'c20400'],[core,0x69170,'c20400'],
    [core,0x68500,'538b59605633f685db'],[core,0x69f10,'83ec088b415c56'],
  ];
  for(const [base,off,h]of shapes)hex(base+off,h+'000000');
  const regs={eip:0,esp:0x30001000,ebp:0x30002000,eax:0,ebx:0,ecx:0,edx:0,esi:0,edi:0};
  let retired=false,replaced=false,thread=1,fenced=false,guard=0;
  const e={memory,get_current_thread_id:()=>thread,get_dbg_tier_guard:()=>guard,get_dll_table:()=>256,get_dll_lifecycle_table:()=>512,
    get_dll_lifecycle_stride:()=>8,get_dll_count:()=>2,guest_to_wasm:p=>bytes.has(p)?4096+p%0x1000:240,guest_read32:read,
    set_trace_eip_range:(...args)=>calls.push(args)};
  for(const n of Object.keys(regs))e['get_'+n]=()=>regs[n];
  const owner={slot:0,endpointIdentity:21,current:()=>replaced?null:e,retired:()=>retired,canSettle:()=>!fenced};
  const binding={runtimeBase:ext,coreBase:core,endpointIdentity:21,nonce:'a'.repeat(48)};
  const object=0x30003000,property=0x30004000,ovt=0x30005000,pvt=0x30006000;
  function obj(p,vt,id){for(const [off,n]of [[0,vt],[4,id],[0x20,19],[0x24,0x30007000],[0x28,27],[0x2c,0x1234566b],[0x30,0x30008000],[0x34,1]])put(p+off,n);}
  obj(object,ovt,123);obj(property,pvt,124);put(ovt+0x24,ext+0x23850);put(pvt+0x94,core+0x68dd0);
  put(property+0x48,0x28);put(property+0x34,1);put(property+0x38,12);put(regs.esp,core+0x500c9);
  const trace=createCleanup(e,binding,owner);
  const hit=(base,offset,values={})=>{Object.assign(regs,values,{eip:base+offset});const before=new Map(bytes);trace.capture(regs.eip);a.deepEqual(bytes,before);};
  const begin=()=>{
    hit(ext,0x23850,{ecx:object});
    const stack=0x30001100;put(stack+4,object);put(stack+8,read(object+0x24));put(stack,core+0x4fd22);
    hit(core,0x52500,{esp:stack});
    hit(core,0x52538,{edi:object,esi:property,ebp:stack-4,esp:stack-64});
    put(stack-72,core+0x52548);put(stack-68,object+0x28);
    return stack;
  };
  return {e,owner,binding,ext,core,v,bytes,read,put,regs,calls,object,property,pvt,trace,hit,begin,
    retire:()=>retired=true,replace:()=>replaced=true,setThread:n=>thread=n,setFence:n=>fenced=n,setGuard:n=>guard=n};
}
let cases=0;
for(const change of [f=>f.binding.nonce='bad',f=>f.binding.coreBase=0,f=>f.binding.endpointIdentity++,
  f=>f.owner.slot=1,f=>f.setGuard(1),f=>f.v.setUint32(524,0,true),f=>f.put(f.core+0x52538,0)]){
 const f=fixture();change(f);a.throws(()=>createCleanup(f.e,f.binding,f.owner));cases++;
}
{
 const f=fixture(),stack=f.begin();
 f.hit(f.core,0x68dd0,{ecx:f.property,esp:stack-72});
 f.hit(f.core,0x68e1d,{ebx:f.object+0x28});
 let r=f.trace.snapshot();a.equal(r.records.at(-1).kind,'array-zero-block');a.equal(r.records.at(-1).store.addresses[2],f.object+0x2c);
 // Only the authored guest changes these bytes. Observing unchanged values
 // would also retain the executed boundary rather than invent a last writer.
 for(const off of [0x28,0x2c,0x30])f.put(f.object+off,0);
 const bank=new Map(f.bytes);
 f.hit(f.core,0x52548,{esp:stack-64,esi:f.property,edi:f.object});
 f.hit(f.ext,0x23880,{esi:f.object});a.deepEqual(f.bytes,bank);
 r=f.trace.snapshot();a.equal(r.records.at(-2).kind,'property-return');a.equal(r.records.at(-2).fields.hash,0);
 a.equal(r.records.at(-2).entered,true);a.equal(r.pairedCallReturn,false);a.equal(r.writerHistory,false);
 r.modules[0].base=0;r.lifetimes[0].object.index=0;a.equal(f.trace.snapshot().modules[0].base,f.ext);cases++;
}
{
 const f=fixture();f.put(f.pvt+0x94,f.core+0x67dc0);const stack=f.begin();
 f.hit(f.core,0x67dc0,{ecx:f.property,esp:stack-72});
 const s=stack-100;f.put(s,f.core+0x67dd8);
 f.hit(f.core,0x7590,{ecx:f.object+0x28,esp:s});
 f.put(f.object+0x2c,0);f.put(f.object+0x30,0);
 f.hit(f.core,0x75c2,{esi:f.object+0x28,ebx:0});
 f.hit(f.core,0x760d);f.put(f.object+0x28,0);
 f.hit(f.core,0x67dd8,{esp:s+4});
 f.hit(f.core,0x52548,{esp:stack-64,esi:f.property,edi:f.object});
 const r=f.trace.snapshot();a.equal(r.failed,false);a.equal(r.records.at(-2).kind,'fstring-return');
 a.equal(r.records.at(-2).initial,true);a.equal(r.records.at(-2).final,true);cases++;
}
for(const change of [f=>f.v.setUint32(524,8,true),f=>f.v.setUint32(292,0,true),f=>f.retire(),f=>f.replace(),f=>f.setThread(2)]){
 const f=fixture();change(f);const bank=new Map(f.bytes);f.hit(f.ext,0x23850,{ecx:f.object});
 a.equal(f.trace.snapshot().failed,true);a.deepEqual(f.bytes,bank);cases++;
}
for(const change of [f=>f.put(f.regs.esp+4,17),f=>f.regs.ecx++,f=>f.regs.esp--]){
 const f=fixture(),stack=f.begin();Object.assign(f.regs,{ecx:f.property,esp:stack-72});change(f);
 f.hit(f.core,0x68dd0);a.equal(f.trace.snapshot().failed,true);cases++;
}
{
 const f=fixture();f.begin();f.put(f.object+4,999);f.hit(f.core,0x68dd0);
 a.equal(f.trace.snapshot().failed,true);a.match(f.trace.snapshot().records.at(-1).error.message,/identity changed/);cases++;
}
{
 const f=fixture();f.begin();f.hit(f.ext,0x23850,{ecx:f.object});a.equal(f.trace.snapshot().failed,true);cases++;
}
{
 // An unknown virtual target returning with changed scalars is still not an
 // executed writer observation; the diagnostic must retain entered=false.
 const f=fixture();f.put(f.pvt+0x94,0x31000000);const stack=f.begin();f.put(f.object+0x2c,0);
 f.hit(f.core,0x52548,{esp:stack-64,esi:f.property,edi:f.object});const r=f.trace.snapshot().records.at(-1);
 a.equal(r.entered,false);a.equal(r.store,null);a.equal(r.fields.hash,0);cases++;
}
{
 // With identical zero values, the explicit original block is retained too.
 const f=fixture();for(const off of [0x28,0x2c,0x30])f.put(f.object+off,0);
 const stack=f.begin();f.hit(f.core,0x68dd0,{ecx:f.property,esp:stack-72});f.hit(f.core,0x68e1d,{ebx:f.object+0x28});
 f.hit(f.core,0x52548,{esp:stack-64,esi:f.property,edi:f.object});a(f.trace.snapshot().records.at(-1).store);cases++;
}
{
 const f=fixture();f.put(f.regs.esp+4,f.object);f.hit(f.ext,0x23a60,{ecx:0x30008000});
 f.hit(f.ext,0x23a9c,{esi:f.object,eax:0});a.equal(f.trace.snapshot().reason,'natural-find-failure');
 a.equal(f.trace.snapshot().records.at(-1).kind,'find-flag-return-unpaired');cases++;
}
{
 const f=fixture();f.put(f.regs.esp+4,f.object);
 for(let i=0;i<257;i++)f.hit(f.ext,0x23a60,{ecx:0x30008000});
 a.equal(f.trace.snapshot().records.length,256);a.equal(f.trace.snapshot().reason,'record-cap');cases++;
 f.e.get_eip=()=>{throw Error('closed export read');};f.trace.capture(f.ext+0x23850);a.equal(f.trace.snapshot().records.length,256);cases++;
}
{
 const f=fixture();for(let i=0;i<33;i++){
   f.hit(f.ext,0x23850,{ecx:f.object});f.hit(f.ext,0x23880,{esi:f.object});f.hit(f.ext,0x2388d);
 }a.equal(f.trace.snapshot().lifetimes.length,32);a.equal(f.trace.snapshot().reason,'lifetime-cap');cases++;
}
{
 const old=Date.now;let time=100;Date.now=()=>time;try{
  const f=fixture();f.setFence(true);time=60100;f.trace.expire();a.equal(f.calls.length,1);a.equal(f.trace.snapshot().pendingStop,true);
  f.setFence(false);f.trace.expire();a.deepEqual(f.calls.at(-1),[0,0,0]);
  const g=fixture();g.retire();g.trace.invalidate('retirement');time+=60000;g.trace.expire();a.equal(g.calls.length,1);
 }finally{Date.now=old;}cases++;
}
// Exercise the actual shipped command branch, including its unchanged
// reservation check and single-use endpoint state. No synthetic copy of it.
{
 const src=fs.readFileSync(require.resolve('../lib/guest-worker'),'utf8'),from=src.indexOf("      if (msg.name === 'observeDeusExFlagOrigin') {"),to=src.indexOf("      if (msg.name === 'readDisciplesCompletionSnapshot')",from);
 const events=[],f=fixture(),ctx={msg:{name:'observeDeusExFlagOrigin',args:['arm-cleanup',f.binding],seq:17},threadSendWaits:{checkExport:n=>events.push(n),rootSend:null,fenced:()=>false},
   workerSlot:0,scopedRetiring:false,threadSendFrames:[],deusexFlagOrigin:null,IS_WEB_WORKER:false,instance:{exports:f.e},endpointIdentity:21,
   require:()=>({createCleanup:(...args)=>{events.push('cleanup');return createCleanup(...args);}}),send:r=>events.push(r)};
 vm.runInNewContext('(function(){'+src.slice(from,to)+'})()',ctx);a.equal(events[0],'set_trace_eip_range');a.equal(events[1],'cleanup');
 a.equal(events.at(-1).value.mode,'cleanup');a.throws(()=>vm.runInNewContext('(function(){'+src.slice(from,to)+'})()',ctx),/single-use/);cases++;
 ctx.deusexFlagOrigin=null;ctx.threadSendWaits.checkExport=()=>{throw Error('reserved');};
 a.throws(()=>vm.runInNewContext('(function(){'+src.slice(from,to)+'})()',ctx),/reserved/);a.equal(ctx.deusexFlagOrigin,null);cases++;
}
console.log('PASS '+cases+' bounded owning cleanup controls');
