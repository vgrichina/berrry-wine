'use strict';

// Guest Win98 USER compatibility only. Whole production module, public x86
// loader thunks, real Create/DestroyWindow and RET 16 procedures. No real input.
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
  const cases = [], trace = [], allocations = [], images = [];
  let calls = 0;
  const {exports:e, memory, renderer, hostCtx, host} = await bootRenderHarness({fonts:'none',
    prebuiltModule:new WebAssembly.Module(bytes), beforeInstantiate:(_ctx, imports) => {
      for (const name of ['sys_command','show_window','destroy_window','activate_window',
        'set_focus','set_capture','release_capture','invalidate_rect','invalidate_frame',
        'set_window_class','set_window_pos','set_window_text','exit']) {
        if (typeof imports[name] !== 'function') continue;
        const original = imports[name];
        imports[name] = (...args) => { trace.push([name,...args]); return original(...args); };
      }
    }});
  try {
    const pe = makeFixture(); new Uint8Array(memory.buffer).set(pe,e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
    const alloc = n => {const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
    const raw = (p,n) => new Uint8Array(memory.buffer,e.guest_to_wasm(p)>>>0,n);
    const wr = (p,v) => e.guest_write32(p,v>>>0), rd = p => e.guest_read32(p)>>>0;
    const input = b => {const p=alloc(b.length);raw(p,b.length).set(b);return p;};
    const code = b => {const p=input(b);images.push([p,Buffer.from(b)]);return p;};
    const str = s => input(Buffer.from(s+'\0'));
    const continued=alloc(4);wr(continued,0);
    // Every public call returns to real guest instructions before returning
    // to EIP=0; a correct EAX with a broken callback continuation cannot pass.
    const continuation=code([0xff,0x05,...u32(continued),0xc3]);
    let stackBase=alloc(16384), stack=stackBase+12288;
    function call(entry,...args) {
      raw(stackBase,16384).fill(0xa5);wr(stack,continuation);
      args.forEach((v,i)=>wr(stack+4+i*4,v));wr(stack+4+args.length*4,0);
      const upper=Buffer.from(raw(stack,4096)), previous=rd(continued);
      const saved={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
      for(const [r,v] of Object.entries(saved))e['set_'+r](v);
      e.set_esp(stack);e.set_eip(entry);e.clear_yield();
      for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
      assert.equal(e.get_eip(),0,'finite x86 return');assert.equal(e.get_yield_reason(),0);
      assert.equal(e.get_esp()>>>0,stack+8+args.length*4,'stdcall ESP + continuation RET');
      assert.equal(rd(continued),previous+1,'guest continuation executed once');
      for(const [r,v] of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
      assert.equal(e.get_sync_msg_depth(),0,'callback depth restored');
      if(entry===entries.CloseWindow)
        assert.deepEqual(Buffer.from(raw(stack,4096)),upper,'complete CloseWindow caller frame preserved');
      assert(raw(stack+8+args.length*4,4096-8-args.length*4).every(b=>b===0xa5),'upper stack perimeter');
      assert(raw(stackBase,4096).every(b=>b===0xa5),'lower stack perimeter');
      calls++;return e.get_eax()>>>0;
    }
    const entries={},user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
    for(const name of ['RegisterClassA','UnregisterClassA','CreateWindowExA','DestroyWindow',
      'CloseWindow','IsWindow','IsIconic','IsZoomed','GetWindowPlacement','ShowWindow',
      'SetWindowLongA','GetWindowLongA','SetFocus','GetFocus','SetActiveWindow','GetActiveWindow',
      'SetCapture','GetCapture','ReleaseCapture','GetWindowThreadProcessId','DefWindowProcA']) {
      entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
    }
    const api=(name,...args)=>call(entries[name],...args);
    const setError=v=>call(rd(iat('SetLastError')),v), error=()=>call(rd(iat('GetLastError')));
    const log=alloc(65536);raw(log,65536).fill(0);
    // Record msg/wParam/lParam. NCCREATE succeeds; no default forwarding:
    // callback existence and admission are independent of procedure behavior.
    const proc=code([0x8b,0x0d,...u32(log),0x8b,0x44,0x24,8,
      0x89,0x04,0x8d,...u32(log+4),
      0x8b,0x44,0x24,12,0x89,0x04,0x8d,...u32(log+16384),
      0x8b,0x44,0x24,16,0x89,0x04,0x8d,...u32(log+32768),
      0x41,0x89,0x0d,...u32(log),0xb8,1,0,0,0,0xc2,16,0]);
    const klass=str('CloseWindowAdmissionGuest'),wc=alloc(40);raw(wc,40).fill(0);
    wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);assert(api('RegisterClassA',wc));
    const title=str('CloseWindow admission'),native=str('STATIC');
    const create=(cls=klass,style=0x90000000)=>{
      const h=api('CreateWindowExA',0x80,cls,title,style,11,17,121,83,0,0,0x400000,0);
      assert(h);assert.equal(e.wnd_lookup_live(h),1);assert(renderer.windows[h]);return h;
    };
    const check=(name,fn)=>{try {fn();cases.push({name,pass:true});console.log('PASS '+name);}
      catch(error){cases.push({name,pass:false,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);}};
    const placementBuffer=alloc(76);
    function placement(h) {
      raw(placementBuffer,76).fill(0xa5);wr(placementBuffer+16,44);
      assert.equal(api('GetWindowPlacement',h,placementBuffer+16),1);
      assert(raw(placementBuffer,16).every(b=>b===0xa5));
      assert(raw(placementBuffer+60,16).every(b=>b===0xa5));
      return Buffer.from(raw(placementBuffer+16,44));
    }
    const regionNames=['WND_RECORDS','SHOW_STATE_TABLE','WND_LOOKUP_RETIRED',
      'WND_LOOKUP_GENERATIONS','PAINT_FLAGS','NC_FLAGS'];
    const state=()=>({
      regions:regionNames.map(n=>[n,hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))]),
      callbacks:hash(raw(log,65536)),main:e.get_main_hwnd(),quit:e.get_quit_flag(),
      focus:api('GetFocus'),active:api('GetActiveWindow'),capture:api('GetCapture'),
      tid:e.get_current_thread_id(),
      windows:Object.entries(renderer.windows).map(([h,w])=>[h,w.style,w.visible,
        w._minimized,w._maximized,w.x,w.y,w.w,w.h,w.clientRect&&{...w.clientRect}]),
      input:JSON.stringify(renderer.inputQueue),foreground:renderer._foregroundWindow?.hwnd || 0
    });
    function rejects(label,h) {
      check(label,()=>{
        const before=state();trace.length=0;setError(0x12345678);
        const result=api('CloseWindow',h),effects=trace.slice(),lastError=error(),after=state();
        console.log('OBS '+JSON.stringify({label,target:h>>>0,result,lastError,effects,
          unchanged:JSON.stringify(before)===JSON.stringify(after)}));
        assert.equal(result,0);assert.equal(lastError,1400,'existing numeric error policy');
        assert.deepEqual(effects,[],'no host effects');assert.deepEqual(after,before,'no state/callback effects');
      });
    }
    rejects('NULL empty registry',0);
    const root=create(),sibling=create(),builtin=create(native),hidden=create(klass,0x80000000);
    api('SetActiveWindow',root);api('SetFocus',root);api('SetCapture',root);
    renderer.inputQueue.push({hwnd:root,type:'closewindow-invalid-sentinel'});
    rejects('NULL partial registry',0);
    for(const h of [0x7bad1234,0x7bad1235,-1])rejects('unknown '+(h>>>0),h);
    function minimizes(label,h,active=false) {
      check(label,()=>{
        const before=placement(h),owner=api('GetWindowThreadProcessId',h,0),generation=e.wnd_lookup_generation(h);
        const siblingBefore=placement(sibling),focus=api('GetFocus'),activeBefore=api('GetActiveWindow');
        const publication=renderer.windows[h];wr(log,0);trace.length=0;setError(0x12345678);
        assert.equal(api('CloseWindow',h),1);assert.equal(error(),0x12345678,'success preserves LastError');
        const effects=trace.slice(),after=placement(h);
        assert.equal(api('IsWindow',h),1,'minimize does not destroy');assert.equal(api('IsIconic',h),1);
        assert.equal(after.readUInt32LE(8),2,'SW_SHOWMINIMIZED');
        assert.deepEqual(after.subarray(12),before.subarray(12),'placement positions retained');
        assert.equal(api('GetWindowThreadProcessId',h,0),owner);assert.equal(e.wnd_lookup_generation(h),generation);
        assert.equal(renderer.windows[h],publication);assert.equal(!!publication._minimized,true);
        assert.deepEqual(effects.filter(x=>x[0]==='sys_command'),[['sys_command',h,0xf020]]);
        assert(!effects.some(x=>x[0]==='destroy_window'));
        if(h!==sibling)assert.deepEqual(placement(sibling),siblingBefore,'sibling placement retained');
        if(active) {
          assert.equal(api('GetActiveWindow'),0);assert.equal(api('GetFocus'),0);
          assert.deepEqual(Array.from({length:rd(log)},(_,i)=>rd(log+4+i*4)),[6,8]);
          assert.equal(rd(log+16384),0x10000,'WA_INACTIVE + minimized');
        } else {
          assert.equal(api('GetActiveWindow'),activeBefore);assert.equal(api('GetFocus'),focus);
          assert.equal(rd(log),0,'inactive minimize has no guest callback');
        }
      });
    }
    minimizes('valid custom inactive sibling',sibling);
    minimizes('valid builtin procedure',builtin);
    minimizes('valid hidden window',hidden);
    minimizes('valid already minimized window',sibling);
    const zero=create();assert(api('SetWindowLongA',zero,-4,0));
    assert.equal(api('GetWindowLongA',zero,-4),0);
    minimizes('valid public-created zero procedure',zero);
    minimizes('currently active target deactivates with real callbacks',root,true);
    // Exercise the real supported deactivation callback, not a sys_command
    // host hook. Minimize has already committed before WM_ACTIVATE; destruction
    // or a new window created by that callback must keep its own lifetime.
    for(const replace of [false,true])check('real deactivation callback '+(replace?'replaces and activates':'destroys')+' target',()=>{
      const observed=alloc(16);raw(observed,16).fill(0);
      const c=[],emit=(...b)=>c.push(...b),invoke=p=>emit(0xb8,...u32(p),0xff,0xd0);
      // msg==WM_ACTIVATE && armed: clear armed before any nested API call.
      emit(0x81,0x7c,0x24,8,...u32(6),0x0f,0x85);const notActivate=c.length;emit(0,0,0,0);
      emit(0x83,0x3d,...u32(observed),1,0x0f,0x85);const notArmed=c.length;emit(0,0,0,0);
      emit(0xc7,0x05,...u32(observed),0,0,0,0);
      emit(0xff,0x74,0x24,4);invoke(entries.IsIconic);emit(0xa3,...u32(observed+4));
      emit(0xff,0x74,0x24,4);invoke(entries.DestroyWindow);emit(0xa3,...u32(observed+8));
      if(replace) {
        for(const v of [0,0x400000,0,0,83,121,17,11,0x90000000,title,klass,0x80])emit(0x68,...u32(v));
        invoke(entries.CreateWindowExA);emit(0xa3,...u32(observed+12));
        emit(0x50);invoke(entries.SetActiveWindow);
      } else {emit(0x6a,0);invoke(entries.SetFocus);}
      emit(0xb8,...u32(0x76543210),0xc2,16,0);
      const fallback=c.length;emit(0xb8,...u32(proc),0xff,0xe0);
      for(const at of [notActivate,notArmed])u32(fallback-at-4).forEach((v,i)=>c[at+i]=v);
      const callback=code(c),h=create(),slot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===h);
      assert(api('SetWindowLongA',h,-4,callback));api('SetActiveWindow',h);api('SetFocus',h);wr(observed,1);
      assert.equal(api('CloseWindow',h),1,'admitted invocation completes after callback');
      assert.equal(rd(observed),0);assert.equal(rd(observed+4),1,'callback observed committed iconic state');
      assert.equal(rd(observed+8),1,'real public DestroyWindow succeeded');assert.equal(api('IsWindow',h),0);
      if(replace) {
        const next=rd(observed+12);assert(next&&next!==h);assert.equal(e.wnd_lookup_slot(slot),next);
        assert.equal(api('IsIconic',next),0,'fresh slot does not inherit minimize bit');
        assert.equal(api('GetActiveWindow'),next,'nested activation survives');assert.equal(api('GetFocus'),next);
        assert.equal(!!renderer.windows[next]._minimized,false);assert.equal(api('DestroyWindow',next),1);
      } else {assert.equal(api('GetActiveWindow'),0);assert.equal(api('GetFocus'),0);}
    });
    const dead=create(),slot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===dead);
    const oldGeneration=e.wnd_lookup_generation(dead);assert.equal(api('DestroyWindow',dead),1);
    rejects('actual destroyed target',dead);
    const replacement=create();assert.equal(e.wnd_lookup_slot(slot),replacement);
    rejects('destroyed target after actual slot reuse',dead);
    minimizes('actual reused slot is a valid new lifetime',replacement);
    check('real DestroyWindow retirement rejects before lingering publication disappears',()=>{
      const h=create(),nested=alloc(16384),original=renderer.windows;let seen=0;
      renderer.windows=new Proxy(original,{deleteProperty(object,key) {
        if(Number(key)===h&&!seen) {
          seen++;assert.equal(e.wnd_lookup_retired(h),1,'production host retirement');
          assert.equal(host.get_window_info(h,4),1,'actual lingering host mirror');
          const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=e['get_'+r]();
          const outer=[stackBase,stack],oldContinued=rd(continued);stackBase=nested;stack=nested+12288;
          try {rejects('real retired target with host publication',h);}
          finally {wr(continued,oldContinued);[stackBase,stack]=outer;for(const [r,v]of Object.entries(saved))e['set_'+r](v);}
        }
        return Reflect.deleteProperty(object,key);
      }});
      try {assert.equal(api('DestroyWindow',h),1);assert.equal(seen,1);}
      finally {renderer.windows=original;}
    });
    check('new numeric lifetime remains admissible',()=>{
      e.set_hwnd_base(dead);const h=create();e.set_hwnd_base(0x20001);assert.equal(h,dead);
      assert.notEqual(e.wnd_lookup_generation(h),oldGeneration);assert.equal(api('IsIconic',h),0);
      assert.equal(api('CloseWindow',h),1);assert.equal(api('IsIconic',h),1);
      assert.equal(api('DestroyWindow',h),1);
    });
    check('supported host-only mirror fallback',()=>{
      const h=0x6bad1234;renderer.createWindow(h,0x90000000,11,17,121,83,'host-only',0);
      assert.equal(e.wnd_lookup_live(h),0);assert.equal(e.wnd_lookup_generation(h),0n);
      trace.length=0;assert.equal(api('CloseWindow',h),1);
      assert.equal(!!renderer.windows[h]._minimized,true);
      assert.deepEqual(trace.filter(x=>x[0]==='sys_command'),[['sys_command',h,0xf020]]);
      assert.equal(api('DestroyWindow',h),1);assert(!renderer.windows[h]);
    });
    const fillers=[];
    for(let i=0;i<256;i++)if(e.wnd_lookup_slot(i)===0)fillers.push(create(klass,0x80000000));
    assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(h=>h===0).length,0);
    rejects('NULL full registry',0);
    for(const h of [...fillers,root,sibling,builtin,hidden,zero,replacement])assert.equal(api('DestroyWindow',h),1);
    rejects('NULL emptied registry',0);
    check('complete cleanup and guest code preservation',()=>{
      assert.equal(Object.keys(renderer.windows).length,0);assert.equal(e.get_main_hwnd(),0);
      assert.equal(api('GetFocus'),0);assert.equal(api('GetActiveWindow'),0);
      api('ReleaseCapture');assert.equal(api('GetCapture'),0);
      assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).length,0);
      for(const [p,b]of images)assert.deepEqual(Buffer.from(raw(p,b.length)),b);
      assert.equal(api('UnregisterClassA',klass,0x400000),1);
    });
    for(const p of allocations.reverse())e.guest_free(p);
    const summary={cases,calls,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cleanup:true};
    console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'CloseWindow admission');
  } finally {if(hostCtx.stopAudio)hostCtx.stopAudio();}
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
