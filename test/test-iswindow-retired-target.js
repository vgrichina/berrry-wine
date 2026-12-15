'use strict';

// Win98 emulator guest USER validity compatibility. Full production module,
// loaded PE/NE and public x86 thunks; no real input, Wine or Windows oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-iswindow
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const {bootRenderHarness}=require('./render-helper');
const {createHostImports}=require('../lib/host-imports');
const {ProcessDesktop}=require('../lib/process-desktop');
const {makeFixture,iat}=require('../tools/kernel32-native-fixture');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {BASE,REGIONS}=require('../lib/region-map.generated');
const u32=n=>[n,n>>>8,n>>>16,n>>>24].map(b=>b&255);
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const regionNames=['WND_RECORDS','WND_LOOKUP_RETIRED','WND_LOOKUP_GENERATIONS',
  'CLIENT_RECT','PAINT_FLAGS','NC_FLAGS','UPDATE_RECT','UPDATE_FLAGS'];

async function guest(module,desktop) {
  const trace=[],f=await bootRenderHarness({fonts:'none',prebuiltModule:module,
    beforeInstantiate(ctx,host) {
      if(desktop)desktop.attach(ctx,host);
      for(const [name,fn]of Object.entries(host))if(typeof fn==='function')
        host[name]=(...args)=>{trace.push([name,...args]);return fn(...args);};
    }});
  const {exports:e,memory,hostCtx:ctx}=f;
  ctx.instance=f.instance;ctx.wasmMemory=memory;
  if(desktop){e.set_hwnd_base(desktop.hwndBase);e.set_process_id(desktop.processId);}
  const pe=makeFixture();new Uint8Array(memory.buffer).set(pe,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));e.set_api_log(0);
  return actor(e,memory,ctx.renderer,f.host,trace,f);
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
    if(entry===entries.IsWindow)assert.deepEqual(read(stack,4096),upper,'complete query frame');
    assert(read(stack+8+args.length*4,4096-8-args.length*4).every(b=>b===0xa5),'upper guard');
    assert(read(stackBase,4096).every(b=>b===0xa5),'lower guard');
    calls++;return e.get_eax()>>>0;
  }
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
  for(const name of ['RegisterClassA','UnregisterClassA','CreateWindowExA','DestroyWindow',
    'IsWindow','GetWindowRect','SetWindowLongA','ShowWindow','SendMessageA']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const log=alloc(1024),counts=alloc(1024);put(log,Buffer.alloc(1024));put(counts,Buffer.alloc(1024));
  // Every real WNDPROC notification calls public IsWindow on its own HWND.
  // TRUE during WM_DESTROY/WM_NCDESTROY is checked before row retirement.
  const proc=code([0x55,0x89,0xe5,0xff,0x75,8,0xb8,...u32(entries.IsWindow),0xff,0xd0,
    0x8b,0x4d,12,0x81,0xe1,255,0,0,0,0x89,0x04,0x8d,...u32(log),
    0xff,0x04,0x8d,...u32(counts),0xb8,1,0,0,0,0x5d,0xc2,16,0]);
  const klass=str('IsWindowRetirement3292Thread'+e.get_current_thread_id()),native=str('STATIC'),title=str('USER validity');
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
      results.push({name,pass:false});console.error('FAIL '+name+' '+error.message);}};
  function query(label,h,expected,g=a) {
    g.call(g.rd(iat('SetLastError')),0x12345678);const old=g.state();g.trace.length=0;
    const result=g.api('IsWindow',h),effects=g.trace.slice(),after=g.state();
    const last=g.call(g.rd(iat('GetLastError')));
    check(label+' BOOL',()=>assert.equal(result,expected));
    check(label+' no mutation',()=>assert.deepEqual(after,old));
    // The renderer is asked only for a handle that is not NULL, not the
    // desktop and has no local row (live or retired) in the calling context.
    const local=g.e.wnd_lookup_live(h)||g.e.wnd_lookup_retired(h);
    const asks=(h|0)!==0&&(h|0)!==0x10000&&!local;
    check(label+' read-only host effects',()=>assert.deepEqual(effects,asks?[['get_window_info',h|0,4]]:[]));
    check(label+' inherited LastError',()=>assert.equal(last,0x12345678,'emulator policy, no Windows numeric-error claim'));
    console.log('OBS '+JSON.stringify({label,h,result,last}));
  }
  try {
    query('NULL empty',0,0);query('desktop',0x10000,1);
    for(const h of [1,0x10001,0x7bad1234,0xffffffff])query('unknown '+h,h,0);
    const root=a.create(),builtin=a.create(a.native),hidden=a.create(a.klass,0x80000000);
    const child=a.create(a.native,0x50000000,root),owned=a.create(a.klass,0x90000000,root);
    const zero=a.create(a.native);a.api('SetWindowLongA',zero,-4,0);
    for(const [label,h]of [['custom',root],['builtin',builtin],['hidden',hidden],['child',child],['owned',owned],['zero-proc',zero]])
      query(label,h,1);
    query('NULL partial',0,0);a.api('ShowWindow',builtin,2);query('minimized',builtin,1);
    a.api('ShowWindow',builtin,3);query('maximized',builtin,1);
    const hostOnly=0x6fff0001;
    renderer.createWindow(hostOnly,0x90000000,31,47,237,139,'host only',0,a.instance,a.memory);
    assert.equal(e.wnd_lookup_live(hostOnly),0);assert.equal(host.get_window_info(hostOnly,4),1);
    query('public valid renderer-only',hostOnly,1);a.destroy(hostOnly);query('renderer-only dead',hostOnly,0);
    const dead=a.create(),slot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===dead);
    const generation=e.wnd_lookup_generation(dead);a.destroy(dead);query('actual destroyed',dead,0);
    for(const msg of [2,0x82]){assert(a.rd(a.counts+msg*4)>0);check('live destruction callback '+msg,()=>assert.equal(a.rd(a.log+msg*4),1));}
    const replacement=a.create();assert.equal(e.wnd_lookup_slot(slot),replacement);
    query('old target after slot reuse',dead,0);query('slot replacement live',replacement,1);
    const retiring=a.create(),original=renderer.windows;let seen=0;
    renderer.windows=new Proxy(original,{deleteProperty(object,key){
      if(Number(key)===retiring&&!seen){seen++;assert.equal(e.wnd_lookup_retired(retiring),1);
        assert.equal(e.wnd_lookup_live(retiring),0);assert.equal(host.get_window_info(retiring,4),1);
        a.nestedCall(()=>query('retired still published during actual DestroyWindow',retiring,0));
      }return Reflect.deleteProperty(object,key);
    }});
    try{a.destroy(retiring);assert.equal(seen,1);}finally{renderer.windows=original;}
    // Guest callback destroys itself, queries the retired target, and optionally
    // creates a new generation with the same numeric HWND before returning.
    for(const replace of [false,true]) {
      const target=a.create(),observed=a.alloc(16);a.put(observed,Buffer.alloc(16));
      const c=[],emit=(...b)=>c.push(...b),invoke=p=>emit(0xb8,...u32(p),0xff,0xd0);
      emit(0x55,0x89,0xe5,0x81,0x7d,12,...u32(0x8002),0x0f,0x85);
      const branch=c.length;emit(0,0,0,0);
      emit(0x68,...u32(target));invoke(a.entries.DestroyWindow);emit(0xa3,...u32(observed));
      emit(0x68,...u32(target));invoke(a.entries.IsWindow);emit(0xa3,...u32(observed+4));
      if(replace){
        for(const v of [0,0x400000,0,0,139,237,47,31,0x90000000,a.title,a.klass,0])emit(0x68,...u32(v));
        invoke(a.entries.CreateWindowExA);emit(0xa3,...u32(observed+8),0x50);
        invoke(a.entries.IsWindow);emit(0xa3,...u32(observed+12));
      }
      emit(0x31,0xc0,0x5d,0xc2,16,0);const fallback=c.length;
      emit(0x5d,0xb8,...u32(a.proc),0xff,0xe0);u32(fallback-branch-4).forEach((v,i)=>c[branch+i]=v);
      assert(a.api('SetWindowLongA',target,-4,a.code(c)));
      const token=e.wnd_lookup_generation(target);if(replace)e.set_hwnd_base(target);
      try{assert.equal(a.api('SendMessageA',target,0x8002,0,0),0);}finally{if(replace)e.set_hwnd_base(0x20001);}
      check('real callback destroy and query '+replace,()=>assert.deepEqual([a.rd(observed),a.rd(observed+4)],[1,0]));
      if(replace){assert.equal(a.rd(observed+8),target);assert.notEqual(e.wnd_lookup_generation(target),token);
        check('real callback same HWND replacement valid',()=>assert.equal(a.rd(observed+12),1));a.destroy(target);}
    }
    e.set_hwnd_base(dead);const reused=a.create();e.set_hwnd_base(0x20001);
    assert.equal(reused,dead);assert.notEqual(e.wnd_lookup_generation(reused),generation);
    query('fresh numeric lifetime',reused,1);a.destroy(reused);
    // Production init_thread creates a foreign guest thread sharing WND state.
    const ctx={getMemory:()=>a.memory.buffer,renderer,resourceJson:a.hostCtx.resourceJson,onExit:()=>{}};
    const imports=createHostImports(ctx);imports.host.memory=a.memory;const trace=[];
    for(const [name,fn]of Object.entries(imports.host))if(typeof fn==='function')
      imports.host[name]=(...args)=>{trace.push([name,...args]);return fn(...args);};
    const instance=new WebAssembly.Instance(module,imports),w=instance.exports;
    ctx.exports=w;ctx.instance=instance;ctx.wasmMemory=a.memory;
    w.init_thread(1,e.get_image_base(),e.get_code_start(),e.get_code_end(),e.get_thunk_base(),e.get_thunk_end(),e.get_num_thunks(),e.get_rsrc_rva());
    w.set_hwnd_base(0x18001);w.set_api_log(0);
    const b=actor(w,a.memory,renderer,imports.host,trace),foreign=b.create();
    try{assert.equal(e.get_window_thread(foreign),2);query('foreign thread live',foreign,1);
      query('foreign caller local live',root,1,b);query('foreign caller desktop',0x10000,1,b);
      b.destroy(foreign);query('foreign thread destroyed',foreign,0);
      const target=a.create(),registry=renderer.windows;let observed=0;
      renderer.windows=new Proxy(registry,{deleteProperty(object,key){
        if(Number(key)===target&&!observed){observed++;assert.equal(e.wnd_lookup_retired(target),1);
          assert.equal(w.wnd_lookup_retired(target),1);assert.equal(host.get_window_info(target,4),1);
          query('foreign caller known retired still published',target,0,b);
        }return Reflect.deleteProperty(object,key);
      }});
      try{a.destroy(target);assert.equal(observed,1);}finally{renderer.windows=registry;}
    }finally{b.cleanup();}
    for(const h of [...a.live].reverse())if(e.wnd_lookup_live(h))a.destroy(h);
    query('NULL emptied',0,0);assert.equal(Object.keys(renderer.windows).length,0);a.cleanup();
    const summary={calls:a.calls()+b.calls(),passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass).length,cleanup:true};
    console.log(JSON.stringify(summary));assert.equal(summary.failed,0,'IsWindow retired target');
  }finally{a.hostCtx.stopAudio?.();}
}

