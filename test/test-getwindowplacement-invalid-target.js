'use strict';

// Guest Win98 USER placement compatibility; authored x86 calls public exports
// in the full production module. No game, browser, real input or Wine oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowplacement
// The historical ABI is 44 bytes. Length/NULL-buffer policy is outside this
// target-admission regression: every caller supplies a valid length=44 buffer.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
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
              'outer invocation retains its host RECT through nested placement');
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
      if(entry===entries.GetWindowPlacement)assert.deepEqual(read(stack,4096),upper,'complete query caller frame');
      assert(read(stack+8+args.length*4,4096-8-args.length*4).every(b=>b===0xa5),'upper stack canary');
      assert(read(stackBase,4096).every(b=>b===0xa5),'lower stack canary');
      calls++;return e.get_eax()>>>0;
    }
    const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
    const kernel=call(rd(iat('GetModuleHandleA')),str('kernel32.dll'));
    for(const name of ['RegisterClassA','UnregisterClassA','CreateWindowExA','DestroyWindow',
      'GetWindowPlacement','SetWindowLongA','ShowWindow','IsWindow','SendMessageA','VirtualFree','HeapCreate','HeapAlloc','HeapFree','HeapDestroy','HeapValidate']) {
      entries[name]=call(rd(iat('GetProcAddress')),/^(Heap|Virtual)/.test(name)?kernel:user,str(name));assert(entries[name],name);
    }
    const api=(name,...args)=>call(entries[name],...args);
    const log=alloc(65536);put(log,Buffer.alloc(65536));
    const proc=code([0x8b,0x0d,...u32(log),0x8b,0x44,0x24,8,
      0x89,0x04,0x8d,...u32(log+4),0x41,0x89,0x0d,...u32(log),
      0xb8,1,0,0,0,0xc2,16,0]);
    const klass=str('PlacementAdmission3264'),wc=alloc(40);put(wc,Buffer.alloc(40));
    wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);assert(api('RegisterClassA',wc));
    const native=str('STATIC'),title=str('placement admission');
    const create=(cls=klass,style=0x90000000,parent=0)=>{
      const h=api('CreateWindowExA',0x80,cls,title,style,31,47,237,139,parent,0,0x400000,0);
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
    for(let split=1;split<44;split++)outputs.push({label:'split='+split,p:page+4096-split,split:true});
    const heapState=()=>Array.from({length:8},(_,i)=>e.heap_stat(i).toString());
    const state=()=>({regions:regions.map(n=>[n,hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))]),
      callbacks:hash(read(log,65536)),heap:heapState(),heapPtr:e.get_heap_ptr(),sparsePtr:e.get_heap_sparse_ptr(),
      main:e.get_main_hwnd(),quit:e.get_quit_flag(),windows:Object.entries(renderer.windows).map(([h,w])=>
        [h,w.style,w.visible,w.x,w.y,w.w,w.h,w.clientRect&&{...w.clientRect}]),
      input:JSON.stringify(renderer.inputQueue),foreground:renderer._foregroundWindow?.hwnd||0});
    const check=(name,fn)=>{try{fn();results.push({name,pass:true});}
      catch(error){results.push({name,pass:false});console.error('FAIL '+name+' '+error.message.split('\n')[0]);}};
    function query(label,h,fields,selected=outputs) {
      for(const out of selected) {
        if(out.split)backing.forEach((p,i)=>new Uint8Array(memory.buffer,p,4096).fill(0x80+i));
        else put(out.base,Buffer.from(Array.from({length:out.size},(_,i)=>(i*17+0x53)&255)));
        wr(out.p,44);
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
        const result=api('GetWindowPlacement',h,out.p),effects=trace.slice(),after=state();
        const last=call(rd(iat('GetLastError')));
        const name=label+' '+out.label;
        check(name+' BOOL',()=>assert.equal(result,fields?1:0));
        check(name+' full buffer/header/canaries',()=>buffers.forEach((b,i)=>assert.deepEqual(
          b.physical?Buffer.from(memory.buffer,b.p,b.n):read(b.p,b.n),expected[i])));
        check(name+' LastError',()=>assert.equal(last,0x12345678,'retained policy, no numeric Win98 error claim'));
        if(!fields) {
          check(name+' state/allocation/callback atomicity',()=>assert.deepEqual(after,old));
          check(name+' host admission only',()=>assert.deepEqual(effects,
            h!==0&&!e.wnd_lookup_retired(h)?[['get_window_info',h,4]]:[]));
        }
      }
    }
    const normal=[44,0,1,0,0,-1,-1,31,47,268,186];
    assert.equal(api('IsWindow',0x10000),1);
    query('permanent desktop',0x10000,[44,0,1,0,0,-1,-1,0,0,640,480],outputs.slice(0,1));
    query('NULL empty',0,null);
    const root=create(),builtin=create(native),hidden=create(klass,0x80000000);
    query('NULL partial',0,null);query('unknown',0x7bad1234,null);
    for(const [label,h]of [['custom',root],['builtin',builtin],['hidden',hidden]])query(label,h,normal);
    const zero=create(native);api('SetWindowLongA',zero,-4,0);assert.equal(e.wnd_lookup_live(zero),1);
    query('zero WNDPROC',zero,normal);
    const child=create(native,0x50000000,root);query('child parent-client',child,normal);
    const owned=create(klass,0x90000000,root);query('owned popup screen',owned,normal);
    const minimized=create(native);api('ShowWindow',minimized,2);
    query('minimized',minimized,[44,0,2,...normal.slice(3)]);
    const maximized=create(native);api('ShowWindow',maximized,3);
    // Keep coordinate policy as-is: host rectangle is the current zoomed
    // outer rectangle, while the independent show/restore flags are literal.
    const zoom=renderer.windows[maximized];
    const zoomRect=[zoom.x,zoom.y,zoom.x+zoom.w,zoom.y+zoom.h];
    query('maximized',maximized,[44,0,3,0,0,-1,-1,...zoomRect]);
    api('ShowWindow',maximized,2);
    query('restore to maximized',maximized,[44,2,2,0,0,-1,-1,...zoomRect]);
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
    // Reentrant valid placement owns a different RECT allocation. Query into
    // an independent output so nested canary setup cannot overwrite the outer.
    const nestedOut=alloc(96),outerOut=alloc(96);put(outerOut,Buffer.alloc(96,0x6a));wr(outerOut+16,44);
    reenter=()=>nestedCall(()=>query('nested valid host callback',builtin,normal,
      [{label:'nested',p:nestedOut+16,base:nestedOut,size:96}]));
    assert.equal(api('GetWindowPlacement',root,outerOut+16),1);assert.equal(reenter,null);
    assert.deepEqual(read(outerOut+16,44),Buffer.from(normal.flatMap(u32)));
    // An actual guest WNDPROC invokes both a retired and a live query through
    // resolved public thunks, then returns zero through SendMessage's own
    // continuation. The target check must not lose either callback frame.
    const observation=alloc(16),callbackInvalid=alloc(96),callbackValid=alloc(96);
    put(callbackInvalid,Buffer.alloc(96,0x39));wr(callbackInvalid+16,44);
    put(callbackValid,Buffer.alloc(96,0x51));wr(callbackValid+16,44);
    const invalidBefore=read(callbackInvalid,96),validExpected=read(callbackValid,96);
    Buffer.from(normal.flatMap(u32)).copy(validExpected,16);
    const body=[0x55,0x89,0xe5,0x81,0x7d,0x0c,...u32(0x8001),0x0f,0x85,0,0,0,0];
    for(const [h,p,result]of [[dead,callbackInvalid+16,observation],[builtin,callbackValid+16,observation+4]])
      body.push(0x68,...u32(p),0x68,...u32(h),0xb8,...u32(entries.GetWindowPlacement),0xff,0xd0,0xa3,...u32(result));
    body.push(0xff,0x05,...u32(observation+8));const done=body.length;
    body.splice(12,4,...u32(done-16));body.push(0x31,0xc0,0x5d,0xc2,16,0);
    put(observation,Buffer.alloc(16));api('SetWindowLongA',root,-4,code(body));
    assert.equal(api('SendMessageA',root,0x8001,0,0),0);
    check('actual guest callback result and continuation',()=>assert.deepEqual(
      [rd(observation),rd(observation+4),rd(observation+8)],[0,1,1]));
    check('actual guest callback retired buffer intact',()=>assert.deepEqual(read(callbackInvalid,96),invalidBefore));
    check('actual guest callback valid literal and guards',()=>assert.deepEqual(read(callbackValid,96),validExpected));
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
    for(const p of allocations.reverse())e.guest_free(p);
    for(const p of [page,spacer,page+4096])assert.equal(api('VirtualFree',p,4096,0x4000),1);
    const summary={calls,passed:results.filter(c=>c.pass).length,failed:results.filter(c=>!c.pass).length,cleanup:true};
    console.log(JSON.stringify(summary));assert.equal(summary.failed,0,'GetWindowPlacement target admission');
  }finally{if(hostCtx.stopAudio)hostCtx.stopAudio();}
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
