'use strict';

// Small production closure only. No full module, games or Windows reference.
// Actual registry allocation/reset/removal, owner/style access, show-state byte,
// public ABI, helper, host show_window and renderer showWindow execute here.
// Other slot tables, locks (single thread), queue transport, drawing/resource
// cleanup and paint work are explicit seams; no guest wndproc executes.
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const {sourceFunction} = require('./wat-source-function');
const {compile} = require('../tools/watx');
const {createWindowHost} = require('../lib/host-window');
const {Win98Renderer} = require('../lib/renderer');
const root = path.resolve(__dirname, '..');
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const V = 0x10000000, P = 0x80000000, C = 0x40000000;
const A = 0x10001, B = A+1, H = A+2, O = A+3, U = A+4, K = A+5, N = A+6;
const globals = {reg_base:256, WND_RECORDS:4096, MAX_WINDOWS:16,
  WND_THREAD_TABLE:4608, OWNER_TABLE:4736, SHOW_STATE_TABLE:4864,
  FLASH_TABLE:4928, current_thread_id:1};

function closure(read = f => fs.readFileSync(path.join(root,f),'utf8')) {
  const registry = read('src/09c0-window-table.wat');
  const names = {
    'src/09c0-window-table.wat': ['wnd_record_addr','wnd_table_find','wnd_table_set',
      'wnd_slot_reset','wnd_table_remove','wnd_thread_addr','wnd_thread_reset_slot',
      'wnd_get_style','wnd_set_style','wnd_get_parent','wnd_set_parent',
      'wnd_owner_reset_slot','wnd_get_owner','wnd_set_owner',
      'wnd_owned_popup_forget_owner'],
    'src/09c4-defwndproc.wat': ['wnd_show_state_addr','wnd_show_state_bit_get',
      'wnd_show_state_bit_set','wnd_min_get','wnd_min_set','wnd_max_get','wnd_max_set',
      'wnd_show_sized_get','wnd_show_sized_set'],
    'src/09a5b-handlers-window-late.wat': ['show_owned_popups_core','handle_ShowOwnedPopups'],
  };
  const functions = Object.entries(names).flatMap(([f,ns]) => {
    const text=read(f); return ns.map(n => [n,sourceFunction(text,n)]);
  });
  const layout=registry.match(/\(layout WndRecord[\s\S]*?\(field state_ptr i32\)\)/)[0];
  const hints=['wnd_find_hint0','wnd_find_hint1'].map(n =>
    registry.match(new RegExp(`\\(global \\$${n} \\(mut i32\\) \\(i32.const -1\\)\\)`))[0]);
  const signatures = {};
  for (const n of ['wnd_z_reset_slot','wnd_z_init_slot','wnd_bg_brush_reset_slot',
    'wnd_class_cursor_reset_slot','wnd_class_icon_reset_slot','wnd_class_slot_reset_slot',
    'nc_flags_reset_slot','title_table_reset_slot','client_rect_reset_slot',
    'wnd_region_reset_slot','paint_flag_reset_slot','ctrl_table_reset_slot',
    'richedit_format_reset_slot','wnd_own_dc_reset_slot','wnd_hinstance_reset_slot',
    'menu_data_reset_slot','dialog_state_reset_slot','wnd_unicode_reset_slot',
    'wnd_extra_reset_slot','scroll_reset_slot','timer_kill_hwnd',
    'gdi_window_surface_release','gl_sw_delete_drawable','heap_free',
    'shared_post_queue_purge_hwnd','wnd_legacy_dc_release','wnd_uncover_parent',
    'paint_clear_subtree']) signatures[n]='(param i32)';
  Object.assign(signatures,{
    lock_wnd_acquire:'',lock_wnd_release:'',gdi_refresh_window_dc_system_clips:'',
    zero_memory:'(param i32 i32)',update_rect_addr_for_slot:'(param i32) (result i32)',
    update_flag_addr_for_slot:'(param i32) (result i32)',
    focus_publish:'(param i32) (result i32)',host_set_window_class:'(param i32 i32)',
    wnd_own_dc_addr_for_slot:'(param i32) (result i32)',win16_h16_forget_window:'(param i32 i32)',
    post_queue_push:'(param i32 i32 i32 i32) (result i32)',nc_flags_set:'(param i32 i32)',
  });
  const hostImport = read('src/01-header.wat').split('\n')
    .find(l => l.includes('(import "host" "show_window"'));
  assert.ok(hostImport);
  const exports = {api:'handle_ShowOwnedPopups',core:'show_owned_popups_core',
    find:'wnd_table_find',allocate:'wnd_table_set',remove:'wnd_table_remove',
    style:'wnd_set_style',wnd_get_style_export:'wnd_get_style',
    wnd_get_parent:'wnd_get_parent',parent:'wnd_set_parent',
    wnd_get_owner:'wnd_get_owner',owner:'wnd_set_owner',
    bit:'wnd_show_state_bit_get',setbit:'wnd_show_state_bit_set',
    min:'wnd_min_get',setmin:'wnd_min_set',max:'wnd_max_get',setmax:'wnd_max_set',
    sized:'wnd_show_sized_get',setsized:'wnd_show_sized_set'};
  const wat=`${hostImport}
    ${Object.entries(signatures).map(([n,s])=>`(import "seam" "${n}" (func $${n} ${s}))`).join('\n')}
    (memory 1 1 shared) (export "memory" (memory 0))
    (region.declare-fixed $WND_LOOKUP_RETIRED (base 14000) (size 16) (align 1))
    (region.declare-fixed $WND_LOOKUP_GENERATIONS (base 15000) (size 136) (align 8))
    ${layout} ${hints.join('\n')}
    ${Object.entries(globals).map(([n,v])=>`(global $${n} i32 (i32.const ${v}))`).join('\n')}
    (global $focus_hwnd (mut i32) (i32.const 0))
    ${functions.map(([,s])=>s).join('\n')}
    ${Object.entries(exports).map(([n,f])=>`(export "${n}" (func $${f}))`).join('\n')}`;
  return {wat,bytes:compile(wat,new Map(),{mode:'production'}).wasmBinary,
    hashes:Object.fromEntries([...functions,['layout',layout],['hostImport',hostImport]]
      .map(([n,s])=>[n,hash(s)])),signatures};
}

