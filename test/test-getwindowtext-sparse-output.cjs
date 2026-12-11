'use strict';

// Regression: separately backed, valid caller output pages.
// Verbatim public handlers, title storage, Button WM_GETTEXT/dispatcher,
// packed PTE translation and guest scalar writes; real JS host fallback.
// Inactive Button paint/input/etc. calls are fail-fast imports, not emulated.
// Allocator, single-thread registry locks/reset, and byte decoding are seams.
// Expected titles are ASCII; decoding corrupt bytes remains nontrapping.
// Internal heap allocations are contiguous arena extents in production. The
// historical unaligned, non-affine splitHeap seam is not that contract; it
// remains recorded in the investigation evidence, not a production oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowtexta
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindowtextw
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {sourceFunction} = require('./wat-source-function');
const {compile} = require('../tools/watx');
const {createWindowHost} = require('../lib/host-window');
const root = path.resolve(__dirname, '..');
const files = ['src/03-registers.wat', 'src/09a-handlers1-user.wat',
  'src/09a5b-handlers-window-late.wat', 'src/09a5c-handlers-wide.wat', 'src/09c0-window-table.wat',
  'src/09c3-controls.wat', 'src/09c3-controls0-basic-wndprocs.wat', 'src/10-helpers.wat'];
function closure(read = p => fs.readFileSync(path.join(root,p),'utf8')) {
  const inputs = new Map(), sources = files.map(p => {const s=read(p); inputs.set(p,s); return s;});
  const functions = new Map(), seams = new Map();
  const signatures = {
    heap_alloc:'(param i32) (result i32)', heap_free:'(param i32)',
    host_get_window_text:'(param i32 i32 i32) (result i32)',
    host_get_window_text_length:'(param i32) (result i32)',
    host_get_window_info:'(param i32 i32) (result i32)',
    // This closure tests stored titles and native Button text. Executable
    // custom procedures and encoding temporaries run in the full-module test.
    wnd_send_message:'(param i32 i32 i32 i32) (result i32)',
    wmsg_narrow_in:'(param i32 i32 i32 i32) (result i32)',
    wmsg_widen_out:'(param i32 i32 i32 i32)',
    wide_to_ansi:'(param i32 i32 i32) (result i32)',
    lock_wnd_acquire:'', lock_wnd_release:'', wnd_slot_reset:'(param i32)',
    wnd_z_init_slot:'(param i32)', uop_win_bump:'',
    host_shared_heap:'(param i32 i32 i32 i32 i32) (result i32)',
    g2w_miss:'(param i32) (result i32)', gps_lazy_access:'(param i32 i32)',
    writer_check:'(result i32)', code_write_hit:'(param i32 i32)',
    page_watch_write_one:'(param i32)', page_watch_write:'(param i32 i32)',
    native_store_note:'(param i32 i32 i32)', invalidate_code_write:'(param i32 i32)',
    uwc_bulk_note:'(param i32 i32)', host_log_i32:'(param i32)',
    resolve_code_page:'(param i32) (result i32)',
    ansi_char_decode:'(param i32 i32 i32) (result i32)',
  };
  const active = new Set(['handle_GetWindowTextA','handle_GetWindowTextW','window_text_ansi',
    'title_table_set','title_table_get_ptr','title_table_get_len','title_table_reset_slot',
    'control_wndproc_dispatch','button_wndproc','wnd_get_state_ptr','wnd_set_state_ptr','wnd_get_style',
    'btn_text_ptr','btn_text_len','btn_set_text_ptr','btn_set_text_len',
    'guest_page_publish_range','wnd_table_set','ctrl_table_set', 'ctrl_table_get_class',
    'wnd_record_addr','wnd_table_find','g2w','g2w_slow','guest_page_translate',
    'guest_pte_addr','guest_pte_pack','guest_pte_backing','guest_pte_is_present',
    'guest_pte_protect','gl8','gs8','gs16','gs16_slow','memcpy',
    'ansi_to_wide','ansi_to_wide_cp','guest_span_in','guest_span_writeback',
    'guest_span_release','guest_span_is_copy','g2w_affine_span']);
  function signature(name) {
    if(name in signatures) return signatures[name];
    // Read declarations only for inactive imports; compile no other closure.
    for(const file of fs.readdirSync(path.join(root,'src')).filter(n=>/\.wat$/.test(n))) {
      const p='src/'+file, s=inputs.get(p) ?? read(p);
      const m = new RegExp('\\(func \\$'+name+'(?=[\\s(])').exec(s);
      if(!m) continue;
      inputs.set(p,s);
      const head=s.slice(m.index+m[0].length).match(/^(?:\s*\((?:param|result|export)\b[^)]*\))*/)[0];
      return [...head.matchAll(/\((?:param|result)\b[^)]*\)/g)].map(m=>m[0]).join(' ');
    }
    throw Error('Missing import declaration '+name);
  }
  function add(name, inactive=false) {
    if(functions.has(name)||seams.has(name)) return;
    if(name in signatures || (inactive&&!active.has(name))) {seams.set(name,signature(name)); return;}
    const source=sources.find(s=>new RegExp('\\(func \\$'+name+'(?=[\\s(])').test(s));
    if(!source) throw Error('Missing production dependency '+name);
    const text=sourceFunction(source,name); functions.set(name,text);
    for(const m of text.matchAll(/\(call \$(\w+)/g))
      add(m[1],name==='button_wndproc'||name==='control_wndproc_dispatch');
  }
  for(const name of ['handle_GetWindowTextA','handle_GetWindowTextW','title_table_set',
    'title_table_reset_slot','guest_page_publish_range','wnd_table_set','ctrl_table_set',
    'wnd_set_state_ptr','btn_set_text_ptr','btn_set_text_len','g2w_slow']) add(name);
  const macroStart=sources[0].indexOf('(defmacro (g2w-fast');
  const macro=sources[0].slice(macroStart,sources[0].indexOf('\n  (func $g2w ',macroStart));
  const body=[...functions.values()].join('\n');
  // Keep the translator's current production initialization, including the
  // unbound stable-view publication protocol used by this single instance.
  const declarations = sources[0].split('\n').filter(line =>
    /^  \(global \$(?:g2w_direct_end |g2w_hole_end |hx_)/.test(line)).join('\n');
  const constants={reg_base:256,image_base:0x400000,GUEST_BASE:0x10000,
    NULL_SENTINEL:240,GUEST_PAGE_TABLE:0x400000,GUEST_PTE_PRESENT:0x800,
    GUEST_PTE_PROTECT_MASK:0x7ff,DIB_GUEST_BASE:0x50000000,DIB_GUEST_CAPACITY:0x1000,
    DIB_BACKING_BASE:0x1f0000,CODE_PAGE_BITMAP:0xc0000,WRITER_SESSION:0xc3000,
    WND_RECORDS:0xd0000,WND_CLASS_SLOT_TABLE:0xd1000,WND_THREAD_TABLE:0xd2000,
    CONTROL_TABLE:0xd3000,TITLE_TABLE:0xd4000,SHARED_COUNTERS:0xd5000,
    WNDPROC_BUILTIN:0xfffe0001,
    MAX_WINDOWS:16,current_thread_id:1,last_error:0,GUEST_SPAN_SCRATCH:0x90000,
    GUEST_SPAN_SCRATCH_SIZE:0x4000,wnd_find_hint0:-1,wnd_find_hint1:-1};
  const globals=new Set([...body.matchAll(/\(global\.(?:get|set) \$(\w+)/g)].map(m=>m[1]));
  for(const n of Object.keys(constants)) globals.add(n);
  const layouts=['WndRecord','ButtonState'].map(n=>{
    const s=sources.find(s=>s.includes('(layout '+n));
    const start=s.indexOf('(layout '+n); let depth=0;
    for(let i=start;i<s.length;i++) {if(s[i]==='(')depth++; if(s[i]===')'&&--depth===0)return s.slice(start,i+1);}
    throw Error('layout '+n);
  });
  const wat=`${[...seams].map(([n,s])=>`(import "seam" "${n}" (func $${n} ${s}))`).join('\n')}
    (memory 128 128 shared) (export "memory" (memory 0))
    (region.declare-fixed $DIRECT_WINDOW (base 0) (size 524288) (align 4096))
    (region.declare-fixed $GPS_LAZY (base 720896) (size 16) (align 8))
    (region.declare-fixed $WND_LOOKUP_RETIRED (base 917504) (size 16) (align 8))
    ${layouts.join('\n')}
    ${declarations}
    ${[...globals].filter(n=>!declarations.includes(`(global $${n} `)).map(n=>`(global $${n} (mut i32) (i32.const ${constants[n]??0}))`).join('\n')}
    (export "last_error" (global $last_error))
    ${macro} ${body}
    ${Object.entries({a:'handle_GetWindowTextA',w:'handle_GetWindowTextW',map:'guest_page_publish_range',
      create:'wnd_table_set',control:'ctrl_table_set',state:'wnd_set_state_ptr',
      text:'btn_set_text_ptr',length:'btn_set_text_len',title:'title_table_set',
      clear:'title_table_reset_slot',find:'wnd_table_find',translate:'g2w'}).map(([e,n])=>`(export "${e}" (func $${n}))`).join('\n')}`;
  const compiled=compile(wat,new Map(),{mode:'production'});
  assert(compiled.wasmBinary,'tiny closure compiled');
  return {wat,bytes:compiled.wasmBinary,functions:Object.fromEntries(functions),
    seams:Object.fromEntries(seams),inputs:[...inputs.keys()],
    inputSHA256:Object.fromEntries([...inputs].map(([p,s])=>[p,createHash('sha256').update(s).digest('hex')]))};
}
function run(artifacts,read) {
  const tiny=closure(read), module=new WebAssembly.Module(tiny.bytes), cases=[],calls=[];
  const check=(name,action)=>{try {action(); cases.push({name,pass:true});}
    catch(error) {cases.push({name,pass:false,error:error.stack});}};
  function fixture() {
    let e, next=0, failAllocation=false, hostCalls=0;
    const live=new Map(), allocationSizes=[], freed=[];
    const seam=Object.fromEntries(Object.keys(tiny.seams).map(n=>[n,()=>{throw Error('Inactive fixture service '+n);} ]));
    for(const n of ['lock_wnd_acquire','lock_wnd_release','wnd_slot_reset','wnd_z_init_slot',
      'uop_win_bump','page_watch_write_one','page_watch_write','invalidate_code_write']) seam[n]=()=>{};
    seam.heap_alloc=size=>{assert(size>0&&size<=0x200000); allocationSizes.push(size);
      if(failAllocation)return 0;
      const p=next++===0?0x420000:0x430000;
      assert(!live.has(p)); live.set(p,size); return p;};
    seam.heap_free=p=>{assert(live.has(p),'free live allocation');live.delete(p);freed.push(p);};
    seam.resolve_code_page=()=>1252;
    seam.ansi_char_decode=(cp,p)=>0x10000|bytes[e.translate(p)];
    seam.host_get_window_text=(...args)=>{hostCalls++;return host.get_window_text(...args);};
    seam.host_get_window_text_length=h=>host.get_window_text_length(h);
    seam.host_get_window_info=(h,key)=>host.get_window_info(h,key);
    e=new WebAssembly.Instance(module,{seam}).exports;
    const bytes=new Uint8Array(e.memory.buffer),view=new DataView(e.memory.buffer);
    const host=createWindowHost({getMemory:()=>e.memory.buffer,renderer:{windows:{
      [0x20001]:{title:'Host title'},[0x20003]:{title:'H'.repeat(20000)}}}},{}).imports;
    for(let i=0;i<34;i++) for(const [g,b]of [[0x20000000,0x100000],[0x30000000,0x180000]])
      assert.equal(e.map(g+i*4096,4096,b+i*8192,4),1);
    assert.notEqual(e.translate(0x20000fff)+1,e.translate(0x20001000));
    // Populate actual USER title storage via its production owning setter.
    bytes.set(Buffer.from('Local title\0'),0x20000);
    // A stored title without executable guest code uses the builtin marker.
    e.create(0x10001,0xfffe0001);e.title(0x10001,0x20000,11);
    e.create(0x10002,0xffff0002);e.control(e.find(0x10002),1,11);
    // The creation/input/paint lanes are outside this closure. Set up the
    // real ButtonState using production setters; GETTEXT reads it verbatim.
    e.state(0x10002,0x410000);bytes.fill(0,0x20000,0x20044);
    bytes.set(Buffer.from('Button text\0'),0x21000);
    e.text(0x20000,0x411000);e.length(0x20000,11);
    const retained=new Map(live);
    return {e,bytes,view,retained,live,allocationSizes,freed,
      fail:()=>{failAllocation=true;},counts:()=>({hostCalls}),
      cleanup:()=>{e.clear(e.find(0x10001));assert.equal(live.size,0);}};
  }
  for(const [hwnd,title]of [
    [0x10001,'Local title'],[0x10002,'Button text'],[0x20001,'Host title'],[0x20002,'']]) {
    const f=fixture(),{e,bytes,view}=f;
    for(const kind of ['a','w'])for(const offset of [4080,4094,4095])for(const cap of new Set([-1,0,1,2,5,title.length,title.length+1,32,32768])) {
      check(`${kind} hwnd=${hwnd.toString(16)} offset=${offset} cap=${cap}`,()=>{
        const width=kind==='a'?1:2,count=cap>0?Math.min(title.length,cap-1):0;
        const expected=cap>0?Buffer.from(title.slice(0,count)+'\0',kind==='a'?'latin1':'utf16le'):Buffer.alloc(0);
        const outputs=[];
        for(const base of [0x450000,0x20000000]) {
          const out=base+offset;
          bytes.fill(0xa7,0x100000,0x144000);bytes.fill(0xb9,0x180000,0x1c4000);
          for(let i=-8;i<Math.max(cap*width,0)+8;i++) bytes[e.translate(out+i)]=0xcc;
          const guards=[],stageGuards=[];
          for(let i=0;i<34;i++){
            guards.push(bytes.slice(0x101000+i*8192,0x102000+i*8192));
            stageGuards.push(bytes.slice(0x181000+i*8192,0x182000+i*8192));
          }
          for(let i=0;i<8;i++)view.setUint32(256+i*4,0x55000000+i,true);
          view.setUint32(272,0x430000,true);
          e.last_error.value=0x1234;
          const beforeCalls=f.counts().hostCalls;e[kind](hwnd,out,cap,0,0,0);
          calls.push({kind,hwnd,sparse:base===0x20000000,offset,cap,
            returned:view.getUint32(256,true),expected:count,esp:view.getUint32(272,true),
            actual:Array.from({length:expected.length},(_,i)=>bytes[e.translate(out+i)]),
            expectedBytes:[...expected],hostCalls:f.counts().hostCalls-beforeCalls,
            scratchReleased:f.live.size===f.retained.size&&[...f.live].every(([p,n])=>f.retained.get(p)===n),
            outputNeighborIntact:guards.every((g,i)=>Buffer.from(bytes.slice(0x101000+i*8192,0x102000+i*8192)).equals(g)),
            stageNeighborIntact:stageGuards.every((g,i)=>Buffer.from(bytes.slice(0x181000+i*8192,0x182000+i*8192)).equals(g))});
          assert.equal(view.getUint32(256,true),count,'EAX');
          assert.equal(e.last_error.value,0x1234,'last error preserved');
          assert.equal(view.getUint32(272,true),0x430010,'stdcall ESP');
          for(const i of [1,2,3,5,6,7])assert.equal(view.getUint32(256+i*4,true),0x55000000+i,'other register');
          const actual=Buffer.from(Array.from({length:expected.length},(_,i)=>bytes[e.translate(out+i)]));
          assert.deepEqual(actual,expected,'contents and terminator');
          for(let i=-8;i<Math.max(cap*width,0)+8;i++)if(i<0||i>=expected.length)assert.equal(bytes[e.translate(out+i)],0xcc,'caller canary');
          for(let i=0;i<34;i++)assert.deepEqual(bytes.slice(0x101000+i*8192,0x102000+i*8192),guards[i],'physical neighbor');
          for(let i=0;i<34;i++)assert.deepEqual(bytes.slice(0x181000+i*8192,0x182000+i*8192),stageGuards[i],'physical scratch neighbor');
          if(cap>0)assert.equal(f.counts().hostCalls-beforeCalls,hwnd===0x20001?1:0,'only admitted host window reads host text');
          assert.deepEqual(f.live,f.retained,'scratch allocations released');outputs.push(actual);
        }
        assert.deepEqual(outputs[0],outputs[1],'contiguous vs split');
      });
    }
    check(`cleanup retained title hwnd=${hwnd}`,()=>f.cleanup());
  }
  for(const cap of [1,32,32768])check(`W allocation failure split initial terminator cap=${cap}`,()=>{
    const f=fixture(),{e,bytes,view}=f,out=0x20000fff;f.fail();
    bytes.fill(0xa7,0x100000,0x104000);for(let i=-4;i<8;i++)bytes[e.translate(out+i)]=0xcc;
    const neighbor=bytes.slice(0x101000,0x102000);view.setUint32(272,0x430000,true);
    e.w(0x10001,out,cap,0,0,0);assert.equal(view.getUint32(256,true),0);
    assert.equal(view.getUint32(272,true),0x430010);
    assert.equal(bytes[e.translate(out)],0);assert.equal(bytes[e.translate(out+1)],0);
    for(let i=-4;i<8;i++)if(i<0||i>=2)assert.equal(bytes[e.translate(out+i)],0xcc);
    assert.deepEqual(bytes.slice(0x101000,0x102000),neighbor);assert.deepEqual(f.live,f.retained);f.cleanup();
  });
  // Window titles have no GetClassName-style 256-character contract limit.
  // In particular a span-arena-only candidate must handle more than 16 KiB.
  for(const kind of ['a','w'])for(const sparse of [false,true])
    for(const cap of [256,20000,20001,32768])check(`${kind} host length=20000 sparse=${sparse} cap=${cap}`,()=>{
      const f=fixture(),{e,bytes,view}=f,out=(sparse?0x20000000:0x450000)+4095;
      const width=kind==='a'?1:2,count=Math.min(20000,cap-1);
      bytes.fill(0xa7,0x100000,0x144000);
      for(let i=-8;i<cap*width+8;i++)bytes[e.translate(out+i)]=0xcc;
      const guards=[];for(let i=0;i<34;i++)guards.push(bytes.slice(0x101000+i*8192,0x102000+i*8192));
      view.setUint32(272,0x430000,true);e[kind](0x20003,out,cap,0,0,0);
      assert.equal(view.getUint32(256,true),count,'long title count');assert.equal(view.getUint32(272,true),0x430010);
      const expected=Buffer.from('H'.repeat(count)+'\0',kind==='a'?'latin1':'utf16le');
      for(let i=-8;i<cap*width+8;i++)assert.equal(bytes[e.translate(out+i)],
        i>=0&&i<expected.length?expected[i]:0xcc,`long output byte ${i}`);
      for(let i=0;i<34;i++)assert.deepEqual(bytes.slice(0x101000+i*8192,0x102000+i*8192),guards[i],'long physical neighbor');
      assert.deepEqual(f.live,f.retained,'long scratch freed');f.cleanup();
    });
  for(const kind of ['a','w'])check(`${kind} oversized short-title capacity=32768: staging bounded by text`,()=>{
    const f=fixture(),{e,allocationSizes}=f;allocationSizes.length=0;
    e[kind](0x20001,0x450000,32768,0,0,0);
    assert(allocationSizes.every(n=>n<=11),'short title must not allocate caller capacity');
    assert.deepEqual(f.live,f.retained);f.cleanup();
  });
  for(const kind of ['a','w'])for(const cap of [-1,0,1,32768])check(`${kind} NULL output cap=${cap}`,()=>{
    const f=fixture(),{e,bytes,view}=f;
    bytes.fill(0xcc,232,248);view.setUint32(272,0x430000,true);
    const sizes=f.allocationSizes.length;e.last_error.value=0x1234;
    e[kind](0x10002,0,cap,0,0,0);
    assert.equal(view.getUint32(256,true),0);assert.equal(view.getUint32(272,true),0x430010);
    assert.equal(e.last_error.value,0x1234);assert.deepEqual(Buffer.from(bytes.slice(232,248)),Buffer.alloc(16,0xcc));
    assert.equal(f.allocationSizes.length,sizes,'no allocation for NULL output');
    assert.deepEqual(f.live,f.retained);f.cleanup();
  });
  for(const cap of [1,32,32768])check(`A allocation failure writes only terminator cap=${cap}`,()=>{
    const f=fixture(),{e,bytes,view}=f,out=0x20000fff;f.fail();
    for(let i=-4;i<8;i++)bytes[e.translate(out+i)]=0xcc;
    view.setUint32(272,0x430000,true);e.last_error.value=0x1234;
    e.a(0x20001,out,cap,0,0,0);assert.equal(view.getUint32(256,true),0);
    assert.equal(view.getUint32(272,true),0x430010);assert.equal(e.last_error.value,0x1234);
    for(let i=-4;i<8;i++)assert.equal(bytes[e.translate(out+i)],i===0?0:0xcc);
    assert.deepEqual(f.live,f.retained);f.cleanup();
  });
  const summary={pass:cases.filter(c=>c.pass).length,fail:cases.filter(c=>!c.pass).length,cases};
  if(artifacts){fs.mkdirSync(artifacts,{recursive:true});fs.writeFileSync(path.join(artifacts,'tiny.wat'),tiny.wat);
    fs.writeFileSync(path.join(artifacts,'tiny.wasm'),tiny.bytes);fs.writeFileSync(path.join(artifacts,'checks.json'),JSON.stringify(summary,null,2));
    fs.writeFileSync(path.join(artifacts,'calls.json'),JSON.stringify(calls,null,2));
    fs.writeFileSync(path.join(artifacts,'closure.json'),JSON.stringify({inputs:tiny.inputs,inputSHA256:tiny.inputSHA256,
      functions:Object.keys(tiny.functions),seams:tiny.seams},null,2));}
  console.log(`GetWindowText sparse output: ${summary.pass} PASS ${summary.fail} FAIL`);
  for(const c of cases.filter(c=>!c.pass).slice(0,4))console.error(c.name+'\n'+c.error);
  return {...summary,tiny};
}
if(require.main===module){const result=run(process.argv[2]);process.exitCode=result.fail?1:0;}
module.exports={run,closure,files};
