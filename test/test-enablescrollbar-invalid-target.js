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
      if(entry===entries.EnableScrollBar)
        assert.deepEqual(Buffer.from(raw(stack,4096)),upper,'complete EnableScrollBar caller frame preserved');
      assert(raw(stack+8+args.length*4,4096-8-args.length*4).every(b=>b===0xa5),'upper stack perimeter');
      assert(raw(stackBase,4096).every(b=>b===0xa5),'lower stack perimeter');
      calls++;return e.get_eax()>>>0;
    }
    const entries={},user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
    for(const name of ['RegisterClassA','UnregisterClassA','CreateWindowExA','DestroyWindow',
      'EnableScrollBar','SendMessageA','SetScrollRange','GetScrollPos','IsWindow','IsIconic','IsZoomed','GetWindowPlacement','ShowWindow',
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
    const klass=str('EnableScrollBarAdmissionGuest'),wc=alloc(40);raw(wc,40).fill(0);
    wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);assert(api('RegisterClassA',wc));
    const title=str('EnableScrollBar admission'),native=str('STATIC');
    const create=(cls=klass,style=0x90300000,parent=0,w=121,hgt=83)=>{
      const h=api('CreateWindowExA',0x80,cls,title,style,11,17,w,hgt,parent,0,0x400000,0);
      assert(h);assert.equal(e.wnd_lookup_live(h),1);assert(renderer.windows[h]);return h;
    };
    const check=(name,fn)=>{try {fn();cases.push({name,pass:true});console.log('PASS '+name);}
      catch(error){cases.push({name,pass:false,error:error.stack});console.error('FAIL '+name+'\n'+error.stack);}};

    const regionNames=['WND_RECORDS','WND_LOOKUP_RETIRED','WND_LOOKUP_GENERATIONS',
      'SCROLL_ARROW_TABLE','SCROLL_TABLE','SCROLL_AUX_TABLE','PAINT_FLAGS','NC_FLAGS'];
    const state=()=>({
      regions:regionNames.map(n=>[n,hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))]),
      callbacks:hash(raw(log,65536)),main:e.get_main_hwnd(),quit:e.get_quit_flag(),
      windows:Object.entries(renderer.windows).map(([h,w])=>[h,w.style,w.visible,
        w._minimized,w.x,w.y,w.w,w.h,w.clientRect&&{...w.clientRect},
        w._backCanvas?hash(w._backCanvas.toBuffer('raw')):null]),
      input:JSON.stringify(renderer.inputQueue),foreground:renderer._foregroundWindow?.hwnd || 0
    });
    function rejects(label,h,bar=0,arrows=3,wantError=1400) {
      check(label,()=>{
        const before=state();trace.length=0;setError(0x12345678);
        const result=api('EnableScrollBar',h,bar,arrows),effects=trace.slice(),lastError=error(),after=state();
        console.log('OBS '+JSON.stringify({label,target:h>>>0,bar,arrows,result,lastError,effects,
          unchanged:JSON.stringify(before)===JSON.stringify(after)}));
        assert.equal(result,0);assert.equal(lastError,wantError,'existing numeric policy, not Windows VM evidence');
        assert.deepEqual(effects,[],'no host effects');assert.deepEqual(after,before,'no row/arrow/damage/paint/callback/sibling effects');
      });
    }
    const invalidSet=(label,h)=>{
      for(const b of [0,1,3,2])rejects(label+' bar='+b,h,b,b===0?1:b===1?2:3);
      rejects(label+' invalid bar ordering',h,99,3);
      rejects(label+' invalid arrows ordering',h,0,4);
      rejects(label+' both invalid ordering',h,99,4);
    };
    invalidSet('NULL empty registry',0);
    const root=create(),sibling=create(),builtin=create(native),hidden=create(klass,0x80300000);
    const zero=create();assert(api('SetWindowLongA',zero,-4,0));
    const zeroSize=create(klass,0x90300000,0,0,0),minimized=create();
    api('ShowWindow',minimized,2);assert.equal(api('IsIconic',minimized),1);
    renderer.inputQueue.push({hwnd:root,type:'enablescrollbar-invalid-sentinel'});
    invalidSet('NULL partial registry',0);
    invalidSet('unregistered HWND',0x7bad1234);
    const masks=h=>[e.standard_scroll_arrows(h,0),e.standard_scroll_arrows(h,1)];
    function changes(label,h,bar,arrows,want) {
      check(label,()=>{
        const others=Object.keys(renderer.windows).map(Number).filter(x=>x!==h).map(x=>[x,masks(x)]);
        setError(0x12345678);assert.equal(api('EnableScrollBar',h,bar,arrows),1);
        assert.equal(error(),0x12345678);assert.deepEqual(masks(h),want);
        const settled=state();trace.length=0;
        assert.equal(api('EnableScrollBar',h,bar,arrows),0,'same state BOOL');
        assert.equal(error(),0x12345678);assert.deepEqual(trace,[]);
        assert.deepEqual(state(),settled,'same state has no repaint');
        for(const [x,m]of others)assert.deepEqual(masks(x),m,'sibling masks');
      });
    }
    changes('real SB_HORZ left only',root,0,1,[1,0]);
    changes('real SB_VERT down only',root,1,2,[1,2]);
    changes('real SB_HORZ right only',root,0,2,[2,2]);
    changes('real SB_BOTH disables both',root,3,3,[3,3]);
    changes('real SB_BOTH enables both',root,3,0,[0,0]);
    for(const [label,h]of [['builtin',builtin],['hidden',hidden],['minimized',minimized],
      ['zero procedure',zero],['zero size',zeroSize]])
      changes('valid '+label+' standard bars',h,3,1,[1,1]);
    rejects('valid target invalid bar',root,99,3,87);
    rejects('valid target invalid arrows',root,0,4,87);
    rejects('valid target both invalid',root,99,4,87);
    rejects('SB_CTL requires SCROLLBAR',root,2,3,87);
    const ctl=[];
    for(const vert of [0,1]) {
      const h=create(str('SCROLLBAR'),0x50000000|vert,root,vert?16:100,vert?100:16);ctl.push(h);
      changes('real SB_CTL '+(vert?'SBS_VERT':'horizontal')+' first arrow',h,2,1,vert?[0,1]:[1,0]);
      changes('real SB_CTL '+vert+' second arrow',h,2,2,vert?[0,2]:[2,0]);
      changes('real SB_CTL '+vert+' both arrows',h,2,3,vert?[0,3]:[3,0]);
      changes('real SB_CTL '+vert+' reenable',h,2,0,[0,0]);
      check('public scrollbar interaction '+vert,()=>{
        assert.equal(api('SetScrollRange',h,2,0,10,0),1);
        assert.equal(api('EnableScrollBar',h,2,1),1);
        assert.equal(api('GetScrollPos',h,2),0);wr(log,0);
        const first=8|(8<<16),last=vert?(8|(92<<16)):(92|(8<<16));
        api('SendMessageA',h,0x201,0,first);api('SendMessageA',h,0x202,0,first);
        assert.equal(api('GetScrollPos',h,2),0,'disabled first arrow suppressed');
        assert.equal(rd(log),0,'disabled arrow sends no parent callback');
        api('SendMessageA',h,0x201,0,last);api('SendMessageA',h,0x202,0,last);
        assert.equal(rd(log),2,'enabled arrow request and release notification');
        assert.equal(rd(log+4),vert?0x115:0x114);
        assert.equal(rd(log+16384),1,'SB_LINEDOWN/SB_LINERIGHT');
        assert.equal(rd(log+32768),h,'request names the real control');
        assert.equal(rd(log+8),vert?0x115:0x114);
        assert.equal(rd(log+16388),8,'SB_ENDSCROLL');
        assert.equal(rd(log+32772),h);
      });
    }
    const dead=create(),slot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===dead);
    const oldGeneration=e.wnd_lookup_generation(dead);assert.equal(api('DestroyWindow',dead),1);
    invalidSet('actual destroyed target',dead);
    const replacement=create();assert.equal(e.wnd_lookup_slot(slot),replacement);
    invalidSet('destroyed target after slot reuse',dead);
    changes('actual reused slot fresh arrows',replacement,3,2,[2,2]);
    check('real guest callback destroys target and enables its replacement',()=>{
      const victim=create(),victimSlot=Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===victim);
      const observed=alloc(16);raw(observed,16).fill(0);
      const c=[],emit=(...b)=>c.push(...b),push=v=>emit(0x68,...u32(v));
      const invoke=p=>emit(0xb8,...u32(p),0xff,0xd0),save=p=>emit(0xa3,...u32(p));
      push(victim);invoke(entries.DestroyWindow);save(observed);
      push(3);push(3);push(victim);invoke(entries.EnableScrollBar);save(observed+4);
      for(const v of [0,0x400000,0,0,83,121,17,11,0x90300000,title,klass,0x80])push(v);
      invoke(entries.CreateWindowExA);save(observed+8);
      push(2);push(3);emit(0xff,0x35,...u32(observed+8));invoke(entries.EnableScrollBar);save(observed+12);
      emit(0xb8,...u32(0x76543210),0xc2,16,0);
      const callback=code(c),old=api('SetWindowLongA',sibling,-4,callback);assert(old);
      try {assert.equal(api('SendMessageA',sibling,0x401,0,0),0x76543210);}
      finally {api('SetWindowLongA',sibling,-4,old);}
      assert.equal(rd(observed),1);assert.equal(rd(observed+4),0);
      const next=rd(observed+8);assert(next&&next!==victim);
      assert.equal(e.wnd_lookup_slot(victimSlot),next);assert.equal(rd(observed+12),1);
      assert.deepEqual(masks(next),[2,2]);assert.equal(api('IsWindow',victim),0);
      assert.equal(api('DestroyWindow',next),1);
    });
    check('production retirement while row and host publication linger',()=>{
      const h=create(),nested=alloc(16384),original=renderer.windows;let seen=0;
      renderer.windows=new Proxy(original,{deleteProperty(object,key) {
        if(Number(key)===h&&!seen) {
          seen++;assert.equal(e.wnd_lookup_retired(h),1,'production host retirement');
          assert(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).includes(h),'row still exists');
          const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=e['get_'+r]();
          const outer=[stackBase,stack],oldContinued=rd(continued);stackBase=nested;stack=nested+12288;
          try {invalidSet('real retired target',h);}
          finally {wr(continued,oldContinued);[stackBase,stack]=outer;for(const [r,v]of Object.entries(saved))e['set_'+r](v);}
        }
        return Reflect.deleteProperty(object,key);
      }});
      try {assert.equal(api('DestroyWindow',h),1);assert.equal(seen,1);}
      finally {renderer.windows=original;}
    });
    check('new numeric lifetime has clean masks and is admitted',()=>{
      e.set_hwnd_base(dead);const h=create();e.set_hwnd_base(0x20001);assert.equal(h,dead);
      assert.notEqual(e.wnd_lookup_generation(h),oldGeneration);assert.deepEqual(masks(h),[0,0]);
      assert.equal(api('EnableScrollBar',h,3,3),1);assert.deepEqual(masks(h),[3,3]);
      assert.equal(api('DestroyWindow',h),1);
    });
    check('host-only publication does not expand row admission',()=>{
      const h=0x6bad1234;renderer.createWindow(h,0x90300000,11,17,121,83,'host-only',0);
      assert.equal(e.wnd_lookup_live(h),0);
      rejects('host-only mirror',h,3,3);
      assert.equal(api('DestroyWindow',h),1);
    });
    const fillers=[];
    for(let i=0;i<256;i++)if(e.wnd_lookup_slot(i)===0)fillers.push(create(klass,0x80000000));
    assert(!Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).includes(0));
    invalidSet('NULL full registry',0);
    for(const h of [...fillers,root,sibling,builtin,hidden,zero,zeroSize,minimized,replacement])
      assert.equal(api('DestroyWindow',h),1);
    invalidSet('NULL emptied registry',0);
    check('complete cleanup and guest code preservation',()=>{
      assert.equal(Object.keys(renderer.windows).length,0);
      assert.equal(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).filter(Boolean).length,0);
      for(const [p,b]of images)assert.deepEqual(Buffer.from(raw(p,b.length)),b);
      assert.equal(api('UnregisterClassA',klass,0x400000),1);
    });
    for(const p of allocations.reverse())e.guest_free(p);
    const summary={cases,calls,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cleanup:true};
    console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'EnableScrollBar admission');
  } finally {if(hostCtx.stopAudio)hostCtx.stopAudio();}
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};