function fixture(module, signatures) {
  const trace=[], renderer=Object.create(Win98Renderer.prototype);
  Object.assign(renderer,{windows:{},_nextZ:1,singleAppMode:false,
    invalidate:h=>trace.push(['invalidate',h]),scheduleRepaint(){}});
  const ctx={renderer}, host=createWindowHost(ctx,{}).imports;
  let e;
  const seams=Object.fromEntries(Object.keys(signatures).map(n=>[n,()=>0]));
  Object.assign(seams,{
    zero_memory:(p,n)=>new Uint8Array(e.memory.buffer,p,n).fill(0),
    update_rect_addr_for_slot:i=>8000+i*16,update_flag_addr_for_slot:i=>8400+i,
    wnd_own_dc_addr_for_slot:i=>8500+i*4,
    post_queue_push:(...args)=>{trace.push(['post',...args]);return 1;},
    nc_flags_set:(...args)=>trace.push(['nc',...args]),
    wnd_uncover_parent:h=>trace.push(['uncover',h]),
    paint_clear_subtree:h=>trace.push(['clear',h]),
    gdi_refresh_window_dc_system_clips:()=>trace.push(['clips']),
  });
  e=new WebAssembly.Instance(module,{seam:seams,host:{show_window:(h,c)=>{
    trace.push(['host',h,c]);return host.show_window(h,c);
  }}}).exports;
  ctx.exports=e;ctx.getMemory=()=>e.memory.buffer;
  renderer.wasm={exports:e};
  const view=new DataView(e.memory.buffer);
  function create(h,style=V,owner=0,parent=0) {
    e.allocate(h,0x401000); assert.ok(e.find(h)>=0,'real registry allocation');
    e.style(h,style);e.owner(h,owner);e.parent(h,parent);
    renderer.windows[h]={hwnd:h,style:style>>>0,visible:!!(style&V),isChild:!!(style&C),
      ownerHwnd:owner,parentHwnd:parent,zOrder:renderer._nextZ++,x:0,y:0,w:40,h:30};
    return e.find(h);
  }
  function call(owner,show,expected=1) {
    trace.length=0;
    for(let i=0;i<32;i+=4)view.setUint32(256+i,0x12340000+i,true);
    view.setUint32(272,2048,true);
    view.setUint32(2048,0x405000,true);view.setUint32(2052,owner,true);view.setUint32(2056,show,true);
    const stack=Buffer.from(e.memory.buffer,2048,16).toString('hex');
    e.api(owner,show,0,0,0,0);
    assert.equal(view.getUint32(256,true),expected,'BOOL');
    assert.equal(view.getUint32(272,true),2060,'stdcall ESP + 12');
    for(const i of [4,8,12,20,24,28])assert.equal(view.getUint32(256+i,true),0x12340000+i);
    assert.equal(Buffer.from(e.memory.buffer,2048,16).toString('hex'),stack,'caller stack');
    return trace.slice();
  }
  function visible(h,want) {
    assert.equal(!!(e.wnd_get_style_export(h)&V),want,`WS_VISIBLE ${h.toString(16)}`);
    assert.equal(renderer.windows[h].visible,want,`host/renderer visible ${h.toString(16)}`);
  }
  function remove(h) {e.remove(h);delete renderer.windows[h];assert.equal(e.find(h),-1);}
  return {e,create,call,visible,remove,trace,renderer,host};
}

