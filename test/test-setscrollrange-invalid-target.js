'use strict';

// Win98 guest USER compatibility: full production module, public loader
// thunks, real Create/DestroyWindow and guest continuations. No real input.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-setscrollrange
// Numeric LastError and current repaint behavior are retained emulator policy.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {BASE, REGIONS} = require('../lib/region-map.generated');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const regionNames = ['WND_RECORDS','WND_LOOKUP_RETIRED','WND_LOOKUP_GENERATIONS',
  'SCROLL_TABLE','SCROLL_AUX_TABLE','SCROLL_ARROW_TABLE','CLIENT_RECT',
  'PAINT_FLAGS','NC_FLAGS','PAINT_WORK_COUNTS','UPDATE_RECT','UPDATE_FLAGS'];
const moduleBytes = () => {
  const file=process.argv.find(a=>a.endsWith('.wasm'))||process.env.WINE_TEST_WASM;
  return file?fs.readFileSync(file):require('./compile-src').compileSrcWasm(undefined,
    {tailCalls:!process.argv.includes('--compat')});
};

async function run() {
  const bytes=moduleBytes();console.log('module SHA256='+hash(bytes));
  const cases=[],trace=[],allocations=[],images=[];let calls=0;
  const {exports:e,memory,renderer,hostCtx,host}=await bootRenderHarness({fonts:'none',
    prebuiltModule:new WebAssembly.Module(bytes),beforeInstantiate:(_ctx,imports)=>{
      for(const [name,fn]of Object.entries(imports))if(typeof fn==='function')
        imports[name]=(...args)=>{trace.push([name,...args]);return fn(...args);};
    }});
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
      assert.equal(e.get_esp()>>>0,stack+8+args.length*4,'stdcall ESP + continuation RET');
      assert.equal(rd(continued),previous+1,'guest continuation once');
      for(const [r,v]of Object.entries(saved))assert.equal(e['get_'+r]()>>>0,v,r);
      assert.equal(e.get_sync_msg_depth(),0);
      if(entry===entries.SetScrollRange)assert.deepEqual(Buffer.from(raw(stack,4096)),upper,'caller frame');
      assert(raw(stack+8+args.length*4,4096-8-args.length*4).every(b=>b===0xa5),'upper canary');
      assert(raw(stackBase,4096).every(b=>b===0xa5),'lower canary');
      calls++;return e.get_eax()>>>0;
    }
    const user=call(rd(iat('GetModuleHandleA')),str('user32.dll'));
    for(const name of ['RegisterClassA','UnregisterClassA','CreateWindowExA','DestroyWindow',
      'SetScrollRange','GetScrollRange','SetScrollPos','SetScrollInfo','EnableScrollBar','SetWindowLongA','ShowWindow','ValidateRect']){
      entries[name]=call(rd(iat('GetProcAddress')),user,str(name));assert(entries[name],name);
    }
    const api=(name,...args)=>call(entries[name],...args);
    const setError=v=>call(rd(iat('SetLastError')),v),error=()=>call(rd(iat('GetLastError')));
    const log=alloc(65536);raw(log,65536).fill(0);
    const proc=code([0x8b,0x0d,...u32(log),0x8b,0x44,0x24,8,
      0x89,0x04,0x8d,...u32(log+4),0x41,0x89,0x0d,...u32(log),
      0xb8,1,0,0,0,0xc2,16,0]);
    const klass=str('SetScrollRangeAdmissionGuest'),wc=alloc(40);raw(wc,40).fill(0);
    wr(wc+4,proc);wr(wc+16,0x400000);wr(wc+36,klass);assert(api('RegisterClassA',wc));
    const title=str('SetScrollRange admission'),native=str('STATIC'),scroll=str('SCROLLBAR');
    const create=(cls=klass,style=0x90000000,parent=0)=>{
      const h=api('CreateWindowExA',0x80,cls,title,style,11,17,121,83,parent,0,0x400000,0);
      assert(h);assert.equal(e.wnd_lookup_live(h),1);assert(renderer.windows[h]);return h;
    };
    const check=(name,fn)=>{try{fn();cases.push({name,pass:true});console.log('PASS '+name);}
      catch(error){cases.push({name,pass:false});console.error('FAIL '+name+'\n'+error.stack);}};
    const state=()=>({regions:regionNames.map(n=>[n,hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))]),
      callbacks:hash(raw(log,65536)),main:e.get_main_hwnd(),quit:e.get_quit_flag(),
      windows:Object.entries(renderer.windows).map(([h,w])=>[h,w.style,w.visible,w.x,w.y,w.w,w.h,
        w.clientRect&&{...w.clientRect},w._backCanvas?hash(w._backCanvas.toBuffer('raw')):null]),
      input:JSON.stringify(renderer.inputQueue),foreground:renderer._foregroundWindow?.hwnd||0});
    const slot=h=>Array.from({length:256},(_,i)=>i).find(i=>e.wnd_lookup_slot(i)===h);
    // Independent documented record layout, never seed production WND/bar data.
    const barAddress=(h,vert)=>BASE.SCROLL_TABLE+slot(h)*24+vert*12;
    const output=alloc(16),info=alloc(28);
    const stable=()=>['SCROLL_AUX_TABLE','SCROLL_ARROW_TABLE'].map(n=>hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size)));
    const invalidCounts={state:0,effects:0,result:0,lastError:0};
    function invalid(label,h){for(const bar of [0,1,2])for(const redraw of [0,1])check(label+' bar='+bar+' redraw='+redraw,()=>{
      const before=state();setError(0x12345678);trace.length=0;
      const result=api('SetScrollRange',h,bar,-73,917,redraw),effects=trace.slice(),after=state(),last=error();
      if(JSON.stringify(after)!==JSON.stringify(before))invalidCounts.state++;
      if(effects.length)invalidCounts.effects++;if(result!==0)invalidCounts.result++;
      if(last!==0x12345678)invalidCounts.lastError++;
      assert.deepEqual(after,before,'unowned position/range/page/arrows/window/paint/callback bytes');
      assert.deepEqual(effects,[],'no host callbacks, reads or repaint');
      assert.equal(result,0,'BOOL failure');assert.equal(last,0x12345678,'existing numeric LastError');
    });}
    function positive(label,h,bar,vert=bar===1?1:0){
      // Establish page, tracking and position through public APIs, never seed rows.
      [28,0x17,-100,100,7,23,71].forEach((v,i)=>wr(info+i*4,v));
      api('SetScrollInfo',h,bar,info,0);api('EnableScrollBar',h,bar,3);
      // Wide Win32 ranges and retained positions outside a newly assigned range
      // are emulator policy controls, not Windows 3.0 signed-INT parity cases.
      for(const [min,max,redraw]of [[0,0,0],[-17,123,0],[-29,456,1],[0,0,1],
        [-2147483648,-1,0],[0,2147483647,1],[-30000,32767,0],[0,100,0]])
        check(label+' bar='+bar+' range='+min+','+max+' redraw='+redraw,()=>{
          const expected=Buffer.from(memory.buffer,BASE.SCROLL_TABLE,REGIONS.SCROLL_TABLE.size);
          const copy=Buffer.from(expected),at=barAddress(h,vert)-BASE.SCROLL_TABLE;
          copy.writeInt32LE(min,at+4);copy.writeInt32LE(max,at+8);
          const aux=stable(),callbacks=hash(raw(log,65536));
          api('ValidateRect',h,0);const paintBefore=state();
          setError(0x12345678);trace.length=0;
          const result=api('SetScrollRange',h,bar,min,max,redraw),effects=trace.slice();
          assert.equal(result,1,'BOOL success');
          assert.deepEqual(Buffer.from(memory.buffer,BASE.SCROLL_TABLE,REGIONS.SCROLL_TABLE.size),copy,
            'literal range on selected axis only; both positions and other ranges preserved');
          assert.deepEqual(stable(),aux,'page/tracking/arrow state');
          assert.equal(hash(raw(log,65536)),callbacks,'no new guest callback semantics');
          const paintAfter=state();
          if(!redraw||bar!==2){
            assert.deepEqual(effects,[],'existing standard/no-redraw policy');
            const withoutRange=x=>({...x,regions:x.regions.filter(([n])=>n!=='SCROLL_TABLE')});
            assert.deepEqual(withoutRange(paintAfter),withoutRange(paintBefore),'no paint/window mutation');
          }else assert(effects.some(([n])=>n==='invalidate'), 'existing SB_CTL redraw invalidation');
          assert.equal(error(),0x12345678);
          raw(output,16).fill(0xa5);assert.equal(api('GetScrollRange',h,bar,output+4,output+8),1);
          const literal=Buffer.alloc(16,0xa5);literal.writeInt32LE(min,4);literal.writeInt32LE(max,8);
          assert.deepEqual(Buffer.from(raw(output,16)),literal,'independent public literal range and canaries');
        });
    }
    invalid('NULL empty',0);
    const root=create(klass,0x90300000),sibling=create(native,0x90300000),hidden=create(klass,0x80300000);
    invalid('NULL partial',0);invalid('unknown',0x7bad1234);
    for(const [label,h]of [['custom',root],['builtin',sibling],['hidden',hidden]])
      for(const bar of [0,1,2])positive(label,h,bar);
    const zero=create(native);api('SetWindowLongA',zero,-4,0);
    assert.equal(e.wnd_lookup_live(zero),1);positive('live zero procedure',zero,0);positive('live zero SB_CTL',zero,2);
    const minimized=create(native,0x90300000);api('ShowWindow',minimized,2);positive('minimized',minimized,1);
    const controls=[];
    for(const vert of [0,1])for(const visible of [false,true]){
      const h=create(scroll,(visible?0x50000000:0x40000000)|vert,root);controls.push(h);
      positive('SB_CTL SBS_VERT='+vert+' visible='+visible,h,2,vert);
    }
    const dead=create(),deadSlot=slot(dead),generation=e.wnd_lookup_generation(dead);
    positive('old live lifetime',dead,0);assert.equal(api('DestroyWindow',dead),1);invalid('actual DestroyWindow',dead);
    const replacement=create();assert.equal(slot(replacement),deadSlot);
    invalid('retired after row reuse',dead);positive('row reuse live',replacement,1);
    check('retirement while host mirror remains',()=>{
      const h=create(),nested=alloc(16384),original=renderer.windows;let seen=0;
      renderer.windows=new Proxy(original,{deleteProperty(object,key){
        if(Number(key)===h&&!seen){seen++;assert.equal(e.wnd_lookup_retired(h),1);
          assert.equal(host.get_window_info(h,4),1);
          const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=e['get_'+r]();
          const outer=[stackBase,stack],oldContinued=rd(continued);stackBase=nested;stack=nested+12288;
          try{invalid('retired published row',h);}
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
    assert(Array.from({length:256},(_,i)=>e.wnd_lookup_slot(i)).every(Boolean));invalid('NULL full',0);
    for(const h of [...fillers,root,sibling,hidden,zero,minimized,replacement])assert.equal(api('DestroyWindow',h),1);
    invalid('NULL emptied',0);assert.equal(Object.keys(renderer.windows).length,0);
    assert.equal(api('UnregisterClassA',klass,0x400000),1);
    for(const [p,b]of images)assert.deepEqual(Buffer.from(raw(p,b.length)),b,'guest code canary');
    for(const p of allocations.reverse())e.guest_free(p);
    const summary={calls,invalidCounts,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,cleanup:true};
    console.log(JSON.stringify(summary));assert.equal(summary.failed,0,'SetScrollRange live-target admission');
  }finally{if(hostCtx.stopAudio)hostCtx.stopAudio();}
}

async function runWin16() {
  const bytes=moduleBytes();console.log('Win16 module SHA256='+hash(bytes));
  const trace=[],{exports:e,memory,renderer,hostCtx}=await bootRenderHarness({fonts:'none',
    prebuiltModule:new WebAssembly.Module(bytes),beforeInstantiate:(_ctx,imports)=>{
      for(const [name,fn]of Object.entries(imports))if(typeof fn==='function')
        imports[name]=(...args)=>{trace.push(name);return fn(...args);};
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
    const set=(target,bar,min,max,redraw)=>{
      if(target)mempush(target);else push(0);push(bar);push(min);push(max);push(redraw);api(64);
    };
    const invalid=label=>{for(const bar of [0,1,2])for(const redraw of [0,1])
      step(label+' '+bar+'/'+redraw,()=>set(0,bar,-73,917,redraw),{invalid:true});};
    emit(0x89,0x3e,0,0);invalid('NULL empty');
    function create(cls,style,parent,out){
      emit(0x1e);push(cls);push(0);push(0);push(style>>>16);push(style&65535);
      push(0);push(0);push(100);push(80);if(parent)mempush(parent);else push(0);
      push(0);mempush(0);push(0);push(0);api(41);save(out);
    }
    step('create USER parent',()=>create(0xc0,0x90000000,0,4),{created:4});
    step('create USER horizontal control',()=>create(0xd0,0x50000000,4,6),{created:6});
    step('create USER vertical control',()=>create(0xd0,0x50000001,4,8),{created:8});
    invalid('NULL partial');
    for(const [target,bar,vert]of [[4,0,0],[4,1,1],[6,2,0],[8,2,1]]){
      // Windows 3.0 SDK: nMinPos/nMaxPos are signed 16-bit int; span<=32767.
      // https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#setscrollrange
      // https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/
      // Thus 0x8000 delegates -32768 (no creation sentinel), and USER.65
      // copies WORD 0x8000. Full native limits and public WORDs stay distinct.
      // Retaining the old position across range changes is emulator policy.
      for(const [min,max,redraw,fullMin,fullMax,wordMin,wordMax]of [
        [0,0,0,0,0,0,0],[-17,123,0,-17,123,65519,123],
        [0x8000,0xffff,1,-32768,-1,32768,65535],
        [0,32767,1,0,32767,0,32767],[0x8001,0xffff,0,-32767,-1,32769,65535]]) {
        step('USER.64 target='+target+' bar='+bar+' range='+min+','+max+' redraw='+redraw,
          ()=>set(target,bar,min,max,redraw),{range:true,target,vert,min:fullMin,max:fullMax,redraw});
        if(min===0x8000)step('USER.65 WORD copy '+target+'/'+bar+' '+wordMin+','+wordMax,()=>{
          for(let o=0xb0;o<0xc0;o+=2)store(o,0xa5a5);
          mempush(target);push(bar);emit(0x1e);push(0xb4);emit(0x1e);push(0xb8);api(65);
        },{copy:true,wordMin,wordMax});
      }
    }
    // Small opaque HWNDs pass through the bridge; an out-of-table mapped
    // handle would test its deliberate trap rather than this shared handler.
    store(0xa0,0x7b);
    step('unknown HWND16',()=>set(0xa0,2,-73,917,1),{invalid:true});
    step('USER DestroyWindow',()=>{mempush(4);api(53);},{destroyed:true});
    step('destroyed HWND16',()=>set(4,2,-73,917,1),{invalid:true});
    invalid('NULL emptied');gate();emit(0xeb,0xfe);
    assert(c.length<0x1000,'bounded NE code');b.set(c,0x200);b.writeUInt16LE(relocs.length,0x1200);
    relocs.forEach((r,i)=>{const p=0x1202+i*8;b[p]=3;b[p+1]=1;b.writeUInt16LE(r.at,p+2);
      b.writeUInt16LE(1,p+4);b.writeUInt16LE(r.ordinal,p+6);});
    b.write('STATIC\0',0x18c0,'ascii');b.write('SCROLLBAR\0',0x18d0,'ascii');
    new Uint8Array(memory.buffer).set(b,e.get_staging());assert(e.load_ne(b.length));e.set_api_log(0);
    const data=e.win16_seg_base_of(3),get=o=>e.guest_read8(data+o)|(e.guest_read8(data+o+1)<<8);
    for(let i=0x80;i<0xa0;i++)e.guest_write8(data+i,0xa5);
    const advance=phase=>{for(let i=0;i<200&&get(0x70)!==phase;i++){e.clear_yield();e.run(50);}
      assert.equal(get(0x70),phase,'bounded guest continuation gate');};
    const snapshot=()=>regionNames.map(n=>hash(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size)));
    let failed=0;const handles={};advance(1);
    for(const [i,t]of steps.entries()){
      const before=snapshot(),oldHandles=Object.keys(renderer.windows);
      let expected;
      if(t.expected.range){const {target,vert,min,max}=t.expected,h=handles[target];
        const slot=Array.from({length:256},(_,j)=>j).find(j=>e.wnd_lookup_slot(j)===h);
        assert.notEqual(slot,undefined);const offset=slot*24+vert*12;
        expected=Buffer.from(new Uint8Array(memory.buffer,BASE.SCROLL_TABLE,REGIONS.SCROLL_TABLE.size));
        expected.writeInt32LE(min,offset+4);expected.writeInt32LE(max,offset+8);
      }
      trace.length=0;e.guest_write16(data+0x72,i+1);advance(i+2);
      try{
        assert.equal(get(0x20),get(0x22),'Pascal SP');
        assert.deepEqual([get(0x24),get(0x26),get(0x28),get(0x2a)],[0x5a5a,0x6b6b,0x7c7c,0x4d4d],'nonvolatiles');
        for(let o=0x80;o<0xa0;o++)assert.equal(e.guest_read8(data+o),0xa5,'data canary');
        if(t.expected.invalid){assert.deepEqual(snapshot(),before,'invalid shared handler no state mutation');
          assert.deepEqual(trace,[],'invalid has no host reads or repaint');assert.equal(get(0x30),1,'INHERITED Win16 bridge forces result=1 after shared failure');}
        if(t.expected.created){assert(get(t.expected.created));
          const added=Object.keys(renderer.windows).filter(h=>!oldHandles.includes(h));assert.equal(added.length,1);
          handles[t.expected.created]=Number(added[0]);}
        if(t.expected.range){assert.equal(get(0x30),1,'existing bridge result');
          assert.deepEqual(Buffer.from(memory.buffer,BASE.SCROLL_TABLE,REGIONS.SCROLL_TABLE.size),expected,
            'actual bridge sign-extends WORD inputs; only literal selected range changes');
          assert.deepEqual(trace,[],'INHERITED Win16 bridge arg4=0 suppresses redraw');
          const after=snapshot();
          regionNames.forEach((name,j)=>{if(name!=='SCROLL_TABLE')assert.equal(after[j],before[j],name);});
        }
        if(t.expected.copy){
          const expected=Buffer.alloc(16,0xa5);
          expected.writeUInt16LE(t.expected.wordMin,4);expected.writeUInt16LE(t.expected.wordMax,8);
          const actual=Buffer.from(Array.from({length:16},(_,j)=>e.guest_read8(data+0xb0+j)));
          assert.deepEqual(actual,expected,'existing USER.65 WORD narrowing and copy canaries');
          assert.deepEqual(snapshot(),before);assert.deepEqual(trace,[]);
        }
        if(t.expected.destroyed)assert.equal(Object.keys(renderer.windows).length,0);
        console.log('PASS Win16 '+t.name);
      }catch(error){failed++;console.error('FAIL Win16 '+t.name+'\n'+error.stack);}
    }
    assert.equal(Object.keys(renderer.windows).length,0);
    console.log(JSON.stringify({win16:true,passed:steps.length-failed,failed,cleanup:true}));assert.equal(failed,0);
  }finally{if(hostCtx.stopAudio)hostCtx.stopAudio();}
}
(process.argv.includes('--win16')?runWin16():run()).catch(error=>{console.error(error.stack||error);process.exitCode=1;});
