'use strict';

// Guest Win98 USER compatibility only. Whole production module, public x86
// loader thunks, real Create/DestroyWindow and RET 16 procedures. No real input.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getscrollrange
// Optional pointers, alias ordering and LastError preservation are retained
// emulator behavior, not additional Windows contract claims.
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
      if(entry===entries.GetScrollRange)
        assert.deepEqual(Buffer.from(raw(stack,4096)),upper,'complete GetScrollRange caller frame preserved');
      assert(raw(stack+8+args.length*4,4096-8-args.length*4).every(b=>b===0xa5),'upper stack perimeter');
      assert(raw(stackBase,4096).every(b=>b===0xa5),'lower stack perimeter');
      calls++;return e.get_eax()>>>0;
    }
    const entries={},user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
    for(const name of ['RegisterClassA','UnregisterClassA','CreateWindowExA','DestroyWindow',
      'GetScrollRange','GetClientRect','InvalidateRect','GetWindowLongA','SetWindowLongA','SetScrollRange','VirtualAlloc','VirtualFree','HeapCreate','HeapAlloc','HeapFree','HeapDestroy']) {
      entries[name]=call(rd(iat('GetProcAddress')),/^(Heap|Virtual)/.test(name)?call(rd(iat('GetModuleHandleA')),str('kernel32.dll')):user,str(name));assert(entries[name],name);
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
    const klass=str('GetScrollRangeAdmissionGuest'),wc=alloc(40);raw(wc,40).fill(0);
    wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);assert(api('RegisterClassA',wc));
    const title=str('GetScrollRange admission'),native=str('STATIC');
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

    const buffer=alloc(80),sharedHeap=api('HeapCreate',0x04000000,4096,0);
    assert(sharedHeap);const shared=api('HeapAlloc',sharedHeap,8,80);assert(shared>=0x80000000);
    const virtual=[];
    for(const p of [0x30000000,0x28000000,0x30010000]){
      assert.equal(api('VirtualAlloc',p,65536,0x3000,4),p);virtual.push(p);
    }
    const phys=p=>e.guest_to_wasm(p)>>>0;
    assert.equal(phys(virtual[1]),phys(virtual[0])+65536);
    assert.notEqual(phys(virtual[2]),phys(virtual[0])+65536);
    const backing=virtual.map(p=>Buffer.from(memory.buffer,phys(p),65536));
    const read=(p,n)=>Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
    const write=(p,b)=>b.forEach((v,i)=>e.guest_write8(p+i,v));
    let queries=0;
    const patterns=[[16,32],[0,32],[16,0],[0,0],[16,16],[17,19]];
    function query(label,h,bar,min,max,valid) {
      for(const location of [buffer,shared,...[1,2,3,4,5,6,7].map(n=>virtual[2]-16-n)])
        for(const [lo,hi] of patterns)check(label+' bar='+bar+' destination='+location+' offsets='+lo+','+hi,()=>{
          backing.forEach((b,i)=>b.fill(0xc5+i));
          const seed=Buffer.from(Array.from({length:80},(_,i)=>(i*19+0x53)&255));write(location,seed);
          const expected=Buffer.from(seed);
          if(valid){if(lo)expected.writeInt32LE(min,lo);if(hi)expected.writeInt32LE(max,hi);}
          const expectedBacking=backing.map(b=>Buffer.from(b));
          if(location!==buffer&&location!==shared)for(let i=0;i<80;i++){
            const at=phys(location+i);
            backing.forEach((b,j)=>{if(at>=phys(virtual[j])&&at<phys(virtual[j])+65536)
              expectedBacking[j][at-phys(virtual[j])]=expected[i];});
          }
          const before=state();trace.length=0;setError(0x12345678);
          const result=api('GetScrollRange',h,bar,lo?location+lo:0,hi?location+hi:0);
          const effects=trace.slice(),last=error();queries++;
          assert.equal(result,valid?1:0,'BOOL');
          assert.deepEqual(read(location,80),expected,'outputs and guards, ordered aliases');
          backing.forEach((b,i)=>assert.deepEqual(b,expectedBacking[i],'full backing/spacer canary'));
          assert.deepEqual(effects,[],'no host effects or callbacks');
          assert.deepEqual(state(),before,'window/scroll/paint/callback state');
          assert.equal(last,0x12345678,'existing LastError unchanged; no invented numeric error');
        });
    }
    const invalidSet=(label,h)=>{for(const bar of [0,1,2])query(label,h,bar,0,0,false);};
    invalidSet('NULL empty',0);
    const root=create(),sibling=create(native),hidden=create(klass,0x80000000);
    invalidSet('NULL partial',0);invalidSet('unknown',0x7bad1234);
    function positive(label,h,bar,min=-17,max=123){
      assert.equal(api('SetScrollRange',h,bar,min,max,0),1);
      query(label,h,bar,min,max,true);
    }
    for(const [label,h] of [['custom',root],['builtin',sibling],['hidden',hidden]])
      for(const bar of [0,1])positive(label,h,bar,bar?-29:-17,bar?456:123);
    const zero=create(native);api('SetWindowLongA',zero,-4,0);
    assert.equal(e.wnd_lookup_live(zero),1);
    positive('live zero procedure',zero,0);
    const controls=[];
    for(const vert of [0,1]){
      const h=create(str('SCROLLBAR'),0x50000000|vert,root,100,16);controls.push(h);
      positive('SB_CTL SBS_VERT='+vert,h,2,vert?-29:-17,vert?456:123);
    }
    const dead=create(),slot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===dead);
    const generation=e.wnd_lookup_generation(dead);assert.equal(api('DestroyWindow',dead),1);
    invalidSet('actual DestroyWindow',dead);
    const replacement=create();assert.equal(e.wnd_lookup_slot(slot),replacement);
    invalidSet('retired after row reuse',dead);positive('row reuse live',replacement,1);
    check('retirement while host mirror remains',()=>{
      const h=create(),nested=alloc(16384),original=renderer.windows;let seen=0;
      renderer.windows=new Proxy(original,{deleteProperty(object,key){
        if(Number(key)===h&&!seen){
          seen++;assert.equal(e.wnd_lookup_retired(h),1);assert.equal(host.get_window_info(h,4),1);
          const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=e['get_'+r]();
          const outer=[stackBase,stack],oldContinued=rd(continued);stackBase=nested;stack=nested+12288;
          try{invalidSet('retired published row',h);}
          finally{wr(continued,oldContinued);[stackBase,stack]=outer;for(const [r,v]of Object.entries(saved))e['set_'+r](v);}
        }return Reflect.deleteProperty(object,key);
      }});
      try{assert.equal(api('DestroyWindow',h),1);assert.equal(seen,1);}
      finally{renderer.windows=original;}
    });
    e.set_hwnd_base(dead);const reused=create();e.set_hwnd_base(0x20001);
    assert.equal(reused,dead);assert.notEqual(e.wnd_lookup_generation(reused),generation);
    positive('numeric HWND fresh lifetime',reused,0);assert.equal(api('DestroyWindow',reused),1);
    const fillers=[];
    for(let i=0;i<256;i++)if(e.wnd_lookup_slot(i)===0)fillers.push(create(klass,0x80000000));
    assert(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).every(Boolean));
    invalidSet('NULL full',0);
    for(const h of [...fillers,root,sibling,hidden,zero,replacement])assert.equal(api('DestroyWindow',h),1);
    invalidSet('NULL emptied',0);
    assert.equal(Object.keys(renderer.windows).length,0);
    assert.equal(api('UnregisterClassA',klass,0x400000),1);
    assert.equal(api('HeapFree',sharedHeap,0,shared),1);assert.equal(api('HeapDestroy',sharedHeap),1);
    for(const p of virtual.reverse())assert.equal(api('VirtualFree',p,0,0x8000),1);
    for(const [p,b]of images)assert.deepEqual(Buffer.from(raw(p,b.length)),b);
    for(const p of allocations.reverse())e.guest_free(p);
    const summary={calls,queries,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cleanup:true};
    console.log(JSON.stringify(summary));assert.equal(summary.failed,0,'GetScrollRange live target admission');
  } finally {if(hostCtx.stopAudio)hostCtx.stopAudio();}
}
// Actual USER.65 far Pascal calls. Guest loops gate each observation; the host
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

    const range=(target,bar,lo=0x40,hi=0x48)=>{
      if(target)mempush(target);else push(0);push(bar);if(lo){emit(0x1e);push(lo);}else{push(0);push(0);}
      if(hi){emit(0x1e);push(hi);}else{push(0);push(0);}api(65);
    };
    emit(0x89,0x3e,0,0);
    const invalid=label=>step(label,()=>{
      for(let o=0x3c;o<0x50;o+=2)store(o,0xa5a5);
      range(0,0);
    },{inheritedInvalid:true});
    invalid('observe inherited NULL empty bridge');
    function create(cls,style,parent,out) {
      emit(0x1e);push(cls);push(0);push(0);push(style>>>16);push(style&65535);
      push(0);push(0);push(100);push(80);if(parent)mempush(parent);else push(0);
      push(0);mempush(0);push(0);push(0);api(41);save(out);
    }
    step('create actual Win16 parent',()=>create(0xc0,0x90000000,0,4),{created:4});
    step('create actual Win16 horizontal scrollbar',()=>create(0xd0,0x50000000,4,6),{created:6});
    step('create actual Win16 vertical scrollbar',()=>create(0xd0,0x50000001,4,8),{created:8});
    for(const [target,bar,min,max]of [[4,0,-17,123],[4,1,-29,456],[6,2,-33,789],[8,2,-41,987]]){
      step('USER.64 setup '+target+'/'+bar,()=>{mempush(target);push(bar);push(min);push(max);push(0);api(64);},{});
      for(const [lo,hi]of [[0x40,0x48],[0,0x48],[0x40,0],[0,0],[0x40,0x40]]){
        step('USER.65 range '+target+'/'+bar+' '+lo+','+hi,()=>{
          for(let o=0x3c;o<0x50;o+=2)store(o,0xa5a5);
          range(target,bar,lo,hi);
        },{range:true,lo,hi,min,max});
      }
    }
    invalid('observe inherited NULL partial bridge after range query');
    step('actual Win16 DestroyWindow',()=>{mempush(4);api(53);},{destroyed:true});
    invalid('observe inherited NULL emptied bridge');
    gate();emit(0xeb,0xfe);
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

        if(t.expected.range){
          const expected=Buffer.alloc(20,0xa5),{lo,hi,min,max}=t.expected;
          if(lo)expected.writeUInt16LE(min&65535,lo-0x3c);
          if(hi)expected.writeUInt16LE(max&65535,hi-0x3c);
          const actual=Buffer.from(Array.from({length:20},(_,j)=>e.guest_read8(data+0x3c+j)));
          assert.deepEqual(actual,expected,'actual far-pointer WORD outputs and alias order');
        }
        if(t.expected.inheritedInvalid){
          assert.deepEqual(snapshot(),before,'invalid shared handler has no window state effects');
          assert.deepEqual(trace,[],'invalid shared handler has no host effects');
          assert.equal(get(0x3c),0xa5a5);assert.equal(get(0x4e),0xa5a5);
          console.log('INHERITED Win16 void bridge copies scratch unconditionally '+JSON.stringify({
            label:t.name,min:get(0x40),max:get(0x48),parityClaim:false}));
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
(process.argv.includes('--win16')?runWin16():run()).catch(error=>{console.error(error.stack||error);process.exitCode=1;});