function run(artifacts, extracted=closure()) {
  const module=new WebAssembly.Module(extracted.bytes),cases=[],observations=[];
  function check(name,fn){try{fn();cases.push({name,pass:true});}
    catch(error){cases.push({name,pass:false,error:error.stack});}}
  function setup() {const f=fixture(module,extracted.signatures);
    f.create(A);f.create(B,P|V,A);f.create(H,P,A);f.create(O);f.create(U,P|V,O);
    f.create(K,C|V,A,A);f.create(N,P|V,B);return f;}
  const posts=t=>t.filter(x=>x[0]==='post');
  const hosts=t=>t.filter(x=>x[0]==='host');
  check('FALSE then TRUE restores visible sibling only',()=>{
    const f=setup();const hide=f.call(A,0);f.visible(B,false);f.visible(H,false);
    const show=f.call(A,1);observations.push({name:'sibling round trip',hide,show,
      hiddenSiblingVisible:f.renderer.windows[H].visible});
    f.visible(B,true);f.visible(H,false);
    assert.deepEqual(posts(hide),[['post',B,24,0,1]]);
    assert.deepEqual(posts(show),[['post',B,24,1,3]]);
    assert.deepEqual(hosts(hide),[['host',B,0]]);assert.deepEqual(hosts(show),[['host',B,5]]);
  });
  for(const show of [1,2,-1])check(`standalone TRUE (${show}) is inert`,()=>{
    const f=setup(),t=f.call(A,show);f.visible(H,false);f.visible(B,true);
    assert.deepEqual(t,[]);
  });
  check('unrelated owner, children, nested ownership and owner are excluded',()=>{
    const f=setup();f.call(A,0);for(const h of [A,O,U,K,N])f.visible(h,true);
    f.call(A,1);for(const h of [A,O,U,K,N])f.visible(h,true);
    assert.equal(f.e.wnd_get_owner(B),A);assert.equal(f.e.wnd_get_parent(B),0);
    assert.equal(f.e.wnd_get_owner(K),A);assert.equal(f.e.wnd_get_parent(K),A);
  });
  check('repeated hide preserves eligibility, repeated show is inert',()=>{
    const f=setup();f.call(A,0);assert.deepEqual(f.call(A,0),[]);
    f.call(A,1);f.visible(B,true);f.visible(H,false);assert.deepEqual(f.call(A,1),[]);
    f.call(A,0);f.call(A,0);f.call(A,-7);f.visible(B,true);f.visible(H,false);
  });
  check('two owners have independent restoration histories',()=>{
    const f=setup();f.call(A,0);f.call(O,1);f.visible(B,false);
    f.call(O,0);f.call(A,1);f.visible(U,false);f.call(O,1);f.visible(U,true);f.visible(H,false);
  });
  check('consumed history cannot restore later explicit hide',()=>{
    const f=setup();f.call(A,0);f.call(A,1);
    f.e.style(B,P);f.host.show_window(B,0);assert.deepEqual(f.call(A,1),[]);f.visible(B,false);
  });
  check('TRUE consumes eligibility even if another path already showed it',()=>{
    const f=setup();f.call(A,0);f.e.style(B,P|V);f.host.show_window(B,5);
    f.call(A,1);f.e.style(B,P);f.host.show_window(B,0);
    assert.deepEqual(f.call(A,1),[]);f.visible(B,false);
  });
  check('existing show state bits survive hide/show and setters preserve history',()=>{
    const f=setup();f.e.setmax(B,1);f.e.setmin(B,1);f.e.setsized(B);
    f.call(A,0);f.e.setmin(B,0);f.e.setmin(B,1);f.e.setmax(B,0);f.e.setmax(B,1);
    f.call(A,1);assert.deepEqual([f.e.min(B),f.e.max(B),f.e.sized(B)],[1,1,1]);
    f.visible(H,false);
  });
  for(const sameHandle of [false,true])check(`destroy/reuse resets history, same handle=${sameHandle}`,()=>{
    const f=setup(),slot=f.e.find(B);f.call(A,0);f.remove(B);
    const h=sameHandle?B:0x10100;assert.equal(f.create(h,P,A),slot);
    assert.equal(f.e.bit(h,8),0,'allocation resets restoration history');
    f.call(A,1);f.visible(h,false);f.visible(H,false);
    f.e.style(h,P|V);f.host.show_window(h,5);f.call(A,0);f.call(A,1);f.visible(h,true);
  });
  check('destroyed record is skipped and cannot trigger host show',()=>{
    const f=setup();f.call(A,0);f.remove(B);
    const t=f.call(A,1);assert.deepEqual(hosts(t),[]);f.visible(H,false);
  });
  check('destroy/recreate owner does not inherit popup history through slots',()=>{
    const f=setup();f.call(A,0);f.remove(B);f.remove(H);f.remove(A);
    f.create(A);f.create(B,P,A);f.call(A,1);f.visible(B,false);
  });
  check('no owned records succeeds without side effects',()=>{
    const f=fixture(module,extracted.signatures);f.create(A);
    assert.deepEqual(f.call(A,0),[]);assert.deepEqual(f.call(A,1),[]);
  });
  check('invalid owner retains failure and no side effects',()=>{
    const f=setup();assert.deepEqual(f.call(0x765432,0,0),[]);
    assert.deepEqual(f.call(0x765432,1,0),[]);f.visible(B,true);f.visible(H,false);
  });
  check('notifications and paint/host ordering on a real visibility change',()=>{
    const f=fixture(module,extracted.signatures);f.create(A);f.create(B,P|V,A);
    assert.deepEqual(f.call(A,0),[['post',B,24,0,1],['uncover',B],['host',B,0],['clips'],['clear',B]]);
    assert.deepEqual(f.call(A,1),[['post',B,24,1,3],['host',B,5],['invalidate',B],['clips'],['nc',B,2]]);
  });
  const summary={passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,
    moduleHash:hash(extracted.bytes),hashes:extracted.hashes,cases,observations,
    scope:'tiny production helper/ABI/registry lifecycle/owner/style/show-state + actual host and renderer visibility; notification transport and paint/resource seams; single thread'};
  if(artifacts){fs.mkdirSync(artifacts,{recursive:true});
    fs.writeFileSync(path.join(artifacts,'closure.wat'),extracted.wat);
    fs.writeFileSync(path.join(artifacts,'closure.wasm'),extracted.bytes);
    fs.writeFileSync(path.join(artifacts,'results.json'),JSON.stringify(summary,null,2)+'\n');}
  console.log(JSON.stringify(summary,null,2));
  return summary;
}
if(require.main===module){const r=run(process.argv[2]);process.exitCode=r.failed?1:0;}
module.exports={closure,run};