async function desktop(module) {
  const root=new ProcessDesktop({endpoint:null,observeDirectory:null});let peer,a,b;
  try {
    peer=new ProcessDesktop({endpoint:root.endpoint,observeDirectory:null});
    a=await guest(module,root);b=await guest(module,peer);const ah=a.create(),bh=b.create();
    assert.equal(a.e.wnd_lookup_live(bh),0);assert.equal(b.e.wnd_lookup_live(ah),0);
    for(const [caller,h]of [[a,bh],[b,ah]]) {
      const before=root.snapshot(),state=caller.state();
      assert.equal(caller.api('IsWindow',h),1,'foreign desktop publication remains valid');
      assert.deepEqual(root.snapshot(),before,'desktop query has no mutation');
      assert.deepEqual(caller.state(),state);
    }
    a.destroy(ah);assert.equal(b.api('IsWindow',ah),0);
    b.destroy(bh);assert.equal(a.api('IsWindow',bh),0);
    assert.equal(a.api('IsWindow',0x10000),1);assert.equal(b.api('IsWindow',0x10000),1);
    a.cleanup();b.cleanup();console.log(JSON.stringify({desktop:true,calls:a.calls()+b.calls(),cleanup:true}));
  }finally{a?.hostCtx.stopAudio?.();b?.hostCtx.stopAudio?.();await peer?.close();await root.close();}
}

