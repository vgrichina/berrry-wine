'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {MiniPe}=require('./helpers/mini-pe');
const {create}=require('./helpers/populous-init-writer-5976.cjs');
function fixture({hold=false}={}){
  const p=new MiniPe({imports:{'KERNEL32.dll':['CreateThread','Sleep','ExitProcess']}});
  const buf=values=>{const b=Buffer.alloc(values.length*4);values.forEach((v,i)=>b.writeUInt32LE(v>>>0,i*4));return b;};
  const object=p.data('object',buf([0x12345678,0,0,0,0,0,0,0,17,29,0,0,0,0,0,0,640,480,0,0]));
  const dimensions=p.data('dimensions',Buffer.from([128,2,224,1])),tid=p.data('tid',4),done=p.data('done',4);
  const call=(name,args)=>{[...args].reverse().forEach(a=>p.push(a));p.callImport(name);};
  p.label('entry');p.push(tid);p.push(0);p.push(0);p.pushLabel('worker');p.push(0);p.push(0);p.callImport('CreateThread');
  call('Sleep',[10]);p.call('fixed');p.label('fixedOuterReturn');p.call('center');p.label('centerOuterReturn');p.movEax(1);p.storeEax(done);
  if(hold){p.label('hold');call('Sleep',[100]);p.jmp('hold');}else call('ExitProcess',[37]);
  p.label('worker');call('Sleep',[10000]);p.ret(4);
  p.label('fixed');p._b(0x83,0xec,8,0xb8);p._d(100);p._b(0x89,0x04,0x24,0x89,0x44,0x24,4,0x54);p.call('wrapper');p.label('fixedReturn');p._b(0x83,0xc4,12);p.ret();
  p.label('center');p._b(0x83,0xec,8);
  // Independent signed WORD /2 calculation in guest code.
  for(const [a,offset] of [[dimensions,0],[dimensions+2,4]]){p._b(0x0f,0xbf,0x05);p._d(a);p._b(0x99,0x2b,0xc2,0xd1,0xf8,0x89,0x44,0x24,offset);}
  p._b(0x54);p.call('wrapper');p.label('centerReturn');p._b(0x83,0xc4,12);p.ret();
  p.label('wrapper');p._b(0x90,0x90,0x90,0x90,0x90,0x90,0x55,0x8b,0xec,0x83,0xec,24,0xff,0x75,8,0xb9);p._d(object);p.call('setter');p.label('setterReturn');p._b(0x8b,0xe5,0x5d);p.ret();
  p.label('setter');p._b(0x8b,0x44,0x24,4,0x83,0xec,8,0x56,0x8b,0x10,0x8b,0xf1,0x8b,0x40,4,0x89,0x54,0x24,4,0x8d,0x54,0x24,4,0x89,0x44,0x24,8,0x52);p.call('clamp');p.label('clampReturn');p._b(0x5e,0x83,0xc4,8);p.ret(4);
  p.label('clamp');p._b(0x56,0x57,0x8b,0x7c,0x24,12,0x8b,0xf1,0x8b,0x0f,0x8b,0x47,4);p.label('store');p._b(0x89,0x4e,0x20,0x89,0x46,0x24,0x5f,0x5e);p.ret(4);
  const bytes=p.build('entry'),base=0x400000+bytes.readUInt32LE(0x68),pc=n=>base+p.labels.get(n)-p.labels.get('entry');
  const config={entry:pc('fixed'),object,vtable:0x12345678,wrapper:pc('wrapper'),store:pc('store'),clampReturn:pc('clampReturn'),setterReturn:pc('setterReturn'),dimensions:[dimensions,dimensions+2],sources:[{kind:'fixed',entry:pc('fixed'),wrapperReturn:pc('fixedReturn'),outerReturn:pc('fixedOuterReturn')},{kind:'center',entry:pc('center'),wrapperReturn:pc('centerReturn'),outerReturn:pc('centerOuterReturn')}]};
  return {bytes,config,done,tid};
}
async function actual(wasm){
  const {ThreadManager}=require('../lib/thread-manager'),{createHostImports}=require('../lib/host-imports'),{checkLoadPeEntry}=require('../lib/process-boot');
  const module=new WebAssembly.Module(fs.readFileSync(wasm)),spec=fixture(),runs=[];
  for(const mode of ['off','on','wrong-frame','invalid-point','stale','cap']){
    const memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});let tm,exit=null;
    function imports(){const ctx={getMemory:()=>memory.buffer,onExit:c=>{exit=c;}},imp=createHostImports(ctx);imp.host.memory=memory;
      Object.assign(imp.host,{create_thread:(...a)=>tm.createThread(...a),wait_single:(...a)=>tm.waitSingle(...a),exit_thread:c=>tm.exitThread(c)});imp.__setInstance=i=>{ctx.exports=i.exports;};return imp;}
    const imp=imports(),main=new WebAssembly.Instance(module,imp);imp.__setInstance(main);const e=main.exports;
    new Uint8Array(memory.buffer).set(spec.bytes,e.get_staging());checkLoadPeEntry(e.load_pe(spec.bytes.length));
    tm=new ThreadManager(module,memory,main,imports,{});tm._log=()=>{};
    let negative=false;
    const bank=new Proxy({...e},{get:(o,k)=>negative&&mode==='wrong-frame'&&k==='get_ebp'?()=>o.get_ebp()+4:
      negative&&mode==='invalid-point'&&k==='guest_to_wasm'?a=>a===(o.get_ebp()>>>0)+12?0:o.guest_to_wasm(a):
      negative&&mode==='stale'&&k==='get_current_thread_id'?()=>2:o[k]});
    const bankInstance={exports:bank};tm.mainInstance=bankInstance;
    const diagnostic=create({enabled:mode!=='off',manager:tm,config:spec.config,maxResumes:mode==='cap'?1:4});
    if(mode!=='off')e.set_bp(spec.config.entry);
    let injected=false,capError=null;
    try{
      for(let n=0;n<2000&&exit===null;n++){
        if(e.get_yield_reason()===1)tm.checkMainYield();
        if(!e.get_yield_reason())e.run(50);
        if(e.get_last_run_halt()===5){
          if((e.get_eip()>>>0)===spec.config.entry)diagnostic.boundary(bank);
          else {
            // Negative read facades never mutate guest memory or registers.
            negative=true;
            try{diagnostic.sample(bank);}catch(x){capError=x.message;}
            injected=true;
          }
        }
        await tm.spawnPending();tm.runSlice(10);
        if(capError)break;
      }
      const state=diagnostic.close();assert.deepEqual(state,diagnostic.close());
      assert.equal(e.get_watch_addr(),0);assert.equal(e.get_bp_addr(),0);
      for(const t of tm.threads.values())assert.equal(t.instance.exports.get_watch_addr(),0);
      if(mode==='off'){assert.equal(exit,37);assert.equal(state.resumes,0);assert.equal(state.captures.length,0);}
      if(mode==='on'){
        assert.equal(exit,37);assert.equal(state.captures.length,2);assert.equal(state.resumes,3);assert.equal(state.reason,null);
        assert.deepEqual(state.captures.map(r=>[r.hit.old,r.hit.value]),[[17,100],[100,320]]);
        assert.deepEqual(state.captures.map(r=>r.derived.point),[[100,100],[320,240]]);
        for(const r of state.captures){assert(r.derived.valid);assert.deepEqual(r.derived.dimensions,[640,480]);assert.equal(r.hit.previousInstruction,spec.config.store);assert.equal(r.raw.frameWords.length,6);}
        assert([...tm.threads.values()].some(t=>t.state==='active'&&t.instance.exports.get_current_thread_id()===2));
      }
      if(mode==='stale')assert.equal(state.reason,'stale main instance');
      if(mode==='wrong-frame')assert.equal(state.reason,'wrong wrapper frame');
      if(mode==='invalid-point')assert.equal(state.reason,'unmapped point/frame');
      if(mode==='cap')assert.equal(capError,'total resume cap');
      runs.push({mode,exit,state,capError});
    }finally{diagnostic.close();tm.closeNamedEventAuthority();}
  }
  console.log(JSON.stringify({pass:true,gate:'checked PE initialization only; zero input',runs}));
}
module.exports={fixture};
if(require.main===module)actual(process.argv.find(a=>a.startsWith('--wasm='))?.slice(7)||'build/wine-assembly.wasm').catch(e=>{console.error(e);process.exitCode=1;});
