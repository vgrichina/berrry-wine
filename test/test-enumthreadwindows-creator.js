'use strict';

// Whole production module; real PE loader/thunks, independently initialized
// guest threads, public window creation and guest WNDPROC callbacks. Diagnostic
// owner/generation getters are read-only controls, never setup or the oracle.
// Owner destruction includes owned windows:
// https://learn.microsoft.com/windows/win32/api/winuser/nf-winuser-destroywindow
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {createHostImports} = require('../lib/host-imports');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];

async function run({bytes: suppliedBytes, report = true, workerTid = 2} = {}) {
  assert(Number.isInteger(workerTid)&&workerTid>=2&&workerTid<=16);
  const file = process.argv.find(a => a.endsWith('.wasm')) || process.env.WINE_TEST_WASM;
  const bytes = suppliedBytes || (file ? fs.readFileSync(file) : require('./compile-src').compileSrcWasm());
  if(report)console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  const module = new WebAssembly.Module(bytes), failures = [];
  let onDestroy,onTicks;
  const observe=host=>{const original=host.destroy_window;host.destroy_window=hwnd=>{
    const result=original(hwnd);if(onDestroy)onDestroy(hwnd);return result;};
    const ticks=host.get_ticks;host.get_ticks=()=>{const result=ticks();if(onTicks)onTicks();return result;};};
  const h = await bootRenderHarness({fonts:'none', prebuiltModule:module, beforeInstantiate:(_ctx,host)=>observe(host)});
  const {exports:main, memory, renderer} = h;
  const fixture = makeFixture(); new Uint8Array(memory.buffer).set(fixture,main.get_staging());
  assert(checkLoadPeEntry(main.load_pe(fixture.length))); main.set_api_log(0);
  const ctx = {getMemory:()=>memory.buffer, renderer, resourceJson:h.hostCtx.resourceJson, onExit:()=>{}};
  const imports = createHostImports(ctx); imports.host.memory = memory;
  observe(imports.host);
  const instance = new WebAssembly.Instance(module, imports), worker = instance.exports;
  ctx.exports = worker; ctx.instance = instance; ctx.wasmMemory = memory;
  worker.init_thread(workerTid-1,main.get_image_base(),main.get_code_start(),main.get_code_end(),
    main.get_thunk_base(),main.get_thunk_end(),main.get_num_thunks(),main.get_rsrc_rva());
  // Scheduler allocation range, set before creation; never rewrite an owner.
  worker.set_hwnd_base(0x18001); worker.set_api_log(0);
  const alloc=n=>{const p=main.guest_alloc(n)>>>0;assert(p);return p;};
  // A translated first byte does not authorize a linear span. Keep guest
  // code and data initialization valid across noncontiguous guest pages too.
  const put=(p,b)=>b.forEach((v,i)=>main.guest_write8(p+i,v));
  const read=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>main.guest_read8(p+i)));
  const fill=(p,n,v)=>{for(let i=0;i<n;i++)main.guest_write8(p+i,v);};
  const wr=(p,v)=>main.guest_write32(p,v>>>0), rd=p=>main.guest_read32(p)>>>0;
  const input=b=>{const p=alloc(b.length);put(p,b);return p;};
  const str=s=>input(Buffer.from(s+'\0'));
  const marker=alloc(4), continuation=input([0xc7,0x05,...u32(marker),...u32(0x2345abcd),0xc3]);
  const actors = [main,worker].map((e,i)=>({e,tid:i?workerTid:1,stack:alloc(16384)+12288,entries:{}}));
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
    for(const name of ['GetCurrentThreadId','GetCurrentProcessId','GetTickCount','SetLastError','GetLastError']) {
      a.entries[name]=call(a,rd(iat('GetProcAddress')),kernel,str(name));assert(a.entries[name]);
    }
    for(const name of ['CreateWindowExA','RegisterClassA','DestroyWindow','IsWindow',
      'GetWindowThreadProcessId','SetWindowLongA','SendMessageA','EnumThreadWindows','EnumWindows','EnumChildWindows','GetParent','GetWindowLongA','GetWindow']) {
      a.entries[name]=call(a,rd(iat('GetProcAddress')),user,str(name));assert(a.entries[name]);
    }
    a.proc=input([0x81,0x7c,0x24,8,...u32(0x81),0xb8,0,0,0,0,0x0f,0x94,0xc0,0xc2,16,0]);
    a.klass=str('EnumCreatorGuest'+a.tid);const wc=alloc(40);fill(wc,40,0);
    wr(wc+4,a.proc);wr(wc+16,0x400000);wr(wc+36,a.klass);assert(api(a,'RegisterClassA',wc));
  }
  const [a,b]=actors, title=str('Enum guest'), native=str('STATIC');
  const create=(actor,style=0x90000000,parent=0,cls=actor.klass)=>{
    const hwnd=api(actor,'CreateWindowExA',0,cls,title,style,0,0,40,30,parent,0,0x400000,0);
    assert(hwnd);assert.equal(api(actor,'IsWindow',hwnd),1);
    assert.equal(api(actor,'GetWindowThreadProcessId',hwnd,0),actor.tid);return hwnd;
  };
  // Each emitted WNDENUMPROC executes on the x86 interpreter, preserves all
  // callee-saved registers, records the actual HWND/opaque LPARAM, optionally
  // calls public APIs, then executes RET 8. No JS callback return simulation.
  function callback(actor,{stop=0,value=0x80000002,action=[],data: suppliedData=0,code: suppliedCode=0}={}) {
    const data=suppliedData||alloc(2048);fill(data,2048,0);
    // Keep the original allocation sizes/placement. Interleaved unused DWORDs
    // and header/tail bytes are independent guards around the guest's stores.
    const guards=[];
    for(let i=4;i<2048;i++)if(i<16||(i>=1024&&i<1040)||
      (i<1040?(i-16)%8>=4:(i-1040)%8>=4))guards.push(i);
    for(const i of guards)main.guest_write8(data+i,0xa5);
    const body=[0x8b,0x0d,...u32(data),0x8b,0x44,0x24,4,0x89,0x04,0xcd,...u32(data+16),
      0x8b,0x44,0x24,8,0x89,0x04,0xcd,...u32(data+1040),0xff,0x05,...u32(data),
      ...(typeof action==='function'?action(data):action),0xb8,...u32(value),...(stop?[0x83,0x3d,...u32(data),stop,0x75,2,0x31,0xc0]:[]),0xc2,8,0];
    const code=suppliedCode||input(body);if(suppliedCode)put(code,body);
    const verify=()=>{assert(rd(data)<=126,'bounded callback record count');
      for(const i of guards)assert.equal(main.guest_read8(data+i),0xa5,'callback data guard '+i);
      assert.deepEqual(read(code,body.length),Buffer.from(body),'callback guest code unchanged');};
    return {code,data,verify,
      reset(){fill(data,2048,0);for(const i of guards)main.guest_write8(data+i,0xa5);},
      seen(){verify();return Array.from({length:rd(data)},(_,i)=>rd(data+16+i*8));},
      payloads(){verify();return Array.from({length:rd(data)},(_,i)=>rd(data+1040+i*8));}};
  }
  const checks=[];
  const check=(name,fn)=>{try{fn();checks.push({name,pass:true});if(report)console.log('PASS '+name);}
    catch(error){checks.push({name,pass:false});failures.push({name,error:error.stack});if(report)console.error('FAIL '+name+'\n'+error.stack);}};
  const same=(actual,expected)=>assert.deepEqual(actual.slice().sort((x,y)=>x-y),expected.slice().sort((x,y)=>x-y));
  const enumerate=(actor,kind,id,cb,payload=0x87654321)=>{
    const result=kind==='EnumWindows'?api(actor,kind,cb.code,payload):api(actor,kind,id,cb.code,payload);
    cb.verify();return result;
  };
  check('setup: public identities, hidden/owned/native/child windows from two guest threads',()=>{
    for(const actor of actors){assert.equal(api(actor,'GetCurrentThreadId'),actor.tid);
      // The final self-destroying walk must visit the popup before its owner:
      // DestroyWindow(owner) also retires owned windows. Ordinary USER calls
      // leave an earlier free slot for the popup; no metadata is rewritten.
      // This controls this fixture's walk order, not a Windows order promise.
      const earlier=create(actor,0);
      actor.root=create(actor);actor.hidden=create(actor,0);
      assert.equal(api(actor,'DestroyWindow',earlier),1);
      actor.popup=create(actor,0x80000000,actor.root);
      actor.child=create(actor,0x40000000,actor.root);actor.grandchild=create(actor,0x40000000,actor.child);
      actor.native=create(actor,0,0,native);actor.tops=[actor.root,actor.hidden,actor.popup,actor.native];
      assert.equal(api(actor,'GetWindow',actor.popup,4),actor.root,'owned popup control');
      assert.equal(api(actor,'GetParent',actor.child),actor.root);
      assert.equal(api(actor,'GetWindowLongA',actor.hidden,-16)&0x10000000,0,'hidden control');}
    assert.notEqual(a.root,b.root);
  });
  assert.equal(failures.length,0,'independent setup controls');
  // Microsoft documents nonzero BOOL continuation and FALSE termination;
  // EnumWindows explicitly lets the callback supply its caller's last error.
  // Expected membership comes from the independently created windows above.
  for(const kind of ['EnumWindows','EnumThreadWindows','EnumChildWindows'])
    for(const value of [1,2,0x80000000,0xffffffff])
      for(const stop of [0,1,2])check(kind+' opaque BOOL='+value+' FALSE='+stop,()=>{
        const cb=callback(a,{value,stop}),expected=kind==='EnumWindows'?[...a.tops,...b.tops]:
          kind==='EnumThreadWindows'?a.tops:[a.child,a.grandchild];
        const result=enumerate(a,kind,kind==='EnumThreadWindows'?1:a.root,cb,0xffffffff);
        assert.equal(new Set(cb.seen()).size,cb.seen().length,'no duplicate callbacks');
        if(stop){assert.equal(cb.seen().length,stop);assert(cb.seen().every(h=>expected.includes(h)));}
        else same(cb.seen(),expected);
        assert(cb.payloads().every(v=>v===0xffffffff));
        if(kind!=='EnumChildWindows')assert.equal(result,stop?0:1);
      });
  for(const error of [0,0x12345678,0xffffffff])check('EnumWindows callback supplied last error '+error,()=>{
    api(a,'SetLastError',0xdeadbeef);
    const cb=callback(a,{stop:1,action:[0x68,...u32(error),0xb8,...u32(a.entries.SetLastError),0xff,0xd0]});
    assert.equal(enumerate(a,'EnumWindows',0,cb),0);
    assert.equal(cb.seen().length,1);assert.equal(api(a,'GetLastError'),error);
  });
  check('EnumWindows nested FALSE retains outer BOOL and callback supplied error',()=>{
    const inner=callback(a,{stop:1,action:[0x68,...u32(0x87654321),0xb8,...u32(a.entries.SetLastError),0xff,0xd0]});
    const result=alloc(4),action=[0x6a,0,0x68,...u32(inner.code),0xb8,...u32(a.entries.EnumWindows),0xff,0xd0,
      0xa3,...u32(result),0x68,...u32(0x12345678),0xb8,...u32(a.entries.SetLastError),0xff,0xd0];
    const outer=callback(a,{stop:1,action});assert.equal(enumerate(a,'EnumWindows',0,outer),0);
    assert.equal(rd(result),0);assert.equal(inner.seen().length,1);assert.equal(outer.seen().length,1);
    assert.equal(api(a,'GetLastError'),0x12345678);
  });
  for(const caller of actors)for(const owner of actors)for(const payload of [0,0x87654321,0xffffffff])
    check('thread creator='+owner.tid+' caller='+caller.tid+' payload='+payload,()=>{
      const cb=callback(caller);assert.equal(enumerate(caller,'EnumThreadWindows',owner.tid,cb,payload),1);
      same(cb.seen(),owner.tops);assert(cb.payloads().every(v=>v===(payload>>>0)));
    });
  for(const caller of actors)for(const kind of ['EnumWindows','EnumChildWindows'])check(kind+' independent process/descendant caller='+caller.tid,()=>{
    const cb=callback(caller);enumerate(caller,kind,a.root,cb);
    same(cb.seen(),kind==='EnumWindows'?[...a.tops,...b.tops]:[a.child,a.grandchild]);
  });
  for(const kind of ['EnumThreadWindows','EnumWindows','EnumChildWindows'])for(const stop of (kind==='EnumChildWindows'?[1,2]:kind==='EnumWindows'?[1,2,8]:[1,2,4]))check(kind+' callback FALSE stop='+stop,()=>{
    const cb=callback(a,{stop}),result=enumerate(a,kind,kind==='EnumThreadWindows'?1:a.root,cb);
    assert.equal(cb.seen().length,stop);if(kind!=='EnumChildWindows')assert.equal(result,0);
  });
  for(const tid of [0,99,0x80000002])check('absent requested thread '+tid+' is empty/FALSE',()=>{
    const cb=callback(a);assert.equal(enumerate(a,'EnumThreadWindows',tid,cb),0);assert.deepEqual(cb.seen(),[]);
  });
  check('cross-thread WNDPROC update preserves creator and thread membership',()=>{
    assert.equal(api(b,'SetWindowLongA',a.root,-4,b.proc),a.proc);
    try {assert.equal(api(b,'GetWindowThreadProcessId',a.root,0),1);
      const cb=callback(b);assert.equal(enumerate(b,'EnumThreadWindows',1,cb),1);same(cb.seen(),a.tops);}
    finally {assert.equal(api(b,'SetWindowLongA',a.root,-4,a.proc),b.proc);}
  });
  for(const outer of ['EnumThreadWindows','EnumWindows','EnumChildWindows'])
    for(const inner of ['EnumThreadWindows','EnumWindows','EnumChildWindows'])check('real nested '+outer+'/'+inner+' distinct filter/payload',()=>{
      const nested=callback(a),result=alloc(4);wr(result,0xdeadbeef);
      const args=inner==='EnumWindows'?[nested.code,0x1234abcd]:[inner==='EnumThreadWindows'?b.tid:b.root,nested.code,0x1234abcd];
      const action=[...args.slice().reverse().flatMap(v=>[0x68,...u32(v)]),0xb8,...u32(a.entries[inner]),0xff,0xd0,0xa3,...u32(result)];
      const cb=callback(a,{action});const r=enumerate(a,outer,outer==='EnumThreadWindows'?1:a.root,cb);
      const expected=outer==='EnumThreadWindows'?a.tops:outer==='EnumWindows'?[...a.tops,...b.tops]:[a.child,a.grandchild];
      same(cb.seen(),expected);assert(cb.payloads().every(v=>v===0x87654321));
      const each=inner==='EnumThreadWindows'?b.tops:inner==='EnumWindows'?[...a.tops,...b.tops]:[b.child,b.grandchild];
      assert.equal(nested.seen().length,expected.length*each.length);
      for(let i=0;i<expected.length;i++)same(nested.seen().slice(i*each.length,(i+1)*each.length),each);
      assert(nested.payloads().every(v=>v===0x1234abcd));if(inner!=='EnumChildWindows')assert.equal(rd(result),1);
      if(outer!=='EnumChildWindows')assert.equal(r,1);
    });
  check('successive mixed walks clear stopped/empty/thread state',()=>{
    for(let i=0;i<3;i++)for(const [kind,id,expected]of [['EnumThreadWindows',b.tid,b.tops],['EnumWindows',0,[...a.tops,...b.tops]],
      ['EnumThreadWindows',99,[]],['EnumChildWindows',a.root,[a.child,a.grandchild]],['EnumThreadWindows',1,a.tops]]){
      const cb=callback(a);enumerate(a,kind,id,cb);same(cb.seen(),expected);}
  });
  check('callback destroys future window; reused slot belongs to other creator',()=>{
    const victim=create(a),slot=Array.from({length:256},(_,i)=>i).find(i=>main.wnd_slot_hwnd(i)===victim);
    assert.notEqual(slot,undefined);let replacement=0;
    onDestroy=hwnd=>{if(hwnd!==victim)return;onDestroy=null;onTicks=()=>{onTicks=null;replacement=create(b);};};
    const operation=[0x68,...u32(victim),0xb8,...u32(a.entries.DestroyWindow),0xff,0xd0,0xb8,...u32(a.entries.GetTickCount),0xff,0xd0];
    const cb=callback(a,{action:data=>[0x83,0x3d,...u32(data),1,0x75,operation.length,...operation]});
    try {assert.equal(enumerate(a,'EnumThreadWindows',1,cb),1);same(cb.seen(),a.tops);
      assert(replacement);assert.equal(main.wnd_slot_hwnd(slot),replacement,'actual retired slot reuse');
      assert.equal(api(a,'GetWindowThreadProcessId',replacement,0),b.tid);assert.equal(api(a,'IsWindow',victim),0);
      const next=callback(a);enumerate(a,'EnumThreadWindows',b.tid,next);same(next.seen(),[...b.tops,replacement]);
      const process=callback(a);enumerate(a,'EnumWindows',0,process);same(process.seen(),[...a.tops,...b.tops,replacement]);
      const descendants=callback(a);enumerate(a,'EnumChildWindows',a.root,descendants);same(descendants.seen(),[a.child,a.grandchild]);
    } finally {onDestroy=null;onTicks=null;if(replacement)assert.equal(api(b,'DestroyWindow',replacement),1);}
  });
  for(const outer of ['EnumThreadWindows','EnumWindows','EnumChildWindows'])check('nested FALSE followed by outer stop '+outer,()=>{
    const nested=callback(a,{stop:1}), result=alloc(4);
    const action=[0x68,...u32(0xffffffff),0x68,...u32(nested.code),0x6a,b.tid,
      0xb8,...u32(a.entries.EnumThreadWindows),0xff,0xd0,0xa3,...u32(result)];
    const cb=callback(a,{stop:1,action});const r=enumerate(a,outer,outer==='EnumThreadWindows'?1:a.root,cb);
    assert.equal(cb.seen().length,1);assert.equal(nested.seen().length,1);assert.equal(rd(result),0);
    if(outer!=='EnumChildWindows')assert.equal(r,0);
    const next=callback(a);assert.equal(enumerate(a,'EnumThreadWindows',1,next),1);same(next.seen(),a.tops);
  });
  check('empty nested thread walk restores outer seen and requested creator',()=>{
    const nested=callback(a),result=alloc(4),action=[0x6a,0,0x68,...u32(nested.code),0x6a,99,
      0xb8,...u32(a.entries.EnumThreadWindows),0xff,0xd0,0xa3,...u32(result)];
    const cb=callback(a,{action});assert.equal(enumerate(a,'EnumThreadWindows',b.tid,cb),1);
    same(cb.seen(),b.tops);assert.equal(rd(result),0);assert.deepEqual(nested.seen(),[]);
  });
  for(const kind of ['EnumWindows','EnumChildWindows'])check(kind+' destroys future callback target and reuses retired slot on next walk',()=>{
    const child=kind==='EnumChildWindows',victim=create(a,child?0x40000000:0,child?a.root:0);
    const slot=Array.from({length:256},(_,i)=>i).find(i=>main.wnd_slot_hwnd(i)===victim);
    assert.notEqual(slot,undefined);
    const operation=[0x68,...u32(victim),0xb8,...u32(a.entries.DestroyWindow),0xff,0xd0];
    const cb=callback(a,{action:data=>[0x83,0x3d,...u32(data),1,0x75,operation.length,...operation]});
    const expected=child?[a.child,a.grandchild]:[...a.tops,...b.tops];
    const result=enumerate(a,kind,a.root,cb);same(cb.seen(),expected);
    if(!child)assert.equal(result,1);
    assert.equal(api(a,'IsWindow',victim),0);
    const replacement=create(a,child?0x40000000:0,child?a.root:0);
    try {assert.equal(main.wnd_slot_hwnd(slot),replacement,'actual slot reuse after walk');
      assert.notEqual(replacement,victim,'fresh HWND lifetime');
      const next=callback(a);enumerate(a,kind,a.root,next);same(next.seen(),[...expected,replacement]);
      const repeat=callback(a);enumerate(a,kind,a.root,repeat);
      assert.deepEqual(repeat.seen(),next.seen(),'stable order in unchanged fixture, no general Z-order claim');
    } finally {assert.equal(api(a,'DestroyWindow',replacement),1);}
  });
  for(const kind of ['EnumThreadWindows','EnumWindows'])check(kind+' owner retirement excludes unvisited owned popup and child',()=>{
    // Keep the opposite order as an independent lifetime control. A callback
    // destroys a future owner and popup; neither may be enumerated afterwards.
    const owner=create(a,0),popup=create(a,0x80000000,owner),child=create(a,0x40000000,owner);
    // The surrounding tops survive to exercise every original case below.
    const operation=[0x68,...u32(owner),0xb8,...u32(a.entries.DestroyWindow),0xff,0xd0];
    const destroy=callback(a,{action:data=>[0x83,0x3d,...u32(data),1,0x75,operation.length,...operation]});
    assert.equal(enumerate(a,kind,1,destroy),1);
    same(destroy.seen(),kind==='EnumThreadWindows'?a.tops:[...a.tops,...b.tops]);
    for(const hwnd of [owner,popup,child])assert.equal(api(a,'IsWindow',hwnd),0,'recursively retired lifetime');
    assert.equal(api(a,'DestroyWindow',popup),0,'retired popup cannot be destroyed twice');
  });
  check('guest-addressed callback data and split-page code retain independent guards',()=>{
    const kernel=call(a,rd(iat('GetModuleHandleA')),str('kernel32.dll'));
    for(const name of ['HeapCreate','HeapAlloc','HeapSize','HeapValidate','HeapFree','HeapDestroy','VirtualAlloc','VirtualFree']){
      a.entries[name]=call(a,rd(iat('GetProcAddress')),kernel,str(name));assert(a.entries[name]);
    }
    const heap=api(a,'HeapCreate',0x04000000,4096,0);assert(heap);
    const shared=api(a,'HeapAlloc',heap,8,2080);assert(shared>=0x80000000&&shared<0x81000000);
    assert.equal(api(a,'HeapSize',heap,0,shared),2080);assert.equal(api(a,'HeapValidate',heap,0,shared),1);
    // Keep g2w's authority guard intact: this allocation has no linear alias.
    assert.throws(()=>main.guest_to_wasm(shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    const maps=[];
    const reserve=p=>{assert.equal(api(a,'VirtualAlloc',p,65536,0x3000,4),p);maps.push(p);return p;};
    try {
      const first=reserve(0x30000000),spacer=reserve(0x28000000),second=reserve(0x30010000);
      assert.notEqual(main.guest_to_wasm(second)>>>0,(main.guest_to_wasm(first)+65536)>>>0,'noncontiguous backing');
      fill(spacer,65536,0xc7);
      for(const actor of actors)for(const kind of ['EnumThreadWindows','EnumWindows','EnumChildWindows'])
        for(const layout of ['shared-data/split-code','split-data']){
          const data=layout==='split-data'?second-1024:shared+16;
          fill(data-16,16,0x69);fill(data+2048,16,0x96);
          const cb=callback(actor,{data,code:layout==='split-data'?0:second-20});
          const result=enumerate(actor,kind,kind==='EnumThreadWindows'?b.tid:a.root,cb,0x87654321);
          same(cb.seen(),kind==='EnumThreadWindows'?b.tops:kind==='EnumWindows'?[...a.tops,...b.tops]:[a.child,a.grandchild]);
          assert(cb.payloads().every(v=>v===0x87654321));if(kind!=='EnumChildWindows')assert.equal(result,1);
          assert.deepEqual(read(data-16,16),Buffer.alloc(16,0x69),'leading data guard');
          assert.deepEqual(read(data+2048,16),Buffer.alloc(16,0x96),'trailing data guard');
        }
      assert.deepEqual(read(spacer,65536),Buffer.alloc(65536,0xc7),'entire physical spacer');
      assert.throws(()=>worker.guest_to_wasm(shared),/ESHAREDHEAP_LINEAR_ACCESS/);
    } finally {
      for(const p of maps.reverse())assert.equal(api(a,'VirtualFree',p,0,0x8000),1);
      assert.equal(api(a,'HeapFree',heap,0,shared),1);assert.equal(api(a,'HeapDestroy',heap),1);
    }
  });
  check('callback destroys itself: continuation still visits remaining creator windows',()=>{
    const victim=create(a), cb=callback(a,{action:[0xff,0x74,0x24,4,0xb8,...u32(a.entries.DestroyWindow),0xff,0xd0]});
    // All enumerated windows are owned by this caller. The callback retires
    // each current HWND through DestroyWindow including the temporary victim.
    assert.equal(enumerate(a,'EnumThreadWindows',1,cb),1);same(cb.seen(),[...a.tops,victim]);
    for(const hwnd of cb.seen())assert.equal(api(a,'IsWindow',hwnd),0);
    assert.equal(enumerate(a,'EnumThreadWindows',1,callback(a)),0);
  });
  check('owner teardown',()=>{for(const hwnd of b.tops.slice().reverse())assert.equal(api(b,'DestroyWindow',hwnd),1);
    assert.equal(Object.keys(renderer.windows).length,0);
    for(const kind of ['EnumThreadWindows','EnumWindows','EnumChildWindows']){
      const cb=callback(a),result=enumerate(a,kind,kind==='EnumThreadWindows'?1:0,cb);
      assert.deepEqual(cb.seen(),[]);if(kind!=='EnumChildWindows')assert.equal(result,kind==='EnumThreadWindows'?0:1);
    }});
  const summary={passed:checks.filter(c=>c.pass).length,failed:failures.length,cases:checks,failures};
  h.hostCtx.stopAudio?.();ctx.stopAudio?.();
  if(report)console.log(JSON.stringify(summary));
  if(failures.length){const error=new assert.AssertionError({message:JSON.stringify(failures,null,2),actual:failures.length,expected:0});
    error.summary=summary;throw error;}
  return summary;
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
