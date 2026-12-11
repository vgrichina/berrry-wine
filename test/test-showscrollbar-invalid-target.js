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
        'set_window_class','set_window_pos','set_window_text','sync_window_client',
        'get_window_rect','draw_rect','paint_begin','paint_end','ctrl_paint_trace','exit']) {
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
      if(entry===entries.ShowScrollBar)
        assert.deepEqual(Buffer.from(raw(stack,4096)),upper,'complete ShowScrollBar caller frame preserved');
      assert(raw(stack+8+args.length*4,4096-8-args.length*4).every(b=>b===0xa5),'upper stack perimeter');
      assert(raw(stackBase,4096).every(b=>b===0xa5),'lower stack perimeter');
      calls++;return e.get_eax()>>>0;
    }
    const entries={},user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
    for(const name of ['RegisterClassA','UnregisterClassA','CreateWindowExA','DestroyWindow',
      'ShowScrollBar','GetClientRect','InvalidateRect','GetWindowLongA']) {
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
    const klass=str('ShowScrollBarAdmissionGuest'),wc=alloc(40);raw(wc,40).fill(0);
    wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);assert(api('RegisterClassA',wc));
    const title=str('ShowScrollBar admission'),native=str('STATIC');
    const create=(cls=klass,style=0x90000000,parent=0,w=121,hgt=83)=>{
      const h=api('CreateWindowExA',0x80,cls,title,style,11,17,w,hgt,parent,0,0x400000,0);
      assert(h);assert.equal(e.wnd_lookup_live(h),1);assert(renderer.windows[h]);return h;
    };
    const check=(name,fn)=>{try {fn();cases.push({name,pass:true});console.log('PASS '+name);}
      catch(error){cases.push({name,pass:false,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);}};
    const regionNames=['WND_RECORDS','WND_LOOKUP_RETIRED','WND_LOOKUP_GENERATIONS',
      'SCROLL_TABLE','SCROLL_AUX_TABLE','SCROLL_ARROW_TABLE','CLIENT_RECT','PAINT_FLAGS','NC_FLAGS','PAINT_WORK_COUNTS'];
    const state=()=>({
      regions:regionNames.map(n=>[n,hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))]),
      callbacks:hash(raw(log,65536)),main:e.get_main_hwnd(),quit:e.get_quit_flag(),
      windows:Object.entries(renderer.windows).map(([h,w])=>[h,w.style,w.visible,
        w.x,w.y,w.w,w.h,w.clientRect&&{...w.clientRect},
        w._backCanvas?hash(w._backCanvas.toBuffer('raw')):null]),
      input:JSON.stringify(renderer.inputQueue),foreground:renderer._foregroundWindow?.hwnd || 0
    });
    function rejects(label,h,bar,show) {
      check(label,()=>{
        const before=state();trace.length=0;setError(0x12345678);
        const result=api('ShowScrollBar',h,bar,show),effects=trace.slice(),lastError=error(),after=state();
        const observations={result,lastError,effects,unchanged:JSON.stringify(before)===JSON.stringify(after)};
        console.log('OBS '+JSON.stringify({label,target:h>>>0,bar,show,...observations}));
        assert.deepEqual(observations,{result:0,lastError:0x12345678,effects:[],unchanged:true},
          'reject before style/visibility/layout/host/paint/callback effects; existing LastError policy');
      });
    }
    const invalidSet=(label,h)=>{
      for(const b of [0,1,3,2])for(const show of [0,1])rejects(label+' bar='+b+' show='+show,h,b,show);
      rejects(label+' invalid selector',h,99,1);
    };
    invalidSet('NULL empty registry',0);
    const root=create(),sibling=create(native),hidden=create(klass,0x80000000);
    renderer.inputQueue.push({hwnd:root,type:'showscrollbar-invalid-sentinel'});
    invalidSet('NULL partial registry',0);
    invalidSet('unknown handle',0x7bad1234);
    invalidSet('minus one',-1);
    const rectBuffer=alloc(16);
    const rect=h=>{assert.equal(api('GetClientRect',h,rectBuffer),1);
      return Array.from({length:4},(_,i)=>rd(rectBuffer+i*4));};
    function changes(label,h,bar,show) {
      check(label,()=>{
        const beforeStyle=api('GetWindowLongA',h,-16),beforeRect=rect(h),beforeNC=e.nc_flags_test(h);
        const bit=bar===2?0x10000000:bar===0?0x100000:bar===1?0x200000:0x300000;
        const want=(show?beforeStyle|bit:beforeStyle&~bit)>>>0;
        const others=Object.keys(renderer.windows).map(Number).filter(x=>x!==h)
          .map(x=>[x,api('GetWindowLongA',x,-16),rect(x)]);
        trace.length=0;setError(0x12345678);
        assert.equal(api('ShowScrollBar',h,bar,show),1);assert.equal(error(),0x12345678);
        assert.equal(api('GetWindowLongA',h,-16),want,'only requested style bits');
        const effects=trace.slice(),afterRect=rect(h);
        if(want!==beforeStyle) {
          if(bar===2) {
            assert.deepEqual(effects.filter(x=>x[0]==='show_window'),[['show_window',h,show?5:0]]);
            assert.equal(!!renderer.windows[h].visible,!!show);
            assert.deepEqual(afterRect,beforeRect,'control visibility retains its client size');
          } else {
            // STATIC keeps its existing builtin client-layout policy.
            const dx=h!==sibling&&(bar===1||bar===3)?(show?-16:16):0;
            const dy=h!==sibling&&(bar===0||bar===3)?(show?-16:16):0;
            assert.deepEqual(afterRect,[0,0,beforeRect[2]+dx,beforeRect[3]+dy],
              'standard bar changes resize client by existing scrollbar metric');
            assert.equal(effects.filter(x=>x[0]==='sync_window_client').length,1);
            assert.equal(renderer.windows[h].clientRect.w,afterRect[2]);
            assert.equal(renderer.windows[h].clientRect.h,afterRect[3]);
            if(beforeStyle&0x10000000)assert(e.nc_flags_test(h)&1,'visible standard bars schedule NC work');
            if(!(beforeStyle&0x10000000)) {
              assert.equal(e.nc_flags_test(h),beforeNC,'hidden target does not schedule NC work');
              assert(!effects.some(x=>['draw_rect','paint_begin','paint_end','ctrl_paint_trace'].includes(x[0])),
                'hidden target has no host paint');
            }
          }
        }
        const settled=state();trace.length=0;
        assert.equal(api('ShowScrollBar',h,bar,show),1,'same state retains success');
        assert.equal(error(),0x12345678);assert.deepEqual(trace,[],'same state has no host paint');
        assert.deepEqual(state(),settled,'same state has no damage/style/callback effects');
        for(const [x,s,r]of others){assert.equal(api('GetWindowLongA',x,-16),s);assert.deepEqual(rect(x),r);}
      });
    }
    for(const [label,h]of [['visible guest',root],['builtin',sibling],['hidden live',hidden]]) {
      for(const b of [0,1,3]) {changes(label+' show bar='+b,h,b,1);changes(label+' hide bar='+b,h,b,0);}
    }
    rejects('live invalid selector',root,99,1);
    const controls=[];
    for(const vert of [0,1]) {
      const h=create(str('SCROLLBAR'),0x50000000|vert,root,vert?16:100,vert?100:16);controls.push(h);
      changes('real scrollbar control hide axis='+vert,h,2,0);
      changes('real scrollbar control show noncanonical TRUE axis='+vert,h,2,-1);
    }
    // Hide/show a real child with pending work: the existing subtree clear and
    // parent exposure behavior must survive admission changes.
    check('control hide clears pending paint and show schedules nonclient work',()=>{
      const h=controls[0];assert(api('InvalidateRect',h,0,1));assert(e.paint_flag_test(h));
      assert.equal(api('ShowScrollBar',h,2,0),1);assert.equal(e.paint_flag_test(h),0);
      assert.equal(api('ShowScrollBar',h,2,1),1);assert(e.nc_flags_test(h)&2);
    });
    const dead=create(),slot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===dead);
    const generation=e.wnd_lookup_generation(dead);assert.equal(api('DestroyWindow',dead),1);
    invalidSet('actually destroyed target',dead);
    const replacement=create();assert.equal(e.wnd_lookup_slot(slot),replacement);
    invalidSet('dead target after actual slot reuse',dead);
    changes('actual reused slot is live',replacement,3,1);
    check('real destruction retirement before lingering host publication disappears',()=>{
      const h=create(),nested=alloc(16384),original=renderer.windows;let seen=0;
      renderer.windows=new Proxy(original,{deleteProperty(object,key) {
        if(Number(key)===h&&!seen) {
          seen++;assert.equal(e.wnd_lookup_retired(h),1,'actual production retirement');
          assert.equal(host.get_window_info(h,4),1,'host mirror still exists');
          const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=e['get_'+r]();
          const outer=[stackBase,stack],oldContinued=rd(continued);stackBase=nested;stack=nested+12288;
          try {invalidSet('retired row with lingering host',h);}
          finally {wr(continued,oldContinued);[stackBase,stack]=outer;for(const [r,v]of Object.entries(saved))e['set_'+r](v);}
        }
        return Reflect.deleteProperty(object,key);
      }});
      try {assert.equal(api('DestroyWindow',h),1);assert.equal(seen,1);}
      finally {renderer.windows=original;}
    });
    check('actual numeric HWND reuse establishes a fresh admitted lifetime',()=>{
      e.set_hwnd_base(dead);const h=create();e.set_hwnd_base(0x20001);assert.equal(h,dead);
      assert.notEqual(e.wnd_lookup_generation(h),generation);changes('numeric reuse positive',h,3,1);
      assert.equal(api('DestroyWindow',h),1);
    });
    check('host-only publication retains existing unsupported policy',()=>{
      const h=0x6bad1234;renderer.createWindow(h,0x90000000,11,17,121,83,'host-only',0);
      invalidSet('host-only has no guest row',h);assert.equal(api('DestroyWindow',h),1);
    });
    const fillers=[];
    for(let i=0;i<256;i++)if(e.wnd_lookup_slot(i)===0)fillers.push(create(klass,0x80000000));
    assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(h=>h===0).length,0);
    invalidSet('NULL full registry',0);
    for(const h of [...fillers,root,sibling,hidden,replacement])assert.equal(api('DestroyWindow',h),1);
    invalidSet('NULL emptied registry',0);
    check('cleanup and guest instructions preserved',()=>{
      assert.equal(Object.keys(renderer.windows).length,0);assert.equal(e.get_main_hwnd(),0);
      assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).length,0);
      for(const [p,b]of images)assert.deepEqual(Buffer.from(raw(p,b.length)),b);
      assert.equal(api('UnregisterClassA',klass,0x400000),1);
    });
    for(const p of allocations.reverse())e.guest_free(p);
    const summary={cases,calls,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cleanup:true};
    console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'ShowScrollBar admission');
  } finally {if(hostCtx.stopAudio)hostCtx.stopAudio();}
}
// Real USER.267 far Pascal calls. Gates are ordinary guest loops; the host
// releases each after taking a before/after observation, without editing code,
// HWND records, handle maps, registers or the production adapter.
async function runWin16() {
  const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  const bytes=file?fs.readFileSync(file):require('./compile-src').compileSrcWasm();
  console.log('Win16 module SHA256='+crypto.createHash('sha256').update(bytes).digest('hex'));
  const trace=[],{exports:e,memory,renderer,hostCtx}=await bootRenderHarness({fonts:'none',
    prebuiltModule:new WebAssembly.Module(bytes),beforeInstantiate:(_ctx,imports)=>{
      for(const [name,fn]of Object.entries(imports))if(typeof fn==='function')
        imports[name]=(...args)=>{trace.push(name);return fn(...args);};
    }});
  try {
    const {b}=require('./helpers/ne-modal-destroy-image').modalImage();b.fill(0,0x200,0x1800);
    const c=[],relocs=[],steps=[];
    const emit=(...v)=>c.push(...v),word=v=>emit(v&255,v>>>8&255),push=v=>{emit(0x68);word(v);};
    const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);},save=o=>{emit(0xa3);word(o);};
    const mempush=o=>{emit(0xff,0x36);word(o);};
    const api=ordinal=>{emit(0x9a);relocs.push({at:c.length,ordinal});word(0xffff);word(0);};
    function gate(){const phase=steps.length+1;store(0x70,phase);
      emit(0x81,0x3e,0x72,0);word(phase);emit(0x75,0xf8);}
    function step(name,fn,expected){gate();steps.push({name,expected});
      emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0x8b,0xc4);save(0x20);
      fn();emit(0x8b,0xc4);save(0x22);
      emit(0x89,0x1e,0x24,0,0x89,0x36,0x26,0,0x89,0x3e,0x28,0);
    }
    const show=(target,bar,value)=>{if(target)mempush(target);else push(0);push(bar);push(value);api(267);};
    const invalid=label=>{for(const bar of [0,1,3,2])for(const value of [0,1])
      step(label+' bar='+bar+' show='+value,()=>show(0,bar,value),{invalid:true});};
    // Instance is saved before test register sentinels overwrite entry DI.
    emit(0x89,0x3e,0,0);invalid('NULL empty');
    function create(cls,style,parent,out) {
      emit(0x1e);push(cls);push(0);push(0);push(style>>>16);push(style&65535);
      push(0);push(0);push(100);push(80);if(parent)mempush(parent);else push(0);
      push(0);mempush(0);push(0);push(0);api(41);save(out);
    }
    step('create actual Win16 parent',()=>create(0xc0,0x90000000,0,4),{created:4});
    step('create actual Win16 scrollbar',()=>create(0xd0,0x50000000,4,6),{created:6});
    invalid('NULL partial');
    for(const bar of [0,1,3])for(const value of [1,0])
      step('live standard bar='+bar+' show='+value,()=>show(4,bar,value),{target:4,bar,value});
    for(const value of [0,1])step('live scrollbar show='+value,()=>show(6,2,value),{target:6,bar:2,value});
    step('actual Win16 DestroyWindow',()=>{mempush(4);api(53);},{destroyed:true});
    invalid('NULL emptied');gate();emit(0xeb,0xfe);
    assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
    relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);
      b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
    b.write('STATIC\0',0x1800+0xc0,'ascii');b.write('SCROLLBAR\0',0x1800+0xd0,'ascii');
    new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));e.set_api_log(0);
    const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
    const advance=phase=>{for(let i=0;i<200&&get(0x70)!==phase;i++){e.clear_yield();e.run(50);}
      assert.equal(get(0x70),phase,'bounded gate');};
    const snapshot=()=>['WND_RECORDS','CLIENT_RECT','SCROLL_TABLE','SCROLL_AUX_TABLE',
      'SCROLL_ARROW_TABLE','PAINT_FLAGS','NC_FLAGS','PAINT_WORK_COUNTS','WND_LOOKUP_RETIRED','WND_LOOKUP_GENERATIONS']
      .map(n=>crypto.createHash('sha256').update(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size)).digest('hex'));
    let failed=0;const handles={};
    advance(1);
    for(const [i,t]of steps.entries()) {
      const before=snapshot(),oldHandles=Object.keys(renderer.windows);
      trace.length=0;e.guest_write16(data+0x72,i+1);advance(i+2);
      try {
        assert.equal(get(0x20),get(0x22),'far Pascal SP restored');
        assert.deepEqual([get(0x24),get(0x26),get(0x28)],[0x5a5a,0x6b6b,0x7c7c]);
        if(t.expected.invalid) {
          assert.deepEqual(snapshot(),before,'NULL has no row/style/layout/paint effects');
          assert.deepEqual(trace,[],'NULL has no host reads or effects');
        }
        if(t.expected.created) {
          assert(get(t.expected.created),'real USER.41 returns mapped HWND16');
          const added=Object.keys(renderer.windows).filter(h=>!oldHandles.includes(h));
          assert.equal(added.length,1);handles[t.expected.created]=Number(added[0]);
        }
        if(t.expected.target) {
          const h=handles[t.expected.target];
          assert(h);const bit=t.expected.bar===2?0x10000000:t.expected.bar===0?0x100000:
            t.expected.bar===1?0x200000:0x300000;
          assert.equal((e.wnd_get_style_export(h)&bit)>>>0,t.expected.value?bit:0);
          if(t.expected.bar===2)assert.equal(!!renderer.windows[h].visible,!!t.expected.value);
        }
        if(t.expected.destroyed)assert.equal(Object.keys(renderer.windows).length,0);
        console.log('PASS Win16 '+t.name);
      } catch(error){failed++;console.error('FAIL Win16 '+t.name+'\n'+error.stack);}
    }
    assert.equal(Object.keys(renderer.windows).length,0);
    console.log(JSON.stringify({win16:true,passed:steps.length-failed,failed,cleanup:true}));
    assert.equal(failed,0);
  } finally {if(hostCtx.stopAudio)hostCtx.stopAudio();}
}
if(require.main===module)(process.argv.includes('--win16')?runWin16():run())
  .catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run,runWin16};
