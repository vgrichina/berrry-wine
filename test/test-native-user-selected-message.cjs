'use strict';
// Authored emulated USER workload only. No physical input, game, or scratch dependency.
// Feature success requires producer-side selection and paired actual guest returns.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const {spawn} = require('node:child_process');
const {Worker} = require('node:worker_threads');
const proc = require('../tools/native-proc.cjs');
const RPC = require('../lib/guest-rpc');
const {configuration, snapshot} = require('../lib/native-user-causal-observer');
const {checkLoadPeEntry} = require('../lib/process-boot');
const {compileSrcWasm} = require('./compile-src');
const {extraWat:baseExtraWat} = require('./test-native-user-causal-observer.cjs');
// Failure controls exercise bounded diagnostic state only, separately from
// the actual public USER transaction that establishes feature success.
const extraWat = baseExtraWat + `
  (func (export "test_selected_failure") (param $which i32)
    (if (i32.eq (local.get $which) (i32.const 0))
      (then (global.set $nsm_depth (i32.const 16))
        (call $nsm_enter (i32.const 0) (global.get $nsm_hwnd) (global.get $nsm_message)
          (i32.const 0) (i32.const 0) (i32.const 123) (i32.const 500) (i32.const 4))))
    (if (i32.eq (local.get $which) (i32.const 1))
      (then (global.set $nsm_omitted (i32.const 2147483647))
        (call $native_user_event (i32.const 1) (i32.const 0))))
    (if (i32.eq (local.get $which) (i32.const 2))
      (then (call $nsm_enter (i32.const 0) (global.get $nsm_hwnd) (global.get $nsm_message)
          (i32.const 0) (i32.const 0) (i32.const 123) (i32.const 500) (i32.const 4))
        (call $nsm_ret (i32.const 124) (i32.const 500)))))
`;
const {makeFixture, BASE, iat} = require('../tools/kernel32-native-fixture');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const POLLS = 20000, CAPACITY = 16384, MOUSE = 0x201;
const OUTER = 0x13572468, INNER = 0x24681357;

function observerChecks(api = require('../lib/native-user-causal-observer')) {
  const {Observer, configuration, snapshot} = api;
  let armed = false;
  const ex = Object.fromEntries(api.ABI.map(name => [name, () => 0]));
  Object.assign(ex, {native_user_causal_abi:()=>1,
    native_user_causal_arm:()=>{armed=true;}, native_user_causal_cancel:()=>{armed=false;},
    native_user_selected_abi:()=>1, native_user_selected_arm:()=>{}, native_user_selected_status:()=>0});
  const make = (config, exports=ex) => new Observer(config,()=>exports,()=>({}),5508);
  const selector={hwnd:0x10001,message:MOUSE}, nonce='5508000000000001';
  assert.throws(()=>configuration(8,'unsupported'),/mode/);
  const config=configuration(8,'selected-message');
  assert.throws(()=>make({...config,selectedAbi:2}),/ABI/);
  assert.throws(()=>make(config,{...ex,native_user_selected_abi:undefined}).arm(nonce,selector),/selected ABI/);
  assert.throws(()=>make(config,{...ex,native_user_selected_abi:()=>2}).arm(nonce,selector),/selected ABI/);
  assert.throws(()=>make(config,{...ex,native_user_causal_abi:()=>2}).arm(nonce,selector),/causal ABI/);
  assert.throws(()=>make(config).arm(nonce,{hwnd:0,message:MOUSE}),/exact selected/);
  assert.throws(()=>make(config).arm(nonce,{...selector,extra:1}),/exact selected/);
  assert.throws(()=>make(configuration(8)).arm(nonce,selector),/requires selected/);
  const observer=make(config);observer.arm(nonce,selector);
  const host={poll:()=>0};observer.wrap(host);
  for(let i=0;i<POLLS;i++)assert.equal(host.poll(),0);
  let trace=snapshot(config);
  assert.equal(trace.overflow,0,'JS import filtering precedes SAB capacity');
  assert.equal(trace.records.length,1);
  assert.equal(trace.omitted.imports,POLLS*2,'exact wrapper omission accounting');
  observer.close();assert.equal(armed,false);
  const closed=snapshot(config);host.poll();assert.deepEqual(snapshot(config),closed,'late wrapper publication fenced');
  assert.throws(()=>observer.arm(nonce,selector),/single use/);
  // Relevant selected output overflow is still finite and fail closed.
  const small=configuration(8,'selected-message'), full=make(small);full.arm(nonce,selector);
  for(let i=0;i<20;i++)full.event(101,i);
  trace=snapshot(small);assert.equal(trace.overflow,1);assert.equal(trace.state,3);
  assert.equal(trace.records.length,8);assert.equal(armed,false);
  const counter=configuration(8,'selected-message'), saturated=make(counter);saturated.arm(nonce,selector);
  Atomics.store(new Int32Array(counter.buffer),14,0x7fffffff);saturated.event(103);
  assert.equal(snapshot(counter).state,3);assert.equal(snapshot(counter).contextFailure,2);
  return {pass:true,polls:POLLS,omittedImports:POLLS*2,unsupportedRejected:true,
    outputOverflowFailClosed:true,counterOverflowFailClosed:true,latePublicationFenced:true};
}

