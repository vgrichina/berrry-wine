'use strict';

// Whole canonical module, generated PE, loader-resolved public x86 thunks.
// Win98 guest API compatibility only. No window/parent/style registry seams.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {BASE, REGIONS} = require('../lib/region-map.generated');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const V = 0x10000000, CHILD = 0x40000000, POPUP = 0x80000000;

async function run() {
  const file = process.argv.find(a => a.endsWith('.wasm')) || process.env.WINE_TEST_WASM;
  const bytes = file ? fs.readFileSync(file) : require('./compile-src').compileSrcWasm();
  console.log('module SHA256=' + hash(bytes));
  const trace = [], cases = [], allocations = [], images = [];
  let onDestroy, calls = 0;
  const {exports:e, memory, renderer} = await bootRenderHarness({fonts:'none',
    prebuiltModule:new WebAssembly.Module(bytes), beforeInstantiate:(_ctx, host) => {
      for (const [name, original] of Object.entries(host)) {
        if (typeof original !== 'function') continue;
        host[name] = (...args) => {
          trace.push([name,...(name==='get_window_info'?[args[0]>>>0,args[1]]:args)]);
          const result=original(...args);
          if (name === 'destroy_window' && onDestroy) onDestroy(args[0]);
          return result;
        };
      }
    }});
  const fixture = makeFixture(); new Uint8Array(memory.buffer).set(fixture,e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(fixture.length))); e.set_api_log(0);
  const alloc = n => {const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const raw = (p,n) => new Uint8Array(memory.buffer,e.guest_to_wasm(p)>>>0,n);
  const wr = (p,v) => e.guest_write32(p,v>>>0), rd = p => e.guest_read32(p)>>>0;
  const input = b => {const p=alloc(b.length);raw(p,b.length).set(b);return p;};
  const str = s => input(Buffer.from(s+'\0'));
  const entries = {},wrappers=new Map();
  let stackBase=alloc(16384), stack=stackBase+12288;
  function call(entry,...args) {
    const key=entry+':'+args.length;
    if(!wrappers.has(key)){
      // Forward the caller's real arguments with x86 PUSH/CALL; both the
      // imported stdcall and this wrapper must restore their own frame.
      const b=[];
      for(let i=0;i<args.length;i++)b.push(0xff,0xb4,0x24,...u32(args.length*4));
      b.push(0xb8,...u32(entry),0xff,0xd0,0xc2,args.length*4,0);
      const body=Buffer.from(b),p=input(body);images.push([p,body]);wrappers.set(key,p);
    }
    raw(stackBase,16384).fill(0xa5);wr(stack,0);args.forEach((v,i)=>wr(stack+4+i*4,v));
    const upper=Buffer.from(raw(stack,4096));
    const saved={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
    for (const [r,v] of Object.entries(saved)) e['set_'+r](v);
    e.set_esp(stack);e.set_eip(wrappers.get(key));e.clear_yield();
    for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
    assert.equal(e.get_eip(),0,'finite x86 return');assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp()>>>0,stack+4+args.length*4,'stdcall ESP');
    for(const [r,v] of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
    assert.equal(e.get_sync_msg_depth(),0,'callback depth restored');
    if(entry===entries.IsWindowVisible)assert.deepEqual(Buffer.from(raw(stack,4096)),upper,'query frame');
    assert(raw(stack+4+args.length*4,4096-4-args.length*4).every(b=>b===0xa5),'upper perimeter');
    assert(raw(stackBase,4096).every(b=>b===0xa5),'lower perimeter');
    calls++;return e.get_eax()>>>0;
  }
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
  for(const name of ['RegisterClassA','CreateWindowExA','ShowWindow','IsWindowVisible',
    'GetWindowLongA','SetWindowLongA','InvalidateRect','GetParent','GetWindow','IsChild','IsWindow','DestroyWindow']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const log=alloc(4);wr(log,0);
  // Count every callback and return TRUE for NCCREATE, zero for others.
  const body=Buffer.from([0xff,0x05,...u32(log),0x33,0xc0,
    0x81,0x7c,0x24,8,0x81,0,0,0,0x75,5,0xb8,1,0,0,0,0xc2,16,0]);
  const proc=input(body);images.push([proc,body]);
  const klass=str('VisibilityPublicGuest'),wc=alloc(40);raw(wc,40).fill(0);
  wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);assert(api('RegisterClassA',wc));
  const title=str('Visibility'),native=str('BUTTON');
  const create=(style=V,parent=0,cls=klass)=>{
    const h=api('CreateWindowExA',0,cls,title,style,0,0,30,20,parent,0,0x400000,0);
    assert(h);assert.equal(e.wnd_lookup_live(h),1);return h;
  };
  const state=()=>({
    regions:Object.fromEntries(['WND_RECORDS','WND_LOOKUP_RETIRED','WND_LOOKUP_GENERATIONS',
      'PAINT_FLAGS','NC_FLAGS','UPDATE_RECT','UPDATE_FLAGS','PAINT_WORK_COUNTS',
      'TIMER_TABLE','THREAD_MSG_QUEUES','LOCAL_POST_QUEUES'].map(n=>
      [n,hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))])),
    callbacks:rd(log),main:e.get_main_hwnd(),quit:e.get_quit_flag(),
    focus:e.get_focus_hwnd(),capture:e.get_capture_hwnd(),lastError:e.test_get_last_error(),
    windows:Object.entries(renderer.windows).map(([h,w])=>
      [h,w.style,w.visible,w.parentHwnd,w.ownerHwnd,w.zOrder,w.enabled])
  });
  function query(h,want,fallback=false) {
    const before=state();trace.length=0;const got=api('IsWindowVisible',h),effects=trace.slice();
    console.log('OBS '+JSON.stringify({h,want,got,effects}));
    assert.deepEqual(state(),before,'query does not mutate registry, lifetime, damage, queues or callbacks');
    // The full host import trace contains no painting/publication/input effects.
    assert.deepEqual(effects,fallback?[['get_window_info',h,1]]:[]);
    assert.equal(got,want,'BOOL');
  }
  const check=(name,fn)=>{try{fn();cases.push({name,pass:true});console.log('PASS '+name);}
    catch(error){cases.push({name,pass:false,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);}};
  check('NULL empty registry',()=>query(0,0));
  const root=create(),parent=create(CHILD|V,root),child=create(CHILD|V,parent);
  check('actual child ancestry',()=>{
    assert.equal(api('GetParent',child),parent);assert.equal(api('GetParent',parent),root);
    assert.equal(api('IsChild',root,child),1);query(child,1);
  });
  // Preserve the legacy closure's eight style-bit oracles using real APIs.
  for(let bits=0;bits<8;bits++){
    for(const [h,bit]of [[root,4],[parent,2],[child,1]])api('ShowWindow',h,bits&bit?5:0);
    check('public three-level visibility bits='+bits,()=>query(child,bits===7?1:0));
  }
  for(const [label,h] of [['parent',parent],['grandparent',root],['target',child]]) {
    api('ShowWindow',h,0);
    check('hidden '+label,()=>query(child,0));
    check('target style while '+label+' hidden',()=>assert.equal(!!(api('GetWindowLongA',child,-16)&V),h!==child));
    api('ShowWindow',h,5);check('restored '+label,()=>query(child,1));
  }
  api('ShowWindow',parent,0);api('ShowWindow',child,0);api('ShowWindow',parent,5);
  check('show ancestor leaves independently hidden target hidden',()=>query(child,0));
  api('ShowWindow',parent,0);api('ShowWindow',child,5);
  check('show target leaves hidden ancestor hidden',()=>query(child,0));
  api('ShowWindow',parent,5);check('both independently restored',()=>query(child,1));
  const hidden=create(0),popup=create(POPUP|V,hidden),overlapped=create(V,hidden),pc=create(CHILD|V,popup);
  check('hidden top-level',()=>query(hidden,0));check('visible top-level',()=>query(root,1));
  check('owned popup is not a child of hidden owner',()=>{
    assert.equal(api('GetWindow',popup,4),hidden);assert.equal(api('GetParent',popup),hidden);
    assert.equal(api('IsChild',hidden,popup),0);query(popup,1);query(pc,1);
  });
  check('owned overlapped is not parented to owner',()=>{
    assert.equal(api('GetWindow',overlapped,4),hidden);assert.equal(api('GetParent',overlapped),0);
    assert.equal(api('IsChild',hidden,overlapped),0);query(overlapped,1);
  });
  api('ShowWindow',popup,0);check('hidden popup suppresses its child',()=>query(pc,0));
  api('ShowWindow',popup,5);check('shown popup child ignores hidden owner',()=>query(pc,1));
  const button=create(CHILD|V,root,native);
  api('ShowWindow',root,0);check('native child beneath hidden parent',()=>query(button,0));
  api('ShowWindow',root,5);check('native child restored',()=>query(button,1));
  check('minimized window remains style-visible',()=>{
    const h=create();api('ShowWindow',h,6);assert(api('GetWindowLongA',h,-16)&V);query(h,1);api('DestroyWindow',h);
  });
  check('real zero-WNDPROC row remains authoritative',()=>{
    const h=create(CHILD|V,root);api('SetWindowLongA',h,-4,0);
    query(h,1);api('ShowWindow',root,0);
    try{query(h,0);}finally{api('ShowWindow',root,5);api('DestroyWindow',h);}
  });
  for(const h of [0,0x7bad1234,-1>>>0])check('NULL/unknown '+h,()=>query(h,0,h!==0));
  const dead=create(),slot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===dead);
  const generation=e.wnd_lookup_generation(dead);api('DestroyWindow',dead);
  check('destroyed cached handle',()=>query(dead,0,true));
  const replacement=create();assert.equal(e.wnd_lookup_slot(slot),replacement);
  check('destroyed handle after slot reuse',()=>query(dead,0,true));
  check('new numeric lifetime replaces stale cache',()=>{
    e.set_hwnd_base(dead);const h=create();e.set_hwnd_base(0x20001);
    assert.equal(h,dead);assert.notEqual(e.wnd_lookup_generation(h),generation);query(h,1);
    api('ShowWindow',h,0);query(h,0);api('DestroyWindow',h);
  });
  check('retired local row cannot report stale WS_VISIBLE',()=>{
    const h=create(),nested=alloc(16384);let seen=0,queryError;
    assert(api('GetWindowLongA',h,-16)&V);
    onDestroy=target=>{
      if(target!==h)return;onDestroy=null;
      assert.equal(e.wnd_lookup_retired(h),1);assert.equal(renderer.windows[h],undefined);
      const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=e['get_'+r]();
      const outer=[stackBase,stack];stackBase=nested;stack=nested+12288;
      try{query(h,0);seen++;}catch(error){queryError=error;}finally{[stackBase,stack]=outer;for(const [r,v]of Object.entries(saved))e['set_'+r](v);}
    };
    try{assert.equal(api('DestroyWindow',h),1);if(queryError)throw queryError;assert.equal(seen,1);}finally{onDestroy=null;}
  });
  check('supported renderer-only visibility mirror',()=>{
    const h=0x6bad1234;renderer.createWindow(h,V,0,0,40,30,'mirror',0);
    assert.equal(e.wnd_lookup_live(h),0);query(h,1,true);
    renderer.windows[h].visible=false;query(h,0,true);
    assert.equal(api('DestroyWindow',h),1);query(h,0,true);
  });
  check('local registry takes precedence over renderer mirror',()=>{
    const w=renderer.windows[root],visible=w.visible;w.visible=false;
    try{query(root,1);}finally{w.visible=visible;}
  });
  const fillers=[];
  for(let i=0;i<256;i++)if(e.wnd_lookup_slot(i)===0)fillers.push(create());
  check('NULL with full registry',()=>query(0,0));
  for(const h of fillers)assert.equal(api('DestroyWindow',h),1);
  // Retain genuine pending paint while querying; visible queries cannot drain it.
  check('pending paint remains pending on repeated query',()=>{
    assert(api('InvalidateRect',root,0,1));
    assert(new Uint8Array(memory.buffer,BASE.PAINT_FLAGS,REGIONS.PAINT_FLAGS.size).some(Boolean));
    query(root,1);query(root,1);
  });
  for(const h of [root,popup,overlapped,hidden,replacement])assert.equal(api('DestroyWindow',h),1);
  check('complete cleanup and guest code preservation',()=>{
    assert.equal(Object.keys(renderer.windows).length,0);assert.equal(e.get_main_hwnd(),0);
    assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).length,0);
    for(const [p,b]of images)assert.deepEqual(Buffer.from(raw(p,b.length)),b);
  });
  for(const p of allocations.reverse())e.guest_free(p);
  const summary={cases,calls,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cleanup:true};
  console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'public IsWindowVisible');
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