function win16Image() {
  const {b}=modalImage();b.fill(0,0x200,0x1800);
  const c=[],relocs=[],refs=[],cases=[];
  const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);},save=o=>{emit(0xa3);word(o);};
  const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
  const mempush=o=>{emit(0xff,0x36);word(o);};
  const api=ordinal=>{emit(0x9a);relocs.push({at:c.length,ordinal});word(0xffff);word(0);};
  emit(0x89,0x3e,0,0,0xb8);refs.push(c.length);word(0);save(0x82);emit(0x8c,0xc8);save(0x84);
  emit(0xa1,0,0);save(0x8a);store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);
  emit(0x1e);push(0x80);api(57);save(2);
  emit(0x1e);push(0xc0);push(0);push(0);push(0x8000);push(0);
  push(0);push(0);push(40);push(30);push(0);push(0);mempush(0);push(0);push(0);api(41);save(4);
  function query(name,target,expected){
    const o=0x200+cases.length*32;cases.push({name,o,expected});store(o+14,0x3939);
    emit(0x8b,0xc4);save(o+2);
    emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
    if(target==='live')mempush(4);else push(target);api(47);save(o);emit(0x8b,0xc4);save(o+4);
    for(const [op,r]of [[0x1e,6],[0x36,8],[0x3e,10],[0x2e,12]]){emit(0x89,op);word(o+r);}
  }
  query('live mapped WORD','live',1);mempush(4);push(0);api(42);query('hidden mapped WORD','live',1);
  query('NULL',0,0);query('unknown WORD',0x42,0);query('FFFF WORD',0xffff,0);
  mempush(4);api(53);save(6);query('destroyed narrow mapping','live',0);
  store(0x7e,0x600d);emit(0xeb,0xfe);const proc=c.length;
  // Real far WNDPROC callbacks query their still-live HWND during destruction.
  emit(0x55,0x8b,0xec);
  for(const [msg,result,count]of [[2,0x40,0x44],[0x82,0x42,0x46]]) {
    emit(0x81,0x7e,12);word(msg);emit(0x75);const jump=c.length;emit(0);
    emit(0xff,0x76,14);api(47);save(result);emit(0xff,0x06);word(count);
    c[jump]=c.length-jump-1;
  }
  emit(0x5d,0xb8,1,0,0x33,0xd2,0xca,10,0);
  refs.forEach(at=>{c[at]=proc&255;c[at+1]=proc>>>8;});assert(c.length<0x1000);
  b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
  b.write('IsWindowBridge\0',0x18c0,'ascii');return {b,cases};
}
async function win16(module) {
  const f=await bootRenderHarness({fonts:'none',prebuiltModule:module}),e=f.exports;
  try {
    const {b,cases}=win16Image();new Uint8Array(f.memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
    const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
    for(let i=0;i<100&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
    assert.equal(get(0x7e),0x600d,'actual NE finite completion');assert(get(2));assert(get(4));assert(get(6));
    for(const t of cases){assert.equal(get(t.o),t.expected,t.name);assert.equal(get(t.o+2),get(t.o+4),'Pascal cleanup');
      assert.deepEqual([6,8,10,12].map(i=>get(t.o+i)),[0x5a5a,0x6b6b,0x7c7c,0x4d4d],'nonvolatiles');
      assert.equal(get(t.o+14),0x3939,'output guard');console.log('PASS USER.47 '+t.name);}
    assert.equal(Object.keys(f.renderer.windows).length,0);assert.equal(e.get_sync_msg_depth(),0);
    assert.deepEqual([0x40,0x42,0x44,0x46].map(get),[1,1,1,1],'live far destruction callbacks');
    console.log(JSON.stringify({win16:true,cases:cases.length,cleanup:true}));
  }finally{f.hostCtx.stopAudio?.();}
}
if(require.main===module){
  const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();console.log('module SHA256='+hash(bytes));
  const module=new WebAssembly.Module(bytes);
  (process.argv.includes('--win16')?win16(module):process.argv.includes('--desktop')?desktop(module):main(module))
    .catch(error=>{console.error(error.stack||error);process.exitCode=1;});
}
