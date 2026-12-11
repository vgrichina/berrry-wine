'use strict';

// Win98 emulator guest USER compatibility: full production module, generated
// PE, loader-resolved x86 calls and real RET 16 callbacks. No host input capture.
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
  let onDestroy, calls = 0;
  const trace = [], cases = [], allocations = [];
  const {exports:e, memory, renderer} = await bootRenderHarness({fonts:'none',
    prebuiltModule:new WebAssembly.Module(bytes), beforeInstantiate:(_ctx, host) => {
      for (const name of ['destroy_window','set_window_class','set_capture','release_capture',
        'set_focus','activate_window','invalidate_rect','invalidate_frame']) {
        if (!host[name]) continue;
        const original = host[name];
        host[name] = (...args) => {
          trace.push([name,...args]);
          const result = original(...args);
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
  const images = [];
  const input = b => {const p=alloc(b.length);raw(p,b.length).set(b);return p;};
  const code = b => {const p=input(b);images.push([p,Buffer.from(b)]);return p;};
  const str = s => input(Buffer.from(s+'\0'));
  let stackBase=alloc(16384), stack=stackBase+12288;
  function call(entry,...args) {
    raw(stackBase,16384).fill(0xa5);
    wr(stack,0);args.forEach((v,i)=>wr(stack+4+i*4,v));
    const upper=Buffer.from(raw(stack,4096));
    const saved={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
    for (const [r,v] of Object.entries(saved)) e['set_'+r](v);
    e.set_esp(stack);e.set_eip(entry);e.clear_yield();
    for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
    assert.equal(e.get_eip(),0,'finite x86 return');assert.equal(e.get_yield_reason(),0);
    assert.equal(e.get_esp()>>>0,stack+4+args.length*4,'stdcall ESP');
    for(const [r,v] of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
    assert.equal(e.get_sync_msg_depth(),0,'callback depth restored');
    if (entry===entries.EnableWindow || entry===entries.IsWindowEnabled)
      assert.deepEqual(Buffer.from(raw(stack,4096)),upper,'whole caller frame preserved');
    assert(raw(stack+4+args.length*4,4096-4-args.length*4).every(b=>b===0xa5),'upper stack perimeter');
    assert(raw(stackBase,4096).every(b=>b===0xa5),'lower stack perimeter');
    calls++;return e.get_eax()>>>0;
  }
  const entries={};
  const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
  for(const name of ['RegisterClassA','CreateWindowExA','SetWindowLongA','GetWindowLongA',
    'EnableWindow','IsWindowEnabled','IsWindow','DestroyWindow','SetFocus','GetFocus',
    'SetCapture','GetCapture','ReleaseCapture','SendMessageA']) {
    entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
  }
  const api=(name,...args)=>call(entries[name],...args);
  const log=alloc(65536);raw(log,65536).fill(0);
  // Log messages. NCCREATE returns TRUE; other results deliberately
  // carry high bits, so EnableWindow must keep its own prior-state BOOL.
  const proc=code([0x8b,0x0d,...u32(log),0x8b,0x44,0x24,8,
    0x89,0x04,0x8d,...u32(log+4),
    0x8b,0x44,0x24,12,0x89,0x04,0x8d,...u32(log+16384),
    0x8b,0x44,0x24,16,0x89,0x04,0x8d,...u32(log+32768),
    0x41,0x89,0x0d,...u32(log),
    0xb8,...u32(0x76543210),0x81,0x7c,0x24,8,0x81,0,0,0,
    0x75,5,0xb8,1,0,0,0,0xc2,16,0]);
  const klass=str('EnableAdmissionGuest'),wc=alloc(40);raw(wc,40).fill(0);
  wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);assert(api('RegisterClassA',wc));
  const title=str('Enable admission'),native=str('BUTTON');
  const create=(cls=klass)=>{const h=api('CreateWindowExA',0,cls,title,0x90000000,
    0,0,30,20,0,0,0x400000,0);assert(h);assert.equal(e.wnd_lookup_live(h),1);return h;};
  const check=(name,fn)=>{try{fn();cases.push({name,pass:true});console.log('PASS '+name);}
    catch(error){cases.push({name,pass:false,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);}};
  const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
  const state=()=>({
    records:hash(Buffer.from(memory.buffer,BASE.WND_RECORDS,REGIONS.WND_RECORDS.size)),
    paint:hash(Buffer.from(memory.buffer,BASE.PAINT_FLAGS,REGIONS.PAINT_FLAGS.size)),
    nc:hash(Buffer.from(memory.buffer,BASE.NC_FLAGS,REGIONS.NC_FLAGS.size)),
    log:hash(raw(log,65536)),main:e.get_main_hwnd(),quit:e.get_quit_flag(),
    focus:api('GetFocus'),capture:api('GetCapture'),
    windows:Object.entries(renderer.windows).map(([h,w])=>[h,w.style,w.visible])
  });
  function rejects(label,h) {
    for(const [name,args] of [['IsWindowEnabled',[h]],['EnableWindow',[h,1]],['EnableWindow',[h,0]]]) {
      check(label+' '+name+'('+args.join(',')+')',()=>{
        const before=state();trace.length=0;const result=api(name,...args),effects=trace.slice(),after=state();
        console.log('OBS '+JSON.stringify({label,name,args,result,effects,unchanged:JSON.stringify(before)===JSON.stringify(after)}));
        assert.equal(result,0);assert.deepEqual(effects,[]);assert.deepEqual(after,before);
      });
    }
  }
  rejects('NULL empty',0);
  const root=create(),button=create(native);
  api('SetFocus',root);api('SetCapture',root);
  rejects('NULL partial',0);
  for(const h of [0x7bad1234,0x7bad1235,-1])rejects('unknown',h);
  check('custom live prior-state BOOL and synchronous message order',()=>{
    wr(log,0);
    assert.equal(api('IsWindowEnabled',root),1);
    assert.equal(api('EnableWindow',root,0),0);
    assert.equal(api('IsWindowEnabled',root),0);
    assert.equal(api('EnableWindow',root,0),1);
    assert.equal(api('EnableWindow',root,-7),1);
    assert.equal(api('EnableWindow',root,1),0);
    assert.deepEqual(Array.from({length:rd(log)},(_,i)=>rd(log+4+i*4)),[0x1f,10,0x1f,10]);
    assert.deepEqual(Array.from({length:rd(log)},(_,i)=>rd(log+16384+i*4)),[0,0,0,1]);
    assert.deepEqual(Array.from({length:rd(log)},(_,i)=>rd(log+32768+i*4)),[0,0,0,0]);
    assert.equal(api('GetCapture'),root,'custom proc owns cancel handling');
  });
  check('builtin live disable and default cancel capture',()=>{
    api('SetCapture',button);
    assert.equal(api('EnableWindow',button,0),0);assert.equal(api('IsWindowEnabled',button),0);
    assert.equal(api('GetCapture'),0);assert.equal(api('EnableWindow',button,5),1);
    assert.equal(api('IsWindowEnabled',button),1);
  });
  check('real created window with zero proc remains live',()=>{
    const h=create();assert(api('SetWindowLongA',h,-4,0));
    assert.equal(api('GetWindowLongA',h,-4),0);assert.equal(e.wnd_lookup_live(h),1);
    assert.equal(api('IsWindowEnabled',h),1);assert.equal(api('EnableWindow',h,0),0);
    assert.equal(api('IsWindowEnabled',h),0);assert.equal(api('EnableWindow',h,1),1);
    assert.equal(api('DestroyWindow',h),1);
  });
  const dead=create(),slot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===dead);
  const oldGeneration=e.wnd_lookup_generation(dead);
  assert.equal(api('IsWindowEnabled',dead),1);assert.equal(api('DestroyWindow',dead),1);
  rejects('destroyed cached',dead);
  const replacement=create();assert.equal(e.wnd_lookup_slot(slot),replacement);
  rejects('destroyed reused slot',dead);
  check('reused slot and recycled numeric HWND admit new lifetime',()=>{
    assert.equal(api('EnableWindow',replacement,0),0);assert.equal(api('EnableWindow',replacement,1),1);
    e.set_hwnd_base(dead);const h=create();assert.equal(h,dead);e.set_hwnd_base(0x20001);
    assert.notEqual(e.wnd_lookup_generation(h),oldGeneration);
    assert.equal(api('IsWindowEnabled',h),1);assert.equal(api('EnableWindow',h,0),0);
    assert.equal(api('EnableWindow',h,1),1);assert.equal(api('DestroyWindow',h),1);
  });
  check('real DestroyWindow host retirement reentry',()=>{
    const h=create(),nested=alloc(16384);let seen=0;
    onDestroy=target=>{
      if(target!==h)return;onDestroy=null;
      assert.equal(e.wnd_lookup_retired(h),1,'actual host retirement before row removal');
      const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=e['get_'+r]();
      const outer=[stackBase,stack];stackBase=nested;stack=nested+12288;
      try{rejects('retired reentry',h);seen++;}
      finally{[stackBase,stack]=outer;for(const [r,v]of Object.entries(saved))e['set_'+r](v);}
    };
    try{assert.equal(api('DestroyWindow',h),1);assert.equal(seen,1);assert.equal(api('IsWindow',h),0);}
    finally{onDestroy=null;}
  });
  const fillers=[];
  // All occupancy transitions are actual public Create/DestroyWindow calls.
  for(let i=0;i<256;i++)if(e.wnd_lookup_slot(i)===0)fillers.push(create());
  assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(h=>h===0).length,0);
  rejects('NULL full',0);
  for(const h of fillers)assert.equal(api('DestroyWindow',h),1);
  for(const h of [root,button,replacement])assert.equal(api('DestroyWindow',h),1);
  rejects('NULL emptied',0);
  check('complete cleanup and authored code preservation',()=>{
    assert.equal(Object.keys(renderer.windows).length,0);assert.equal(e.get_main_hwnd(),0);
    assert.equal(api('GetFocus'),0);assert.equal(api('GetCapture'),0);
    assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).length,0);
    for(const [p,b]of images)assert.deepEqual(Buffer.from(raw(p,b.length)),b);
  });
  for(const p of allocations.reverse())e.guest_free(p);
  const summary={cases,calls,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cleanup:true};
  console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'public target admission');
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
