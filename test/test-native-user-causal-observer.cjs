'use strict';
// Authored emulated USER queues/keys only. This SAB is trace output, never
// an input-consumption receipt; public MSG results are checked independently.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const crypto = require('node:crypto'), {Worker} = require('node:worker_threads');
const {spawn} = require('node:child_process');
const RPC = require('../lib/guest-rpc');
const {Observer, configuration, snapshot, ABI} = require('../lib/native-user-causal-observer');
const {compileSrcWasm} = require('./compile-src');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
let frozenSources = null;
if(process.env.NATIVE_USER_CAUSAL_GRAPH) {
  const root=path.resolve(__dirname,'..');
  const files=require('../tools/boids-current-runtime.cjs').gitFiles(process.env.NATIVE_USER_CAUSAL_GRAPH);
  for(const file of ['lib/guest-worker.js','lib/native-user-causal-observer.js'])files.set(file,fs.readFileSync(path.join(root,file)));
  frozenSources=[...files].filter(([file])=>/^lib\/.*\.(js|json)$/.test(file))
    .map(([file,bytes])=>[path.join(root,file),bytes.toString()]);
}
const extraWat = `
  (global $test_causal_msg (mut i32) (i32.const 0))
  (global $test_causal_stack (mut i32) (i32.const 0))
  (global $test_causal_peek (mut i32) (i32.const 0))
  (global $test_causal_get (mut i32) (i32.const 0))
  (global $test_causal_spin (mut i32) (i32.const 0))
  (func (export "test_causal_configure") (param $msg i32) (param $stack i32)
      (param $peek i32) (param $get i32) (param $spin i32)
    (global.set $test_causal_msg (local.get $msg))
    (global.set $test_causal_stack (local.get $stack))
    (global.set $test_causal_peek (local.get $peek))
    (global.set $test_causal_get (local.get $get))
    (global.set $test_causal_spin (local.get $spin)))
  ;; Execute loader-resolved public x86 thunks, including their real return
  ;; epilogues. The only native busy loop is outside the completed USER call.
  (func $test_causal_api (export "test_causal_api") (param $entry i32) (param $stack i32) (result i32)
    (local $i i32)
    (global.set $yield_flag (i32.const 0)) (global.set $yield_reason (i32.const 0))
    (i32.store offset=16 (global.get $reg_base) (local.get $stack))
    (global.set $eip (local.get $entry))
    (loop $run
      (call $run (i32.const 2048))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $run (i32.and (i32.lt_u (local.get $i) (i32.const 128))
        (i32.and (i32.ne (global.get $eip) (i32.const 0)) (i32.eqz (global.get $yield_reason))))))
    (i32.load (global.get $reg_base)))
  (func $test_causal_call (export "test_causal_call") (param $api i32) (param $min i32) (param $max i32) (param $remove i32) (result i32)
    (call $gs32 (global.get $test_causal_stack) (i32.const 0))
    (call $gs32 (i32.add (global.get $test_causal_stack) (i32.const 4)) (global.get $test_causal_msg))
    (call $gs32 (i32.add (global.get $test_causal_stack) (i32.const 8)) (i32.const 0))
    (call $gs32 (i32.add (global.get $test_causal_stack) (i32.const 12)) (local.get $min))
    (call $gs32 (i32.add (global.get $test_causal_stack) (i32.const 16)) (local.get $max))
    (call $gs32 (i32.add (global.get $test_causal_stack) (i32.const 20)) (local.get $remove))
    (call $test_causal_api
      (select (global.get $test_causal_get) (global.get $test_causal_peek)
        (i32.eq (local.get $api) (i32.const 1))) (global.get $test_causal_stack)))
  (func (export "test_causal_native_overflow") (local $i i32)
    (loop $loop
      (call $native_user_event (i32.const 90) (local.get $i))
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $loop (i32.lt_u (local.get $i) (i32.const 70)))))
  (func (export "test_causal_spin")
    (call $gs16 (global.get $test_causal_spin) (i32.const 0xfeeb))
    (global.set $eip (global.get $test_causal_spin)))
  (func $test_causal_busy (local $i i32)
    (loop $busy
      (local.set $i (i32.add (local.get $i) (i32.const 1)))
      (br_if $busy (i32.lt_u (local.get $i) (i32.const 300000000)))))
  (func (export "test_causal_cache_busy")
    (drop (call $test_causal_call (i32.const 2) (i32.const 0) (i32.const 0) (i32.const 0)))
    (call $test_causal_busy))
  (func (export "test_causal_get_cache_busy")
    (drop (call $test_causal_call (i32.const 1) (i32.const 0x100) (i32.const 0x100) (i32.const 1)))
    (call $test_causal_busy))
`;

