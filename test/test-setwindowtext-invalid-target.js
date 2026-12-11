'use strict';

// Guest Win98 USER title/control compatibility. Whole production module,
// loader-resolved public imports, actual x86 CALL/RET and registered WNDPROCs.
// All non-NULL input strings are allocated, terminated guest storage.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {BASE, REGIONS} = require('../lib/region-map.generated');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];

async function run() {
  const file = process.argv.find(a => a.endsWith('.wasm')) || process.env.WINE_TEST_WASM;
  const bytes = file ? fs.readFileSync(file) : require('./compile-src').compileSrcWasm();
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  const effects = [], cases = [], allocations = [], images = [], live = [];
  let onDestroy, onRetire, calls = 0;
  const {exports:e, memory, renderer, hostCtx} = await bootRenderHarness({fonts:'none',
    prebuiltModule:new WebAssembly.Module(bytes), beforeInstantiate:(_ctx, host) => {
      for (const name of ['set_window_text','destroy_window','invalidate_rect','invalidate_frame']) {
        const original = host[name];
        host[name] = (...args) => {
          effects.push([name,...args]);
          const result = original(...args);
          if (name === 'destroy_window' && onDestroy) onDestroy(args[0]);
          return result;
        };
      }
    }});
  // Observe the actual host destroy after it retires the guest row, immediately
  // before deleting the renderer publication. Keep the real teardown intact.
  renderer.windows = new Proxy(renderer.windows, {deleteProperty(target,key) {
    if(onRetire)onRetire(Number(key));
    return Reflect.deleteProperty(target,key);
  }});
  const fixture = makeFixture(); new Uint8Array(memory.buffer).set(fixture,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(fixture.length))); e.set_api_log(0);
  const alloc = n => {const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const raw = (p,n) => new Uint8Array(memory.buffer,e.guest_to_wasm(p)>>>0,n);
  const wr = (p,v) => e.guest_write32(p,v>>>0), rd = p => e.guest_read32(p)>>>0;
  const input = b => {const p=alloc(b.length);raw(p,b.length).set(b);return p;};
  const code = b => {const p=input(b);images.push([p,Buffer.from(b)]);return p;};
  const str = (s,wide=false) => input(Buffer.from(s+'\0',wide?'utf16le':'latin1'));
  let stackSize=16384, stackBase=alloc(stackSize), stack=stackBase+12288;
  const continued=alloc(4);
  function call(entry,...args) {
    const body=[];
    for (const v of args.slice().reverse()) body.push(0x68,...u32(v));
    body.push(0xba,...u32(entry),0xff,0xd2,0xc7,5,...u32(continued),1,0,0,0,0xc3);
    const pc=code(body);wr(continued,0);raw(stackBase,stackSize).fill(0xa5);wr(stack,0);
    const saved={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
    for(const [r,v]of Object.entries(saved))e['set_'+r](v);
    e.set_esp(stack);e.set_eip(pc);e.clear_yield();
    for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
    assert.equal(e.get_eip(),0,'finite x86 return');assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp()>>>0,stack+4,'stdcall ESP');assert.equal(rd(continued),1,'guest continuation');
    for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
    assert.equal(e.get_sync_msg_depth(),0,'callback depth restored');
    assert(raw(stack+4,4092).every(b=>b===0xa5),'upper stack perimeter');
    assert(raw(stackBase,4096).every(b=>b===0xa5),'lower stack perimeter');
    calls++;return e.get_eax()>>>0;
  }
  const entries={},user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
  for(const name of ['RegisterClassA','CreateWindowExA','SetWindowLongA','GetWindowLongA',
    'SetWindowTextA','SetWindowTextW','GetWindowTextA','GetWindowTextW',
    'DestroyWindow','IsWindow','SendMessageA','SendMessageW','UnregisterClassA','DefWindowProcA']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const check=(name,fn)=>{try{fn();cases.push({name,pass:true});console.log('PASS '+name);}
    catch(error){cases.push({name,pass:false,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);}};
  const log=alloc(40);raw(log,40).fill(0);
  // WM_SETTEXT logs exact ABI and may make a nested public invalid-target call.
  // Other messages tail-call DefWindowProcA so actual creation/destruction works.
  const procBytes=[0x83,0x7c,0x24,8,12,0x74,7,0xb8,...u32(entries.DefWindowProcA),0xff,0xe0,
    0xff,5,...u32(log),0x8b,0x44,0x24,4,0xa3,...u32(log+4),
    0x8b,0x44,0x24,12,0xa3,...u32(log+8),0x8b,0x44,0x24,16,0xa3,...u32(log+12),
    0x85,0xc0,0x74,7,0x8b,0,0xa3,...u32(log+32),
    0x83,0x3d,...u32(log+16),0,0x74,24,
    0xff,0x35,...u32(log+24),0xff,0x35,...u32(log+20),
    0xb8,...u32(entries.SetWindowTextA),0xff,0xd0,0xa3,...u32(log+28),
    // Positive caption controls explicitly request default text processing.
    // Accepting WM_SETTEXT alone does not publish an application caption.
    0xb8,...u32(entries.DefWindowProcA),0xff,0xe0];
  const proc=code(procBytes),klass=str('SetTextAdmissionGuest'),wc=alloc(40);
  raw(wc,40).fill(0);wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);
  assert(api('RegisterClassA',wc));
  const initial=str('Initial caption');
  const create=(cls=klass,parent=0)=>{const h=api('CreateWindowExA',0,cls,initial,
    parent?0x50000000:0x90000000,0,0,90,40,parent,0,0x400000,0);
    assert(h);assert.equal(e.wnd_lookup_live(h),1);live.push(h);return h;};
  const dest=alloc(1024),ansi=str('Fresh ANSI e\xe9'),wide=str('Fresh Wide e\xe9',true);
  function read(h,suffix,expected) {
    raw(dest,1024).fill(0xa7);
    assert.equal(api('GetWindowText'+suffix,h,dest+16,400),expected.length);
    const b=Buffer.from(expected+'\0',suffix==='W'?'utf16le':'latin1');
    assert.deepEqual(Buffer.from(raw(dest+16,b.length)),b,'literal caption bytes and terminator');
    assert(raw(dest,16).every(b=>b===0xa7));
    assert(raw(dest+16+b.length,1024-16-b.length).every(b=>b===0xa7));
  }
  const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
  const state=()=>({regions:Object.fromEntries(['WND_RECORDS','TITLE_TABLE','NC_FLAGS','PAINT_FLAGS'].map(name=>
    [name,hash(Buffer.from(memory.buffer,BASE[name],REGIONS[name].size))])),
    titles:Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).map(h=>{
      const p=e.wnd_lookup_title(h);let n=0;if(p)while(new Uint8Array(memory.buffer)[p+n])n++;
      return[h,p,p?Buffer.from(memory.buffer,p,n).toString('hex'):''];}),
    hostText:[...(hostCtx._windowText||new Map())],
    windows:Object.entries(renderer.windows).map(([h,w])=>[h,w.title,w.style,w.visible]),
    log:Buffer.from(raw(log,40)).toString('hex'),main:e.get_main_hwnd(),quit:e.get_quit_flag()});
  function rejects(label,h) {
    for(const [suffix,p]of [['A',ansi],['W',wide],['A',0],['W',0]])check(label+' '+suffix+' text='+!!p,()=>{
      const before=state();effects.length=0;const result=api('SetWindowText'+suffix,h,p);
      const after=state();console.log('OBS '+JSON.stringify({label,h,suffix,text:!!p,result,effects:effects.slice(),unchanged:JSON.stringify(before)===JSON.stringify(after)}));
      assert.equal(result,0);assert.deepEqual(effects,[]);assert.deepEqual(after,before);
    });
  }
  rejects('NULL before windows',0);
  const root=create(),child=create(klass,root),button=create(str('BUTTON'),root),
    edit=create(str('EDIT'),root),statik=create(str('STATIC'),root),rich=create(str('RichEdit20A'),root),
    topButton=create(str('BUTTON'));
  // Register an authored x86 RichEdit20A WNDPROC to exercise the native DLL
  // routing shape (ctrl_class=0), independently of the WAT fallback above.
  // This is a deterministic guest-procedure fixture, not Microsoft's DLL.
  const richClass=str('RichEdit20A');wr(wc+36,richClass);assert(api('RegisterClassA',wc));
  const nativeRich=create(richClass,root);assert.equal(e.ctrl_get_class(nativeRich),0);
  assert.equal(e.ctrl_get_class(rich),25);
  for(const h of [0,0x7bad1234,0x7bad1235,-1])rejects('invalid with siblings',h);
  for(const [label,h]of [['custom top',root],['custom child',child],['button child',button],
    ['edit child',edit],['static child',statik],['RichEdit builtin child',rich],
    ['registered native RichEdit guest fixture',nativeRich],['builtin top',topButton]]) {
    for(const [suffix,p,text]of [['A',ansi,'Fresh ANSI e\xe9'],['W',wide,'Fresh Wide e\xe9']])check(label+' '+suffix+' set/read/owned/clear',()=>{
      const siblings=[...(hostCtx._windowText||new Map())].filter(([other])=>other!==h);
      const before=Buffer.from(raw(p,Buffer.byteLength(text+'\0',suffix==='W'?'utf16le':'latin1')));
      assert.notEqual(api('SetWindowText'+suffix,h,p),0);
      read(h,'A',text);read(h,'W',text);
      assert.deepEqual(Buffer.from(raw(p,before.length)),before,'caller string unchanged');
      assert.equal(hostCtx._windowText.get(h),text,'host text publication');
      if(h===child||h===nativeRich) {
        assert.deepEqual([rd(log+4),rd(log+8),rd(log+32)],
          [h,0,Buffer.from('Fres','latin1').readUInt32LE()],'WM_SETTEXT ABI and narrowed text');
      }
      raw(p,before.length- (suffix==='W'?2:1)).fill(0x58);
      read(h,'A',text);read(h,'W',text);raw(p,before.length).set(before);
      assert.notEqual(api('SetWindowText'+suffix,h,0),0);read(h,'A','');read(h,'W','');
      assert.equal(hostCtx._windowText.get(h),'');
      for(const [other,title]of siblings)assert.equal(hostCtx._windowText.get(other),title,'sibling title preserved');
    });
  }
  check('custom child normal WM_SETTEXT and nested invalid public call',()=>{
    wr(log,0);wr(log+16,1);wr(log+20,0x7bad1234);wr(log+24,ansi);
    const beforeHost=[...(hostCtx._windowText||new Map())];
    assert.equal(api('SetWindowTextA',child,ansi),1);assert.equal(rd(log),1);
    assert.deepEqual([rd(log+4),rd(log+8),rd(log+12)],[child,0,ansi]);assert.equal(rd(log+28),0);
    assert(!hostCtx._windowText.has(0x7bad1234));
    for(const [h,text]of beforeHost)if(h!==child)assert.equal(hostCtx._windowText.get(h),text);
    wr(log+16,0);
    const n=rd(log);assert.equal(api('SendMessageA',child,12,0,ansi),1);assert.equal(rd(log),n+1);
    read(child,'A','Fresh ANSI e\xe9');
  });
  check('live row with zero WNDPROC',()=>{
    const h=create();api('SetWindowLongA',h,-4,0);assert.equal(api('GetWindowLongA',h,-4),0);
    assert.equal(api('SetWindowTextA',h,ansi),1);read(h,'W','Fresh ANSI e\xe9');
  });
  const mirror=0x6bad1234;
  renderer.createWindow(mirror,0x90000000,0,0,90,40,'Renderer only',0);
  check('renderer-only supported target',()=>{
    assert.equal(e.wnd_lookup_live(mirror),0);assert.equal(api('IsWindow',mirror),1);
    assert.equal(api('SetWindowTextA',mirror,ansi),1);read(mirror,'W','Fresh ANSI e\xe9');
    assert.equal(api('SetWindowTextW',mirror,wide),1);read(mirror,'A','Fresh Wide e\xe9');
    assert.equal(api('SetWindowTextW',mirror,0),1);read(mirror,'W','');
  });
  assert.equal(api('DestroyWindow',mirror),1);rejects('removed renderer-only',mirror);
  const dead=create(),slot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===dead),
    generation=e.wnd_lookup_generation(dead);
  assert.equal(api('SetWindowTextA',dead,ansi),1);assert.equal(api('DestroyWindow',dead),1);
  rejects('destroyed cached',dead);
  const replacement=create();assert.equal(e.wnd_lookup_slot(slot),replacement);rejects('destroyed reused slot',dead);
  check('numeric HWND reuse is a new admitted lifetime',()=>{
    e.set_hwnd_base(dead);const h=create();e.set_hwnd_base(0x30001);assert.equal(h,dead);
    assert.notEqual(e.wnd_lookup_generation(h),generation);
    assert.equal(api('SetWindowTextW',h,wide),1);read(h,'A','Fresh Wide e\xe9');
    assert.equal(api('DestroyWindow',h),1);
  });
  check('real DestroyWindow retirement reentry',()=>{
    const h=create(),nested=alloc(16384);let seen=0;
    const reenter=(target,lingering)=>{if(target!==h)return;
      assert.equal(e.wnd_lookup_retired(h),1);
      assert.equal(!!renderer.windows[h],lingering,'actual host retirement boundary');
      const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=e['get_'+r]();
      const outer=[stackBase,stack],oldContinuation=rd(continued);stackBase=nested;stack=nested+12288;
      try{rejects(lingering?'retired lingering publication':'retired reentry',h);seen++;}
      finally{[stackBase,stack]=outer;wr(continued,oldContinuation);for(const [r,v]of Object.entries(saved))e['set_'+r](v);}
    };
    onRetire=target=>{if(target===h){onRetire=null;reenter(target,true);}};
    onDestroy=target=>{if(target===h){onDestroy=null;reenter(target,false);}};
    try{assert.equal(api('DestroyWindow',h),1);assert.equal(seen,2);}
    finally{onDestroy=null;onRetire=null;}
  });
  for(const h of live.reverse())if(e.wnd_lookup_live(h))assert.equal(api('DestroyWindow',h),1);
  rejects('NULL after cleanup',0);
  check('cleanup and guest code preserved',()=>{
    assert.equal(Object.keys(renderer.windows).length,0);assert.equal(e.get_main_hwnd(),0);
    assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).length,0);
    assert.equal(api('UnregisterClassA',klass,0x400000),1);
    assert.equal(api('UnregisterClassA',richClass,0x400000),1);
    for(const [p,b]of images)assert.deepEqual(Buffer.from(raw(p,b.length)),b);
    // This small render host retains captions of issued/destroyed windows;
    // production host decorators own cache eviction. Rejection must never
    // invent a caption for an unissued HWND. Clear the fixture's issued cache.
    const issued=new Set([...live,mirror]);
    for(const h of hostCtx._windowText.keys())assert(issued.has(h),'no unissued ghost host title row');
    for(const h of issued)hostCtx.forgetWindowText(h);
    assert.equal(hostCtx._windowText.size,0,'fixture host caption cache released');
  });
  for(const h of hostCtx._windowText.keys())hostCtx.forgetWindowText(h);
  // Optional authentic DLL control: recover corpus bytes outside Git, then
  // pass their path explicitly. The deterministic unit cases above never
  // depend on corpus availability or replace a missing DLL with a fake one.
  const nativePath=process.env.WINE_TEST_RICHED20;
  if(nativePath) {
    const loader=require('../lib/dll-loader'),dll=fs.readFileSync(nativePath);
    console.log('native RichEdit SHA256='+hash(dll));
    // Authentic RichEdit uses a >8 KiB local frame. Give it an ordinary
    // larger stack while retaining the same untouched lower/upper guards.
    stackSize=262144;stackBase=alloc(stackSize);stack=stackBase+stackSize-4096;
    e.set_esp(stack);
    const loaded=loader.loadDll(e,memory.buffer,dll,'C:\\riched20.dll');
    assert(loaded.dllMain);
    const outcome=loader.callDllMain(e,loaded.loadAddr,loaded.dllMain,console.log,
      {maxBlocks:100000,requireCompletion:true,strictReturn:true});
    loader.finishDllInitialization(e,memory.buffer,loaded,outcome);
    const nativeParent=create(str('STATIC')),native=create(str('RichEdit20A'),nativeParent);
    assert.equal(e.ctrl_get_class(native),0,'authentic DLL owns native RichEdit');
    const wp=api('GetWindowLongA',native,-4);
    assert(wp>=loaded.loadAddr&&wp<loaded.loadAddr+0x100000,'WNDPROC is in authentic DLL');
    for(const [suffix,p,text]of [['A',ansi,'Fresh ANSI e\xe9'],['W',wide,'Fresh Wide e\xe9']])check('authentic native RichEdit '+suffix,()=>{
      const source=Buffer.from(raw(p,Buffer.byteLength(text+'\0',suffix==='W'?'utf16le':'latin1')));
      assert.notEqual(api('SetWindowText'+suffix,native,p),0);
      read(native,'A',text);read(native,'W',text);
      raw(p,source.length-(suffix==='W'?2:1)).fill(0x58);
      raw(dest,1024).fill(0xa7);
      assert.equal(api('SendMessageA',native,13,400,dest),text.length,'native WM_GETTEXT length');
      assert.deepEqual(Buffer.from(raw(dest,text.length+1)),Buffer.from(text+'\0','latin1'),'native owned document text');
      raw(p,source.length).set(source);
      assert.notEqual(api('SetWindowText'+suffix,native,0),0);
      assert.equal(api('SendMessageA',native,14,0,0),0,'native document NULL clear');
      read(native,'A','');read(native,'W','');
    });
    assert.equal(api('DestroyWindow',native),1);assert.equal(api('DestroyWindow',nativeParent),1);
    const unloaded=loader.drainDllUnload({exports:e,memoryBuffer:memory.buffer,log:console.log,
      onLoadLibraryYield:ex=>ex.get_yield_reason()===5&&loader.serviceDllUnload({exports:ex,memoryBuffer:memory.buffer,log:console.log})},loaded.loadAddr);
    assert(!unloaded.terminal,'DLL unload completed');
    assert.equal(e.get_dll_index(loaded.loadAddr),-1,'native DLL row released');
    for(const h of hostCtx._windowText.keys())hostCtx.forgetWindowText(h);
  }
  assert.equal(Object.keys(renderer.windows).length,0);
  assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).length,0);
  for(const [p,b]of images)assert.deepEqual(Buffer.from(raw(p,b.length)),b);
  for(const p of allocations.reverse())e.guest_free(p);
  if(hostCtx.stopAudio)hostCtx.stopAudio();
  const summary={cases,calls,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cleanup:true};
  console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'public SetWindowText');
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
