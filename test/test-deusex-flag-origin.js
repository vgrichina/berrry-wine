'use strict';
const a=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const {create}=require('../lib/deusex-flag-origin');
// Authored scalar/mapping controls, no retained run or game binary dependency.
function fixture() {
  const memory={buffer:new ArrayBuffer(0x10000)},v=new DataView(memory.buffer),base=0x22000000;
  const words=new Map(),regs={eip:0,esp:0x30001000,ebp:0x30002000,eax:0,ebx:0,ecx:0,edx:0,esi:0,edi:0},calls=[];
  let retired=false,active=true,thread=1,guard=0,fenced=false;
  const put=(addr,value)=>{for(let i=0;i<4;i++)words.set(addr+i,(value>>>(8*i))&255);};
  const bytes=(addr,hex)=>{for(let i=0;i<hex.length/2;i++)words.set(addr+i,parseInt(hex.slice(2*i,2*i+2),16));};
  const get=addr=>{let n=0;for(let i=0;i<4;i++){a(words.has(addr+i),'unmapped mock '+(addr+i).toString(16));n+=words.get(addr+i)*2**(8*i);}return n>>>0;};
  v.setUint32(256,base,true);v.setUint32(260,0xba000,true);v.setUint32(512,2,true);v.setUint32(516,7,true);
  put(base+0x3c,0x80);put(base+0x80,0x4550);put(base+0x80+52,0x10000000);
  for(const [offset,hex] of [[0x237da,'8a4510894e2c'],[0x23b00,'558bec6aff'],[0x23b6c,'8b45088b08894e348930897e30']])bytes(base+offset,hex+'000000');
  const e={memory,get_current_thread_id:()=>thread,get_dbg_tier_guard:()=>guard,get_dll_table:()=>256,get_dll_lifecycle_table:()=>512,get_dll_lifecycle_stride:()=>8,get_dll_count:()=>1,
    guest_to_wasm:addr=>words.has(addr)?4096+(addr%0x1000):0xf0,guest_read32:get,set_trace_eip_range:(...args)=>calls.push(args)};
  for(const n of Object.keys(regs))e['get_'+n]=()=>regs[n];
  // Signature readers can cross a mock translation boundary; actual test sites do not.
  const owner={slot:0,endpointIdentity:21,current:()=>active?e:null,retired:()=>retired,canSettle:()=>!fenced};
  const binding={runtimeBase:base,endpointIdentity:21,nonce:'a'.repeat(48)};
  return {e,owner,binding,base,put,regs,calls,words,v,retire:()=>retired=true,replace:()=>active=false,setGuard:n=>guard=n,setThread:n=>thread=n,setFence:n=>fenced=n};
}
let cases=0;
const h=fixture(),t=create(h.e,h.binding,h.owner);a.deepEqual(h.calls,[[1,h.base+0x23730,h.base+0x23b89]]);cases++;
const flag=0x30003000,object=0x30004000,hash=0x1234566b;
for(const [off,val] of [[0,0x2005c038],[4,123],[0x28,27],[0x2c,hash],[0x30,0],[0x34,0]])h.put(flag+off,val);
h.put(h.regs.esp,h.base+0x23804);h.put(h.regs.esp+4,flag);Object.assign(h.regs,{eip:h.base+0x23b00,ecx:object});
const before=new Map(h.words);t.capture(h.regs.eip);a.deepEqual(h.words,before);a.equal(t.snapshot().records[0].flag,flag);a.equal(t.snapshot().records[0].returnVA,h.base+0x23804);cases++;
Object.assign(h.regs,{eip:h.base+0x23b6c,esi:flag,edi:object});h.put(h.regs.ebp+8,object+0x28+43*4);h.put(object+0x28+43*4,0);t.capture(h.regs.eip);a.equal(t.snapshot().records[1].bucket,43);a.equal(t.snapshot().records[1].hash,hash);cases++;
Object.assign(h.regs,{eip:h.base+0x237da,ecx:hash});h.put(h.regs.ebp+8,object);h.put(h.regs.ebp+4,h.base+0x100);t.capture(h.regs.eip);a.equal(t.snapshot().records[2].producedHash,hash);cases++;
const copy=t.snapshot();copy.records[0].hash=0;a.equal(t.snapshot().records[0].hash,hash);t.capture(h.base+1);a.equal(t.snapshot().records.length,3);cases++;
h.put(h.regs.ebp+8,0);t.capture(h.regs.eip);a.equal(t.snapshot().records[3].base,0);a.equal(t.snapshot().failed,false);cases++;
for(let i=4;i<16;i++)t.capture(h.regs.eip);a.equal(t.snapshot().records.length,16);a.equal(t.snapshot().reason,'record-cap');t.settle();a.deepEqual(h.calls.at(-1),[0,0,0]);t.capture(h.regs.eip);a.equal(t.snapshot().records.length,16);cases++;
for(const mutate of [x=>x.binding.endpointIdentity++,x=>x.binding.nonce='bad',x=>x.owner.slot=1,x=>x.setGuard(1),x=>x.v.setUint32(516,0,true),x=>x.put(x.base+0x23b00,0)]){const f=fixture();mutate(f);a.throws(()=>create(f.e,f.binding,f.owner));cases++;}
for(const mutate of [x=>x.retire(),x=>x.replace(),x=>x.v.setUint32(516,8,true),x=>x.setThread(2)]){const f=fixture(),s=create(f.e,f.binding,f.owner);f.regs.eip=f.base+0x23b00;mutate(f);s.capture(f.regs.eip);a.equal(s.snapshot().failed,true);a.equal(s.snapshot().reason,'capture-error');a(s.snapshot().records[0].error.stack);cases++;}
{const f=fixture(),s=create(f.e,f.binding,f.owner),ordinary=s.snapshot();s.invalidate('retired');a.equal(s.snapshot().failed,true);a.equal(f.calls.length,1);a.equal(ordinary.pairedCallReturn,false);cases++;}
{const old=Date.now;let time=100;Date.now=()=>time;try{const f=fixture(),s=create(f.e,f.binding,f.owner);time=60100;s.expire();a.equal(s.snapshot().reason,'deadline');a.deepEqual(f.calls.at(-1),[0,0,0]);}finally{Date.now=old;}cases++;}
// Expiry with no matching site and while reserved: no export setter until a
// safe owning boundary; invalidated retirement never touches exports.
{const old=Date.now;let time=100;Date.now=()=>time;try{
 const f=fixture(),s=create(f.e,f.binding,f.owner);f.setFence(true);time=60100;
 s.capture(f.base+1);s.expire();a.equal(s.snapshot().records.length,0);a.equal(s.snapshot().pendingStop,true);a.equal(f.calls.length,1);
 f.setFence(false);s.expire();a.equal(s.snapshot().pendingStop,false);a.deepEqual(f.calls.at(-1),[0,0,0]);
 const g=fixture(),u=create(g.e,g.binding,g.owner);time=120100;g.retire();u.invalidate('retirement');u.expire();a.equal(g.calls.length,1);
}finally{Date.now=old;}cases++;}
// Exercise the exact installed Worker import wrapper: same args/result/error,
// synchronous capture before delegation, no request to a page's idle instance.
const source=fs.readFileSync(require.resolve('../lib/guest-worker'),'utf8');
const start=source.indexOf('      const ordinaryEipLog ='),end=source.indexOf('      stats = built.stats;',start);a(start>=0&&end>start);
const order=[],env={built:{imports:{host:{log_eip:(...args)=>{order.push(['ordinary',...args]);return 71;}}}},deusexFlagOrigin:{capture:x=>order.push(['capture',x])}};
vm.runInNewContext(source.slice(start,end),env);a.equal(env.built.imports.host.log_eip(17,9),71);a.deepEqual(order,[['capture',17],['ordinary',17,9]]);cases++;
// Run the actual queued boundary around an awaited command. No timer or
// bypass handler may settle exports while that command still owns them.
(async()=>{
 const old=Date.now;let time=100;Date.now=()=>time;
 try {
  const f=fixture(),trace=create(f.e,f.binding,f.owner);let finish;
  const pending=new Promise(resolve=>finish=resolve);
  const ctx={deusexFlagOrigin:trace,writerView:null,writerCpu:0,writerActive:()=>false,
    writerEnrollment:null,executeLocalCommand:()=>pending,drainCallbackObservation:()=>{},settledExportsReply:null};
  const from=source.indexOf('async function executeCommand(msg) {'),to=source.indexOf('function executeLocalCommand(msg)',from);
  vm.runInNewContext(source.slice(from,to),ctx);
  const running=ctx.executeCommand({t:'slice'});time=60100;
  await Promise.resolve();a.equal(f.calls.length,1,'no expiry setter during await');
  f.setFence(true);finish();await running;a.equal(f.calls.length,1,'reserved boundary defers setter');
  f.setFence(false);await ctx.executeCommand({t:'slice'});a.deepEqual(f.calls.at(-1),[0,0,0]);cases++;
  ctx.deusexFlagOrigin=null;await ctx.executeCommand({t:'slice'});cases++;
 } finally {Date.now=old;}
 console.log('PASS '+cases+' fixed owning XFlag trace controls');
})().catch(error=>{console.error(error);process.exitCode=1;});
