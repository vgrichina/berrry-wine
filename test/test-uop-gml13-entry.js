'use strict';
// Original guest bytes exercise Windows98 emulator helper semantics only.
const assert=require('node:assert/strict'),fs=require('node:fs');
// Optional argv[2] selects the immutable baseline module for the red control.
const f=require('./test-delphi-fold');
const I1=0x4aee54,OPT=0x766ffdb7;
const dv=v=>new DataView(v.e.memory.buffer);
function state(v){const e=v.e;return{regs:f.REGS.map(r=>e['get_'+r]()>>>0),eip:e.get_eip()>>>0,flags:e.uop_flags(),af:e.uop_af(),steps:e.get_steps(),counter:dv(v).getUint32(v.g2w(f.CNT),true),history:[e.get_dbg_prev_eip(),e.get_dbg_prev2_eip()],halt:e.get_last_run_halt(),yield:e.get_yield_reason(),buffer:Buffer.from(v.mem.subarray(v.g2w(f.BUF),v.g2w(f.BUF)+0x2000)),stack:Buffer.from(v.mem.subarray(v.g2w(f.STACK-0x100),v.g2w(f.STACK+0x40)))};}
function seed(v,c,at,n){f.layoutBuf(v,c.buf);v.mem.fill(0xa7,v.g2w(f.STACK-0x100),v.g2w(f.STACK+0x40));dv(v).setUint32(v.g2w(f.CNT),n,true);for(const r of f.REGS)v.e['set_'+r](r==='esp'?f.STACK:0);dv(v).setUint32(v.g2w(f.STACK),0,true);v.e.set_steps(256);v.e.set_eip(at);}
function services(v,pc){const out=[],d=dv(v),end=d.getUint32(pc+12,true);for(let p=pc+64;p+24<=end;p+=4)if(d.getUint32(p,true)===151&&d.getUint32(p+4,true)===13&&d.getUint32(p+8,true)===I1)out.push(p);return out;}
async function main(){
 if(!fs.existsSync(f.EXE)){console.log('SKIP: Spelunky original fixture absent');process.exitCode=77;return;}
 const image=f.peImage(f.EXE);
 async function makePair(){const out=[];for(let i=0;i<2;i++){const v=await f.delphiInstance(image,true,true,undefined,process.argv[2]);v.e.set_uop(i);v.e.set_uop_opt(OPT);out.push(v);}return out;}
 let pair=await makePair(),[control,variant]=pair;
 const cases=f.CASES.filter(c=>c.entry===I1);
 const base=cases.find(c=>c.name.includes('[0]'));
 for(const index of [-2147483648,2147483647])cases.push({...base,name:'inst1 extreme '+index,regs:{...base.regs,edx:index,ecx:0x76543210,ebx:0x12345678,esi:0x23456789,edi:0x3456789a,ebp:0x456789ab}});
 let slot=0,cuts=0,runs=0;
 for(const c of cases){
  // Raw uop_run deliberately bypasses ordinary dispatch initialization.
  // Keep its diagnostic budget/guard probes out of the next ordinary scope.
  if(slot){pair=await makePair();[control,variant]=pair;}
  const at=f.DRV+0x50000+slot++*0x100,bytes=f.driverBytes(at,c);
  for(const v of pair)v.mem.set(bytes,v.g2w(at));
  const pc=variant.e.uop_compile(at)>>>0;assert.ok(pc,c.name+': compiles');
  const svc=services(variant,pc);assert.ok(svc.length,c.name+': compiler emitted plain GML13 service');
  variant.e.uop_install(at,pc);
  const before=variant.e.uop_dfold_stat(0);
  for(const v of pair)seed(v,c,at,3);
  const a=f.call(control,at,{}),b=f.call(variant,at,{});
  assert.deepEqual(b,a,c.name+': exact completed work');assert.deepEqual(state(variant),state(control),c.name+': full stack and dispatch state');
  const accepted=variant.e.uop_dfold_stat(0)-before;assert.ok(accepted>=3,c.name+': actually completed inside program');runs+=accepted;
  seed(control,c,at,2);const full=f.call(control,at,{}).blocks;
  for(const budget of new Set([...Array.from({length:full+1},(_,i)=>i+1),255,256,257,511,512,513])){
   for(const v of pair){seed(v,c,at,2);v.e.run(budget);}
   assert.deepEqual({...state(variant),blocks:variant.e.get_last_run_blocks()},{...state(control),blocks:control.e.get_last_run_blocks()},c.name+': linked return cut '+budget);cuts++;
  }
  // Enter the compiler-produced service itself with an unpredicted return.
  // It must use the existing EXITR rather than any assumed return candidate.
  const alt=at+0xf0;for(const v of pair)v.mem[v.g2w(alt)]=0xc3;
  for(const budget of [0,1,2,3,4,5,6,7]){
   seed(variant,c,I1,1);for(const [r,n]of Object.entries(c.regs))variant.e['set_'+r](n>>>0);
   dv(variant).setUint32(variant.g2w(f.STACK),alt,true);
   const beforeState=state(variant),count=variant.e.uop_dfold_stat(0),decl=variant.e.uop_dfold_stat(2);
   const remaining=variant.e.uop_run(svc[0],budget),cost=c.regs.edx<0?1:5;
   if(budget<cost){assert.equal(remaining,budget,c.name+': decline keeps budget');assert.equal(variant.e.uop_dfold_stat(2),decl+1);const after=state(variant);delete beforeState.eip;delete after.eip;assert.deepEqual(after,beforeState,c.name+': declined service untouched');assert.equal(variant.e.get_eip(),I1);}
   else{assert.equal(variant.e.uop_dfold_stat(0),count+1);assert.equal(variant.e.get_esp(),f.STACK+4);assert.equal(variant.e.get_eip(),alt,c.name+': EXITR target');assert.equal(remaining,Math.max(0,budget-cost-1),c.name+': exact EXITR charge');}
   cuts++;
  }
  for(const guard of ['epoch','callstack','terminal','committed-return','callback-feed','null-return']){
   seed(variant,c,I1,1);for(const [r,n]of Object.entries(c.regs))variant.e['set_'+r](n>>>0);
   dv(variant).setUint32(variant.g2w(f.STACK),guard==='null-return'?0:alt,true);
   const epoch=dv(variant).getUint32(svc[0]+12,true);
   if(guard==='epoch')dv(variant).setUint32(svc[0]+12,epoch+1,true);
   if(guard==='callstack')variant.e.set_callstack_enabled(1);
   if(guard==='terminal')variant.e.configure_terminal_transfer(1,I1);
   if(guard==='committed-return')variant.e.configure_committed_returns(1,I1,alt,1);
   if(guard==='callback-feed')assert.equal(variant.e.callback_feed_arm(1),1);
   const beforeState=state(variant),count=variant.e.uop_dfold_stat(0),outs=variant.e.uop_dfold_stat(1);
   const left=variant.e.uop_run(svc[0],100),after=state(variant);
   assert.equal(left,100);assert.equal(variant.e.uop_dfold_stat(0),count);assert.equal(variant.e.uop_dfold_stat(1),outs+1);
   delete beforeState.eip;delete after.eip;assert.deepEqual(after,beforeState,c.name+': '+guard+' leaves state untouched');assert.equal(variant.e.get_eip(),I1);
   dv(variant).setUint32(svc[0]+12,epoch,true);variant.e.set_callstack_enabled(0);variant.e.configure_terminal_transfer(0,0);variant.e.configure_committed_returns(1,0,0,0);variant.e.callback_feed_close();
  }
  console.log('PASS '+c.name+': accepted='+accepted+' every linked/EXITR budget and guards');
 }
 // Default-clock helpers do not consume the branch-clock service cost.
 // Long repeated work crosses the existing 256-entry dispatch quantum.
 pair=await makePair();[control,variant]=pair;
 for(const v of pair)v.e.set_branch_clock(0);
 for(const c of cases){
  const at=f.DRV+0x70000+slot++*0x100;
  for(const v of pair)v.mem.set(f.driverBytes(at,c),v.g2w(at));
  const pc=variant.e.uop_compile(at)>>>0;assert.ok(pc);variant.e.uop_install(at,pc);
  for(const v of pair)seed(v,c,at,300);
  const before=variant.e.uop_dfold_stat(0),a=f.call(control,at,{}),b=f.call(variant,at,{});
  assert.deepEqual(b,a,c.name+': default-clock completed work');
  assert.deepEqual(state(variant),state(control),c.name+': default-clock quantum/stack');
  assert.ok(variant.e.uop_dfold_stat(0)>before,c.name+': default clock actually accepted');
  for(const budget of [...Array.from({length:32},(_,i)=>i+1),255,256,257,511,512,513]){
   for(const v of pair){seed(v,c,at,300);v.e.run(budget);}
   assert.deepEqual({...state(variant),blocks:variant.e.get_last_run_blocks()},{...state(control),blocks:control.e.get_last_run_blocks()},c.name+': default-clock cut '+budget);cuts++;
  }
  console.log('PASS '+c.name+': default clock 300 calls/quantum cuts');
 }
 // Other GML ids remain excluded from service compilation.
 for(const c of f.CASES.filter(c=>c.name.startsWith('inst2'))){const at=f.DRV+0x60000+slot++*0x100;for(const v of pair)v.mem.set(f.driverBytes(at,c),v.g2w(at));const n=variant.e.uop_dfold_stat(3);variant.e.uop_compile(at);assert.equal(variant.e.uop_dfold_stat(3),n,c.name+': remains threaded');}
 const records=variant.e.uop_dfold_stat(3);variant.e.uop_compile(I1);assert.equal(variant.e.uop_dfold_stat(3),records,'helper head remains threaded');
 console.log('PASS GML13 in-program: accepted='+runs+' cuts='+cuts+'; no CPU claim');
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1;});
