'use strict';
// A paid USER timer pump must be able to finish work before the next period.
// This executes authored x86 through the production interpreter and public APIs.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {createServiceClock}=require('../lib/batch-clock');
const {createHostImports}=require('../lib/host-imports');
const regions=require('../lib/region-map.generated');
const apis=require('../src/api_table.json');
const {APPS}=require('../lib/apps');
const {defaultCpuBlocksPerSecond,defaultCliClockMode}=require('../lib/startup-clock');
const u32=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24];
async function probe(rate){
 const clock=createServiceClock(rate),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
 const ctx={getMemory:()=>memory.buffer,guestNowMs:()=>clock.getTicks(),resourceJson:{menus:{},dialogs:{},strings:{},bitmaps:{}}};
 const imports=createHostImports(ctx);Object.assign(imports.host,{memory,log(){},log_i32(){},check_input(){return 0;}});clock.wrapImports(imports.host);
 const raw=await WebAssembly.instantiate(fs.readFileSync('build/wine-assembly.wasm'),imports);
 const instance=clock.wrapInstance(raw.instance),e=ctx.exports=instance.exports;
 const thunk=0x7500000,stack=0x510000,msg=0x520000,work=0x402000,h=0x10001,names=['SetTimer','PeekMessageA','KillTimer'];
 e.init_thread(0,0x400000,0x400000,0x600000,thunk,thunk+names.length*8,names.length,0);e.set_current_thread_id(1);
 const dv=new DataView(memory.buffer),wa=p=>e.guest_to_wasm(p)>>>0;
 const put=(p,v)=>dv.setUint32(wa(p),v>>>0,true),read=p=>dv.getUint32(wa(p),true);
 names.forEach((name,i)=>dv.setUint32(regions.BASE.THUNK_BASE+i*8+4,apis.find(a=>a.name===name).id,true));
 new Uint8Array(memory.buffer).set([0xb9,...u32(30000),0x49,0x75,0xfd,0xc3],wa(work));
 e.set_hwnd_base(h+1);e.wnd_table_set(h,0);e.wnd_set_style_export(h,0x10000000);
 function run(p,args=[]){
  [0,...args].forEach((v,i)=>put(stack+4*i,v));e.clear_yield();e.set_esp(stack);e.set_eip(p);e.run(100000);
  assert.equal(e.get_eip(),0,'finite authored return');assert.equal(e.get_esp(),stack+4*(args.length+1),'stdcall balance');return e.get_eax();
 }
 const api=(n,args)=>run(thunk+names.indexOf(n)*8,args),peek=()=>api('PeekMessageA',[msg,0,0,0,1]);
 for(let n=0;peek();n++)assert(n<32,'startup drain');
 api('SetTimer',[h,1,50,0]);
 let timers=0,empty=false;
 for(let n=0;n<12;n++){
  run(work);if(!peek()){empty=true;break;}assert.equal(read(msg+4),0x113);assert.equal(read(msg+8),1);timers++;
 }
 const blocks=clock.retiredBlocks();assert(blocks>0n);assert.equal(clock.getTicks(),Number(blocks*1000n/BigInt(rate)),'every interpreted block charged');
 const now=clock.getTicks();for(let n=0;n<100;n++)assert.equal(clock.getTicks(),now,'reads cannot advance time');
 if(empty){
  const deadline=dv.getUint32(regions.BASE.TIMER_TABLE+12,true)+50;let fired=false;
  for(let n=0;n<32;n++){
   run(work);const due=clock.getTicks()>=deadline,got=peek();assert.equal(!!got,due,'unchanged 50ms deadline');
   if(got){assert.equal(read(msg+4),0x113);assert.equal(read(msg+8),1);fired=true;break;}
  }assert(fired,'CPU capacity cannot suppress due timers');
 }else assert.equal(timers,12,'old capacity keeps every query occupied');
 api('KillTimer',[h,1]);assert.equal(peek(),0,'ordinary cancellation still works');
 return empty;
}
(async()=>{
 assert.equal(await probe(5000),false,'old CPU cannot exhaust paid timer work');
 const app=APPS.aoe1;
 assert.equal(defaultCliClockMode({appTickMsPerBatch:app.cliTickMsPerBatch,startupClock:app.startupClock}),'service');
 assert.equal(await probe(defaultCpuBlocksPerSecond({appCpuBlocksPerSecond:app.cliCpuBlocksPerSecond})),true,'registered CPU must finish work before the next unchanged timer period');
 console.log('PASS AoE Trial paid USER timer work and unchanged deadlines');
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
