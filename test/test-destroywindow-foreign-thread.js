'use strict';

// Whole shipped module, public loader-resolved x86 thunks, two independently
// initialized guest threads sharing memory and the real host window registry.
// No added WAT exports, forced HWND owners or mocked guest notifications.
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
  const module = new WebAssembly.Module(bytes), failures = [], trace = [];
  let ticks = 0, onDestroy;
  function observe(host, tid) {
    for (const name of ['destroy_window','activate_window','show_window','set_window_class','exit']) {
      const original = host[name];
      host[name] = (...args) => {
        trace.push([tid,name,...args]);
        const result = original(...args);
        if (name === 'destroy_window' && onDestroy) onDestroy(args[0]);
        return result;
      };
    }
  }
  const h = await bootRenderHarness({fonts:'none', prebuiltModule:module,
    extraHostOverrides:{get_ticks:()=>ticks}, beforeInstantiate:(_ctx, host)=>observe(host,1)});
  const {exports:main, memory, renderer} = h;
  const fixture = makeFixture(); new Uint8Array(memory.buffer).set(fixture,main.get_staging());
  assert(checkLoadPeEntry(main.load_pe(fixture.length))); main.set_api_log(0);
  const ctx = {getMemory:()=>memory.buffer, renderer, resourceJson:h.hostCtx.resourceJson, onExit:()=>{}};
  const imports = createHostImports(ctx); imports.host.memory = memory;
  imports.host.get_ticks = () => ticks; observe(imports.host,2);
  const instance = new WebAssembly.Instance(module, imports), worker = instance.exports;
  ctx.exports = worker; ctx.instance = instance; ctx.wasmMemory = memory;
  worker.init_thread(1,main.get_image_base(),main.get_code_start(),main.get_code_end(),
    main.get_thunk_base(),main.get_thunk_end(),main.get_num_thunks(),main.get_rsrc_rva());
  // Match ThreadManager's disjoint per-worker HWND allocation range. This sets
  // the next allocation, never the owner of an existing window.
  worker.set_hwnd_base(0x18001);
  worker.set_api_log(0);
  const alloc=n=>{const p=main.guest_alloc(n)>>>0;assert(p);return p;};
  const raw=(p,n)=>new Uint8Array(memory.buffer,main.guest_to_wasm(p)>>>0,n);
  const wr=(p,v)=>main.guest_write32(p,v>>>0), rd=p=>main.guest_read32(p)>>>0;
  const input=b=>{const p=alloc(b.length);raw(p,b.length).set(b);return p;};
  const str=s=>input(Buffer.from(s+'\0'));
  const actors = [main,worker].map((e,i)=>({e,tid:i+1,stack:alloc(16384)+12288,entries:{}}));
  function call(a,entry,...args) {
    const {e,stack} = a;
    wr(stack,0); args.forEach((v,i)=>wr(stack+4+i*4,v)); wr(stack+4+args.length*4,0xa5c3a5c3);
    const saved={ebx:0x12345678,esi:0x23456789,edi:0x3456789a,ebp:0x456789ab};
    for(const [r,v] of Object.entries(saved))e['set_'+r](v);
    e.set_esp(stack);e.set_eip(entry);e.clear_yield();
    for(let i=0;i<64&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
    assert.equal(e.get_eip(),0,'public x86 return');assert.equal(e.get_yield_reason(),0,'no spurious yield/exit');
    assert.equal(e.get_esp(),stack+4+args.length*4,'exact stdcall cleanup');
    assert.equal(rd(stack+4+args.length*4),0xa5c3a5c3,'caller guard');
    for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,'preserved '+r);
    assert.equal(e.get_current_thread_id(),a.tid,'caller identity retained');
    assert.equal(e.get_sync_msg_depth(),0,'no callback frame remains');return e.get_eax()>>>0;
  }
  const api=(a,name,...args)=>call(a,a.entries[name],...args);
  for(const a of actors) {
    const user=call(a,rd(iat('GetModuleHandleA')),str('user32.dll'));
    const kernel=call(a,rd(iat('GetModuleHandleA')),str('kernel32.dll'));
    a.currentTid=call(a,rd(iat('GetProcAddress')),kernel,str('GetCurrentThreadId'));assert(a.currentTid);
    for(const name of ['CreateWindowExA','RegisterClassA','DestroyWindow','IsWindow','GetWindowThreadProcessId',
      'SetTimer','KillTimer','PeekMessageA','PostMessageA','SetFocus','GetFocus','SetCapture','GetCapture',
      'PostQuitMessage','GetActiveWindow','SetActiveWindow','GetParent']) {
      a.entries[name]=call(a,rd(iat('GetProcAddress')),user,str(name));assert(a.entries[name],name);
    }
    a.msg=alloc(28);a.counts=alloc(1024);raw(a.counts,1024).fill(0);
    a.lastTid=alloc(4);a.nestedTarget=alloc(4);a.nestedResult=alloc(4);
    wr(a.nestedTarget,0);wr(a.nestedResult,0xdeadbeef);
    // Count valid guest notifications, record the executing guest thread, and
    // optionally reenter public DestroyWindow from WM_DESTROY. NCCREATE=TRUE.
    const proc=input([
      0x8b,0x44,0x24,8,0x50,0xb8,...u32(a.currentTid),0xff,0xd0,
      0xa3,...u32(a.lastTid),0x58,0x3d,0,1,0,0,0x73,8,
      0xb9,...u32(a.counts),0xff,0x04,0x81,
      0x83,0xf8,2,0x75,22,0xa1,...u32(a.nestedTarget),0x85,0xc0,0x74,13,
      0x50,0xba,...u32(a.entries.DestroyWindow),0xff,0xd2,0xa3,...u32(a.nestedResult),
      0x81,0x7c,0x24,8,0x81,0,0,0,0xb8,0,0,0,0,0x0f,0x94,0xc0,0xc2,16,0]);
    a.klass=str('DestroyThreadGuest'+a.tid);const wc=alloc(40);raw(wc,40).fill(0);
    wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,a.klass);assert(api(a,'RegisterClassA',wc));
  }
  const title=str('Guest ownership'), native=str('STATIC');
  const create=(a,parent=0,cls=a.klass)=>{
    const hwnd=api(a,'CreateWindowExA',0,cls,title,parent?0x50000000:0x90000000,
      0,0,40,30,parent,0,0x400000,0);
    assert(hwnd,'real CreateWindowExA');assert.equal(api(a,'IsWindow',hwnd),1);
    assert.equal(main.get_window_thread(hwnd),a.tid,'recorded creator from public creation');
    return hwnd;
  };
  const peek=(a,min,max)=>api(a,'PeekMessageA',a.msg,0,min,max,1)?[0,4,8,12].map(o=>rd(a.msg+o)):null;
  const counts=()=>actors.map(a=>Buffer.from(raw(a.counts,1024)).toString('hex'));
  const check=(name,fn)=>{try{fn();console.log('PASS '+name);}catch(error){
    failures.push({name,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);
  }};
  const [a,b]=actors;
  check('independent runtime controls: two thread identities and valid NCCREATE',()=>{
    for(const actor of actors) {
      assert.equal(call(actor,actor.currentTid),actor.tid);
      actor.root=create(actor);actor.child=create(actor,actor.root);actor.grandchild=create(actor,actor.child);
      assert.equal(rd(actor.lastTid),actor.tid);assert.equal(rd(actor.counts+0x81*4),3);
      assert.equal(api(actor,'GetParent',actor.grandchild),actor.child);
    }
    assert.notEqual(a.root,b.root);assert.notEqual(main.get_post_queue_base(),worker.get_post_queue_base());
  });
  assert.equal(failures.length,0,'independent controls must pass before testing rejection');
  for(const actor of actors)check('same-thread tree/native/focus/main destruction caller='+actor.tid,()=>{
    const n=create(actor,actor.root,native);assert.equal(api(actor,'DestroyWindow',n),1);
    const successor=create(actor);api(actor,'SetFocus',actor.grandchild);api(actor,'SetCapture',actor.grandchild);
    assert(api(actor,'SetTimer',actor.grandchild,11,10,0));api(actor,'PostQuitMessage',42);
    const before=[rd(actor.counts+8),rd(actor.counts+0x82*4)];
    assert.equal(api(actor,'DestroyWindow',actor.root),1,'zero notification result must not replace BOOL');
    assert.deepEqual([rd(actor.counts+8)-before[0],rd(actor.counts+0x82*4)-before[1]],[3,3]);
    assert.equal(rd(actor.lastTid),actor.tid);assert.equal(actor.e.get_main_hwnd(),successor);
    assert.equal(api(actor,'GetFocus'),successor);assert.equal(api(actor,'GetCapture'),0);
    assert.equal(actor.e.get_quit_flag(),2);assert.equal(peek(actor,0,0)[1],0x12);
    assert.equal(api(actor,'KillTimer',actor.grandchild,11),0);
    for(const dead of [actor.root,actor.child,actor.grandchild])assert.equal(api(actor,'IsWindow',dead),0);
    assert.equal(api(actor,'DestroyWindow',successor),1);
  });
  for(const [caller,owner]of [[a,b],[b,a]])check('foreign live tree rejection caller='+caller.tid,()=>{
    owner.root=create(owner);owner.child=create(owner,owner.root);owner.grandchild=create(owner,owner.child);
    api(owner,'SetFocus',owner.grandchild);api(owner,'SetActiveWindow',owner.root);
    api(owner,'SetCapture',owner.grandchild);
    assert(api(owner,'SetTimer',owner.root,9,10,0));assert(api(owner,'SetTimer',owner.grandchild,10,10,0));
    api(owner,'PostMessageA',owner.root,0x8051,0x1234,0x5678);
    const windows=Object.keys(renderer.windows), publications=windows.map(k=>renderer.windows[k]);
    renderer.inputQueue.push({hwnd:owner.root,type:'destroy-thread-sentinel'});
    const pending=renderer.inputQueue.slice(), before=counts();
    const state=actors.map(x=>[x.e.get_main_hwnd(),x.e.get_quit_flag(),api(x,'GetFocus'),api(x,'GetActiveWindow')]);
    const generations=[owner.root,owner.child,owner.grandchild].map(h=>main.wnd_lookup_generation(h));
    call(caller,rd(iat('SetLastError')),0x12345678);trace.length=0;
    const result=api(caller,'DestroyWindow',owner.root), error=call(caller,rd(iat('GetLastError')));
    console.log('OBS foreign '+JSON.stringify({caller:caller.tid,owner:owner.tid,result,error,trace:trace.slice()}));
    assert.equal(result,0); // Primary reference specifies no numeric error here.
    assert.deepEqual(trace,[]);assert.deepEqual(counts(),before);
    assert.deepEqual(actors.map(x=>[x.e.get_main_hwnd(),x.e.get_quit_flag(),api(x,'GetFocus'),api(x,'GetActiveWindow')]),state);
    assert.equal(api(owner,'GetCapture'),owner.grandchild);
    assert.deepEqual(Object.keys(renderer.windows),windows);
    assert.deepEqual(windows.map(k=>renderer.windows[k]),publications);
    assert.deepEqual(renderer.inputQueue,pending);
    for(const [i,h]of [owner.root,owner.child,owner.grandchild].entries()) {
      assert.equal(api(owner,'IsWindow',h),1);assert.equal(main.wnd_lookup_generation(h),generations[i]);
      assert.equal(main.get_window_thread(h),owner.tid);
    }
    assert.equal(api(owner,'GetParent',owner.child),owner.root);
    assert.equal(api(owner,'GetParent',owner.grandchild),owner.child);
    assert.deepEqual(peek(owner,0x8051,0x8051),[owner.root,0x8051,0x1234,0x5678]);
    ticks+=10;
    assert.deepEqual(peek(owner,0x113,0x113),[owner.root,0x113,9,0]);
    assert.deepEqual(peek(owner,0x113,0x113),[owner.grandchild,0x113,10,0]);
    assert.equal(api(owner,'KillTimer',owner.root,9),1);assert.equal(api(owner,'KillTimer',owner.grandchild,10),1);
  });
  for(const [caller,owner]of [[a,b],[b,a]])check('foreign native rejection and owner success caller='+caller.tid,()=>{
    const hwnd=create(owner,owner.root,native),before=counts(),generation=main.wnd_lookup_generation(hwnd);
    trace.length=0;assert.equal(api(caller,'DestroyWindow',hwnd),0);
    assert.deepEqual(trace,[]);assert.deepEqual(counts(),before);
    assert.equal(main.wnd_lookup_generation(hwnd),generation);
    assert.equal(main.get_window_thread(hwnd),owner.tid);assert.equal(api(owner,'IsWindow',hwnd),1);
    assert.equal(api(owner,'DestroyWindow',hwnd),1);assert.equal(api(owner,'IsWindow',hwnd),0);
  });
  check('guest WM_DESTROY reentry rejects foreign HWND and restores outer context',()=>{
    const foreign=create(b), own=create(a);wr(a.nestedTarget,foreign);
    const before=Buffer.from(raw(b.counts,1024));
    assert.equal(api(a,'DestroyWindow',own),1);assert.equal(rd(a.nestedResult),0);
    assert.equal(api(b,'IsWindow',foreign),1);assert.deepEqual(Buffer.from(raw(b.counts,1024)),before);
    wr(a.nestedTarget,0);assert.equal(api(b,'DestroyWindow',foreign),1);
  });
  check('host retirement reentry rejects foreign HWND on separate caller stack',()=>{
    const foreign=create(b), own=create(a), nested=alloc(16384)+12288;let seen=0;
    onDestroy=target=>{
      if(target!==own)return;onDestroy=null;
      const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=main['get_'+r]();
      const outer=a.stack;a.stack=nested;
      try{assert.equal(api(a,'DestroyWindow',foreign),0);assert.equal(api(b,'IsWindow',foreign),1);seen++;}
      finally{a.stack=outer;for(const [r,v]of Object.entries(saved))main['set_'+r](v);}
    };
    assert.equal(api(a,'DestroyWindow',own),1);assert.equal(seen,1);assert.equal(api(b,'DestroyWindow',foreign),1);
  });
  console.log(JSON.stringify({passed:9-failures.length,failed:failures.length}));
  assert.equal(failures.length,0,JSON.stringify(failures,null,2));
  if(legacy)require('./test-destroywindow-foreign-thread.cjs').run();
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