// Small authored x86 assembler. Code lives in the checked PE's executable
// section, is written before its first execution, and calls actual USER thunks.
class Code {
  constructor(base) { this.base = base; this.bytes = []; }
  emit(...bytes) { this.bytes.push(...bytes); return this; }
  dword(n) { return this.emit(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24); }
  push(n) { return this.emit(0x68).dword(n); }
  call(entry, args) {
    for (const n of [...args].reverse()) this.push(n);
    return this.emit(0xb8).dword(entry).emit(0xff, 0xd0);
  }
  store(addr) { return this.emit(0xa3).dword(addr); }
  inc(addr) { return this.emit(0xff, 0x05).dword(addr); }
  copy(from, to) { return this.emit(0xa1).dword(from).store(to); }
  saveArgs(to) {
    for (let i = 0; i < 4; i++) this.emit(0x8b, 0x44, 0x24, 4 + 4*i).store(to + 4*i);
    return this;
  }
  done(value, bytes = 0) {
    this.emit(0xb8).dword(value);
    return bytes ? this.emit(0xc2, bytes, 0) : this.emit(0xc3);
  }
  buffer() { return Buffer.from(this.bytes); }
}

async function workerCase(module, mode, tid) {
  assert(tid >= 1 && tid <= 16);
  const identity = 548400 + tid;
  const memory = new WebAssembly.Memory({initial:8192, maximum:8192, shared:true});
  const config = configuration(CAPACITY, mode.startsWith('selected') ? 'selected-message' : 'all');
  const w = new Worker(path.resolve(__dirname, '../lib/guest-worker.js'));
  const sigs = require('../lib/host-import-sigs.generated.json').sigs;
  const table = Object.fromEntries(Object.keys(sigs).map(name => [name, () => 0]));
  let foreground = 0, polls = 0, receipts = 0, requests = 0, seq = 0;
  Object.assign(table, {
    real_time_ms: () => Date.now() & 0x7fffffff,
    get_ticks: () => 0x1234,
    process_ctl: () => 0,
    input_validate: n => n === 0 ? 0x424e49 : 1,
    check_input: () => { polls++; return 0; },
    check_input_token: () => 0,
    input_consumed: () => { receipts++; return 1; },
    activate_window: h => { foreground = h; return 1; },
    foreground_window: () => foreground,
  });
  const broker = RPC.createMainBroker(memory, table, sigs);
  const pending = new Map();
  w.on('message', msg => {
    if (msg.t === 'rpc') { requests++; broker.serveRpc(msg.slot); }
    else if (msg.t === 'calls') broker.serveCalls(msg);
    else {
      const p = pending.get(msg.seq ?? 0);
      if (p) {
        pending.delete(msg.seq ?? 0);
        msg.t === 'error' ? p.reject(Error(msg.message || msg.error)) : p.resolve(msg);
      }
    }
  });
  w.on('error', error => { for (const p of pending.values()) p.reject(error); });
  const ask = msg => new Promise((resolve, reject) => {
    const id = msg.t === 'init' ? 0 : ++seq;
    const timer = setTimeout(() => reject(Error('finite Worker response deadline: '+msg.t)), 10000);
    pending.set(id, {resolve: v => {clearTimeout(timer); resolve(v);},
      reject: e => {clearTimeout(timer); reject(e);}});
    w.postMessage({...msg, seq:id});
  });
  const call = (name, args=[]) => ask({t:'callExport', name, args});
  const value = async (name, args=[]) => {
    const answer = await call(name, args);
    assert(!answer.missing, 'required existing export '+name);
    return answer.value >>> 0;
  };
  try {
    await ask({t:'init', module, memory, sigs, slot:tid-1, endpointIdentity:identity,
      ...(mode === 'off' ? {} : {nativeUserCausal:config})});
    const pe = makeFixture(), staging = await value('get_staging');
    new Uint8Array(memory.buffer, staging, pe.length).set(pe);
    const loaded = await call('load_pe', [pe.length]);
    assert(!loaded.missing); checkLoadPeEntry(loaded.value);
    const geometry = [];
    for (const n of ['get_image_base','get_code_start','get_code_end','get_thunk_base',
      'get_thunk_end','get_num_thunks','get_rsrc_rva']) geometry.push(await value(n));
    await value('init_thread', [tid-1, ...geometry]);
    await value('set_api_log', [0]);
    // Independent execution-policy variant, identical for off/default/selected.
    // The observer itself never changes these CPU settings.
    if(process.env.USER_SELECTED_UOP === '1')await value('set_uop',[1]);
    const alloc = async n => {const p = await value('guest_alloc', [n]); assert(p); return p;};
    const view = async (p,n) => new Uint8Array(memory.buffer, await value('guest_to_wasm',[p]), n);
    const str = async s => {const b=Buffer.from(s+'\0'), p=await alloc(b.length); (await view(p,b.length)).set(b); return p;};
    const stack = await alloc(16384), sp = stack + 12288;
    (await view(stack, 16384)).fill(0xa5);
    const frame = new DataView(memory.buffer, await value('guest_to_wasm',[sp]), 128);
    async function invoke(entry, args=[]) {
      frame.setUint32(0,0,true); args.forEach((v,i)=>frame.setUint32(4+i*4,v,true));
      const answer = await value('test_causal_api', [entry, sp]);
      assert.equal(await value('get_yield_reason'), 0, 'public API no unexpected yield');
      assert.equal(await value('get_eip'), 0, 'public x86 return');
      assert.equal(await value('get_esp'), sp+4+args.length*4, 'public stdcall cleanup');
      return answer;
    }
    const read = p => value('guest_read32',[p]);
    const getModule = await read(iat('GetModuleHandleA')), getProc = await read(iat('GetProcAddress'));
    const entries = {};
    const user = await invoke(getModule,[await str('user32.dll')]);
    const kernel = await invoke(getModule,[await str('kernel32.dll')]);
    for (const [library,names] of [[user,['CreateWindowExA','SetWindowLongA','ValidateRect',
      'PeekMessageA','GetMessageA','PostMessageA','DispatchMessageA','SendMessageA',
      'GetWindowThreadProcessId','IsWindow']], [kernel,['GetCurrentThreadId','GetTickCount']]]) {
      for (const name of names) { entries[name]=await invoke(getProc,[library,await str(name)]); assert(entries[name], name); }
    }
    const api = (name,...args) => invoke(entries[name],args);
    assert.equal(await api('GetCurrentThreadId'),tid);
    const hwnds=[];
    for (let i=0;i<2;i++) {
      const hwnd=await api('CreateWindowExA',0,await str('STATIC'),await str('Authored poll '+i),
        0x80000000,0,0,64,64,0,0,geometry[0],0);
      assert(hwnd); assert.equal(await api('IsWindow',hwnd),1);
      assert.equal(await api('GetWindowThreadProcessId',hwnd,0),tid);
      await api('ValidateRect',hwnd,0); hwnds.push(hwnd);
    }
    const [hwnd, other]=hwnds;
    const storage=await alloc(512), msg=storage+16, out=storage+64;
    (await view(storage,512)).fill(0x5a);
    for(let i=0;;i++) {
      assert(i<128,'finite startup queue drain');
      if(!await api('PeekMessageA',msg,0,0,0,1))break;
    }
    (await view(msg,28)).fill(0x5a);
    (await view(out,384)).fill(0);
    const shape = async () => Array.from(new Uint32Array(memory.buffer, await value('guest_to_wasm',[msg]),7));
    const words = async (p,n) => Array.from(new Uint32Array(memory.buffer, await value('guest_to_wasm',[p]),n));
    const proc=BASE+0x2100, nested=BASE+0x2300, loop=BASE+0x2400;
    const inner=new Code(nested).saveArgs(out+160).inc(out+180).done(INNER,16);
    const outer=new Code(proc).saveArgs(out+128).inc(out+148)
      .call(entries.SendMessageA,[other,0x8002,0xabcdef01,0x87654321])
      .store(out+152).done(OUTER,16);
    for(const code of [inner,outer]) (await view(code.base,code.bytes.length)).set(code.buffer());
    await api('SetWindowLongA',other,-4,nested);
    await api('SetWindowLongA',hwnd,-4,proc);

    const saved={ebx:0x31415926,ebp:0x27182818,esi:0x76543210,edi:0x13579bdf};
    for(const [name,n] of Object.entries(saved))await value('set_'+name,[n]);
    const checkSaved=async()=>{
      for(const [name,n] of Object.entries(saved))assert.equal(await value('get_'+name),n,'callee-saved '+name);
    };

    // Warm the same authored callbacks through public USER before arming.
    // Existing cache/uop decisions remain enabled; no diagnostic tier switch.
    const warmups=process.env.USER_SELECTED_UOP === '1'?512:160;
    const warm=new Code(BASE+0x2800).push(warmups), warmOffset=warm.bytes.length;
    warm.call(entries.SendMessageA,[hwnd,MOUSE,0x555,0x666]).emit(0xff,0x0c,0x24);
    warm.emit(0x0f,0x85).dword(warmOffset-(warm.bytes.length+4));
    warm.emit(0x83,0xc4,0x04).done(0x5508);
    (await view(warm.base,warm.bytes.length)).set(warm.buffer());
    assert.equal(await invoke(warm.base),0x5508);
    assert.equal(await read(out+148),warmups);
    assert.equal(await read(out+180),warmups);
    await checkSaved();
    (await view(out,384)).fill(0);
    const warmUopEnters=await value('uop_stats',[4]);
    if(process.env.USER_SELECTED_UOP === '1')assert(warmUopEnters>0,'real uop execution before arm');

    const code=new Code(loop).push(POLLS);
    const loopOffset=code.bytes.length;
    code.call(entries.PeekMessageA,[msg,0,0x7000,0x7000,1])
      .inc(out).emit(0x01,0x05).dword(out+4) // sum of empty public returns
      .emit(0xff,0x0c,0x24); // dec DWORD [esp]: an actual guest loop counter
    code.emit(0x0f,0x85).dword(loopOffset-(code.bytes.length+4));
    code.emit(0x83,0xc4,0x04).done(0x5484);
    assert(code.bytes.length<0x300);
    (await view(loop,code.bytes.length)).set(code.buffer());
    polls=0; requests=0; receipts=0;
    broker.publish({tickMs:0x1234});
    if(mode!=='off')await ask({t:'nativeUserCausal',action:'arm',endpointIdentity:identity,nonce:'5508000000000001', ...(mode.startsWith('selected') ? {selector:{hwnd,message:MOUSE}} : {})});
    if(mode.startsWith('selected-failure-')) {
      const which=Number(mode.at(-1));
      await value('test_selected_failure',[which]);
      await ask({t:'nativeUserCausal',action:'cancel',endpointIdentity:identity});
      const failure=snapshot(config);
      assert.equal(failure.state,3,'selected diagnostic failure freezes');
      assert.equal(failure.overflow,2,'native relevant overflow propagated');
      assert.equal(failure.contextFailure,[1,2,3][which],'precise failure reason');
      const fence=JSON.stringify(failure);
      // Ordinary public API behavior survives diagnostic failure.
      assert.equal(await api('GetTickCount'),0x1234);
      assert.equal(JSON.stringify(snapshot(config)),fence,'no late failed publication');
      return {mode,tid,pass:true,failure,workerJoined:false};
    }
    const before = performance.now();
    let fence=null;
    if(mode!=='positive') {
      assert.equal(await invoke(loop),0x5484,'authored x86 poll loop completed');
      assert.deepEqual(await words(out,2),[POLLS,0], 'all public filtered polls empty');
      assert.deepEqual(await shape(),Array(7).fill(0x5a5a5a5a),'empty polls never write MSG');
      await checkSaved();
      fence=snapshot(config);
      if(mode==='overflow') {
        assert.equal(fence.overflow,1,'legacy shared output cap deterministically overflows BEFORE post');
        assert.equal(fence.state,3,'overflow fails closed');
        assert.equal(fence.records.length,CAPACITY,'fixed legacy cap unchanged');
      }
    }
    // Interleaved same-message/wrong-HWND and wrong-message/same-HWND posts.
    for(const args of [[other,MOUSE,0x111,0x222],[hwnd,0x8001,0x333,0x444],
      [hwnd,MOUSE,0x555,0x666]])assert.equal(await api('PostMessageA',...args),1);
    assert.equal(await api('PeekMessageA',msg,hwnd,MOUSE,MOUSE,0),1);
    const retained=await shape();
    assert.deepEqual(retained.slice(0,4),[hwnd,MOUSE,0x555,0x666]);
    assert.equal(await api('PeekMessageA',msg,hwnd,MOUSE,MOUSE,0),1);
    assert.deepEqual(await shape(),retained,'PM_NOREMOVE retains exact MSG');
    assert.equal(await api('GetMessageA',msg,hwnd,MOUSE,MOUSE),1);
    assert.deepEqual(await shape(),retained,'GetMessage returns retained selected message');
    assert.equal(await api('DispatchMessageA',msg),OUTER,'guest WndProc returned known DWORD');
    assert.deepEqual(await words(out+128,4),[hwnd,MOUSE,0x555,0x666]);
    assert.equal(await read(out+148),1,'outer guest handler executed once');
    assert.equal(await read(out+152),INNER,'nested SendMessage returned correct DWORD');
    assert.deepEqual(await words(out+160,4),[other,0x8002,0xabcdef01,0x87654321]);
    assert.equal(await read(out+180),1,'nested guest handler executed once');
    assert.equal(await api('PeekMessageA',msg,hwnd,MOUSE,MOUSE,1),0,'selected removed exactly once');
    const remaining=[];
    for(let i=0;i<2;i++) {
      assert.equal(await api('PeekMessageA',msg,0,0,0,1),1);
      remaining.push((await shape()).slice(0,4));
    }
    assert.deepEqual(remaining,[[other,MOUSE,0x111,0x222],[hwnd,0x8001,0x333,0x444]],
      'unrelated posts preserved in FIFO order');
    assert.equal(await api('PeekMessageA',msg,0,0,0,1),0,'queue drained');
    assert.equal(await api('GetTickCount'),0x1234,'diagnostic did not advance guest clock');
    await checkSaved();
    assert.equal(receipts,0,'posted authored messages do not fabricate host input receipts');
    assert.deepEqual(Array.from(await view(storage,16)),Array(16).fill(0x5a),'MSG leading guard');
    assert.deepEqual(Array.from(await view(msg+28,20)),Array(20).fill(0x5a),'MSG trailing guard');
    assert.deepEqual(Array.from(await view(stack,64)),Array(64).fill(0xa5),'low stack guard');
    assert.deepEqual(Array.from(await view(stack+16320,64)),Array(64).fill(0xa5),'high stack guard');
    let trace=snapshot(config);
    if(mode==='selected') {
      assert.equal(fence.overflow,0,'unrelated flood filtered before either capacity');
      assert(fence.records.length<32,'JS wrapper flood omitted before SAB admission');
      assert.equal(trace.overflow,0);
      assert.equal(trace.contextFailure,0);
      assert.equal(trace.mode,'selected-message');
      assert.deepEqual(trace.selector,{hwnd,message:MOUSE});
      assert(trace.omitted.native >= POLLS*2,'native omitted summary includes empty polling');
      assert(trace.omitted.imports > POLLS,'JS wrapper omitted summary includes flood');
      const rows=trace.records.filter(r=>r[0]===1).map(r=>r.slice(6,23));
      const gets=rows.filter(r=>r[1]===9);
      assert.equal(gets.length,3,'two nonremoving peeks and one removing retrieval');
      assert.deepEqual(gets.map(r=>[r[2],r[7]]),[[2,0],[2,0],[1,1]]);
      for(const row of gets) {
        assert.equal(row[3],tid,'actual TID');
        assert.deepEqual(row.slice(8,15).map(x=>x>>>0),retained,'all seven actual MSG DWORDs');
        assert.equal(row[15],1,'actual public return');
      }
      const entries=rows.filter(r=>r[1]===10),returns=rows.filter(r=>r[1]===12);
      assert.equal(entries.length,2,'selected dispatch plus nested SendMessage');
      assert.equal(returns.length,2,'both own guest callbacks completed');
      const [dispatch,nested]=entries;
      assert.equal(dispatch[2],3); assert.equal(nested[2],4);
      assert.equal(dispatch[6],gets[2][4],'dispatch links exact latest actual returned MSG transaction');
      assert.equal(dispatch[5],0); assert.equal(nested[5],dispatch[4],'immutable nested owner');
      assert.deepEqual(dispatch.slice(8,15).map(x=>x>>>0),retained);
      assert.deepEqual(nested.slice(8,12).map(x=>x>>>0),[other,0x8002,0xabcdef01,0x87654321]);
      assert.deepEqual(returns.map(r=>r[4]),[nested[4],dispatch[4]],'nested completion precedes outer');
      assert.deepEqual(returns.map(r=>r[15]>>>0),[INNER,OUTER],'known native guest DWORD returns');
      for(const row of returns) {
        const entry=entries.find(e=>e[4]===row[4]);
        for(const f of [2,3,4,5,6,7,8,9,10,11,12,13,14,16])assert.equal(row[f],entry[f],'immutable return context '+f);
      }
      assert.equal(trace.uncapturedContext.count,0,'all authored selected context captured');
      assert(rows.every(r=>[9,10,12].includes(r[1])),'no polling masquerades as selected transaction');
    }
    if(mode==='overflow')assert.deepEqual(trace,fence,'no late publish after overflow, despite actual later transaction');
    if(mode==='positive') {
      assert.equal(trace.overflow,0,'short current trace fits');
      const native=trace.records.filter(r=>r[0]===1).map(r=>r.slice(6,23));
      assert(native.some(r=>r[1]===2&&r[2]===1&&r[13]===1),'current trace does retain GetMessage API end');
      assert(native.every(r=>r[1]>=1&&r[1]<=8),'existing native ABI has polling events only');
    }
    if(mode!=='off')await ask({t:'nativeUserCausal',action:'cancel',endpointIdentity:identity});
    trace=snapshot(config);
    if(process.env.USER_POLL_FLOOD_ARTIFACTS && tid===1) {
      const directory=path.resolve(process.env.USER_POLL_FLOOD_ARTIFACTS);
      fs.mkdirSync(directory,{recursive:true});
      fs.writeFileSync(path.join(directory,mode+'-trace.json'),JSON.stringify(trace));
      fs.writeFileSync(path.join(directory,mode+'-authored.exe'),pe);
      for(const [name,body] of [['loop',code],['outer',outer],['inner',inner]])
        fs.writeFileSync(path.join(directory,mode+'-'+name+'.x86'),body.buffer());
    }
    return {mode,tid,identity,loadResult:loaded.value,pass:true,guestPolls:mode==='positive'?0:POLLS,
      hostPolls:polls,brokerRequests:requests,receipts,elapsedMs:performance.now()-before,
      payload:retained.slice(0,4),remaining,outerResult:OUTER,innerResult:INNER,
      selector:trace.selector||null,omittedCounts:trace.omitted||null,uncapturedContext:['returned-MSG copy','dispatch identity','WndProc entry/return'],
      trace:{state:trace.state,overflow:trace.overflow,count:trace.records.length,
        nativeEvents:[...new Set(trace.records.filter(r=>r[0]===1).map(r=>r[7]))],
        nonce:trace.nonce,deadline:trace.deadline},
      outputSHA256:sha(Buffer.from((await words(out,48)).join(','))),
      peSHA256:sha(pe),codeSHA256:{loop:sha(code.buffer()),outer:sha(outer.buffer()),inner:sha(inner.buffer())},
      calleeSaved:saved,callbackWarmups:warmups,warmUopEnters,
      workerJoined:false};
  } finally {
    await w.terminate(); assert.equal(w.threadId,-1,'actual Node CPU Worker joined');
    for(const p of pending.values())p.reject(Error('Worker joined')); pending.clear();
  }
}