async function run() {
  const bytes = process.env.NATIVE_USER_CAUSAL_MODULE
    ? fs.readFileSync(process.env.NATIVE_USER_CAUSAL_MODULE)
    : compileSrcWasm((file, text) => file === '13-exports.wat' ? text + extraWat : text);
  const module = await WebAssembly.compile(bytes);
  if (process.env.NATIVE_USER_CAUSAL_OUT) fs.writeFileSync(process.env.NATIVE_USER_CAUSAL_OUT, bytes);
  assert(ABI.every(n => WebAssembly.Module.exports(module).some(e => e.name === n)));
  return {bytes,module};
}

async function workerCase(module, sigs, mode, tid = 1) {
  assert(tid >= 1 && tid <= 16);
  const identity = 76 + tid;
  const memory = new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
  const config = configuration(mode === 'output-overflow' ? 8 : 8192);
  const entry=path.resolve(__dirname,'../lib/guest-worker.js');
  const w = frozenSources ? new Worker(`
    const {workerData}=require('node:worker_threads'),Module=require('node:module');
    const sources=new Map(workerData.sources);
    for(const ext of ['.js','.json']) {
      const old=Module._extensions[ext];
      Module._extensions[ext]=(module,file)=>{
        if(!sources.has(file))return old(module,file);
        if(ext==='.json')module.exports=JSON.parse(sources.get(file));
        else module._compile(sources.get(file),file);
      };
    }
    require(workerData.entry);
  `,{eval:true,workerData:{sources:frozenSources,entry}}) : new Worker(entry);
  let seq = 0, requests = 0, polls = 0, token = 0, pendingBlock = null, hwnd = 0;
  let foreground = 0, blockingEnabled = false;
  const pending = new Map(), queue = [], calls = [];
  const table = Object.fromEntries(Object.keys(sigs).map(n => [n,()=>0]));
  Object.assign(table, {
    real_time_ms:()=>Date.now() & 0x7fffffff, get_ticks:()=>100,
    process_ctl:()=>0,
    input_validate:n=>n === 0 ? 0x424e49 : 1,
    input_consumed:()=>1,
    check_input:()=>{ polls++; const v=queue.shift() || 0; token=v?token+1:0; return v; },
    check_input_token:()=>token, check_input_hwnd:()=>hwnd, check_input_lparam:()=>1,
    activate_window:h=>{foreground=h;return 1;}, foreground_window:()=>foreground,
  });
  const broker = RPC.createMainBroker(memory,table,sigs);
  w.on('message', m=>{
    if (m.t === 'rpc') {
      requests++;
      const v=RPC.views(memory,m.slot),name=Object.keys(sigs).sort()[Atomics.load(v.i32,RPC.SLOT.FN)];
      calls.push(name);
      if (blockingEnabled && name === 'check_input' && !pendingBlock) {pendingBlock=m;return;}
      broker.serveRpc(m.slot);
    } else if (m.t === 'calls') broker.serveCalls(m);
    else {const p=pending.get(m.seq ?? 0);if(p){pending.delete(m.seq??0);m.t==='error'?p.reject(Error(m.message||m.error)):p.resolve(m);}}
  });
  w.on('error', e=>{for(const p of pending.values())p.reject(e);});
  const ask = msg => new Promise((resolve,reject)=>{
    const id = msg.t === 'init' ? 0 : ++seq;
    const timer=setTimeout(()=>reject(Error('Worker response timeout '+JSON.stringify(msg))),10000);
    pending.set(id,{resolve:v=>{clearTimeout(timer);resolve(v);},reject:e=>{clearTimeout(timer);reject(e);}});
    w.postMessage({...msg,seq:id});
  });
  const call = (name,args=[])=>ask({t:'callExport',name,args});
  const value = async (name,args=[]) => {
    const r=await call(name,args);assert(!r.missing,name);return r.value >>> 0;
  };
  const readTrace = () => {
    const s=snapshot(config);
    s.records.forEach((r,i)=>assert.equal(r.at(-1),i+1,'only atomically published complete records'));
    return s;
  };
  try {
    await ask({t:'init',module,memory,sigs,slot:tid-1,endpointIdentity:identity,
      ...(mode === 'default-off' ? {} : {nativeUserCausal:config})});
    // A real process load and initialized register/cache arena, never a forged
    // HWND, creator ID, focus global or startup phase. load_pe is checked before
    // any authored code runs; secondary public TIDs use init_thread's slot ABI.
    const fixture=makeFixture(), staging=await value('get_staging');
    new Uint8Array(memory.buffer,staging,fixture.length).set(fixture);
    const loaded=await call('load_pe',[fixture.length]);
    assert(!loaded.missing);checkLoadPeEntry(loaded.value); // retain signed loader failures
    const geometry=[];
    for(const n of ['get_image_base','get_code_start','get_code_end','get_thunk_base','get_thunk_end','get_num_thunks','get_rsrc_rva'])geometry.push(await value(n));
    await call('init_thread',[tid-1,...geometry]);
    await call('set_api_log',[0]);
    const alloc=async n=>{const p=await value('guest_alloc',[n]);assert(p,'authored allocation');return p;};
    const linear=async(p,n)=>new Uint8Array(memory.buffer,await value('guest_to_wasm',[p]),n);
    const str=async s=>{const b=Buffer.from(s+'\0'),p=await alloc(b.length);(await linear(p,b.length)).set(b);return p;};
    const stack=await alloc(16384), sp=stack+12288;
    const frame=new DataView((await linear(sp,128)).buffer,await value('guest_to_wasm',[sp]),128);
    const entries={};
    async function invoke(entry,args=[]) {
      frame.setUint32(0,0,true);args.forEach((v,i)=>frame.setUint32(4+i*4,v,true));
      const answer=await value('test_causal_api',[entry,sp]);
      assert.equal(await value('get_yield_reason'),0,'public API completes');
      assert.equal(await value('get_eip'),0,'public x86 return');
      assert.equal(await value('get_esp'),sp+4+args.length*4,'stdcall cleanup');
      return answer;
    }
    const rd=async p=>await value('guest_read32',[p]);
    const getModule=await rd(iat('GetModuleHandleA')),getProc=await rd(iat('GetProcAddress'));
    const user=await invoke(getModule,[await str('user32.dll')]);
    const kernel=await invoke(getModule,[await str('kernel32.dll')]);
    for(const [library,names] of [[user,['CreateWindowExA','SetFocus','GetFocus','SetForegroundWindow',
      'GetWindowThreadProcessId','IsWindow','ValidateRect','PeekMessageA','GetMessageA','PostMessageA']],
      [kernel,['GetCurrentThreadId','GetTickCount']]])for(const name of names) {
      entries[name]=await invoke(getProc,[library,await str(name)]);assert(entries[name],name);
    }
    const api=(name,...args)=>invoke(entries[name],args);
    assert.equal(await api('GetCurrentThreadId'),tid);
    hwnd=await api('CreateWindowExA',0,await str('STATIC'),await str('Authored USER observer'),
      0x90000000,0,0,100,100,0,0,geometry[0],0);
    assert(hwnd);assert.equal(await api('IsWindow',hwnd),1);
    assert.equal(await api('GetWindowThreadProcessId',hwnd,0),tid);
    await api('SetForegroundWindow',hwnd);await api('SetFocus',hwnd);
    assert.equal(await api('GetFocus'),hwnd);
    await api('ValidateRect',hwnd,0);
    const msg=await alloc(28), spin=await alloc(16);
    await call('test_causal_configure',[msg,sp,entries.PeekMessageA,entries.GetMessageA,spin]);
    for(let i=0;;i++) {
      assert(i<128,'bounded public startup drain');
      if(!await api('PeekMessageA',msg,0,0,0,1))break;
    }
    polls=0;calls.length=0;requests=0;
    const shape=async()=>Array.from(new Uint32Array(memory.buffer,await value('guest_to_wasm',[msg]),4));
    // Ordinary PM_NOREMOVE now retains input in the shared FIFO. The private
    // fallback requires a full ring AND failed overflow allocation. Exercise
    // that real path with owned allocations, not a cache/allocator replacement.
    const pressure=[];
    const privateCache=!['fifo','busy','expiry','native-overflow'].includes(mode);
    if(privateCache) {
      for(let i=0;i<64;i++)assert.equal(await api('PostMessageA',hwnd,0x8001,i,0),1);
      assert.equal(await value('get_post_queue_count'),64,'legitimate owner ring full');
      for(const size of [8*1024*1024,65536,4096,64,16]) {
        let failed=false;
        for(let i=0;i<8192;i++) {
          const p=await value('guest_alloc',[size]);
          if(!p){failed=true;break;}pressure.push(p);
        }
        assert(failed,'finite allocator exhaustion at '+size);
      }
      assert.equal(await value('guest_alloc',[28]),0,'overflow node allocation actually fails');
    }
    const fenceCalls=calls.length;
    broker.publish({tickMs:0x1234});
    if (!['default-off','native-overflow'].includes(mode)) {
      await assert.rejects(ask({t:'nativeUserCausal',action:'arm',endpointIdentity:identity+100,nonce:'0123456789abcdef'}),/mismatched/);
      await ask({t:'nativeUserCausal',action:'arm',endpointIdentity:identity,nonce:'0123456789abcdef'});
      assert.equal(calls.length,fenceCalls,'arming issues no broker RPC');
    }
    if (mode === 'native-overflow') {
      await call('native_user_causal_arm',[0x89abcdef,0x01234567]);
      await call('test_causal_native_overflow');
      assert.equal((await call('native_user_causal_status',[5])).value,1);
      assert.equal((await call('native_user_causal_status',[3])).value,64);
      assert.equal((await call('native_user_causal_status',[0])).value,0);
      return {mode,tid,identity,pass:true};
    }
    if(mode === 'expiry') {
      const first=snapshot(config);
      assert(first.deadline > performance.timeOrigin+performance.now());
      await new Promise(resolve=>setTimeout(resolve,30040));
      const expired=snapshot(config);
      assert(expired.expired);assert.equal(expired.state,2);
      assert(expired.records.some(r=>r[0]===109),'fixed real30s expiry retained without endpoint request');
      assert.equal(expired.deadline,first.deadline,'deadline never renews');
      return {mode,tid,identity,pass:true,sourceMs:30000};
    }
    if(mode === 'busy') {
      await call('test_causal_spin');
      const busy=await ask({t:'slice',steps:2000000});
      assert(busy.blocks>0,'actual x86 interpreter retired busy-loop blocks');
      assert.equal(busy.yield,0);assert.equal(busy.eip,spin);
      const trace=snapshot(config);
      assert(trace.records.some(r=>r[0]===101),'owning slice entry retained');
      assert(trace.records.some(r=>r[0]===102),'owning slice exit retained');
      await ask({t:'nativeUserCausal',action:'cancel',endpointIdentity:identity});
      return {mode,tid,identity,pass:true,blocks:busy.blocks,ms:busy.ms};
    }
    blockingEnabled=mode==='blocking';
    queue.push((13<<16)|0x100); broker.publish({inputPending:1});
    const first = call('test_causal_call',[2,0,0,0]);
    first.catch(()=>{});
    if (mode === 'blocking') {
      const deadline=Date.now()+3000;
      while (!pendingBlock && Date.now()<deadline) await new Promise(r=>setTimeout(r,5));
      assert(pendingBlock,'actual USER broker request blocked');
      const before=snapshot(config), last=before.records.at(-1);
      assert.equal(last[0],103); assert(before.records.some(r=>r[0]===1&&r[7]===3));
      const fence=requests;
      // The trace is already available without issuing another Worker command.
      for(let i=0;i<3;i++) assert.deepEqual(snapshot(config),before);
      assert.equal(requests,fence);
      broker.serveRpc(pendingBlock.slot);
    }
    assert.equal((await first).value,1,'PM_NOREMOVE returns key');
    assert.deepEqual(await shape(),[hwnd,0x100,13,1],'exact public key payload');
    async function retainedBusy(name,api) {
      const before=snapshot(config).records.length;
      const deadline=snapshot(config).deadline;
      let complete=false;
      const busy=call(name).then(r=>{complete=true;return r;});
      busy.catch(()=>{});
      const until=Date.now()+2000;
      let retained=[];
      while(Date.now()<until && !complete) {
        retained=readTrace().records.slice(before).filter(r=>r[0]===1);
        const cache=retained.find(r=>r[7]===5);
        if(cache && retained.some(r=>r[7]===2&&r[6]>cache[6]))break;
        await new Promise(r=>setTimeout(r,1));
      }
      assert(retained.some(r=>r[7]===5),'cache hit retained before native busy call returns');
      const cache=retained.find(r=>r[7]===5);
      assert(retained.some(r=>r[7]===2&&r[6]>cache[6]),'same native USER end retained before busy call returns');
      assert(!complete,'CPU remains in actual native busy loop');
      assert.deepEqual(retained.map(r=>r[7]),api===2?[1,5,6,2]:[1,5,6,8,2],
        'one owning USER call, cache admission and matching end');
      assert(retained.every(r=>r[9]===tid&&r[8]===api),'actual owner TID and USER API');
      const end=retained.at(-1);
      assert.deepEqual(end.slice(17,20),[0,0,1],'matching USER end has no yield and EAX=1');
      const fence=requests;
      const endpointFence=seq;
      for(let i=0;i<4;i++)assert.equal(readTrace().deadline,deadline,'busy observation never renews deadline');
      assert.equal(requests,fence,'shared trace reads issue zero later endpoint requests');
      assert.equal(seq,endpointFence,'shared trace reads issue zero later Worker commands');
      await busy;
    }
    if(mode === 'cache-busy')await retainedBusy('test_causal_cache_busy',2);
    assert.equal((await call('test_causal_call',[2,0,0,0])).value,1,'cache repeated peek');
    assert.deepEqual(await shape(),[hwnd,0x100,13,1]);
    assert.equal(polls,1,'cache does not repoll');
    assert.equal((await call('test_causal_call',[2,0,0,1])).value,1,'PM_REMOVE returns same key');
    assert.deepEqual(await shape(),[hwnd,0x100,13,1]);
    queue.push((14<<16)|0x100); broker.publish({inputPending:1});
    assert.equal((await call('test_causal_call',[2,0x201,0x201,1])).value,0,'filter excludes key');
    assert.equal((await call('test_causal_call',[2,0,0,1])).value,1,'filtered key retained');
    assert.deepEqual(await shape(),[hwnd,0x100,14,1]);
    queue.push((15<<16)|0x100); broker.publish({inputPending:1});
    if(mode==='get-cache-busy') {
      assert.equal((await call('test_causal_call',[2,0,0,0])).value,1,'retain GetMessage candidate');
      const pollsBefore=polls;
      await retainedBusy('test_causal_get_cache_busy',1);
      assert.equal(polls,pollsBefore,'cached GetMessage does not repoll');
    } else assert.equal((await call('test_causal_call',[1,0x100,0x100,1])).value,1,'GetMessage removes key');
    assert.deepEqual(await shape(),[hwnd,0x100,15,1]);
    if(privateCache)assert.equal(await value('get_post_queue_count'),64,'unrelated public posts unconsumed');
    assert.equal(await api('GetTickCount'),0x1234,'diagnostic wall clock never advances published guest time');
    const outcome = {polls,tid,identity,hwnd,privateCache,pressureAllocations:pressure.length,
      brokerCalls:calls.slice(fenceCalls)};
    if(mode === 'default-off') {
      assert.equal((await call('native_user_causal_status',[3])).value,0);
      assert.equal(snapshot(config).records.length,0);
    } else {
      if(mode === 'retire') await ask({t:'retireScopedLoaders',endpointIdentity:identity});
      else if(mode === 'reinit') await ask({t:'init',module,memory,sigs,slot:tid-1,endpointIdentity:identity+100});
      else await ask({t:'nativeUserCausal',action:'cancel',endpointIdentity:identity});
      const s=readTrace(), native=s.records.filter(r=>r[0]===1).map(r=>r.slice(6,23));
      if(mode === 'output-overflow') {assert.equal(s.overflow,1);return {mode,tid,identity,pass:true};}
      assert.equal(s.nonce,'0123456789abcdef');assert.equal(s.identity,identity);assert.equal(s.overflow,0);
      if(privateCache)assert(native.some(r=>r[1]===5),'real cached native path');
      else assert(!native.some(r=>r[1]===5),'ordinary retained FIFO is distinct from private cache');
      assert(native.some(r=>r[1]===7),'real native filter rejection');
      assert(native.some(r=>r[1]===6&&r[7]===0),'no-remove admission');
      if(privateCache)assert(native.some(r=>r[1]===8&&r[7]===1),'actual cache removal');
      assert(native.some(r=>r[1]===2&&r[2]===1&&r[7]===1),'GetMessage native return');
      assert(native.every((r,i)=>!i||r[0]===native[i-1][0]+1),'ordered native sequence');
      assert(native.every(r=>r[3]===tid),'native records identify initialized guest TID');
      const stopped=s.records.length;
      if(mode === 'retire') await assert.rejects(call('test_causal_call',[2,0,0,0]),/retired/);
      else await call('test_causal_call',[2,0,0,0]);
      assert.equal(snapshot(config).records.length,stopped);
      outcome.records=native.length;
    }
    // Release only this fixture's allocations after cancellation. Retired and
    // replaced owners close with their process Memory rather than stale calls.
    if(!['retire','reinit'].includes(mode))for(const p of pressure.reverse())await call('guest_free',[p]);
    return {mode,pass:true,...outcome};
  } catch(error) {
    console.error(JSON.stringify({mode,tid,identity,polls,requests,calls,trace:readTrace()}));
    throw error;
  } finally {
    await w.terminate(); assert(w.threadId === -1,'actual Worker joined');
    for(const p of pending.values())p.reject(Error('fixture Worker joined'));
    pending.clear();
  }
}

