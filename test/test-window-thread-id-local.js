'use strict';

// Whole production module; real PE loader/thunks, independently initialized
// guest threads, public window creation and guest WNDPROC callbacks. Diagnostic
// owner/generation getters are read-only controls, never setup or the oracle.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {createHostImports} = require('../lib/host-imports');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];

async function run({bytes: suppliedBytes, legacy = true} = {}) {
  const file = process.argv.find(a => a.endsWith('.wasm')) || process.env.WINE_TEST_WASM;
  const bytes = suppliedBytes || (file ? fs.readFileSync(file) : require('./compile-src').compileSrcWasm());
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  const module = new WebAssembly.Module(bytes), failures = [], cases = [];
  const h = await bootRenderHarness({fonts:'none', prebuiltModule:module});
  const {exports:main, memory, renderer} = h;
  let suppressMirror = false;
  const mirrorHosts = [h.host];
  const wrapMirror = host => {const original=host.get_window_info;
    host.get_window_info=(hwnd,prop)=>suppressMirror&&prop===3?0:original(hwnd,prop);};
  wrapMirror(h.host);
  const fixture = makeFixture(); new Uint8Array(memory.buffer).set(fixture,main.get_staging());
  assert(checkLoadPeEntry(main.load_pe(fixture.length))); main.set_api_log(0);
  const ctx = {getMemory:()=>memory.buffer, renderer, resourceJson:h.hostCtx.resourceJson, onExit:()=>{}};
  const imports = createHostImports(ctx); imports.host.memory = memory;
  mirrorHosts.push(imports.host);wrapMirror(imports.host);
  const instance = new WebAssembly.Instance(module, imports), worker = instance.exports;
  ctx.exports = worker; ctx.instance = instance; ctx.wasmMemory = memory;
  worker.init_thread(1,main.get_image_base(),main.get_code_start(),main.get_code_end(),
    main.get_thunk_base(),main.get_thunk_end(),main.get_num_thunks(),main.get_rsrc_rva());
  // Scheduler allocation range, set before creation; never rewrite an owner.
  worker.set_hwnd_base(0x18001); worker.set_api_log(0);
  const alloc=n=>{const p=main.guest_alloc(n)>>>0;assert(p);return p;};
  const raw=(p,n)=>new Uint8Array(memory.buffer,main.guest_to_wasm(p)>>>0,n);
  const wr=(p,v)=>main.guest_write32(p,v>>>0), rd=p=>main.guest_read32(p)>>>0;
  const input=b=>{const p=alloc(b.length);raw(p,b.length).set(b);return p;};
  const str=s=>input(Buffer.from(s+'\0'));
  const marker=alloc(4), continuation=input([0xc7,0x05,...u32(marker),...u32(0x2345abcd),0xc3]);
  const actors = [main,worker].map((e,i)=>({e,tid:i+1,stack:alloc(16384)+12288,entries:{}}));
  function call(a,entry,...args) {
    const {e,stack} = a;
    wr(marker,0);wr(stack,continuation);args.forEach((v,i)=>wr(stack+4+i*4,v));
    wr(stack+4+args.length*4,0);wr(stack+8+args.length*4,0xa5c3a5c3);
    const saved={ebx:0x12345678,esi:0x23456789,edi:0x3456789a,ebp:0x456789ab};
    for(const [r,v]of Object.entries(saved))e['set_'+r](v);
    e.set_esp(stack);e.set_eip(entry);e.clear_yield();
    for(let i=0;i<64&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
    assert.equal(e.get_eip(),0,'public x86 return');assert.equal(e.get_yield_reason(),0,'no spurious yield');
    assert.equal(rd(marker),0x2345abcd,'exact guest continuation');
    assert.equal(e.get_esp(),stack+8+args.length*4,'exact stdcall and continuation RET');
    assert.equal(rd(stack+8+args.length*4),0xa5c3a5c3,'caller guard');
    for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,'preserved '+r);
    assert.equal(e.get_current_thread_id(),a.tid,'caller identity retained');
    assert.equal(e.get_sync_msg_depth(),0,'callback frame balanced');return e.get_eax()>>>0;
  }
  const api=(a,name,...args)=>call(a,a.entries[name],...args);
  for(const a of actors) {
    const user=call(a,rd(iat('GetModuleHandleA')),str('user32.dll'));
    const kernel=call(a,rd(iat('GetModuleHandleA')),str('kernel32.dll'));
    for(const name of ['GetCurrentThreadId','GetCurrentProcessId']) {
      a.entries[name]=call(a,rd(iat('GetProcAddress')),kernel,str(name));assert(a.entries[name]);
    }
    for(const name of ['CreateWindowExA','RegisterClassA','DestroyWindow','IsWindow',
      'GetWindowThreadProcessId','SetWindowLongA','SendMessageA']) {
      a.entries[name]=call(a,rd(iat('GetProcAddress')),user,str(name));assert(a.entries[name]);
    }
    a.callback=alloc(24);raw(a.callback,24).fill(0);
    // On WM_APP+1 query another window, then recursively SendMessage to this
    // WNDPROC (WM_APP+2) which queries the callback's own HWND. Both use the
    // same real public thunk and retain invocation-owned callback frames.
    const nested=[0x6a,0,0xff,0x74,0x24,8,0xb8,...u32(a.entries.GetWindowThreadProcessId),0xff,0xd0,
      0xa3,...u32(a.callback+8),0xb8,...u32(0x76543210),0xc2,16,0];
    const outer=[0x68,...u32(a.callback+12),0xff,0x35,...u32(a.callback),
      0xb8,...u32(a.entries.GetWindowThreadProcessId),0xff,0xd0,0xa3,...u32(a.callback+4),
      0x6a,0,0x6a,0,0x68,...u32(0x8002),0xff,0x74,0x24,16,
      0xb8,...u32(a.entries.SendMessageA),0xff,0xd0,0xa3,...u32(a.callback+16),
      0xb8,...u32(0x13572468),0xc2,16,0];
    const normal=[0x81,0x7c,0x24,8,...u32(0x81),0xb8,0,0,0,0,0x0f,0x94,0xc0,0xc2,16,0];
    a.proc=input([0x81,0x7c,0x24,8,...u32(0x8001),0x75,outer.length,...outer,
      0x81,0x7c,0x24,8,...u32(0x8002),0x75,nested.length,...nested,...normal]);
    a.klass=str('CreatorQueryGuest'+a.tid);const wc=alloc(40);raw(wc,40).fill(0);
    wr(wc+4,a.proc);wr(wc+16,0x400000);wr(wc+36,a.klass);assert(api(a,'RegisterClassA',wc));
  }
  const title=str('Guest creator'), native=str('STATIC'), out=alloc(12);
  const create=(a,cls=a.klass)=>{
    const hwnd=api(a,'CreateWindowExA',0,cls,title,0x90000000,0,0,40,30,0,0,0x400000,0);
    assert(hwnd);assert.equal(api(a,'IsWindow',hwnd),1);
    assert.equal(main.get_window_thread(hwnd),a.tid,'independent readonly publication control');return hwnd;
  };
  const query=(a,hwnd,tid,pid,output=true)=>{
    for(let i=0;i<12;i+=4)wr(out+i,0xa5a5a5a5);
    const owner=main.get_window_thread(hwnd), generation=main.wnd_lookup_generation(hwnd);
    const actual=api(a,'GetWindowThreadProcessId',hwnd,output?out+4:0);
    assert.equal(actual,tid,'creating thread, independent of caller');
    assert.equal(rd(out),0xa5a5a5a5);assert.equal(rd(out+8),0xa5a5a5a5);
    assert.equal(rd(out+4),output&&pid?pid:0xa5a5a5a5,'optional PID and failure sentinel');
    assert.equal(main.get_window_thread(hwnd),owner,'query never mutates creator');
    assert.equal(main.wnd_lookup_generation(hwnd),generation,'query never mutates lifetime');
  };
  const check=(name,fn)=>{try{fn();cases.push({name,pass:true});console.log('PASS '+name);}
    catch(error){cases.push({name,pass:false});failures.push({name,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);}};
  check('independent thread identities and public window creation',()=>{
    for(const a of actors){assert.equal(api(a,'GetCurrentThreadId'),a.tid);a.pid=api(a,'GetCurrentProcessId');a.root=create(a);}
    assert.notEqual(actors[0].root,actors[1].root);assert.equal(actors[0].pid,actors[1].pid);
  });
  assert.equal(failures.length,0,'runtime setup controls must pass');
  for(const owner of actors)for(const caller of actors)for(const output of [false,true])
    check(`local creator=${owner.tid} caller=${caller.tid} output=${output}`,()=>query(caller,owner.root,owner.tid,owner.pid,output));
  for(const owner of actors)check('minimal-host PID fallback with real local creator='+owner.tid,()=>{
    assert(mirrorHosts.every(host=>host.get_window_info(owner.root,3)===owner.pid),'real mirrored PID control');
    suppressMirror=true;
    try {assert(mirrorHosts.every(host=>host.get_window_info(owner.root,3)===0));
      for(const caller of actors)for(const output of [false,true])query(caller,owner.root,owner.tid,owner.pid,output);}
    finally {suppressMirror=false;}
  });
  for(const owner of actors)check('WNDPROC update preserves creator='+owner.tid,()=>{
    const other=actors.find(a=>a!==owner);
    assert.equal(api(other,'SetWindowLongA',owner.root,-4,other.proc),owner.proc);
    try {assert.equal(main.get_window_thread(owner.root),owner.tid);query(other,owner.root,owner.tid,owner.pid);}
    finally {assert.equal(api(other,'SetWindowLongA',owner.root,-4,owner.proc),other.proc);}
  });
  for(const a of actors)check('nested guest callback creator queries caller='+a.tid,()=>{
    const other=actors.find(x=>x!==a);wr(a.callback,other.root);
    for(let i=4;i<24;i+=4)wr(a.callback+i,0xdeadbeef);
    assert.equal(api(a,'SendMessageA',a.root,0x8001,0,0),0x13572468);
    assert.equal(rd(a.callback+4),other.tid);assert.equal(rd(a.callback+8),a.tid);
    assert.equal(rd(a.callback+12),other.pid);assert.equal(rd(a.callback+16),0x76543210);
    assert.equal(rd(a.callback+20),0xdeadbeef);
  });
  for(const owner of actors)check('destroyed record and slot reuse creator='+owner.tid,()=>{
    const other=actors.find(a=>a!==owner),dead=create(owner),g=main.wnd_lookup_generation(dead);
    const slot=Array.from({length:256},(_,i)=>i).find(i=>main.wnd_slot_hwnd(i)===dead);assert.notEqual(slot,undefined);
    assert.equal(api(owner,'DestroyWindow',dead),1);assert.equal(api(other,'IsWindow',dead),0);
    query(other,dead,0,0);const replacement=create(other);
    try {assert.equal(main.wnd_slot_hwnd(slot),replacement,'real allocator reused retired slot');
      assert.notEqual(replacement,dead);assert.notEqual(main.wnd_lookup_generation(replacement),g);
      query(owner,replacement,other.tid,other.pid);query(other,dead,0,0);}
    finally {assert.equal(api(other,'DestroyWindow',replacement),1);}
  });
  for(const caller of actors)for(const hwnd of [0,0xffffffff,0x77777777])for(const output of [false,true])
    check(`invalid hwnd=${hwnd} caller=${caller.tid} output=${output}`,()=>query(caller,hwnd,0,0,output));
  for(const owner of actors)check('native control creator='+owner.tid,()=>{
    const hwnd=create(owner,native);try {for(const caller of actors)query(caller,hwnd,owner.tid,owner.pid);}
    finally {assert.equal(api(owner,'DestroyWindow',hwnd),1);}
  });
  check('real host-only registry PID with unavailable foreign creator keeps fallback',()=>{
    // Separate memory/process instance uses the same real renderer registry.
    // No synthetic host row or forced thread metadata is supplied.
    const foreignImports=createHostImports({getMemory:()=>foreignMemory.buffer,renderer,resourceJson:h.hostCtx.resourceJson,onExit:()=>{}});
    const foreignMemory=new WebAssembly.Memory({initial:8192,maximum:8192,shared:true});
    foreignImports.host.memory=foreignMemory;
    const foreign=new WebAssembly.Instance(module,foreignImports).exports;
    new Uint8Array(foreignMemory.buffer).set(fixture,foreign.get_staging());assert(checkLoadPeEntry(foreign.load_pe(fixture.length)));
    foreign.set_api_log(0);
    // Query a real window published by the main process. The querying process
    // has no local window records; it has no authoritative foreign thread ID.
    const stack=foreign.guest_alloc(4096)+2048;
    const write=(p,v)=>foreign.guest_write32(p,v);
    const thunk=foreign.guest_read32(iat('GetProcAddress'));
    const put=s=>{const p=foreign.guest_alloc(s.length+1);for(let i=0;i<=s.length;i++)new Uint8Array(foreignMemory.buffer)[foreign.guest_to_wasm(p+i)]=s.charCodeAt(i)||0;return p;};
    const invoke=(entry,args)=>{write(stack,0);args.forEach((v,i)=>write(stack+4+i*4,v));foreign.set_esp(stack);foreign.set_eip(entry);foreign.clear_yield();
      for(let i=0;i<64&&foreign.get_eip()&&!foreign.get_yield_reason();i++)foreign.run(2048);
      assert.equal(foreign.get_eip(),0);assert.equal(foreign.get_yield_reason(),0);assert.equal(foreign.get_esp(),stack+4+args.length*4);return foreign.get_eax()>>>0;};
    const user=invoke(foreign.guest_read32(iat('GetModuleHandleA')),[put('user32.dll')]);
    const queryEntry=invoke(thunk,[user,put('GetWindowThreadProcessId')]),pid=foreign.guest_alloc(4);
    assert.equal(foreign.get_window_thread(actors[1].root),0);
    assert.equal(invoke(queryEntry,[actors[1].root,0]),1,'optional foreign PID omitted');
    assert.equal(invoke(queryEntry,[actors[1].root,pid]),1,'historical unknown foreign thread fallback');
    assert.equal(foreign.guest_read32(pid)>>>0,actors[1].pid);
  });
  check('owner teardown',()=>{for(const a of actors)assert.equal(api(a,'DestroyWindow',a.root),1);assert.equal(Object.keys(renderer.windows).length,0);});
  const summary={passed:cases.filter(c=>c.pass).length,failed:failures.length,cases,failures};
  console.log(JSON.stringify(summary));assert.equal(failures.length,0,JSON.stringify(failures,null,2));
  if(legacy)require('./test-window-thread-id-local.cjs').run();
  return summary;
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
