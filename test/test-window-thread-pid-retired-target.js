'use strict';

// Win98 emulator guest USER validity compatibility. Full production module,
// loaded PE/NE and public x86 thunks; no real input, Wine or Windows oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowthreadprocessid
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const {bootRenderHarness}=require('./render-helper');
const {createHostImports}=require('../lib/host-imports');
const {ProcessDesktop}=require('../lib/process-desktop');
const {makeFixture,iat}=require('../tools/kernel32-native-fixture');
const {BASE,REGIONS}=require('../lib/region-map.generated');
const u32=n=>[n,n>>>8,n>>>16,n>>>24].map(b=>b&255);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const regionNames=['WND_RECORDS','WND_LOOKUP_RETIRED','WND_LOOKUP_GENERATIONS',
  'CLIENT_RECT','PAINT_FLAGS','NC_FLAGS','UPDATE_RECT','UPDATE_FLAGS'];

async function guest(module,desktop) {
  const policy={suppressPID:false};
  const trace=[],f=await bootRenderHarness({fonts:'none',prebuiltModule:module,
    beforeInstantiate(ctx,host) {
      if(desktop)desktop.attach(ctx,host);
      for(const [name,fn]of Object.entries(host))if(typeof fn==='function')
        host[name]=(...args)=>{trace.push([name,...args]);
          if(name==='get_window_info'&&args[1]===3&&policy.suppressPID)return 0;
          return fn(...args);};
    }});
  const {exports:e,memory,hostCtx:ctx}=f;
  ctx.instance=f.instance;ctx.wasmMemory=memory;
  if(desktop){e.set_hwnd_base(desktop.hwndBase);e.set_process_id(desktop.processId);}
  const pe=makeFixture();new Uint8Array(memory.buffer).set(pe,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));e.set_api_log(0);
  return {...actor(e,memory,ctx.renderer,f.host,trace,f),policy};
}
function actor(e,memory,renderer,host,trace,fixture={}) {
  const allocations=[],images=[],entries={},live=new Set();let calls=0;
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const read=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
  const put=(p,b)=>b.forEach((v,i)=>e.guest_write8(p+i,v));
  const wr=(p,v)=>e.guest_write32(p,v>>>0),rd=p=>e.guest_read32(p)>>>0;
  const input=b=>{const p=alloc(b.length);put(p,b);return p;};
  const str=s=>input(Buffer.from(s+'\0'));
  const code=b=>{const p=input(b);images.push([p,Buffer.from(b)]);return p;};
  const continued=alloc(4);wr(continued,0);
  const continuation=code([0xff,0x05,...u32(continued),0xc3]);
  let stackBase=alloc(16384),stack=stackBase+12288;
  const nested=alloc(16384);
  function call(entry,...args) {
    put(stackBase,Buffer.alloc(16384,0xa5));wr(stack,continuation);
    args.forEach((v,i)=>wr(stack+4+i*4,v));wr(stack+4+args.length*4,0);
    const upper=read(stack,4096),previous=rd(continued);
    const saved={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
    for(const [r,v]of Object.entries(saved))e['set_'+r](v);
    e.set_esp(stack);e.set_eip(entry);e.clear_yield();
    for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
    assert.equal(e.get_eip(),0,'bounded guest return');assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp()>>>0,stack+8+args.length*4,'stdcall ESP + continuation RET');
    assert.equal(rd(continued),previous+1,'continuation once');
    for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
    assert.equal(e.get_sync_msg_depth(),0);
    if(entry===entries.GetWindowThreadProcessId)assert.deepEqual(read(stack,4096),upper,'complete query frame');
    assert(read(stack+8+args.length*4,4096-8-args.length*4).every(b=>b===0xa5),'upper guard');
    assert(read(stackBase,4096).every(b=>b===0xa5),'lower guard');
    calls++;return e.get_eax()>>>0;
  }
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
  for(const name of ['RegisterClassA','UnregisterClassA','CreateWindowExA','DestroyWindow',
    'GetWindowThreadProcessId','IsWindow','GetWindowRect','SetWindowLongA','ShowWindow','SendMessageA']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const log=alloc(1024),counts=alloc(1024);put(log,Buffer.alloc(1024));put(counts,Buffer.alloc(1024));
  // Actual guest destruction callbacks query creator TID and optional PID.
  const proc=code([0x55,0x89,0xe5,0x68,...u32(log+0x300),0xff,0x75,8,
    0xb8,...u32(entries.GetWindowThreadProcessId),0xff,0xd0,
    0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x89,0x04,0x8d,...u32(log),
    0xff,0x04,0x8d,...u32(counts),0xb8,1,0,0,0,0x5d,0xc2,16,0]);
  const klass=str('ThreadPidRetirement3308Thread'+e.get_current_thread_id()),native=str('STATIC'),title=str('USER validity');
  const wc=alloc(40);put(wc,Buffer.alloc(40));wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);
  assert(api('RegisterClassA',wc));
  function create(cls=klass,style=0x90000000,parent=0) {
    const h=api('CreateWindowExA',0,cls,title,style,31,47,237,139,parent,0,0x400000,0);
    assert(h);assert.equal(e.wnd_lookup_live(h),1);live.add(h);return h;
  }
  function destroy(h){assert.equal(api('DestroyWindow',h),1);live.delete(h);}
  function nestedCall(fn) {
    const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=e['get_'+r]();
    const old=[stackBase,stack],oldContinued=rd(continued);stackBase=nested;stack=nested+12288;
    try{return fn();}finally{wr(continued,oldContinued);[stackBase,stack]=old;
      for(const [r,v]of Object.entries(saved))e['set_'+r](v);}
  }
  const state=()=>({regions:regionNames.map(n=>[n,hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))]),
    log:hash(read(log,1024)),counts:hash(read(counts,1024)),heap:Array.from({length:8},(_,i)=>e.heap_stat(i).toString()),
    heapPtr:e.get_heap_ptr(),sparsePtr:e.get_heap_sparse_ptr(),main:e.get_main_hwnd(),quit:e.get_quit_flag(),
    windows:Object.entries(renderer.windows).map(([h,w])=>[h,w.style,w.visible,w.x,w.y,w.w,w.h,w.parentHwnd,w.ownerHwnd]),
    input:JSON.stringify(renderer.inputQueue),foreground:renderer._foregroundWindow?.hwnd||0});
  function cleanup() {
    for(const h of [...live].reverse())if(e.wnd_lookup_live(h))destroy(h);
    assert(api('UnregisterClassA',klass,0x400000));
    for(const [p,b]of images)assert.deepEqual(read(p,b.length),b,'code canaries');
    for(const p of allocations.reverse())e.guest_free(p);
  }
  return {...fixture,e,memory,renderer,host,trace,alloc,read,put,wr,rd,str,code,call,api,
    entries,create,destroy,nestedCall,state,cleanup,klass,native,title,log,counts,proc,live,calls:()=>calls};
}
async function main(module) {
  const a=await guest(module),{e,renderer,host}=a,results=[];
  const check=(name,fn)=>{try{fn();results.push({name,pass:true});}
    catch(error){if(error instanceof WebAssembly.RuntimeError)throw error;
      results.push({name,pass:false});console.error('FAIL '+name+' '+error.message.split('\n')[0]);}};
  const out=a.alloc(32),unrelated=a.alloc(32);a.put(unrelated,Buffer.alloc(32,0xc3));
  const query=(label,h,tid,pid,g=a,outputs=[out+8,0])=>{
    for(const p of outputs){
      if(p)a.put(p-8,Buffer.alloc(20,0xa5));
      g.call(g.rd(iat('SetLastError')),0x12345678);
      const old=g.state(),other=a.read(unrelated,32);g.trace.length=0;
      const result=g.api('GetWindowThreadProcessId',h,p),effects=g.trace.slice(),after=g.state();
      const last=g.call(g.rd(iat('GetLastError')));
      check(label+' output='+p+' TID',()=>assert.equal(result,tid));
      check(label+' output='+p+' PID/canaries',()=>{
        if(p){const expected=Buffer.alloc(20,0xa5);if(pid)expected.writeUInt32LE(pid,8);
          assert.deepEqual(a.read(p-8,20),expected);}
        assert.deepEqual(a.read(unrelated,32),other);
      });
      check(label+' output='+p+' state',()=>assert.deepEqual(after,old));
      check(label+' output='+p+' inherited LastError',()=>assert.equal(last,0x12345678));
      if(e.wnd_lookup_retired(h))check(label+' before host PID query',()=>assert.deepEqual(effects,[]));
      console.log('OBS '+JSON.stringify({label,h,p,result,pid:p?a.rd(p):null,effects}));
    }
  };
  let b;
  try {
    query('NULL empty',0,0,0);query('unknown',0x7bad1234,0,0);
    // Existing desktop policy is PID zero with this harness; do not broaden it.
    const desktopPID=host.get_window_info(0x10000,3)>>>0;
    query('desktop existing policy',0x10000,desktopPID?1:0,desktopPID);
    const pid=host.get_window_info(a.create(),3)>>>0;assert(pid);
    const root=[...a.live][0],builtin=a.create(a.native),hidden=a.create(a.klass,0x80000000);
    const child=a.create(a.native,0x50000000,root),owned=a.create(a.klass,0x90000000,root),zero=a.create(a.native);
    a.api('SetWindowLongA',zero,-4,0);
    for(const [label,h]of [['custom',root],['builtin',builtin],['hidden',hidden],['child',child],['owned',owned],['zero-proc',zero]])
      query(label,h,1,pid);
    query('NULL partial',0,0,0);
    // Use real shared-heap allocation and noncontiguous sparse page backing.
    const kernel=a.call(a.rd(iat('GetModuleHandleA')),a.str('kernel32.dll'));
    const k=(name,...args)=>a.call(a.call(a.rd(iat('GetProcAddress')),kernel,a.str(name)),...args);
    const heap=k('HeapCreate',0x04000000,0,0),shared=k('HeapAlloc',heap,8,64);assert(shared>=0x80000000);
    const page=0x62000000,spacer=0x63000000;
    for(const p of [page,spacer,page+4096])assert.equal(e.test_virtual_map_commit(p,4096)>>>0,p);
    assert.notEqual(e.guest_to_wasm(page+4096)-e.guest_to_wasm(page),4096);
    const outputs=[...[0,1,2,3].map(n=>out+8+n),...[0,1,2,3].map(n=>shared+8+n),...[1,2,3].map(n=>page+4096-n)];
    query('live output translation',root,1,pid,a,outputs);
    const dead=a.create(),slot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===dead),generation=e.wnd_lookup_generation(dead);
    a.destroy(dead);query('actual destroyed',dead,0,0,a,outputs);
    for(const msg of [2,0x82]){assert(a.rd(a.counts+msg*4)>0);
      check('live callback '+msg,()=>assert.equal(a.rd(a.log+msg*4),1));}
    const replacement=a.create();assert.equal(e.wnd_lookup_slot(slot),replacement);
    query('old target after slot reuse',dead,0,0);query('replacement live',replacement,1,pid);
    const ctx={getMemory:()=>a.memory.buffer,renderer,resourceJson:a.hostCtx.resourceJson,onExit:()=>{}};
    const imports=createHostImports(ctx);imports.host.memory=a.memory;const trace=[],policy={suppressPID:false};
    for(const [name,fn]of Object.entries(imports.host))if(typeof fn==='function')
      imports.host[name]=(...args)=>{trace.push([name,...args]);
        if(name==='get_window_info'&&args[1]===3&&policy.suppressPID)return 0;
        return fn(...args);};
    const instance=new WebAssembly.Instance(module,imports),w=instance.exports;
    ctx.exports=w;ctx.instance=instance;ctx.wasmMemory=a.memory;
    w.init_thread(1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());
    w.set_hwnd_base(0x18001);w.set_api_log(0);b={...actor(w,a.memory,renderer,imports.host,trace),policy};
    const foreign=b.create();assert.equal(e.get_window_thread(foreign),2);
    query('foreign guest creator',foreign,2,pid);query('foreign caller',root,1,pid,b);
    for(const caller of [a,b]){caller.policy.suppressPID=true;
      try{query('live local PID fallback',foreign,2,pid,caller);}finally{caller.policy.suppressPID=false;}}
    // Public destruction retires the row before deleting its renderer object.
    for(const owner of [a,b]) {
      const target=owner.create(),registry=renderer.windows;let observed=0;
      renderer.windows=new Proxy(registry,{deleteProperty(object,key){
        if(Number(key)===target&&!observed){observed++;
          assert.equal(e.wnd_lookup_retired(target),1);assert.equal(w.wnd_lookup_retired(target),1);
          assert.equal(e.wnd_lookup_live(target),0);assert.equal(host.get_window_info(target,3)>>>0,pid);
          for(const mirror of [true,false])for(const caller of [a,b]){
            caller.policy.suppressPID=!mirror;
            try{caller.nestedCall(()=>query('retired still published mirror='+mirror+' owner='+owner.e.get_current_thread_id()+' caller='+caller.e.get_current_thread_id(),target,0,0,caller,outputs.concat(0)));}
            finally{caller.policy.suppressPID=false;}
          }
        }return Reflect.deleteProperty(object,key);
      }});
      try{owner.destroy(target);assert.equal(observed,1);}finally{renderer.windows=registry;}
      query('post destruction owner='+owner.e.get_current_thread_id(),target,0,0);
      for(const msg of [2,0x82])check('live destroy callback owner='+owner.e.get_current_thread_id()+' msg='+msg,
        ()=>assert.equal(owner.rd(owner.log+msg*4),owner.e.get_current_thread_id()));
      check('live destroy callback PID owner='+owner.e.get_current_thread_id(),()=>assert.equal(owner.rd(owner.log+0x300),pid));
    }
    b.destroy(foreign);b.cleanup();b=null;
    e.set_hwnd_base(dead);const reused=a.create();e.set_hwnd_base(0x20001);
    assert.equal(reused,dead);assert.notEqual(e.wnd_lookup_generation(reused),generation);
    query('fresh numeric lifetime',reused,1,pid);a.destroy(reused);
    assert.equal(k('HeapFree',heap,0,shared),1);assert.equal(k('HeapDestroy',heap),1);
    for(const p of [page,spacer,page+4096])assert.equal(k('VirtualFree',p,4096,0x4000),1);
    for(const h of [...a.live].reverse())if(e.wnd_lookup_live(h))a.destroy(h);
    query('NULL emptied',0,0,0);a.cleanup();assert.equal(Object.keys(renderer.windows).length,0);
    const summary={calls:a.calls(),passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass).length,cleanup:true,results};
    console.log(JSON.stringify(summary));assert.equal(summary.failed,0,'GetWindowThreadProcessId retired target');
  }finally{b?.cleanup();a.hostCtx.stopAudio?.();}
}
async function desktop(module) {
  const root=new ProcessDesktop({endpoint:null,observeDirectory:null});let peer,a,b;
  try {
    peer=new ProcessDesktop({endpoint:root.endpoint,observeDirectory:null});
    a=await guest(module,root);b=await guest(module,peer);const ah=a.create(),bh=b.create();
    for(const [caller,owner,h]of [[a,b,bh],[b,a,ah]]) {
      const out=caller.alloc(16);caller.put(out,Buffer.alloc(16,0xa5));
      assert.equal(caller.e.get_window_thread(h),0);const state=caller.state(),before=root.snapshot();
      assert.equal(caller.api('GetWindowThreadProcessId',h,out+4),1,'foreign unknown creator retains historical 1');
      assert.equal(caller.rd(out+4),owner.e.get_process_id());
      assert.equal(caller.rd(out),0xa5a5a5a5);assert.equal(caller.rd(out+8),0xa5a5a5a5);
      assert.equal(caller.api('GetWindowThreadProcessId',h,0),1);
      assert.deepEqual(root.snapshot(),before);assert.deepEqual(caller.state(),state);
    }
    a.destroy(ah);b.destroy(bh);a.cleanup();b.cleanup();
    console.log(JSON.stringify({desktop:true,passed:2,cleanup:true}));
  }finally{a?.hostCtx.stopAudio?.();b?.hostCtx.stopAudio?.();await peer?.close();await root.close();}
}
if(require.main===module){
  const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();console.log('module SHA256='+hash(bytes));
  const module=new WebAssembly.Module(bytes);
  (process.argv.includes('--desktop')?desktop(module):main(module)).catch(error=>{console.error(error.stack||error);process.exitCode=1;});
}