if(require.main === module) (async()=>{
  const selected=process.argv.find(a=>a.startsWith('--case='))?.slice(7);
  const tid=Number(process.argv.find(a=>a.startsWith('--tid='))?.slice(6)||1);
  if(selected) {
    assert(process.env.NATIVE_USER_CAUSAL_MODULE,'child uses the exact compiled fixture');
    const module=await WebAssembly.compile(fs.readFileSync(process.env.NATIVE_USER_CAUSAL_MODULE));
    console.log(JSON.stringify(await workerCase(module,require('../lib/host-import-sigs.generated.json').sigs,selected,tid)));
    return;
  }
  const {bytes,module}=await run();
  // Each case owns one 512 MiB Memory. Close its physical process before the
  // next one; WASM external-memory collection between joined Workers is not
  // prompt enough to use GC as a resource admission/lifetime boundary.
  const temp=process.env.NATIVE_USER_CAUSAL_MODULE ? null : fs.mkdtempSync(path.join(require('node:os').tmpdir(),'native-user-causal-'));
  const modulePath=process.env.NATIVE_USER_CAUSAL_MODULE||path.join(temp,'fixture.wasm');
  if(temp)fs.writeFileSync(modulePath,bytes);
  const results=[];
  async function child(mode,tid=1) {
    const result=await new Promise((resolve,reject)=>{
      const p=spawn(process.execPath,[__filename,'--case='+mode,'--tid='+tid],{
        env:{...process.env,NATIVE_USER_CAUSAL_MODULE:modulePath},stdio:['ignore','pipe','pipe']});
      let out='',err='',expired=false;
      const timer=setTimeout(()=>{expired=true;p.kill('SIGKILL');},60000);
      p.stdout.on('data',b=>{out+=b;});p.stderr.on('data',b=>{err+=b;});
      p.on('error',reject);
      p.on('close',(code,signal)=>{
        clearTimeout(timer);
        if(code!==0||signal||expired)return reject(Error(JSON.stringify({mode,tid,code,signal,expired,out,err})));
        try{resolve({...JSON.parse(out),processClosed:true,childPid:p.pid});}catch(e){reject(e);}
      });
    });
    results.push(result);
  }
  try {
    for(const mode of ['default-off','enabled','fifo','blocking','native-overflow','output-overflow','retire','reinit','busy','cache-busy','get-cache-busy','expiry'])await child(mode);
    assert.deepEqual(results[0].brokerCalls,results[1].brokerCalls,'default-off and enabled issue identical broker calls');
    for(let tid=2;tid<=16;tid++)await child('cache-busy',tid);
  } finally {if(temp)fs.rmSync(temp,{recursive:true});}
  console.log(JSON.stringify({moduleSHA256:sha(bytes),bytes:bytes.length,
    workerSHA256:sha(fs.readFileSync(path.resolve(__dirname,'../lib/guest-worker.js'))),
    observerSHA256:sha(fs.readFileSync(path.resolve(__dirname,'../lib/native-user-causal-observer.js'))),
    sourceGraph:process.env.NATIVE_USER_CAUSAL_GRAPH||null,
    frozenSources:frozenSources?.map(([file,source])=>({path:path.relative(path.resolve(__dirname,'..'),file),sha256:sha(Buffer.from(source))})),
    results},null,2));
})().catch(e=>{console.error(e.stack);process.exitCode=1;});
module.exports={extraWat,workerCase};
