'use strict';

// Guest Win98 USER rectangle compatibility; authored x86 calls public exports
// in the full production module. No game, browser, real input or Wine oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowrect
// Valid RECT buffers only; guest USER geometry, no real input or Windows oracle.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {modalImage}=require('./helpers/ne-modal-destroy-image');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {BASE, REGIONS} = require('../lib/region-map.generated');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const regions = ['WND_RECORDS','WND_LOOKUP_RETIRED','WND_LOOKUP_GENERATIONS',
  'CLIENT_RECT','PAINT_FLAGS','NC_FLAGS','UPDATE_RECT','UPDATE_FLAGS'];

async function main() {
  const file = process.argv[2] || process.env.WINE_TEST_WASM;
  const wasm = file ? fs.readFileSync(file) : require('./compile-src').compileSrcWasm();
  console.log('module SHA256=' + hash(wasm));
  const trace = [], allocations = [], images = [], results = [];
  let reenter = null;
  const {exports:e, memory, renderer, hostCtx, host, instance} = await bootRenderHarness({
    fonts:'none', prebuiltModule:new WebAssembly.Module(wasm),
    beforeInstantiate(ctx, imports) {
      for (const [name, fn] of Object.entries(imports)) if (typeof fn === 'function')
        imports[name] = (...args) => {
          trace.push([name,...args]);
          const result = fn(...args);
          if (name === 'get_window_rect' && reenter) {
            const callback = reenter; reenter = null;
            const saved = Buffer.from(new Uint8Array(ctx.getMemory(),args[1],16));
            callback();
            assert.deepEqual(Buffer.from(new Uint8Array(ctx.getMemory(),args[1],16)),saved,
              'outer invocation retains its host RECT through nested rectangle');
          }
          return result;
        };
    },
  });
  try {
    const pe = makeFixture(); pe.writeUInt16LE(4,pe.readUInt32LE(0x3c)+0x48);
    new Uint8Array(memory.buffer).set(pe,e.get_staging()); assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
    const alloc = n => {const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
    const read = (p,n) => Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
    const put = (p,b) => b.forEach((v,i)=>e.guest_write8(p+i,v));
    const wr = (p,v) => e.guest_write32(p,v>>>0), rd = p => e.guest_read32(p)>>>0;
    const input = b => {const p=alloc(b.length);put(p,b);return p;};
    const str = s => input(Buffer.from(s+'\0'));
    const code = b => {const p=input(b);images.push([p,Buffer.from(b)]);return p;};
    const continued=alloc(4);wr(continued,0);
    const continuation=code([0xff,0x05,...u32(continued),0xc3]);
    let stackBase=alloc(16384),stack=stackBase+12288,calls=0;
    const entries={};
    function call(entry,...args) {
      put(stackBase,Buffer.alloc(16384,0xa5));wr(stack,continuation);
      args.forEach((v,i)=>wr(stack+4+i*4,v));wr(stack+4+args.length*4,0);
      const upper=read(stack,4096),previous=rd(continued);
      const saved={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
      for(const [r,v]of Object.entries(saved))e['set_'+r](v);
      e.set_esp(stack);e.set_eip(entry);e.clear_yield();
      for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
      assert.equal(e.get_eip(),0,'bounded guest return');assert.equal(e.get_yield_reason(),0);
      assert.equal(e.get_esp()>>>0,stack+8+args.length*4,'stdcall ESP and continuation RET');
      assert.equal(rd(continued),previous+1,'guest continuation once');
      for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
      assert.equal(e.get_sync_msg_depth(),0);
      if(entry===entries.GetWindowRect)assert.deepEqual(read(stack,4096),upper,'complete query caller frame');
      assert(read(stack+8+args.length*4,4096-8-args.length*4).every(b=>b===0xa5),'upper stack canary');
      assert(read(stackBase,4096).every(b=>b===0xa5),'lower stack canary');
      calls++;return e.get_eax()>>>0;
    }
    const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
    const kernel=call(rd(iat('GetModuleHandleA')),str('kernel32.dll'));
    for(const name of ['RegisterClassA','UnregisterClassA','CreateWindowExA','DestroyWindow',
      'GetWindowRect','SetWindowPos','SetWindowLongA','ShowWindow','IsWindow','SendMessageA','VirtualFree','HeapCreate','HeapAlloc','HeapFree','HeapDestroy','HeapValidate']) {
      entries[name]=call(rd(iat('GetProcAddress')),/^(Heap|Virtual)/.test(name)?kernel:user,str(name));assert(entries[name],name);
    }
    const api=(name,...args)=>call(entries[name],...args);
    const log=alloc(65536);put(log,Buffer.alloc(65536));
    const proc=code([0x8b,0x0d,...u32(log),0x8b,0x44,0x24,8,
      0x89,0x04,0x8d,...u32(log+4),0x41,0x89,0x0d,...u32(log),
      0xb8,1,0,0,0,0xc2,16,0]);
    const klass=str('RectAdmission3280'),wc=alloc(40);put(wc,Buffer.alloc(40));
    wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);assert(api('RegisterClassA',wc));
    const native=str('STATIC'),title=str('rectangle admission');
    const create=(cls=klass,style=0x90000000,parent=0,w=237,hgt=139)=>{
      const h=api('CreateWindowExA',0x80,cls,title,style,31,47,w,hgt,parent,0,0x400000,0);
      assert(h);assert.equal(e.wnd_lookup_live(h),1);assert(renderer.windows[h]);return h;
    };
    const slot=h=>Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===h);
    const heap=api('HeapCreate',0x04000000,4096,0);assert(heap);
    const shared=api('HeapAlloc',heap,8,96);assert(shared>=0x80000000&&shared<0x81000000);
    const linear=alloc(96),unrelated=alloc(96);put(unrelated,Buffer.alloc(96,0x79));
    // Deliberately nonaffine adjacent guest pages, with a spacer backing page.
    const page=0x30000000,spacer=0x28000000;
    for(const p of [page,spacer,page+4096])assert.equal(e.test_virtual_map_commit(p,4096)>>>0,p);
    const backing=[page,spacer,page+4096].map(p=>e.guest_to_wasm(p)>>>0);
    assert.equal(backing[1],backing[0]+4096);assert.notEqual(backing[2],backing[0]+4096);
    const outputs=[];
    for(const [label,p]of [['linear',linear],['HEAP_SHARED',shared]])for(const skew of [0,1,2,3])
      outputs.push({label:label+' skew='+skew,p:p+16+skew,base:p,size:96});
    for(let split=1;split<16;split++)outputs.push({label:'split='+split,p:page+4096-split,split:true});
    const heapState=()=>Array.from({length:8},(_,i)=>e.heap_stat(i).toString());
    const state=()=>({regions:regions.map(n=>[n,hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))]),
      callbacks:hash(read(log,65536)),heap:heapState(),heapPtr:e.get_heap_ptr(),sparsePtr:e.get_heap_sparse_ptr(),
      main:e.get_main_hwnd(),quit:e.get_quit_flag(),windows:Object.entries(renderer.windows).map(([h,w])=>
        [h,w.style,w.visible,w.x,w.y,w.w,w.h,w.clientRect&&{...w.clientRect}]),
      input:JSON.stringify(renderer.inputQueue),foreground:renderer._foregroundWindow?.hwnd||0});
    const check=(name,fn)=>{try{fn();results.push({name,pass:true});}
      catch(error){if(error instanceof WebAssembly.RuntimeError)throw error;
        results.push({name,pass:false});console.error('FAIL '+name+' '+error.message.split('\n')[0]);}};
    function query(label,h,fields,selected=outputs) {
      for(const out of selected) {
        if(out.split)backing.forEach((p,i)=>new Uint8Array(memory.buffer,p,4096).fill(0x80+i));
        else put(out.base,Buffer.from(Array.from({length:out.size},(_,i)=>(i*17+0x53)&255)));
        const buffers=out.split?backing.map(p=>({p,n:4096,physical:true})):
          [{p:out.base-16,n:out.size+16}];
        buffers.push({p:unrelated,n:96});
        const before=buffers.map(b=>b.physical?Buffer.from(memory.buffer,b.p,b.n):read(b.p,b.n));
        // Buffer.from(ArrayBuffer,...) is a view; snapshots must own bytes.
        const expected=before.map(b=>Buffer.from(b));
        if(fields)fields.forEach((v,i)=>u32(v).forEach((byte,j)=>{
          const guest=out.p+i*4+j,physical=out.split?e.guest_to_wasm(guest)>>>0:0;
          const index=buffers.findIndex(b=>b.physical?physical>=b.p&&physical<b.p+b.n:guest>=b.p&&guest<b.p+b.n);
          assert(index>=0);expected[index][buffers[index].physical?physical-buffers[index].p:guest-buffers[index].p]=byte;
        }));
        call(rd(iat('SetLastError')),0x12345678);const old=state();trace.length=0;
        const result=api('GetWindowRect',h,out.p),effects=trace.slice(),after=state();
        const last=call(rd(iat('GetLastError')));
        const name=label+' '+out.label;
        check(name+' BOOL',()=>assert.equal(result,fields?1:0));
        check(name+' full RECT/canaries',()=>buffers.forEach((b,i)=>assert.deepEqual(
          b.physical?Buffer.from(memory.buffer,b.p,b.n):read(b.p,b.n),expected[i])));
        check(name+' LastError',()=>assert.equal(last,fields?0x12345678:1400,'existing handler policy, no numeric Win98 parity claim'));
        if(!fields) {
          check(name+' state/allocation/callback atomicity',()=>assert.deepEqual(after,old));
          if(out===selected[0])console.log('OBS '+JSON.stringify({label,h,result,last,effects,rect:[0,4,8,12].map(o=>e.guest_read32(out.p+o)|0)}));
          // The renderer is asked only when the handle is not NULL and has
          // no local row (a retired row is still a local row); the admission
          // query is then the one host effect.
          const asks=h!==0&&!e.wnd_lookup_retired(h);
          check(name+' host admission only',()=>assert.deepEqual(effects,
            asks?[['get_window_info',h,4]]:[]));
        }
      }
    }
    const normal=[31,47,268,186];
    assert.equal(api('IsWindow',0x10000),1);
    query('permanent desktop',0x10000,[0,0,640,480],outputs.slice(0,1));
    query('NULL empty',0,null);
    const root=create(),builtin=create(native),hidden=create(klass,0x80000000);
    query('NULL partial',0,null);query('unknown',0x7bad1234,null);
    for(const [label,h]of [['custom',root],['builtin',builtin],['hidden',hidden]])query(label,h,normal);
    for(const [w,hgt]of [[0,139],[237,0],[0,0]]) {
      const empty=create(klass,0x80000000,0,w,hgt);
      query('zero extent '+w+'x'+hgt,empty,[31,47,31+w,47+hgt]);
      assert.equal(api('DestroyWindow',empty),1);
    }
    const signed=create();
    assert.equal(api('SetWindowPos',signed,0,-70000,90000,0,0,0x15),1);
    query('full signed LONG coordinates',signed,[-70000,90000,-69763,90139]);
    assert.equal(api('DestroyWindow',signed),1);
    const zero=create(native);api('SetWindowLongA',zero,-4,0);assert.equal(e.wnd_lookup_live(zero),1);
    query('zero WNDPROC',zero,normal);
    const child=create(native,0x50000000,root);query('child parent-client',child,[62,94,299,233]);
    const owned=create(klass,0x90000000,root);query('owned popup screen',owned,normal);
    const minimized=create(native);api('ShowWindow',minimized,2);
    query('minimized',minimized,normal);
    const maximized=create(native);api('ShowWindow',maximized,3);
    // Keep coordinate policy as-is: host rectangle is the current zoomed
    // outer rectangle, while the independent controls preserve this existing policy.
    const zoom=renderer.windows[maximized];
    const zoomRect=[zoom.x,zoom.y,zoom.x+zoom.w,zoom.y+zoom.h];
    query('maximized',maximized,zoomRect);
    api('ShowWindow',maximized,2);
    query('restore to maximized',maximized,zoomRect);
    // Renderer-only registration independently passes the public IsWindow
    // contract; absence of a local WNDPROC row must not reject this lifetime.
    const hostOnly=0x6fff0001;
    renderer.createWindow(hostOnly,0x90000000,31,47,237,139,'host only',0,instance,memory);
    assert.equal(e.wnd_lookup_live(hostOnly),0);assert.equal(api('IsWindow',hostOnly),1);
    query('independently valid host-only',hostOnly,normal);
    assert.equal(api('DestroyWindow',hostOnly),1);
    const dead=create(),deadSlot=slot(dead),generation=e.wnd_lookup_generation(dead);
    query('before actual destruction',dead,normal,outputs.slice(0,1));
    assert.equal(api('DestroyWindow',dead),1);query('actual DestroyWindow retired',dead,null);
    const replacement=create();assert.equal(slot(replacement),deadSlot);
    query('retired after row reuse',dead,null);query('row reuse live',replacement,normal,outputs.slice(0,1));
    const nested=alloc(16384);
    function nestedCall(fn) {
      const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=e['get_'+r]();
      const outer=[stackBase,stack],oldContinued=rd(continued);stackBase=nested;stack=nested+12288;
      try{fn();}finally{wr(continued,oldContinued);[stackBase,stack]=outer;for(const [r,v]of Object.entries(saved))e['set_'+r](v);}
    }
    const retiring=create(),original=renderer.windows;let seen=0;
    renderer.windows=new Proxy(original,{deleteProperty(object,key){
      if(Number(key)===retiring&&!seen){seen++;assert.equal(e.wnd_lookup_retired(retiring),1);
        assert.equal(host.get_window_info(retiring,4),1);
        nestedCall(()=>query('retired while host publication remains',retiring,null));
      }return Reflect.deleteProperty(object,key);
    }});
    try{assert.equal(api('DestroyWindow',retiring),1);assert.equal(seen,1);}
    finally{renderer.windows=original;}
    // Reentrant valid geometry owns a different RECT allocation. Query into
    // an independent output so nested canary setup cannot overwrite the outer.
    const nestedOut=alloc(96),outerOut=alloc(96);put(outerOut,Buffer.alloc(96,0x6a));
    reenter=()=>nestedCall(()=>query('nested valid host callback',builtin,normal,
      [{label:'nested',p:nestedOut+16,base:nestedOut,size:96}]));
    assert.equal(api('GetWindowRect',root,outerOut+16),1);assert.equal(reenter,null);
    assert.deepEqual(read(outerOut+16,16),Buffer.from(normal.flatMap(u32)));
    // An actual guest WNDPROC invokes both a retired and a live query through
    // resolved public thunks, then returns zero through SendMessage's own
    // continuation. The target check must not lose either callback frame.
    const observation=alloc(16),callbackInvalid=alloc(96),callbackValid=alloc(96);
    put(callbackInvalid,Buffer.alloc(96,0x39));
    put(callbackValid,Buffer.alloc(96,0x51));
    const invalidBefore=read(callbackInvalid,96),validExpected=read(callbackValid,96);
    Buffer.from(normal.flatMap(u32)).copy(validExpected,16);
    const body=[0x55,0x89,0xe5,0x81,0x7d,0x0c,...u32(0x8001),0x0f,0x85,0,0,0,0];
    for(const [h,p,result]of [[dead,callbackInvalid+16,observation],[builtin,callbackValid+16,observation+4]])
      body.push(0x68,...u32(p),0x68,...u32(h),0xb8,...u32(entries.GetWindowRect),0xff,0xd0,0xa3,...u32(result));
    body.push(0xff,0x05,...u32(observation+8));const done=body.length;
    body.splice(12,4,...u32(done-16));body.push(0x31,0xc0,0x5d,0xc2,16,0);
    put(observation,Buffer.alloc(16));api('SetWindowLongA',root,-4,code(body));
    assert.equal(api('SendMessageA',root,0x8001,0,0),0);
    check('actual guest callback result and continuation',()=>assert.deepEqual(
      [rd(observation),rd(observation+4),rd(observation+8)],[0,1,1]));
    check('actual guest callback retired buffer intact',()=>assert.deepEqual(read(callbackInvalid,96),invalidBefore));
    check('actual guest callback valid literal and guards',()=>assert.deepEqual(read(callbackValid,96),validExpected));
    for(const replace of [false,true]) {
      const target=create(),observed=alloc(16),invalid=alloc(48),valid=alloc(48);
      put(observed,Buffer.alloc(16));put(invalid,Buffer.alloc(48,0x39));put(valid,Buffer.alloc(48,0x51));
      const invalidBefore=read(invalid,48),validExpected=read(valid,48);
      Buffer.from(normal.flatMap(u32)).copy(validExpected,16);
      const c=[],emit=(...b)=>c.push(...b),invoke=p=>emit(0xb8,...u32(p),0xff,0xd0);
      emit(0x55,0x89,0xe5,0x81,0x7d,0x0c,...u32(0x8002),0x0f,0x85);
      const branch=c.length;emit(0,0,0,0);
      emit(0x68,...u32(target));invoke(entries.DestroyWindow);emit(0xa3,...u32(observed));
      emit(0x68,...u32(invalid+16),0x68,...u32(target));invoke(entries.GetWindowRect);
      emit(0xa3,...u32(observed+4));
      if(replace) {
        for(const v of [0,0x400000,0,0,139,237,47,31,0x90000000,title,klass,0x80])emit(0x68,...u32(v));
        invoke(entries.CreateWindowExA);emit(0xa3,...u32(observed+8));
        emit(0x68,...u32(valid+16),0x50);invoke(entries.GetWindowRect);emit(0xa3,...u32(observed+12));
      }
      emit(0x31,0xc0,0x5d,0xc2,16,0);
      const fallback=c.length;emit(0x5d,0xb8,...u32(proc),0xff,0xe0);
      u32(fallback-branch-4).forEach((v,i)=>c[branch+i]=v);
      assert(api('SetWindowLongA',target,-4,code(c)));
      const generation=e.wnd_lookup_generation(target);
      if(replace)e.set_hwnd_base(target);
      try{assert.equal(api('SendMessageA',target,0x8002,0,0),0);}
      finally{if(replace)e.set_hwnd_base(0x20001);}
      check('guest callback destroy '+replace,()=>assert.deepEqual([rd(observed),rd(observed+4)],[1,0]));
      check('guest callback retired caller buffer '+replace,()=>assert.deepEqual(read(invalid,48),invalidBefore));
      if(replace) {
        const fresh=rd(observed+8);
        assert.equal(fresh,target);assert.notEqual(e.wnd_lookup_generation(fresh),generation);
        check('guest callback reused numeric lifetime result',()=>assert.equal(rd(observed+12),1));
        check('guest callback reused numeric lifetime RECT',()=>assert.deepEqual(read(valid,48),validExpected));
        assert.equal(api('DestroyWindow',fresh),1);
      }
    }
    e.set_hwnd_base(dead);const reused=create();e.set_hwnd_base(0x20001);
    assert.equal(reused,dead);assert.notEqual(e.wnd_lookup_generation(reused),generation);
    query('fresh numeric HWND lifetime',reused,normal,outputs.slice(0,1));assert.equal(api('DestroyWindow',reused),1);
    for(const h of [child,owned,root,builtin,hidden,zero,minimized,maximized,replacement])
      if(e.wnd_lookup_live(h))assert.equal(api('DestroyWindow',h),1);
    query('NULL emptied',0,null);assert.equal(Object.keys(renderer.windows).length,0);
    assert.equal(api('UnregisterClassA',klass,0x400000),1);
    assert.equal(api('HeapValidate',heap,0,shared),1);
    assert.equal(api('HeapFree',heap,0,shared),1);assert.equal(api('HeapDestroy',heap),1);
    for(const [p,b]of images)assert.deepEqual(read(p,b.length),b,'guest code canaries');
    for(const p of [page,spacer,page+4096])assert.equal(api('VirtualFree',p,4096,0x4000),1);
    for(const p of allocations.reverse())e.guest_free(p);
    const summary={calls,passed:results.filter(c=>c.pass).length,failed:results.filter(c=>!c.pass).length,cleanup:true};
    console.log(JSON.stringify(summary));assert.equal(summary.failed,0,'GetWindowRect target admission');
  }finally{if(hostCtx.stopAudio)hostCtx.stopAudio();}
}
function win16Image() {
  const {b}=modalImage();b.fill(0,0x200,0x1800);
  const c=[],relocs=[],refs=[],cases=[];
  const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255);
  const push=v=>{emit(0x68);word(v);};
  const save=o=>{emit(0xa3);word(o);};
  const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);};
  const mempush=o=>{emit(0xff,0x36);word(o);};
  const api=ordinal=>{emit(0x9a);relocs.push({at:c.length,ordinal});word(0xffff);word(0);};
  emit(0x89,0x3e,0,0); // DI = loader hInstance
  emit(0xb8);refs.push(c.length);word(0);save(0x82);emit(0x8c,0xc8);save(0x84);
  emit(0xa1,0,0);save(0x8a);store(0x96,0xc0);emit(0x8c,0xd8);save(0x98);
  emit(0x1e);push(0x80);api(57);save(2);
  emit(0x1e);push(0xc0);push(0);push(0);push(0x8000);push(0);
  push(0);push(0);push(40);push(30);push(0);push(0);mempush(0);push(0);push(0);
  api(41);save(4);
  function query(name,target,rect) {
    const o=0x200+cases.length*32;cases.push({name,o,rect});
    for(let i=16;i<32;i+=2)store(o+i,0x5a5a);
    emit(0x8b,0xc4);save(o+2);
    emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d);
    if(target==='live')mempush(4);else push(target);
    emit(0x1e);push(o+20);api(32);save(o);emit(0x8b,0xc4);save(o+4);
    for(const [op,r]of [[0x1e,6],[0x36,8],[0x3e,10],[0x2e,12]]){emit(0x89,op);word(o+r);}
  }
  query('live window dimensions','live',[0,0,40,30]);
  mempush(4);push(0);api(42);query('hidden live geometry','live',[0,0,40,30]);
  query('NULL legacy adapter ABI',0,null);query('unknown legacy adapter ABI',0x42,null);
  mempush(4);api(53);save(6);query('destroyed legacy adapter ABI','live',null);
  store(0x7e,0x600d);emit(0xeb,0xfe);
  const proc=c.length;emit(0xb8,1,0,0x33,0xd2,0xca,10,0);
  refs.forEach(at=>{c[at]=proc&255;c[at+1]=proc>>>8;});
  assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
  relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;
    b.writeUInt16LE(r.at,p+2);b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
  b.write('WindowRectBridge\0',0x1800+0xc0,'ascii');return {b,cases};
}
async function runWin16() {
  const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  console.log('Win16 module SHA256='+hash(bytes));
  const {exports:e,memory,renderer,hostCtx}=await bootRenderHarness({fonts:'none',prebuiltModule:new WebAssembly.Module(bytes)});
  try {
  const {b,cases}=win16Image();new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));
  const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
  for(let i=0;i<100&&get(0x7e)!==0x600d;i++){e.clear_yield();e.run(500);}
  assert.equal(get(0x7e),0x600d,'finite actual NE completion');assert(get(2));assert(get(4));assert(get(6));
  for(const t of cases) {
    // The existing adapter forces AX=1 and copies its stale scratch RECT on
    // shared-handler failure. Log those bytes without treating them as a
    // Windows failure-output contract; this task changes no adapter policy.
    assert.equal(get(t.o),1,'existing bridge AX=1');
    assert.equal(get(t.o+2),get(t.o+4),'far Pascal cleanup');
    assert.deepEqual([6,8,10,12].map(i=>get(t.o+i)),[0x5a5a,0x6b6b,0x7c7c,0x4d4d],'nonvolatiles');
    assert.deepEqual([16,18,28,30].map(i=>get(t.o+i)),[0x5a5a,0x5a5a,0x5a5a,0x5a5a],'RECT16 guards');
    const observed=[20,22,24,26].map(i=>get(t.o+i));
    if(t.rect)assert.deepEqual(observed,t.rect,'narrowed window geometry');
    console.log('PASS '+t.name+' '+JSON.stringify(observed));
  }
  assert.equal(Object.keys(renderer.windows).length,0);assert.equal(e.get_main_hwnd(),0);
  assert.equal(e.get_sync_msg_depth(),0);
  assert.equal(e.test_get_last_error(),1400,'inherited shared invalid-target error despite adapter AX=1');
  console.log(JSON.stringify({cases:cases.length,cleanup:true}));
  }finally{if(hostCtx.stopAudio)hostCtx.stopAudio();}
}

if(require.main===module)(process.argv.includes('--win16')?runWin16():main()).catch(error=>{console.error(error.stack||error);process.exitCode=1;});

