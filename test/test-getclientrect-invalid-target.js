'use strict';

// Guest Win98 USER geometry compatibility. Full canonical module and generated
// PE, loader-resolved public x86 calls, actual registered RET 16 WNDPROC.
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
  const hash = b => crypto.createHash('sha256').update(b).digest('hex');
  console.log('module SHA256=' + hash(bytes));
  const cases = [], allocations = [], geometry = [];
  let onDestroy, calls = 0;
  const {exports:e, memory, renderer} = await bootRenderHarness({fonts:'none',
    prebuiltModule:new WebAssembly.Module(bytes), beforeInstantiate:(_ctx, host) => {
      for (const name of ['get_window_client_size','get_window_rect']) {
        const original=host[name];host[name]=(...args)=>{geometry.push([name,...args]);return original(...args);};
      }
      const destroy=host.destroy_window;
      host.destroy_window=(...args)=>{const result=destroy(...args);if(onDestroy)onDestroy(args[0]);return result;};
    }});
  const fixture=makeFixture();new Uint8Array(memory.buffer).set(fixture,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(fixture.length)));e.set_api_log(0);
  const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const raw=(p,n)=>new Uint8Array(memory.buffer,e.guest_to_wasm(p)>>>0,n);
  const wr=(p,v)=>e.guest_write32(p,v>>>0),rd=p=>e.guest_read32(p)>>>0;
  const input=b=>{const p=alloc(b.length);raw(p,b.length).set(b);return p;};
  const str=s=>input(Buffer.from(s+'\0'));
  let stackBase=alloc(16384),stack=stackBase+12288;
  const entries={},wrappers=new Map();
  function call(entry,...args) {
    const key=entry+':'+args.length;
    if(!wrappers.has(key)) {
      const code=[];
      for(let i=0;i<args.length;i++)code.push(0xff,0x74,0x24,args.length*4);
      code.push(0xb8,...u32(entry),0xff,0xd0,0xc2,args.length*4,0);
      wrappers.set(key,input(Buffer.from(code)));
    }
    raw(stackBase,16384).fill(0xa5);wr(stack,0);args.forEach((v,i)=>wr(stack+4+i*4,v));
    const upper=Buffer.from(raw(stack,4096));
    const saved={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
    for(const [r,v]of Object.entries(saved))e['set_'+r](v);
    e.set_esp(stack);e.set_eip(wrappers.get(key));e.clear_yield();
    for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
    assert.equal(e.get_eip(),0,'finite guest return');assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp()>>>0,stack+4+args.length*4,'stdcall cleanup');
    for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
    assert.equal(e.get_sync_msg_depth(),0);
    if(entry===entries.GetClientRect)assert.deepEqual(Buffer.from(raw(stack,4096)),upper,'caller frame');
    assert(raw(stackBase,4096).every(b=>b===0xa5),'lower stack guard');
    assert(raw(stack+4+args.length*4,4096-4-args.length*4).every(b=>b===0xa5),'upper stack guard');
    calls++;return e.get_eax()>>>0;
  }
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
  for(const name of ['RegisterClassA','CreateWindowExA','GetClientRect','DestroyWindow',
    'IsWindow','GetDesktopWindow','ShowWindow','SetWindowLongA','CreateMenu','AppendMenuA','SetMenu','DestroyMenu']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const check=(name,fn)=>{try{fn();cases.push({name,pass:true});console.log('PASS '+name);}
    catch(error){cases.push({name,pass:false,error:error.stack});console.error('FAIL '+name+' '+error.stack);}};
  // TRUE for NCCREATE, default processing for geometry and other messages.
  entries.DefWindowProcA=call(rd(iat('GetProcAddress')),user,str('DefWindowProcA'));
  const procBytes=Buffer.from([0xb8,...u32(entries.DefWindowProcA),0xff,0xe0]);
  const proc=input(procBytes),klass=str('ClientRectAdmissionGuest'),wc=alloc(40);
  raw(wc,40).fill(0);wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);
  assert(api('RegisterClassA',wc));
  const title=str('Client rect admission'),native=str('BUTTON'),live=[];
  const create=(cls=klass,style=0x90000000,w=137,h=89,parent=0)=>{
    const hwnd=api('CreateWindowExA',0,cls,title,style,11,13,w,h,parent,0,0x400000,0);
    assert(hwnd);assert.equal(e.wnd_lookup_live(hwnd),1);live.push(hwnd);return hwnd;
  };
  const area=alloc(48),rect=area+16;
  const readRect=()=>[0,4,8,12].map(o=>e.guest_read32(rect+o)|0);
  function query(h) {
    raw(area,48).fill(0x5a);geometry.length=0;const result=api('GetClientRect',h,rect);
    assert(raw(area,16).every(b=>b===0x5a));assert(raw(rect+16,16).every(b=>b===0x5a));
    return {result,rect:readRect(),geometry:geometry.slice()};
  }
  const state=()=>Object.fromEntries(['WND_RECORDS','PAINT_FLAGS','NC_FLAGS'].map(name=>
    [name,hash(Buffer.from(memory.buffer,BASE[name],REGIONS[name].size))]));
  function reject(label,h) {check(label,()=>{
    const before=state(),got=query(h);console.log('OBS '+JSON.stringify({label,h,...got}));
    assert.equal(got.result,0,'invalid HWND must fail');assert.deepEqual(got.geometry,[],'no geometry work');
    assert.deepEqual(state(),before,'window state unchanged');
    // This early-return implementation preserves the allocated RECT. Microsoft
    // does not specify failure-buffer contents; this is not a Windows oracle.
    assert(raw(rect,16).every(b=>b===0x5a),'implementation early return');
  });}
  function positive(label,h,w,hgt) {check(label,()=>{
    assert.equal(api('IsWindow',h),1);const got=query(h);assert.notEqual(got.result,0);
    assert.deepEqual(got.rect,[0,0,w,hgt]);
  });}
  reject('NULL before windows',0);
  const root=create(),button=create(native),child=create(klass,0x50000000,73,41,root);
  positive('custom live borderless',root,137,89);
  positive('builtin live',button,137,89);
  positive('custom child',child,73,41);
  const nativeChild=create(native,0x50000000,53,29,root);
  positive('builtin child',nativeChild,53,29);
  reject('NULL with live windows',0);
  for(const h of [0x7bad1234,0x7bad1235,-1])reject('unknown '+h,h);
  positive('hidden custom',create(klass,0x80000000,101,67),101,67);
  for(const [w,h]of [[0,49],[67,0],[0,0]])positive('zero extent '+w+'x'+h,create(klass,0x90000000,w,h),w,h);
  api('ShowWindow',root,0);positive('explicitly hidden',root,137,89);
  api('ShowWindow',root,6);positive('minimized remains admitted',root,137,89);
  api('ShowWindow',root,9);positive('restored',root,137,89);
  const framed=create(klass,0x10ca0000,200,120);
  positive('nonclient frame effective client',framed,194,93);
  const menu=api('CreateMenu');assert(menu);assert(api('AppendMenuA',menu,0,101,str('Item')));
  assert(api('SetMenu',framed,menu));positive('menu reduces effective client',framed,194,75);
  assert(api('SetMenu',framed,0));positive('menu detached',framed,194,93);assert(api('DestroyMenu',menu));
  const zeroProc=create();assert(api('SetWindowLongA',zeroProc,-4,0));
  positive('live row with zero WNDPROC',zeroProc,137,89);
  const desktop=api('GetDesktopWindow');positive('permanent desktop',desktop,640,480);
  const mirror=0x6bad1234;
  renderer.createWindow(mirror,0x90000000,0,0,83,47,'shared renderer lifecycle',0);
  positive('registered host-only mirror',mirror,83,47);assert.equal(api('DestroyWindow',mirror),1);
  reject('removed host-only mirror',mirror);
  const dead=create(),slot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===dead);
  positive('pre-destruction control',dead,137,89);assert.equal(api('DestroyWindow',dead),1);
  reject('actually destroyed cached HWND',dead);
  const replacement=create(klass,0x90000000,97,61);assert.equal(e.wnd_lookup_slot(slot),replacement);
  reject('destroyed HWND after slot reuse',dead);positive('replacement lifetime',replacement,97,61);
  const retired=create();e.wnd_lookup_retire(retired);
  assert(renderer.windows[retired]);reject('retired row with renderer publication',retired);
  e.destroy_dialog_frame(retired); // release deliberately retired supplementary fixture
  check('actual host retirement reentry rejects row',()=>{
    const target=create(),nested=alloc(16384);let seen=0;
    onDestroy=h=>{if(h!==target)return;onDestroy=null;
      assert.equal(e.wnd_lookup_retired(h),1);assert(!renderer.windows[h]);
      const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=e['get_'+r]();
      const outer=[stackBase,stack];stackBase=nested;stack=nested+12288;
      try{reject('retired row',h);seen++;}
      finally{[stackBase,stack]=outer;for(const [r,v]of Object.entries(saved))e['set_'+r](v);}
    };
    try{assert.equal(api('DestroyWindow',target),1);assert.equal(seen,1);}
    finally{onDestroy=null;}
  });
  for(const h of live.reverse())if(e.wnd_lookup_live(h))assert.equal(api('DestroyWindow',h),1);
  reject('NULL after cleanup',0);
  check('cleanup and guest procedure preserved',()=>{
    assert.equal(Object.keys(renderer.windows).length,0);assert.equal(e.get_main_hwnd(),0);
    assert.deepEqual(Buffer.from(raw(proc,procBytes.length)),procBytes);
    assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).length,0);
  });
  for(const p of allocations.reverse())e.guest_free(p);
  const summary={cases,calls,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cleanup:true};
  console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'public GetClientRect');
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
