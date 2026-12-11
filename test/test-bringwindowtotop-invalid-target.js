'use strict';

// Win98 emulator guest USER admission through loaded PE public thunks. No real input.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {BASE, REGIONS} = require('../lib/region-map.generated');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const moduleBytes = () => {
  const file=process.argv.find(a=>a.endsWith('.wasm')) || process.env.WINE_TEST_WASM;
  return file ? fs.readFileSync(file) : require('./compile-src').compileSrcWasm();
};
const regionNames=['WND_RECORDS','WND_Z_ORDER_TABLE','WND_LOOKUP_RETIRED',
  'WND_LOOKUP_GENERATIONS','SHOW_STATE_TABLE','PAINT_FLAGS','NC_FLAGS'];

async function run() {
  const bytes=moduleBytes();console.log('module SHA256='+hash(bytes));
  const trace=[],allocations=[],images=[],cases=[];let calls=0;
  const {exports:main,memory,renderer,hostCtx,host}=await bootRenderHarness({fonts:'none',
    prebuiltModule:new WebAssembly.Module(bytes),beforeInstantiate:(_ctx,imports)=>{
      for(const name of ['set_window_zorder','activate_window','set_focus','set_capture',
        'release_capture','destroy_window','invalidate_rect','invalidate_frame']) {
        const fn=imports[name];if(fn)imports[name]=(...a)=>{trace.push([name,...a]);return fn(...a);};
      }
    }});
  let e=main;
  try {
    const pe=makeFixture();new Uint8Array(memory.buffer).set(pe,e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length)));e.set_api_log(0);
    const alloc=n=>{const p=e.guest_alloc(n)>>>0;assert(p);allocations.push(p);return p;};
    const raw=(p,n)=>new Uint8Array(memory.buffer,e.guest_to_wasm(p)>>>0,n);
    const wr=(p,v)=>e.guest_write32(p,v>>>0),rd=p=>e.guest_read32(p)>>>0;
    const input=b=>{const p=alloc(b.length);raw(p,b.length).set(b);return p;};
    const code=b=>{const p=input(b);images.push([p,Buffer.from(b)]);return p;};
    const str=s=>input(Buffer.from(s+'\0'));
    const continued=alloc(4);wr(continued,0);
    const continuation=code([0xff,0x05,...u32(continued),0xc3]);
    let stackBase=alloc(16384),stack=stackBase+12288;
    const entries={};
    function call(entry,...args) {
      raw(stackBase,16384).fill(0xa5);wr(stack,continuation);
      args.forEach((v,i)=>wr(stack+4+i*4,v));wr(stack+4+args.length*4,0);
      const upper=Buffer.from(raw(stack,4096)),previous=rd(continued);
      const saved={ebx:0x12345678,ebp:0x23456789,esi:0x3456789a,edi:0x456789ab};
      for(const [r,v]of Object.entries(saved))e['set_'+r](v);
      e.set_esp(stack);e.set_eip(entry);e.clear_yield();
      for(let i=0;i<128&&e.get_eip()&&!e.get_yield_reason();i++)e.run(2048);
      assert.equal(e.get_eip(),0,'finite x86 return');assert.equal(e.get_yield_reason(),0);
      assert.equal(e.get_esp()>>>0,stack+8+args.length*4,'stdcall ESP and continuation RET');
      assert.equal(rd(continued),previous+1,'continuation executes once');
      assert.equal(e.get_sync_msg_depth(),0);
      for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
      if(entry===entries.BringWindowToTop)assert.deepEqual(Buffer.from(raw(stack,4096)),upper,'caller frame');
      assert(raw(stackBase,4096).every(b=>b===0xa5),'lower stack guard');
      calls++;return e.get_eax()>>>0;
    }
    const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
    for(const name of ['RegisterClassA','UnregisterClassA','CreateWindowExA','DestroyWindow',
      'BringWindowToTop','SetWindowPos','SetWindowLongA','GetWindowLongA','GetWindow','GetTopWindow',
      'IsWindow','IsWindowVisible','IsIconic','ShowWindow','SetActiveWindow','GetActiveWindow',
      'SetFocus','GetFocus','SetCapture','GetCapture','ReleaseCapture']) {
      entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
    }
    const api=(name,...a)=>call(entries[name],...a);
    const log=alloc(4);wr(log,0);
    const proc=code([0xff,0x05,...u32(log),0xb8,1,0,0,0,0xc2,16,0]);
    const klass=str('BringAdmissionGuest'),wc=alloc(40);raw(wc,40).fill(0);
    wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);assert(api('RegisterClassA',wc));
    const title=str('Bring admission'),windows=[];
    function create(parent=0,style=parent?0x50000000:0x90000000) {
      const h=api('CreateWindowExA',0,klass,title,style,11,17,121,83,parent,0,0x400000,0);
      assert(h);assert.equal(e.wnd_lookup_live(h),1);windows.push(h);return h;
    }
    const check=(name,fn)=>{try{fn();cases.push({name,pass:true});console.log('PASS '+name);}
      catch(error){if(error instanceof WebAssembly.RuntimeError)throw error;
        cases.push({name,pass:false});console.error('FAIL '+name+'\n'+error.stack);}};
    const state=()=>({regions:regionNames.map(n=>[n,hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))]),
      callbacks:rd(log),main:e.get_main_hwnd(),quit:e.get_quit_flag(),active:api('GetActiveWindow'),
      focus:api('GetFocus'),capture:api('GetCapture'),
      windows:Object.values(renderer.windows).map(w=>[w.hwnd,w.zOrder,w.style,w.visible,w._minimized,w._maximized]),
      foreground:renderer._foregroundWindow?.hwnd||0,input:JSON.stringify(renderer.inputQueue)});
    function rejects(label,h) {
      const before=state();trace.length=0;const result=api('BringWindowToTop',h),effects=trace.slice(),after=state();
      console.log('OBS '+JSON.stringify({label,target:h>>>0,result,effects,unchanged:JSON.stringify(before)===JSON.stringify(after)}));
      check(label+' BOOL',()=>assert.equal(result,0));
      check(label+' no host mutation',()=>assert.deepEqual(effects,[]));
      check(label+' no lifetime/order/activation/callback mutation',()=>assert.deepEqual(after,before));
    }
    rejects('NULL empty',0);
    const root=create(),sibling=create(),child=create(root),otherChild=create(root);
    api('SetActiveWindow',root);api('SetFocus',child);api('SetCapture',child);
    for(const h of [0,0x7bad1234,-1])rejects('invalid partial '+(h>>>0),h);
    function raises(label,h) {
      check(label,()=>{
        const generation=e.wnd_lookup_generation(h),publication=renderer.windows[h];
        const visible=api('IsWindowVisible',h),iconic=api('IsIconic',h);
        trace.length=0;assert.equal(api('BringWindowToTop',h),1);
        assert.deepEqual(trace.slice(0,2),[['set_window_zorder',h,0],['activate_window',h]]);
        assert.equal(e.wnd_lookup_generation(h),generation);assert.equal(renderer.windows[h],publication);
        assert.equal(api('IsWindowVisible',h),visible);assert.equal(api('IsIconic',h),iconic);
      });
    }
    raises('live top-level',sibling);raises('live child',child);
    check('child native and renderer sibling rank + parent activation',()=>{
      assert.equal(api('GetTopWindow',root),child);assert.equal(api('GetWindow',child,2),otherChild);
      assert(renderer.windows[child].zOrder>renderer.windows[otherChild].zOrder);
      assert.equal(api('GetActiveWindow'),root);
    });
    const popup=create(root,0x90000000);raises('owned popup',popup);
    const hidden=create(0,0x80000000);raises('hidden stays hidden',hidden);
    const minimized=create();api('ShowWindow',minimized,2);raises('minimized stays minimized',minimized);
    const zero=create();assert(api('SetWindowLongA',zero,-4,0));raises('live zero procedure',zero);
    check('foreign guest thread raises without stealing caller activation',()=>{
      const {createHostImports}=require('../lib/host-imports');
      const ctx={getMemory:()=>memory.buffer,renderer,resourceJson:hostCtx.resourceJson,onExit:()=>{}};
      const imports=createHostImports(ctx);imports.host.memory=memory;
      const instance=new WebAssembly.Instance(new WebAssembly.Module(bytes),imports),worker=instance.exports;
      ctx.exports=worker;ctx.instance=instance;ctx.wasmMemory=memory;
      worker.init_thread(1,main.get_image_base(),main.get_code_start(),main.get_code_end(),
        main.get_thunk_base(),main.get_thunk_end(),main.get_num_thunks(),main.get_rsrc_rva());
      worker.set_hwnd_base(0x18001);worker.set_api_log(0);let foreign;
      try{e=worker;foreign=create();}finally{e=main;}
      assert.equal(main.get_window_thread(foreign),2,'real worker creator');
      api('SetActiveWindow',root);api('SetFocus',child);
      const before=[api('GetActiveWindow'),api('GetFocus')];
      assert.equal(api('BringWindowToTop',foreign),1);
      assert.deepEqual([api('GetActiveWindow'),api('GetFocus')],before);
      try{e=worker;assert(api('DestroyWindow',foreign));}finally{e=main;}
    });
    for(const replace of [false,true])check('real activation callback '+(replace?'replaces':'destroys')+' target',()=>{
      const observed=alloc(12);raw(observed,12).fill(0);
      const c=[],emit=(...b)=>c.push(...b),invoke=p=>emit(0xb8,...u32(p),0xff,0xd0);
      emit(0x81,0x7c,0x24,8,...u32(6),0x0f,0x85);const notActivate=c.length;emit(0,0,0,0);
      emit(0x83,0x3d,...u32(observed),1,0x0f,0x85);const notArmed=c.length;emit(0,0,0,0);
      emit(0xc7,0x05,...u32(observed),0,0,0,0);
      emit(0xff,0x74,0x24,4);invoke(entries.DestroyWindow);emit(0xa3,...u32(observed+4));
      if(replace){
        for(const v of [0,0x400000,0,0,83,121,17,11,0x90000000,title,klass,0])emit(0x68,...u32(v));
        invoke(entries.CreateWindowExA);emit(0xa3,...u32(observed+8));
        emit(0x50);invoke(entries.BringWindowToTop);
      }
      emit(0xb8,...u32(0x76543210),0xc2,16,0);
      const fallback=c.length;emit(0xb8,...u32(proc),0xff,0xe0);
      for(const at of [notActivate,notArmed])u32(fallback-at-4).forEach((v,i)=>c[at+i]=v);
      const callback=code(c),h=create();assert(api('SetWindowLongA',h,-4,callback));
      api('SetActiveWindow',root);wr(observed,1);
      assert.equal(api('BringWindowToTop',h),1,'admitted host result survives callback');
      assert.equal(rd(observed),0);assert.equal(rd(observed+4),1);assert.equal(api('IsWindow',h),0);
      if(replace){const next=rd(observed+8);assert(next&&next!==h);windows.push(next);
        assert.equal(api('GetActiveWindow'),next);assert.equal(api('GetFocus'),next);}
    });
    const dead=create(),slot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===dead);
    const generation=e.wnd_lookup_generation(dead);assert(api('DestroyWindow',dead));rejects('destroyed',dead);
    const next=create();assert.equal(e.wnd_lookup_slot(slot),next);rejects('destroyed after slot reuse',dead);
    raises('fresh slot lifetime',next);
    // Observe real production retirement while the renderer still publishes the HWND.
    const retiring=create(),nested=alloc(16384),original=renderer.windows;let seen=0;
    renderer.windows=new Proxy(original,{deleteProperty(object,key){
      if(Number(key)===retiring&&!seen){seen++;assert.equal(e.wnd_lookup_retired(retiring),1);
        assert.equal(host.get_window_info(retiring,4),1);
        const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=e['get_'+r]();
        const outer=[stackBase,stack],oldContinued=rd(continued);stackBase=nested;stack=nested+12288;
        try{rejects('retired still published',retiring);}
        finally{wr(continued,oldContinued);[stackBase,stack]=outer;for(const [r,v]of Object.entries(saved))e['set_'+r](v);}
      }return Reflect.deleteProperty(object,key);
    }});
    try{assert(api('DestroyWindow',retiring));assert.equal(seen,1);}finally{renderer.windows=original;}
    e.set_hwnd_base(dead);const reused=create();e.set_hwnd_base(0x20001);
    assert.equal(reused,dead);assert.notEqual(e.wnd_lookup_generation(reused),generation);raises('new numeric lifetime',reused);
    check('legitimate host-only publication',()=>{
      const h=0x6bad1234;renderer.createWindow(h,0x90000000,11,17,121,83,'host-only',0);
      assert.equal(e.wnd_lookup_live(h),0);assert.equal(api('BringWindowToTop',h),1);
      assert(api('DestroyWindow',h));
    });
    // Desktop has its own existing validity/host activation policy. It must still
    // reach that policy even where the host has no separate desktop publication.
    check('desktop existing host policy',()=>{
      trace.length=0;const result=api('BringWindowToTop',0x10000);
      assert.equal(result,0);assert.deepEqual(trace.slice(0,2),[['set_window_zorder',0x10000,0],['activate_window',0x10000]]);
    });
    for(let i=0;i<256;i++)if(e.wnd_lookup_slot(i)===0)create(0,0x80000000);
    rejects('NULL full registry',0);
    api('ReleaseCapture');api('SetFocus',0);
    for(const h of windows.slice().reverse())if(api('IsWindow',h))assert(api('DestroyWindow',h));
    rejects('NULL emptied',0);assert.equal(Object.keys(renderer.windows).length,0);
    assert(api('UnregisterClassA',klass,0x400000));
    for(const [p,b]of images)assert.deepEqual(Buffer.from(raw(p,b.length)),b,'guest code unchanged');
    for(const p of allocations.reverse())e.guest_free(p);
    const summary={calls,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cleanup:true};
    console.log(JSON.stringify(summary));assert.equal(summary.failed,0,'BringWindowToTop admission');
  }finally{if(hostCtx.stopAudio)hostCtx.stopAudio();}
}
async function runWin16() {
  const bytes=moduleBytes();console.log('Win16 module SHA256='+hash(bytes));
  const trace=[],{exports:e,memory,renderer,hostCtx}=await bootRenderHarness({fonts:'none',
    prebuiltModule:new WebAssembly.Module(bytes),beforeInstantiate:(_ctx,imports)=>{
      for(const name of ['set_window_zorder','activate_window','set_focus','invalidate_frame']) {
        const fn=imports[name];if(fn)imports[name]=(...a)=>{trace.push([name,...a]);return fn(...a);};
      }
    }});
  try{
    const {b}=require('./helpers/ne-modal-destroy-image').modalImage();b.fill(0,0x200,0x1800);
    const c=[],relocs=[],steps=[],emit=(...v)=>c.push(...v);
    const word=v=>emit(v&255,v>>>8&255),push=v=>{emit(0x68);word(v);};
    const store=(o,v)=>{emit(0xc7,0x06);word(o);word(v);},save=o=>{emit(0xa3);word(o);};
    const mempush=o=>{emit(0xff,0x36);word(o);};
    const api=ordinal=>{emit(0x9a);relocs.push({at:c.length,ordinal});word(0xffff);word(0);};
    function gate(){const phase=steps.length+1;store(0x70,phase);
      emit(0x81,0x3e,0x72,0);word(phase);emit(0x75,0xf8);}
    function step(name,fn,expected){gate();steps.push({name,expected});
      emit(0xbb,0x5a,0x5a,0xbe,0x6b,0x6b,0xbf,0x7c,0x7c,0xbd,0x4d,0x4d,0x8b,0xc4);save(0x20);
      fn();save(0x30);emit(0x8b,0xc4);save(0x22);
      emit(0x89,0x1e,0x24,0,0x89,0x36,0x26,0,0x89,0x3e,0x28,0,0x89,0x2e,0x2a,0);
    }
    const bring=target=>{if(target)mempush(target);else push(0);api(45);};
    function create(style,parent,out){
      emit(0x1e);push(0xc0);push(0);push(0);push(style>>>16);push(style&65535);
      push(0);push(0);push(100);push(80);if(parent)mempush(parent);else push(0);
      push(0);mempush(0);push(0);push(0);api(41);save(out);
    }
    emit(0x89,0x3e,0,0);
    step('NULL empty',()=>bring(0),{invalid:true});
    step('create parent',()=>create(0x90000000,0,4),{created:4});
    step('create sibling',()=>create(0x90000000,0,6),{created:6});
    step('create child',()=>create(0x50000000,4,8),{created:8});
    step('create second child',()=>create(0x50000000,4,10),{created:10});
    step('NULL partial',()=>bring(0),{invalid:true});
    store(0xa0,0x7b);step('unknown HWND16',()=>bring(0xa0),{invalid:true});
    step('live top-level',()=>bring(4),{raised:4});
    step('live child',()=>bring(8),{raised:8,child:true});
    step('destroy parent and children',()=>{mempush(4);api(53);},{destroyed:[4,8,10]});
    step('destroyed HWND16',()=>bring(4),{invalid:true});
    step('destroy sibling',()=>{mempush(6);api(53);},{destroyed:[6]});
    step('NULL emptied',()=>bring(0),{invalid:true});gate();emit(0xeb,0xfe);
    assert(c.length<0x1000);b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
    relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);
      b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});b.write('STATIC\0',0x18c0,'ascii');
    new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));e.set_api_log(0);
    const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
    const advance=phase=>{for(let i=0;i<200&&get(0x70)!==phase;i++){e.clear_yield();e.run(50);}
      assert.equal(get(0x70),phase,'bounded far continuation');};
    const snapshot=()=>regionNames.map(n=>hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size)));
    const handles={};let failed=0;advance(1);
    for(const [i,t]of steps.entries()){
      const before=snapshot(),oldHandles=Object.keys(renderer.windows);trace.length=0;
      e.guest_write16(data+0x72,i+1);advance(i+2);
      try{
        assert.equal(get(0x20),get(0x22),'Pascal SP');
        assert.deepEqual([get(0x24),get(0x26),get(0x28),get(0x2a)],[0x5a5a,0x6b6b,0x7c7c,0x4d4d],'nonvolatiles');
        if(t.expected.invalid){assert.equal(get(0x30),0,'shared failure result');assert.deepEqual(trace,[]);
          assert.deepEqual(snapshot(),before,'invalid shared handler no mutation');}
        if(t.expected.created){assert(get(t.expected.created));
          const added=Object.keys(renderer.windows).filter(h=>!oldHandles.includes(h));assert.equal(added.length,1);
          handles[t.expected.created]=Number(added[0]);}
        if(t.expected.raised){const h=handles[t.expected.raised];assert.equal(get(0x30),1);
          assert.deepEqual(trace.slice(0,2),[['set_window_zorder',h,0],['activate_window',h]]);
          if(t.expected.child)assert(renderer.windows[h].zOrder>renderer.windows[handles[10]].zOrder);}
        if(t.expected.destroyed)for(const slot of t.expected.destroyed)assert(!renderer.windows[handles[slot]]);
        console.log('PASS Win16 '+t.name);
      }catch(error){failed++;console.error('FAIL Win16 '+t.name+'\n'+error.stack);}
    }
    assert.equal(Object.keys(renderer.windows).length,0);
    console.log(JSON.stringify({win16:true,passed:steps.length-failed,failed,cleanup:true}));assert.equal(failed,0);
  }finally{if(hostCtx.stopAudio)hostCtx.stopAudio();}
}
if(require.main===module)(process.argv.includes('--win16')?runWin16():run()).catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