async function main() {
  const selected=process.argv.find(a=>a.startsWith('--case='))?.slice(7);
  const tid=Number(process.argv.find(a=>a.startsWith('--tid='))?.slice(6)||1);
  if(selected) {
    assert(['off','overflow','positive','selected','selected-failure-0','selected-failure-1','selected-failure-2'].includes(selected));
    assert(process.env.USER_POLL_FLOOD_MODULE,'child uses immutable compiled fixture');
    const module=await WebAssembly.compile(fs.readFileSync(process.env.USER_POLL_FLOOD_MODULE));
    const result=await workerCase(module,selected,tid);
    result.workerJoined=true;
    console.log(JSON.stringify(result)); return;
  }
  const observerContracts=observerChecks();
  const bytes=process.env.USER_POLL_FLOOD_MODULE ? fs.readFileSync(process.env.USER_POLL_FLOOD_MODULE)
    : compileSrcWasm((file,text)=>file==='13-exports.wat'?text+extraWat:text);
  if(process.env.USER_POLL_FLOOD_OUT)fs.writeFileSync(process.env.USER_POLL_FLOOD_OUT,bytes);
  const temp=process.env.USER_POLL_FLOOD_MODULE?null:fs.mkdtempSync(path.join(os.tmpdir(),'user-poll-flood-'));
  const modulePath=process.env.USER_POLL_FLOOD_MODULE||path.join(temp,'fixture.wasm');
  if(temp)fs.writeFileSync(modulePath,bytes);
  const results=[];
  try {
    const tids=process.argv.includes('--all-tids')?Array.from({length:16},(_,i)=>i+1):[1];
    for(const tid of tids)for(const mode of ['off','overflow','selected',
      ...(tid===1?['selected-failure-0','selected-failure-1','selected-failure-2']:[])]) {
      const result=await new Promise((resolve,reject)=>{
        const p=spawn(process.execPath,[__filename,'--case='+mode,'--tid='+tid],{
          env:{...process.env,USER_POLL_FLOOD_MODULE:modulePath},stdio:['ignore','pipe','pipe']});
        const startToken=proc.token(p.pid);
        let out='',err='',expired=false,stdoutEOF=false,stderrEOF=false;
        const timer=setTimeout(()=>{expired=true;p.kill('SIGKILL');},60000);
        p.stdout.on('data',b=>{out+=b;});p.stderr.on('data',b=>{err+=b;});p.once('error',reject);
        p.stdout.once('end',()=>{stdoutEOF=true;});p.stderr.once('end',()=>{stderrEOF=true;});
        p.once('close',(code,signal)=>{
          clearTimeout(timer);
          if(code!==0||signal||expired)return reject(Error(JSON.stringify({mode,tid,pid:p.pid,code,signal,expired,out,err})));
          try{
            assert(stdoutEOF && stderrEOF,'actual child stdout/stderr EOF before close');
            assert(!proc.exists(p.pid),'physical child PID absent after close');
            resolve({...JSON.parse(out),processClosed:true,childPid:p.pid,startToken,stdoutEOF,stderrEOF});
          }catch(error){reject(error);}
        });
      });
      results.push(result);
      if(mode==='overflow')assert.equal(result.outputSHA256,results.at(-2).outputSHA256,'off/default identical authored guest output');
      if(mode==='selected')assert.equal(result.outputSHA256,results.at(-3).outputSHA256,'off/selected identical authored guest output');
    }
  } finally {if(temp)fs.rmSync(temp,{recursive:true});}
  console.log(JSON.stringify({status:'PASS-selected-message-mode',observerContracts,moduleSHA256:sha(bytes),
    node:process.version,capacity:CAPACITY,polls:POLLS,results},null,2));

}
if(require.main===module)main().catch(error=>{console.error(error.stack);process.exitCode=1;});
module.exports={workerCase,Code,POLLS,CAPACITY,observerChecks,extraWat};
