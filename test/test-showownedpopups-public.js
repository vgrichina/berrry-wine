'use strict';

// Whole canonical module, generated PE, loader-resolved public x86 thunks.
// Win98 guest owned-popup visibility compatibility only; no registry seams.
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
    'GetWindowLongA','SetWindowLongA','ShowOwnedPopups','PeekMessageA','DispatchMessageA','GetParent','GetWindow','IsChild','IsWindow','DestroyWindow']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const log=alloc(4);wr(log,0);
  // Count every callback and return TRUE for NCCREATE, zero for others.
  const body=Buffer.from([0xff,0x05,...u32(log),0x33,0xc0,
    0x81,0x7c,0x24,8,0x81,0,0,0,0x75,5,0xb8,1,0,0,0,0xc2,16,0]);
  const proc=input(body);images.push([proc,body]);
  const klass=str('OwnedPopupPublicGuest'),wc=alloc(40);raw(wc,40).fill(0);
  wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);assert(api('RegisterClassA',wc));
  const title=str('Visibility'),native=str('BUTTON');
  const create=(style=V,parent=0,cls=klass)=>{
    const h=api('CreateWindowExA',0,cls,title,style,0,0,30,20,parent,0,0x400000,0);
    assert(h);assert.equal(e.wnd_lookup_live(h),1);return h;
  };
  const msg=alloc(28);
  const slot=h=>Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===h);
  function visible(h,want) {
    assert.equal(!!(api('GetWindowLongA',h,-16)&V),want,'guest WS_VISIBLE');
    assert.equal(api('IsWindowVisible',h),want?1:0,'guest IsWindowVisible');
    assert.equal(renderer.windows[h].visible,want,'actual renderer visibility');
  }
  function owned(h,show) {
    trace.length=0;assert.equal(api('ShowOwnedPopups',h,show),1,'success BOOL');
    return trace.filter(t=>t[0]==='show_window').map(t=>t.slice(1));
  }
  function notifications(h) {
    const out=[];
    for(let i=0;i<32&&api('PeekMessageA',msg,h,24,24,1);i++) {
      assert.equal(rd(msg+4),24);out.push([rd(msg),rd(msg+8),rd(msg+12)]);
      const callbacks=rd(log);api('DispatchMessageA',msg);
      assert.equal(rd(log),callbacks+1,'real x86 callback receives queued notification');
    }
    return out;
  }
  function setup() {
    const owner=create(),shown=create(POPUP|V,owner),hidden=create(POPUP|V,owner);
    assert.equal(api('ShowWindow',hidden,0),1,'independent hide prior visibility');
    const neverShown=create(POPUP,owner),other=create(),unrelated=create(POPUP|V,other);
    const child=create(CHILD|V,owner),plain=create(V),nested=create(POPUP|V,shown);
    const overlapped=create(V,owner);
    for(const h of [shown,hidden,neverShown,overlapped])assert.equal(api('GetWindow',h,4),owner);
    assert.equal(api('GetWindow',child,4),0,'public child has parent, no owner');
    assert.equal(api('GetParent',child),owner);assert.equal(api('GetParent',shown),owner);
    // Drop creation/show messages before testing owner-driven notifications.
    for(const h of [shown,hidden,neverShown,overlapped])notifications(h);
    return {owner,shown,hidden,neverShown,other,unrelated,child,plain,nested,overlapped};
  }
  function cleanup() {
    // Destroy every live window through public USER, including child teardown.
    for(const h of Object.keys(renderer.windows).map(Number))
      if(e.wnd_lookup_live(h))assert.equal(api('DestroyWindow',h),1);
    assert.equal(Object.keys(renderer.windows).length,0);
    assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).length,0);
  }
  function check(name,fn) {
    try {const f=setup();fn(f);cases.push({name,pass:true});console.log('PASS '+name);}
    catch(error){cases.push({name,pass:false,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);}
    finally{cleanup();}
  }
  check('FALSE hides visible owned popup and overlapped; excludes independent hides',f=>{
    const effects=owned(f.owner,0);visible(f.shown,false);visible(f.overlapped,false);
    visible(f.hidden,false);visible(f.neverShown,false);
    assert.deepEqual(effects,[[f.shown,0],[f.overlapped,0]]);
    assert.deepEqual(notifications(f.shown),[[f.shown,0,1]]);
    assert.deepEqual(notifications(f.hidden),[]);
  });
  check('FALSE then TRUE restores only previously visible siblings',f=>{
    owned(f.owner,0);const effects=owned(f.owner,1);
    visible(f.shown,true);visible(f.overlapped,true);visible(f.hidden,false);visible(f.neverShown,false);
    assert.deepEqual(effects,[[f.shown,5],[f.overlapped,5]]);
    assert.deepEqual(notifications(f.shown),[[f.shown,0,1],[f.shown,1,3]]);
    assert.deepEqual(notifications(f.hidden),[]);assert.deepEqual(notifications(f.neverShown),[]);
  });
  for(const value of [1,2,-1])check('TRUE without preceding hide, BOOL='+value,f=>{
    assert.deepEqual(owned(f.owner,value),[]);visible(f.shown,true);
    visible(f.hidden,false);visible(f.neverShown,false);
    assert.deepEqual(notifications(f.hidden),[]);
  });
  check('repeated FALSE retains history; repeated TRUE consumes it',f=>{
    owned(f.owner,0);assert.deepEqual(owned(f.owner,0),[]);
    owned(f.owner,-7);visible(f.shown,true);visible(f.hidden,false);
    assert.deepEqual(owned(f.owner,1),[]);
    owned(f.owner,0);owned(f.owner,0);owned(f.owner,2);
    visible(f.shown,true);visible(f.hidden,false);
  });
  check('owners, nonowned top-level, nested owner and child are excluded',f=>{
    owned(f.owner,0);
    for(const h of [f.owner,f.other,f.unrelated,f.child,f.plain,f.nested])visible(h,true);
    assert.deepEqual(owned(f.other,1),[]);visible(f.shown,false);
    owned(f.owner,1);
    for(const h of [f.owner,f.other,f.unrelated,f.child,f.plain,f.nested])visible(h,true);
  });
  check('two owners retain independent hide histories',f=>{
    owned(f.owner,0);owned(f.other,0);owned(f.owner,1);
    visible(f.unrelated,false);owned(f.other,1);visible(f.unrelated,true);visible(f.hidden,false);
  });
  check('consumed history cannot restore later ShowWindow hide',f=>{
    owned(f.owner,0);owned(f.owner,1);assert.equal(api('ShowWindow',f.shown,0),1);
    assert.deepEqual(owned(f.owner,1),[]);visible(f.shown,false);
  });
  check('restoration consumes history when ShowWindow already showed popup',f=>{
    owned(f.owner,0);assert.equal(api('ShowWindow',f.shown,5),0);
    owned(f.owner,1);assert.equal(api('ShowWindow',f.shown,0),1);
    assert.deepEqual(owned(f.owner,1),[]);visible(f.shown,false);
  });
  check('fresh explicit show becomes eligible for next hide/restore',f=>{
    assert.equal(api('ShowWindow',f.hidden,5),0);owned(f.owner,0);owned(f.owner,1);
    visible(f.hidden,true);visible(f.neverShown,false);
  });
  for(const sameHandle of [false,true])check('popup destruction and actual slot reuse same HWND='+sameHandle,f=>{
    const old=f.shown,index=slot(old),generation=e.wnd_lookup_generation(old);
    owned(f.owner,0);assert.equal(api('DestroyWindow',old),1);assert.equal(e.wnd_lookup_slot(index),0);
    if(sameHandle)e.set_hwnd_base(old);
    const h=create(POPUP,f.owner);e.set_hwnd_base(0x20001);
    assert.equal(slot(h),index,'actual registry slot reused');
    assert.notEqual(e.wnd_lookup_generation(h),generation,'new lifetime');
    if(sameHandle)assert.equal(h,old);
    owned(f.owner,1);visible(h,false);visible(f.hidden,false);
    api('ShowWindow',h,5);owned(f.owner,0);owned(f.owner,1);visible(h,true);
  });
  check('destroyed popup cannot produce a renderer show',f=>{
    owned(f.owner,0);api('DestroyWindow',f.shown);api('DestroyWindow',f.overlapped);
    assert.deepEqual(owned(f.owner,1),[]);visible(f.hidden,false);
  });
  check('owner destruction and numeric/actual slot reuse cannot transfer history',f=>{
    const old=f.owner,index=slot(old),generation=e.wnd_lookup_generation(old);
    owned(old,0);assert.equal(api('DestroyWindow',old),1);
    assert.equal(e.wnd_lookup_live(old),0,'owner destroyed');
    assert.equal(e.wnd_lookup_live(f.child),0,'actual child destroyed');
    e.set_hwnd_base(old);const owner=create();e.set_hwnd_base(0x20001);
    assert.equal(owner,old);assert.equal(slot(owner),index);
    assert.notEqual(e.wnd_lookup_generation(owner),generation);
    const popup=create(POPUP,owner);assert.deepEqual(owned(owner,1),[]);visible(popup,false);
    // Current teardown may retain owned top-level records. Do not prescribe
    // that separate destruction policy, but never let their history attach
    // to the replacement owner with the same numeric HWND.
    for(const h of [f.shown,f.hidden,f.neverShown,f.overlapped])
      if(e.wnd_lookup_live(h))visible(h,false);
  });
  check('empty owner success and invalid owner existing failure',f=>{
    assert.deepEqual(owned(f.plain,0),[]);assert.deepEqual(owned(f.plain,1),[]);
    for(const show of [0,1]){
      trace.length=0;assert.equal(api('ShowOwnedPopups',0x7bad1234,show),0);
      assert.deepEqual(trace.filter(t=>t[0]==='show_window'),[]);
    }
  });
  check('min/max show state setters preserve popup restoration history',f=>{
    // Actual public ShowWindow updates existing show-state bits, without
    // assuming renderer minimized visibility is the guest WS_VISIBLE bit.
    api('ShowWindow',f.shown,3);owned(f.owner,0);api('ShowWindow',f.shown,9);
    owned(f.owner,1);visible(f.shown,true);visible(f.hidden,false);
  });
  for(const [p,b]of images)assert.deepEqual(Buffer.from(raw(p,b.length)),b,'guest code preserved');
  assert.equal(e.get_main_hwnd(),0);assert.equal(e.get_sync_msg_depth(),0);
  for(const p of allocations.reverse())e.guest_free(p);
  const summary={cases,calls,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cleanup:true};
  console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'public ShowOwnedPopups');
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
