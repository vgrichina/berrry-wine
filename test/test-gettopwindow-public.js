'use strict';

// Whole production module, loaded PE, actual x86 CALLs to public USER thunks
// and registered guest WNDPROC. Two guest memories share either the renderer
// or real ProcessDesktop authority/client workers and socket transport.
// These are two owned guest contexts in one Node process, not OS-process proof
// or a Windows reference run. No rows(), call(), metadata or order mocks.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {ProcessDesktop} = require('../lib/process-desktop');
const u32 = n => [n, n >>> 8, n >>> 16, n >>> 24].map(b => b & 255);

async function guest(module, desktop, sharedRenderer, base) {
  const f = await bootRenderHarness({fonts:'none', prebuiltModule:module,
    beforeInstantiate(ctx, host) {
      if (sharedRenderer) ctx.renderer = sharedRenderer;
      if (desktop) desktop.attach(ctx, host);
    }});
  const {exports:e, memory, hostCtx:ctx} = f;
  // Match real host instance ownership on renderer-created records.
  ctx.instance = f.instance; ctx.wasmMemory = memory;
  const renderer = ctx.renderer;
  e.set_hwnd_base(desktop ? desktop.hwndBase : base);
  if (desktop) e.set_process_id(desktop.processId);
  const pe = makeFixture(); new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
  const allocations = [], wrappers = new Map(), entries = {}, live = new Set();
  const alloc = n => {const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
  const raw = (p,n) => new Uint8Array(memory.buffer,e.guest_to_wasm(p)>>>0,n);
  const wr = (p,v) => e.guest_write32(p,v>>>0), rd = p => e.guest_read32(p)>>>0;
  const input = b => {const p=alloc(b.length);raw(p,b.length).set(b);return p;};
  const str = s => input(Buffer.from(s+'\0'));
  const stackBase=alloc(16384), stack=stackBase+12288;
  let calls=0;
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
    assert.equal(e.get_eip(),0,'finite x86 return');assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp()>>>0,stack+4+args.length*4,'stdcall cleanup');
    for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
    assert.equal(e.get_sync_msg_depth(),0);
    if(entry===entries.GetTopWindow)assert.deepEqual(Buffer.from(raw(stack,4096)),upper,'query caller frame');
    assert(raw(stackBase,4096).every(b=>b===0xa5),'lower stack guard');
    assert(raw(stack+4+args.length*4,4096-4-args.length*4).every(b=>b===0xa5),'upper stack guard');
    calls++;return e.get_eax()>>>0;
  }
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));assert(user);
  for(const name of ['RegisterClassA','CreateWindowExA','GetTopWindow','GetDesktopWindow',
    'GetWindow','GetParent','FindWindowExA','SetWindowPos','ShowWindow','DestroyWindow',
    'IsWindow','GetForegroundWindow','DefWindowProcA']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const procBytes=Buffer.from([0xb8,...u32(entries.DefWindowProcA),0xff,0xe0]);
  const proc=input(procBytes),klass=str('GetTopWindowGuest'),title=str('Z order guest'),wc=alloc(40);
  raw(wc,40).fill(0);wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);
  assert(api('RegisterClassA',wc));
  function create(style=0x90000000,parent=0) {
    const h=api('CreateWindowExA',0,klass,title,style,11,13,137,89,parent,0,0x400000,0);
    assert(h);assert.equal(e.wnd_lookup_live(h),1);live.add(h);return h;
  }
  function destroy(h) {assert.equal(api('DestroyWindow',h),1);live.delete(h);}
  function position(h,after=0,flags=0x13) {assert.equal(api('SetWindowPos',h,after,0,0,0,0,flags),1);}
  function cleanup() {
    for(const h of [...live].reverse())if(e.wnd_lookup_live(h))destroy(h);
    assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).length,0);
    assert.deepEqual(Buffer.from(raw(proc,procBytes.length)),procBytes);
    for(const p of allocations.reverse())e.guest_free(p);
  }
  return {...f,e,renderer,api,create,destroy,position,cleanup,alloc,raw,wr,rd,input,str,entries,live,calls:()=>calls};
}

