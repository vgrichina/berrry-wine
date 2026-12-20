'use strict';

// Tiny, verbatim production closures only; never compiles/boots the full module.
// Real public handlers, packed PTE publisher/translator, scalar memory helpers,
// window registry, parent walk, client rectangles and signed child geometry.
// Real host get_window_rect reads fixture renderer records for top levels.
// Seams: single-thread locks/slot reset/Z init, inactive fault/GPU/code/writer/
// watch services and DC clip refresh. Valid committed pages only; no mirroring,
// invalid HWND policy, Windows oracle, full dispatcher or CPU integration claim.
// Contracts (read before editing):
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-clienttoscreen
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-screentoclient
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict');
const {sourceFunction} = require('./wat-source-function');
const {compile} = require('../tools/watx');
const {supply, form} = require('./helpers/wat-closure-fixture');
const {createHash} = require('node:crypto');
const {createWindowHost} = require('../lib/host-window');
const root = path.resolve(__dirname, '..');
const files = ['src/03-registers.wat', 'src/09a-handlers1-user.wat',
  'src/09a-handlers4-late.wat', 'src/09c0-window-table.wat',
  'src/09c3-controls.wat', 'src/10-helpers.wat', 'src/09a-handlers.wat'];
function closure(read = p => fs.readFileSync(path.join(root,p),'utf8'), {tailCalls = true, setupControls = false} = {}) {
  const sources = files.map(read), functions = new Map();
  const seams = {
    host_get_window_rect:'(param i32 i32)', lock_wnd_acquire:'', lock_wnd_release:'',
    host_map_window_points_nc:'(param i32 i32) (result i32)',
    wnd_slot_reset:'(param i32)', wnd_z_init_slot:'(param i32)', uop_win_bump:'',
    gdi_refresh_window_dc_system_clips:'',
    host_shared_heap:'(param i32 i32 i32 i32 i32) (result i32)',
    g2w_miss:'(param i32) (result i32)', gps_lazy_access:'(param i32 i32)',
    writer_check:'(result i32)', code_write_hit:'(param i32 i32)',
    page_watch_write_one:'(param i32)', page_watch_write:'(param i32 i32)',
    native_store_note:'(param i32 i32 i32)', invalidate_code_write:'(param i32 i32)',
    hx_writer_enter:'(result i32)', hx_writer_leave:'(result i32)',
  };
  function add(name) {
    if(functions.has(name) || name in seams) return;
    const source = sources.find(s => new RegExp('\\(func \\$'+name+'[\\s(]').test(s));
    if(!source) throw Error('Missing production dependency '+name);
    const text=sourceFunction(source,name); functions.set(name,text);
    for(const m of text.matchAll(/\(call \$(\w+)/g)) add(m[1]);
  }
  const exports = {cts:'handle_ClientToScreen', stc:'handle_ScreenToClient',
    map:'guest_page_publish_range', translate:'g2w', create:'wnd_table_set',
    parent:'wnd_set_parent', style:'wnd_set_style', client:'client_rect_set',
    geom:'ctrl_geom_set', find:'wnd_table_find', ox:'wnd_client_screen_x', oy:'wnd_client_screen_y'};
  for(const name of [...Object.values(exports),'gl32','gs32','g2w_slow']) add(name);
  const macroStart=sources[0].indexOf('(defmacro (g2w-fast');
  const macro=sources[0].slice(macroStart,sources[0].indexOf('\n  (func $g2w ',macroStart));
  const layouts = [sources[3].match(/\(layout WndRecord[\s\S]*?\(field state_ptr i32\)\)/)[0],
    sources[6].match(/\(layout Point[\s\S]*?\(field y i32\)\)/)[0]];
  const constants={reg_base:256,image_base:0x400000,GUEST_BASE:0x10000,
    NULL_SENTINEL:240,GUEST_PAGE_TABLE:0x400000,GUEST_PTE_PRESENT:0x800,GUEST_PTE_PROTECT_MASK:0x7ff,
    DIB_GUEST_BASE:0x50000000,DIB_GUEST_CAPACITY:0x1000,DIB_BACKING_BASE:0x1f0000,
    CODE_PAGE_BITMAP:0xc0000,WRITER_SESSION:0xc3000,native_store_on:0,fault_sync_epoch:0,
    WND_RECORDS:0xd0000,WND_THREAD_TABLE:0xd1000,MAX_WINDOWS:16,current_thread_id:1,
    CLIENT_RECT:0xd2000,CONTROL_GEOM:0xd3000,WINDOW_RECT_SCRATCH:0xd4000,
    // Normal-image direct bounds; publication remains the real never-bound
    // protocol. Inactive writer/observer services must never be reached.
    g2w_direct_end:262144,g2w_hole_end:262144,hx_control:0,hx_retired:0,
    virtual_leak_small_releases:0,virtual_leak_this_call:0,
    selective_watch_on:0,uop_census:0};
  const body=`${Object.entries(seams).map(([n,s])=>`(import "seam" "${n}" (func $${n} ${s}))`).join('\n')}
    (memory 128 128 shared) (export "memory" (memory 0))
    (region.declare-fixed $DIRECT_WINDOW (base 0) (size 262144) (align 4096))
    (region.declare-fixed $GPS_LAZY (base 720896) (size 16) (align 8))
    ${layouts.join('\n')}
    ${Object.entries(constants).map(([n,v])=>`(global $${n} i32 (i32.const ${v}))`).join('\n')}
    (global $hx_ticket i64 (i64.const 0))
    ${Object.entries({wnd_find_hint0:-1,wnd_find_hint1:-1,eip_redirected:0}).map(([n,v])=>`(global $${n} (mut i32) (i32.const ${v}))`).join('\n')}
    ${macro}
    ${[...functions.values()].join('\n')}
    ${Object.entries(exports).map(([e,n])=>`(export "${e}" (func $${n}))`).join('\n')}`;
  // Keep the original 128-page fixture and caller/backing/PTE arenas. Supply
  // maintained production globals, including the default-off miss observer.
  // Any future region dependency must fit above the entire packed PTE table.
  const support=supply(body,{regionTop:128*65536,regionFloor:constants.GUEST_PAGE_TABLE + (2**20)*4});
  const wat=body+'\n'+support;
  const options={mode:'production',tailCalls};
  if(setupControls) {
    const missingGlobal=form(support,support.indexOf('(global $miss_note_left '));
    const noGlobal=compile(body+'\n'+support.replace(missingGlobal,''),new Map(),options);
    assert(!noGlobal.success && /Unknown global '\$miss_note_left'/.test(noGlobal.error),noGlobal.error);
    const noHelper=compile(wat.replace(functions.get('guest_page_translate'),''),new Map(),options);
    assert(!noHelper.success && /Unknown function '\$guest_page_translate'/.test(noHelper.error),noHelper.error);
    const noMemory=compile(wat.replace('(memory 128 128 shared)','(memory 0 128 shared)'),new Map(),options);
    assert(!noMemory.success && /past the .*initial memory/.test(noMemory.error),noMemory.error);
  }
  const compiled=compile(wat,new Map(),options);
  assert(compiled.wasmBinary,'tiny closure compiled');
  return {wat,bytes:compiled.wasmBinary,functions:Object.fromEntries(functions)};
}
function run(artifacts,read,options = {}) {
  const tiny=closure(read,options), module=new WebAssembly.Module(tiny.bytes), cases=[];
  console.log(JSON.stringify({phase:'tiny current-source',tailCalls:options.tailCalls!==false,
    moduleSha256:createHash('sha256').update(tiny.bytes).digest('hex')}));
  const check=(name,action)=>{try {action();cases.push({name,pass:true});}
    catch(error){cases.push({name,pass:false,error:error.stack});}};
  function fixture(sign) {
    const fail=()=>{throw Error('Inactive fixture service invoked');}, noop=()=>{};
    let e,host,hostCalls=0;
    const seam={host_get_window_rect:(...args)=>{hostCalls++; return host(...args);},
      host_map_window_points_nc:fail, // This tiny fixture contains local HWNDs only.
      lock_wnd_acquire:noop,lock_wnd_release:noop,wnd_slot_reset:noop,wnd_z_init_slot:noop,
      uop_win_bump:fail,gdi_refresh_window_dc_system_clips:noop,
      host_shared_heap:fail,g2w_miss:fail,gps_lazy_access:fail,writer_check:fail,
      code_write_hit:fail,page_watch_write_one:noop,page_watch_write:noop,
      native_store_note:fail,invalidate_code_write:noop,hx_writer_enter:fail,hx_writer_leave:fail};
    e=new WebAssembly.Instance(module,{seam}).exports;
    const bytes=new Uint8Array(e.memory.buffer),view=new DataView(e.memory.buffer);
    host=createWindowHost({getMemory:()=>e.memory.buffer,
      renderer:{windows:{[0x10001]:{x:sign*211,y:sign*307,w:640,h:480}}}},{}).imports.get_window_rect;
    const windows=[{h:0x10001,p:0,x:0,y:0,l:5,t:23},
      {h:0x10002,p:0x10001,x:-37,y:61,l:3,t:7},
      {h:0x10003,p:0x10002,x:83,y:-109,l:-2,t:4}];
    for(const w of windows) {e.create(w.h,0);e.parent(w.h,w.p);e.style(w.h,w.p?0x40000000:0);
      e.geom(e.find(w.h),w.x,w.y,300,200);e.client(w.h,w.l,w.t,300,200);}
    for(let i=0;i<windows.length;i++) {
      const w=windows[i], parent=i?windows[i-1]:null;
      w.origin=[(parent?parent.origin[0]+w.x:sign*211)+w.l,
        (parent?parent.origin[1]+w.y:sign*307)+w.t];
      assert.deepEqual([e.ox(w.h),e.oy(w.h)],w.origin,'actual nested origin');
    }
    const mappings=[{name:'direct',guest:0x410000,a:0x20000,b:0x21000},
      {name:'packed-contiguous',guest:0x20000000,a:0x100000,b:0x101000},
      {name:'packed-separated',guest:0x21000000,a:0x120000,b:0x140000},
      {name:'packed-reverse',guest:0x22000000,a:0x180000,b:0x160000}];
    for(const m of mappings) if(m.name!=='direct') {
      assert.equal(e.map(m.guest,4096,m.a,4),1);assert.equal(e.map(m.guest+4096,4096,m.b,4),1);
      assert.equal(e.translate(m.guest),m.a);assert.equal(e.translate(m.guest+4096),m.b);
      // Real packed publisher, with independently known backing pages. These
      // are caller pages, never a split of an internal allocator's storage.
      for(const [g,b] of [[m.guest,m.a],[m.guest+4096,m.b]]) {
        assert.equal(view.getUint32(0x400000+(g>>>12)*4,true),b|0x800|4,'packed RW PTE');
        assert.equal(e.translate(g+4095),b+4095,'whole page translation');
      }
    }
    return {e,bytes,view,windows,mappings,hostCount:()=>hostCalls};
  }
  for(const sign of [1,-1]) {
    const f=fixture(sign),{e,bytes,view,windows,mappings}=f;
    for(const w of windows) for(const m of mappings) for(const offset of [16,4088,4089,4090,4091,4092,4093,4094,4095])
      for(const point of [[123456,-654321],[-912345,712345],[0x7ffffffe,-2147483647]])
      for(const order of [['cts'],['stc'],['cts','stc'],['stc','cts']]) {
        const label=`${m.name} sign=${sign} hwnd=${w.h.toString(16)} offset=${offset} p=${point} ${order.join('/')}`;
        // Full backing pages plus complete physical neighbor pages on either
        // side, including the physically contiguous location a bad load/store
        // reaches. Expected bytes are built using fixture mapping, not g2w.
        const ranges=m.a+4096===m.b?[[m.a-4096,m.b+8192]]:
          [[m.a-4096,m.a+8192],[m.b-4096,m.b+8192]];
        for(const [a,b] of ranges) for(let j=a;j<b;j++) bytes[j]=(j*29+(j>>>8)+0xa7)&255;
        const physical=i=>i<4096?m.a+i:m.b+i-4096;
        const out=m.guest+offset;
        let value=point.slice();
        function put(v) {const buf=Buffer.alloc(8);buf.writeInt32LE(v[0],0);buf.writeInt32LE(v[1],4);
          for(let j=0;j<8;j++) bytes[physical(offset+j)]=buf[j];}
        put(value);
        for(const api of order) {
          const before=ranges.map(([a,b])=>bytes.slice(a,b));
          const direction=api==='cts'?1:-1;
          value=value.map((v,i)=>(v+direction*w.origin[i])|0);
          const wanted=Buffer.alloc(8);wanted.writeInt32LE(value[0],0);wanted.writeInt32LE(value[1],4);
          const expected=before.map(b=>b.slice());
          for(let j=0;j<8;j++) {const p=physical(offset+j);
            for(let k=0;k<ranges.length;k++) if(p>=ranges[k][0]&&p<ranges[k][1]) expected[k][p-ranges[k][0]]=wanted[j];}
          const registerBefore=[];
          for(let i=0;i<32;i++) {const v=i===4?0x430000:0x55000000+i;registerBefore.push(v);view.setUint32(256+i*4,v,true);}
          const calls=f.hostCount();e[api](w.h,out,0xdead,0xbeef,0xabcd,0xfeed);
          check(`${label} ${api} BOOL/ESP/registers/origin calls`,()=>{
            assert.equal(view.getUint32(256,true),1,'BOOL');
            assert.equal(view.getUint32(272,true),0x43000c,'ESP+12');
            for(let i=1;i<32;i++) if(i!==4) assert.equal(view.getUint32(256+i*4,true),registerBefore[i],`register bank word ${i}`);
            assert.equal(f.hostCount()-calls,2,'actual origin helpers reach top-level twice');
          });
          check(`${label} ${api} POINT`,()=>assert.deepEqual(
            Buffer.from(Array.from({length:8},(_,j)=>bytes[physical(offset+j)])),wanted));
          check(`${label} ${api} all guest/backing/physical-neighbor bytes`,()=>{
            for(let k=0;k<ranges.length;k++) assert.equal(Buffer.compare(bytes.slice(...ranges[k]),expected[k]),0,`complete guarded range ${k}`);
          });
        }
      }
  }
  const summary={pass:cases.filter(c=>c.pass).length,fail:cases.filter(c=>!c.pass).length,cases};
  if(artifacts) {fs.mkdirSync(artifacts,{recursive:true});fs.writeFileSync(path.join(artifacts,'tiny.wat'),tiny.wat);
    fs.writeFileSync(path.join(artifacts,'tiny.wasm'),tiny.bytes);fs.writeFileSync(path.join(artifacts,'checks.json'),JSON.stringify(summary,null,2));}
  console.log(`Client/screen POINT: ${summary.pass} PASS ${summary.fail} FAIL`);
  for(const c of cases.filter(c=>!c.pass).slice(0,4)) console.error(c.name+'\n'+c.error);
  return {...summary,tiny};
}
if(require.main===module) {const result=run(process.argv.slice(2).find(a=>!a.startsWith('--')),undefined,
  {tailCalls:!process.argv.includes('--compat'),setupControls:true});process.exitCode=result.fail?1:0;}
module.exports={run,closure,files};
