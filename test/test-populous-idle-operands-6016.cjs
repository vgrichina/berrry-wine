'use strict';
const assert = require('node:assert/strict'), fs = require('node:fs');
const {MiniPe} = require('./helpers/mini-pe');
const {create, predicate} = require('./helpers/populous-idle-operands-6016.cjs');
function fixture({hold = false, many = false} = {}) {
  const p = new MiniPe({imports: {'KERNEL32.dll': ['CreateThread','Sleep','ExitProcess'], 'WINMM.dll': ['timeGetTime']}});
  const word = v => { const b=Buffer.alloc(4); b.writeUInt32LE(v >>> 0); return b; };
  const tableBytes=Buffer.alloc(24);tableBytes.writeUInt32LE(5000,16);
  const saved=p.data('saved',word(9)),mode=p.data('mode',word(7)),screen=p.data('screen',4),flags=p.data('flags',4),done=p.data('done',4),tid=p.data('tid',4),count=p.data('count',4),table=p.data('table',tableBytes);p.dataLabel('table',20,'callback');
  const put=(a,v)=>{p.movEax(v);p.storeEax(a);};
  const clock=label=>{p.callImport('timeGetTime');p.label(label);};
  const sleep=n=>{p.push(n);p.callImport('Sleep');};
  p.label('entry');p.push(tid);p.push(0);p.push(0);p.pushLabel('worker');p.push(0);p.push(0);p.callImport('CreateThread');sleep(10);
  p.call('init');p.label('initAfter');p.call('refresh');p.label('refreshAfter');
  const cases=hold ? [[0,7,0,0]] : [[820001,7,0,0],[820000,7,1,0],[819999,7,0,0],[0xfffffff0,7,1,0],[820001,2,0,0],[820001,7,2,0],[820001,7,0,128]];
  for(const [s,m,sc,f] of (many?Array.from({length:24},()=>cases[0]):cases)) {
    put(mode,m);put(screen,sc);put(flags,f);put(saved,s);
    if(hold){p.callImport('timeGetTime');p._b(0x2d);p._d(180001);p.storeEax(saved);}
    p.call('decide');
    // Unrelated real calls precede the matching cap and break a deliberately
    // constant-clock polling loop; no clock/scheduler primitive is disabled.
    p.callImport('timeGetTime');
  }
  put(done,1);
  if(hold){p.label('hold');sleep(100);p.jmp('hold');}else{p.push(37);p.callImport('ExitProcess');}
  p.label('worker');p.call('decoy');p.call('decide');sleep(100000);p.ret(4);
  p.label('decoy');clock('wrongReturn');p.ret();
  p.label('init');p._b(0x56);clock('initialReturn');p._b(0x5e);p.storeEax(saved);p.ret();
  p.label('refresh');clock('refreshReturn');p.storeEax(saved);p.jmp('refreshStored');p.label('refreshStored');p.ret();
  p.label('decide');
  p._b(0x80,0x3d);p._d(mode);p._b(7);p.jnz('end');
  p._b(0xf6,0x05);p._d(flags);p._b(128);p.jnz('end');
  p.loadEax(screen);p.cmpEax(1);p._b(0x0f,0x87);p._rel('end');
  clock('compareReturn');p._b(0x8b,0x0d);p._d(saved);p._b(0x81,0xc1);p._d(180000);p._b(0x3b,0xc8,0x0f,0x83);p._rel('skip');
  p.label('taken');p.push(0);p.call('destination');p.label('branchReturn');p._b(0x83,0xc4,4);p.jmp('end');p.label('skip');p._b(0x90);p.label('end');p.ret();
  p.label('destination');p.push(10);p.call('select');p.label('selectReturn');p._b(0x83,0xc4,4);p.ret();
  p.label('select');p.incMem(count);p.ret();p.label('callback');p.ret();
  const bytes=p.build('entry'),entry=0x400000+bytes.readUInt32LE(0x68),pc=n=>entry+p.labels.get(n)-p.labels.get('entry');
  const codeAt=bytes.readUInt32LE(0x68)-0x1000+0x200;
  const code=(n,len)=>({pc:pc(n),bytes:Array.from(bytes.subarray(codeAt+p.labels.get(n),codeAt+p.labels.get(n)+len))});
  const config={imageBase:0x400000,saved,mode,screen,flags,returns:['initialReturn','refreshReturn','compareReturn'].map(pc),refreshAfter:pc('refreshStored'),taken:pc('taken'),skipped:pc('skip'),destination:pc('destination'),select:pc('select'),branchReturn:pc('branchReturn'),selectReturn:pc('selectReturn'),table,code:[code('initialReturn',7),code('compareReturn',14)]};
  return {bytes,config,done,count,tid};
}
async function actual(wasm) {
  const {ThreadManager}=require('../lib/thread-manager'),{createHostImports}=require('../lib/host-imports'),{checkLoadPeEntry}=require('../lib/process-boot');
  const module=new WebAssembly.Module(fs.readFileSync(wasm)),runs=[];
  for(const mode of ['off','on','cap','stale','wrong-return']) {
    const spec=fixture({many:mode==='cap'}),memory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});let tm,exit=null,diag,e,clockReads=0,stale=false;
    function imports(){const ctx={getMemory:()=>memory.buffer,guestNowMs:()=>{clockReads++;return 1000000+(mode==='cap'?clockReads:0);},onExit:c=>{exit=c;}},imp=createHostImports(ctx);imp.host.memory=memory;
      Object.assign(imp.host,{create_thread:(...a)=>tm.createThread(...a),wait_single:(...a)=>tm.waitSingle(...a),exit_thread:c=>tm.exitThread(c)});imp.__setInstance=i=>{ctx.exports=i.exports;};return imp;}
    const imp=imports();
    // Stable forwarding functions are captured by the actual WebAssembly instance.
    const host={};for(const k of ['log','log_i32','log_api_exit','log_eip']){host[k]=imp.host[k];imp.host[k]=function(...a){return Reflect.apply(host[k],this,a);};}
    const main=new WebAssembly.Instance(module,imp);e=main.exports;imp.__setInstance(main);new Uint8Array(memory.buffer).set(spec.bytes,e.get_staging());checkLoadPeEntry(e.load_pe(spec.bytes.length));
    tm=new ThreadManager(module,memory,main,imports,{});tm._log=()=>{};
    diag=create({enabled:mode!=='off',host,getExports:()=>e,getBuffer:()=>memory.buffer,isMain:x=>!stale&&tm.mainInstance.exports===x,config:mode==='wrong-return'?{...spec.config,returns:spec.config.returns.map(x=>x+1)}:spec.config});diag.bind();if(mode==='stale')stale=true;
    try {
      for(let n=0;n<2000&&exit===null;n++){if(e.get_yield_reason()===1)tm.checkMainYield();if(!e.get_yield_reason())e.run(50);await tm.spawnPending();tm.runSlice(10);}
      const state=diag.close(),before=JSON.stringify(state);host.log_api_exit();host.log_eip(-256);assert.equal(JSON.stringify(diag.snapshot()),before,'zero rows after retirement');
      assert.equal(exit,37,JSON.stringify({mode,yield:e.get_yield_reason(),eip:e.get_eip()>>>0,state}));assert([...tm.threads.values()].some(t=>t.instance.exports.get_current_thread_id()===2));
      assert.equal(e.get_bp_addr(),0);assert.equal(e.get_watch_addr(),0);assert.deepEqual(state.errors,[]);
      if(state.api)assert(Object.values(state.api.restored).every(Boolean));
      const t2=[...tm.threads.values()].find(t=>t.instance.exports.get_current_thread_id()===2).instance.exports;
      const rejected=create({host:{},getExports:()=>t2,getBuffer:()=>memory.buffer,isMain:x=>tm.mainInstance.exports===x,config:spec.config});
      assert.throws(()=>rejected.bind(),/main PE binding/);assert.equal(rejected.close().rows.length,0);
      if(mode==='on'){
        assert.equal(state.rows.length,6);assert.deepEqual(state.rows.slice(2).map(r=>r.branch.taken),[false,false,true,true]);
        // saved820001 => threshold1000001; equal1000000; below999999; wrap179984.
        for(const r of state.rows){assert.equal(r.eax,1000000);assert.equal(r.stdcallDelta,4);assert.equal(r.completedESP,r.entryESP+4);assert.equal(r.tid,1);assert.equal(r.callerReturn.eip,r.returnPC);assert.equal(r.callerReturn.eax,r.eax);assert.equal(r.callerReturn.esp,r.completedESP);}
        assert.equal(state.rows[0].oldSlot,9);assert.equal(state.rows[0].postStore.saved,1000000);assert(state.rows[0].postStore.equalReturnedEAX);
        assert.equal(state.rows[1].oldSlot,1000000);assert(state.rows[1].postStore.equalReturnedEAX);
        for(const r of state.rows.slice(2)){assert(r.callerReturn);assert(r.branch.sameEAX&&r.branch.sameThreshold);if(r.branch.taken){assert.equal(r.selection.index,10);assert.equal(r.selection.tableDelay,5000);assert(r.selection.tableCallback);}}
      }else if(mode==='cap')assert.equal(state.rows.length,16);else assert.equal(state.rows.length,0);
      const registers=x=>Object.fromEntries(['eip','esp','ebp','eax','ebx','ecx','edx','esi','edi','eflags'].map(k=>[k,x['get_'+k]()>>>0]));
      runs.push({mode,exit,state,architecture:{main:registers(e),cooperativeTID2:registers(t2),done:e.guest_read32(spec.done),count:e.guest_read32(spec.count),apiCalls:e.get_api_calls(),clockReads}});
    } finally {diag.close();tm.closeNamedEventAuthority();}
  }
  assert.deepEqual(runs[0].architecture,runs[1].architecture,'same fixture ON/OFF architecture/API/clock results');
  for(const m of [0,2,6,7,8])for(const s of [0,1,2])for(const f of [0,1,127,128,255]) assert.equal(predicate(0,180001,m,s,f).eligible,m===7&&s<2&&!(f&128));
  assert.equal(predicate(0,180000,7,0,0).below,false);assert.equal(predicate(0,180001,7,0,0).below,true);assert.equal(predicate(0,179999,7,0,0).below,false);assert.equal(predicate(0xfffffff0,179985,7,0,0).below,true);
  console.log(JSON.stringify({pass:true,runs}));
}
module.exports={fixture};
if(require.main===module)actual(process.argv.find(a=>a.startsWith('--wasm='))?.slice(7)||'build/wine-assembly.wasm').catch(e=>{console.error(e);process.exitCode=1;});