async function run() {
  const file=process.argv.find(a=>a.endsWith('.wasm')) || process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+crypto.createHash('sha256').update(bytes).digest('hex'));
  const module=new WebAssembly.Module(bytes),cases=[];
  let calls=0;
  const check=(name,fn)=>{try{fn();cases.push({name,pass:true});console.log('PASS '+name);}
    catch(error){cases.push({name,pass:false,error:error.stack});console.error('FAIL '+name+' '+error.stack);}};
  for(const mode of ['renderer','desktop']) {
    let root,peer,a,b;
    try {
      if(mode==='desktop') {
        root=new ProcessDesktop({endpoint:null,observeDirectory:null});
        peer=new ProcessDesktop({endpoint:root.endpoint,observeDirectory:null});
      }
      a=await guest(module,root,null,0x10001);
      b=await guest(module,peer,mode==='renderer'?a.renderer:null,0x20001);
      const test=(label,fn)=>check(mode+': '+label,fn);
      function top(g,expected) {
        const state=()=>JSON.stringify(Object.values(g.renderer.windows).map(w=>
          [w.hwnd,w.zOrder,w.visible,w.enabled,w.parentHwnd,w.ownerHwnd]));
        const before=state(),foreground=g.api('GetForegroundWindow');
        assert.equal(g.api('GetTopWindow',0),expected,'NULL desktop');
        assert.equal(g.api('GetTopWindow',g.api('GetDesktopWindow')),expected,'desktop handle');
        assert.equal(state(),before,'queries preserve order and visibility');
        assert.equal(g.api('GetForegroundWindow'),foreground,'query does not activate');
      }
      const hostTop=g=>g.host.get_window_related(0,5)>>>0;
      const authorityTop=()=>root.snapshot().rows.filter(r=>!r.parent)
        .sort((x,y)=>y.order-x.order||y.z-x.z)[0]?.hwnd||0;
      test('empty desktop',()=>{top(a,0);top(b,0);});
      const ah=a.create();
      test('single local and no-local fallback',()=>{assert.equal(hostTop(b),ah);top(a,ah);top(b,ah);});
      const ah2=a.create();
      test('local creation updates order',()=>{assert.equal(hostTop(a),ah2);top(a,ah2);top(b,ah2);});
      const bh=b.create();
      test('higher other guest beats nonempty local registry',()=>{
        assert.equal(a.e.wnd_lookup_live(bh),0);assert.equal(b.e.wnd_lookup_live(ah),0);
        assert.equal(hostTop(a),bh);top(a,bh);top(b,bh);
        if(root)assert.equal(root.lookup(bh).processId,peer.processId);
      });
      a.position(ah);
      test('local raise publishes updated desktop order',()=>{
        const expected=root?authorityTop():ah;
        console.log('OBS local raise '+JSON.stringify({mode,expected,rank1:a.e.wnd_z_get(ah),rank2:a.e.wnd_z_get(ah2),rows:root?.snapshot().rows}));
        assert.equal(hostTop(b),expected);top(a,expected);top(b,expected);
      });
      b.position(bh);
      test('other guest raise retains authority semantics',()=>{
        const expected=root?authorityTop():bh;
        assert.equal(hostTop(a),expected);top(a,expected);top(b,expected);
      });
      if(root) {
        // Real renderer-only show/raise through the installed production import:
        // it publishes a new authority stamp while WAT local ranks stay fixed.
        a.position(ah,1); // Establish a lower local rank through public SetWindowPos.
        const rank=a.e.wnd_z_get(ah);a.host.show_window(ah,4);
        test('authority reorders local records independently of WAT rank',()=>{
          console.log('OBS authority reorder '+JSON.stringify({rank,rank2:a.e.wnd_z_get(ah2),rows:root.snapshot().rows}));
          assert.equal(a.e.wnd_z_get(ah),rank);assert(a.e.wnd_z_get(ah2)>rank);
          const rows=root.snapshot().rows;
          assert(rows.find(r=>r.hwnd===ah).order>rows.find(r=>r.hwnd===ah2).order);
          assert.equal(a.api('FindWindowExA',0,0,0,0),ah,'independent authority query');
          assert.equal(hostTop(a),ah);top(a,ah);top(b,ah);
        });
      }
      const hidden=b.create(0x80000000);
      test('hidden top-level has no visibility filter',()=>{
        assert.equal(b.renderer.windows[hidden].visible,false);assert.equal(hostTop(a),hidden);top(a,hidden);top(b,hidden);
      });
      const owned=b.create(0x88000000,bh);
      test('hidden disabled owned popup belongs to desktop not owner children',()=>{
        assert.equal(b.e.wnd_get_parent(owned),0);assert.equal(b.e.wnd_get_owner(owned),bh);
        assert.equal(b.api('GetWindow',owned,4),bh);assert.equal(b.api('GetParent',owned),bh);
        assert.equal(hostTop(a),owned);top(a,owned);top(b,owned);
        assert.equal(b.api('GetTopWindow',bh),0);assert.equal(b.api('GetWindow',bh,5),0);
      });
      const c1=a.create(0x50000000,ah),c2=a.create(0x40000000,ah),c3=a.create(0x58000000,ah);
      const grand=a.create(0x50000000,c2);
      function children(expected) {
        assert.equal(a.api('GetTopWindow',ah),expected[0]);
        assert.equal(a.api('GetWindow',ah,5),expected[0]);
        for(let i=0;i<expected.length;i++) {
          assert.equal(a.api('GetWindow',expected[i],2),expected[i+1]||0);
          assert.equal(a.api('GetWindow',expected[i],3),expected[i-1]||0);
          assert.equal(a.api('GetParent',expected[i]),ah);
        }
        assert.equal(a.api('GetTopWindow',c2),grand);
      }
      test('actual child creation bottom insertion',()=>children([c1,c2,c3]));
      a.position(c2);
      test('hidden child TOP and sibling order',()=>children([c2,c1,c3]));
      a.position(c2,1);
      test('child BOTTOM preserves siblings',()=>children([c1,c3,c2]));
      a.position(c2,c1);
      test('child insert after sibling',()=>children([c1,c2,c3]));
      a.position(c3,0,0x17);
      test('NOZORDER leaves actual child order',()=>children([c1,c2,c3]));
      test('child raises do not enter desktop order',()=>{assert.equal(hostTop(a),owned);top(a,owned);});
      const foreground=a.api('GetForegroundWindow');
      a.api('ShowWindow',ah,0);
      test('hide retains desktop membership without activating',()=>{
        assert.equal(a.api('GetForegroundWindow'),foreground);
        assert.equal(hostTop(a),owned);top(a,owned);
      });
      b.destroy(owned);
      test('destroy top removes publication',()=>{
        assert.equal(b.api('IsWindow',owned),0);assert(!b.renderer.windows[owned]);
        if(root)assert(!root.lookup(owned));assert.equal(hostTop(a),hidden);top(a,hidden);top(b,hidden);
      });
      const replacement=b.create(0x80000000);
      test('new lifetime updates top',()=>{assert.notEqual(replacement,owned);assert.equal(hostTop(a),replacement);top(a,replacement);});
      a.destroy(ah);a.destroy(ah2);
      test('no local windows still sees peer',()=>{top(a,replacement);});
      b.cleanup();calls+=b.calls();b=null;
      test('all destroyed desktop empty',()=>{assert.equal(hostTop(a),0);top(a,0);});
      if(!root) {
        // Supported host-only registration through the actual renderer API;
        // creation of these two windows is intentionally outside CreateWindowEx.
        const parent=0x60001,child=0x60002;
        a.renderer.createWindow(parent,0x80000000,0,0,50,40,'host parent',0);
        a.renderer.createWindow(child,0x40000000,0,0,20,10,'host child',0);
        a.host.set_parent(child,parent);
        test('valid host-only child fallback',()=>{
          assert.equal(a.e.wnd_lookup_live(child),0);assert.equal(a.api('GetTopWindow',parent),child);
          assert.equal(a.api('GetWindow',parent,5),child);top(a,parent);
        });
        a.host.destroy_window(child);a.host.destroy_window(parent);
        test('host-only removal',()=>{top(a,0);assert.equal(a.api('GetTopWindow',parent),0);});
      }
    } finally {
      if(b){b.cleanup();calls+=b.calls();}
      if(a){a.cleanup();calls+=a.calls();}
      await peer?.close();await root?.close();
    }
  }
  const summary={cases,calls,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,
    scope:'full public x86 + real renderer + real authority transport; two guest contexts in one OS process; no Windows reference'};
  console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'public GetTopWindow desktop order');
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run,guest};
