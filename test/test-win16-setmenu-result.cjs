'use strict';

// Microsoft Windows 3.0 SDK Reference vol. 1, SetMenu: BOOL, NULL removes.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#setmenu
// Requires the real handler's invalid-HWND guard. The original handler always
// succeeded; that earlier dependency cannot demonstrate a discarded failure.
// Tagged missing resources retain the existing compatibility fallback; plain
// unknown menus are rejected. Only this extracted closure is compiled here.
// Supplementary to the independent whole-module NE .js public controls.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const crypto=require('node:crypto');
const {sourceFunction}=require('./wat-source-function');
const {compile}=require('../tools/watx');
const root=path.resolve(__dirname,'..');
const R=256,H=4096,W=8192,M=12288,SP=0x14120,TOP=0x20000,CS=0x370000;
const groups={
  '09e-win16-api.wat':['win16_SetMenu','win16_arg16','win16_api_key','win16_h32',
    'win16_call32_begin','win16_call32_end','win16_call32_waited','win16_api_return'],
  '09a4-handlers-gdi.wat':['handle_SetMenu'],
  '09c0-window-table.wat':['wnd_record_addr','wnd_table_find','wnd_lookup_retired','wnd_lookup_live'],
  '09c5-menu.wat':['menu_detached_existing','dynamic_menu_state_w',
    'menu_set_bar_from_dynamic','menu_load','menu_data_table_addr','menu_handle_is_valid',
    'menu_resource_key_known','menu_resource_key_remember'],
};
const signatures=[['gl16',1,1],['gs32',2,0],['g2w',1,1],
  ['win16_handle_table',0,1],['win16_handle_next_get',0,1],
  ['win16_bridge_scratch_top',1,1],['win16_set_sreg',2,0],['cs_pop',0,0],['host_log_i32',1,0],
  ['menu_handle_not_heap',1,1],['dmb_item_w',2,1],['dynamic_item_label_w',1,1],
  ['dmb_child_menu',1,1],['dmb_measure',2,0],['strlen',1,1],['heap_alloc',1,1],
  ['zero_memory',2,0],['dmb_put_text',3,0],['dmb_write_block',2,1],['menu_set_source',4,0],
  ['heap_free',1,0],['menu_load_trace',5,0],['resource_submenu_bindings_drop_parent',1,0],
  ['win16_find_resource_ex',3,1],['win16_find_resource',2,1],['push_rsrc_ctx',1,0],
  ['find_resource_w',2,1],['find_resource',2,1],['pop_rsrc_ctx',0,0],['r_base',0,1],
  ['ml_xcode_begin',1,0],['mlex_pass1',0,0],['ml_pass1',0,0],['mlex_pass2',0,0],['ml_pass2',0,0],
  ['host_get_window_info',2,1],['host_set_menu',2,0],['wnd_is_effectively_visible',1,1],['defwndproc_do_ncpaint',1,0],
  ['paint_flag_set_inv',1,0],['defwndproc_do_nccalcsize',1,0]];
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
function closure(boolSeam=false){
  const sources=Object.fromEntries(Object.keys(groups).map(f=>[f,fs.readFileSync(path.join(root,'src',f),'utf8')]));
  const functions=Object.entries(groups).flatMap(([f,names])=>names.filter(n=>!boolSeam||n!=='handle_SetMenu').map(n=>sourceFunction(sources[f],n))).join('\n');
  const globals=[...new Set([...functions.matchAll(/\(global\.(?:get|set) \$([^\s()]+)/g)].map(m=>m[1]))];
  const values={reg_base:R,WIN16_HANDLE_BASE:256,seg_base_cs:CS,win16_last_module:2,win16_last_ordinal:158,
    WND_RECORDS:W,MAX_WINDOWS:4,wnd_find_hint0:-1,wnd_find_hint1:-1,MENU_DATA_TABLE:M,MENU_TRACKING:16384,code16:1};
  const layout=sources['09c0-window-table.wat'].match(/\(layout WndRecord[\s\S]*?\(field state_ptr i32\)\)/)[0];
  const wat=`(memory 3 3 shared) (export "memory" (memory 0)) ${layout}
    (region.declare-fixed $WND_LOOKUP_RETIRED (base 20480) (size 4) (align 1))
    ${boolSeam?'(import "seam" "bool_handler" (func $handle_SetMenu (param i32 i32 i32 i32 i32 i32)))':''}
    ${signatures.map(([n,p,r])=>`(import "seam" "${n}" (func $${n} ${p?`(param ${Array(p).fill('i32').join(' ')})`:''} ${r?'(result i32)':''}))`).join('\n')}
    ${globals.map(n=>`(global $${n} (mut i32) (i32.const ${values[n]??0}))`).join('\n')}
    ${functions}
    (export "adapter" (func $win16_SetMenu)) (export "handler" (func $handle_SetMenu))
    (export "find" (func $wnd_table_find))
    ${['eip','win16_in_call32'].map(n=>`(export "${n}" (global $${n}))`).join('\n')}`;
  const built=compile(wat,new Map(),{mode:'production'});assert.ok(built.success,built.error||built.message);
  return {wat,bytes:built.wasmBinary,dependencies:Object.fromEntries(Object.entries(sources).map(([f,s])=>[f,hash(s)])),
    functions:Object.fromEntries(Object.entries(groups).flatMap(([f,names])=>names.map(n=>[n,hash(sourceFunction(sources[f],n))])))};
}
function fixture(module,options={}){
  let e,pops=0;const calls=[],reads=[];
  const dv=()=>new DataView(e.memory.buffer),read=p=>dv().getUint32(p,true),write=(p,v)=>dv().setUint32(p,v,true);
  const word=(p,v)=>dv().setUint16(p,v,true),record=(n,a)=>calls.push([n,...a.map(v=>v>>>0)]);
  // Seams: fixture placement/registry publication, identity guest addresses,
  // handle backing, heap-range classification, allocator, visibility and host/
  // nonclient callbacks. Real registry lookup, dynamic magic/serialization
  // control flow, resource-loader validation/NULL removal, bridge and return.
  // No actual resource parsing, rendering, callbacks, concurrency or guest run.
  const seam=Object.fromEntries(signatures.map(([n])=>[n,(...a)=>assert.fail(`unreached seam ${n} ${a}`)]));
  Object.assign(seam,{
    gl16:p=>{assert.equal(e.win16_in_call32.value,0);reads.push(p);return dv().getUint16(p,true)},
    gs32:(p,v)=>{assert.equal(e.win16_in_call32.value,1);write(p,v)},g2w:p=>p,
    win16_handle_table:()=>H,win16_handle_next_get:()=>3,
    win16_bridge_scratch_top:n=>{assert.equal(n,2);assert.equal(read(R+16),SP);assert.equal(e.win16_in_call32.value,0);return TOP},
    win16_set_sreg:(s,v)=>{assert.equal(s,1);assert.equal(v,0x27);assert.equal(e.win16_in_call32.value,0)},cs_pop:()=>{pops++},
    host_log_i32:v=>record('diagnostic',[v]),
    menu_handle_not_heap:h=>h===0x9000?0:1,
    heap_alloc:n=>{record('alloc',[n]);return options.allocFail?0:0x10000},
    zero_memory:(p,n)=>new Uint8Array(e.memory.buffer,p,n).fill(0),
    menu_set_source:(...a)=>record('source-seam',a),heap_free:p=>record('free',[p]),
    resource_submenu_bindings_drop_parent:p=>record('drop',[p]),
    menu_load_trace:(...a)=>record('trace',a),
    win16_find_resource:(...a)=>{record('missing-resource-seam',a);return 0},
    win16_find_resource_ex:(...a)=>{record('missing-named-resource-seam',a);return 0},
    host_get_window_info:()=>0, // No renderer-only windows in this extraction.
    host_set_menu:(...a)=>record('host',a),wnd_is_effectively_visible:()=>Number(!!options.visible),
    defwndproc_do_ncpaint:h=>record('ncpaint-seam',[h]),paint_flag_set_inv:h=>record('invalidate-seam',[h]),
    defwndproc_do_nccalcsize:h=>record('nccalc-seam',[h]),
    // Secondary ABI seam only. Primary failure evidence uses real handle_SetMenu.
    bool_handler:(...a)=>{assert.equal(e.win16_in_call32.value,1);record('bool-handler-seam',a);
      write(R,options.bool);write(R+16,read(R+16)+12)},
  });
  e=new WebAssembly.Instance(module,{seam}).exports;
  [0x10001,0x00be0042,0x30003,0x9000].forEach((v,i)=>write(H+4*i,v));
  write(W,0x10001);write(0x9000,0x4d4e5544); // Direct fixture publication, not allocators.
  const handler=(h,m)=>{write(R,0xa5a50000);write(R+16,TOP-12);e.handler(h,m,0,0,0,0);assert.equal(read(R+16),TOP);return read(R)};
  const adapter=(h,m)=>{
    const seeds=Array.from({length:8},(_,i)=>(0xa5178000+i)>>>0);seeds.forEach((v,i)=>write(R+4*i,v));
    write(R+16,SP);word(SP,0x9876);word(SP+2,0x27);word(SP+4,m);word(SP+6,h);
    const frame=Buffer.from(e.memory.buffer,SP-4,16).toString('hex'),start=reads.length,old=pops;
    e.adapter();assert.equal(read(R+16),SP+8,'far return plus four argument bytes');
    assert.deepEqual(reads.slice(start),[SP+6,SP+4,SP,SP+2],'capture both args before bridge');
    assert.equal(e.eip.value,CS+0x9876);assert.equal(e.win16_in_call32.value,0);assert.equal(pops,old+1);
    assert.equal(read(TOP-12),0);assert.equal(Buffer.from(e.memory.buffer,SP-4,16).toString('hex'),frame);
    for(const i of [1,2,3,5,6,7])assert.equal(read(R+4*i),seeds[i]);return read(R);
  };
  return {e,calls,reads,read,write,word,handler,adapter};
}
function run(artifacts){
  const c=closure(),module=new WebAssembly.Module(c.bytes),cases=[];
  const check=(name,fn)=>{try{fn();cases.push({name,pass:true})}catch(e){cases.push({name,pass:false,error:e.stack})}};
  for(const [name,h,m,h32,m32,opts,old] of [
    ['NULL menu actually clears existing canonical menu',0x100,0,0x10001,0,{},0xa008],
    ['missing HWND real registry rejection preserves actual handler BOOL',0x102,0x101,0x30003,0xbe0042,{},0],
    ['missing resource real loader early return still handler success',0x100,0x101,0x10001,0xbe0042,{},0],
    ['existing canonical menu loader early return',0x100,0x101,0x10001,0xbe0042,{},0xa008],
    ['unknown small menu rejected before loading',0x100,77,0x10001,77,{},0],
    ['dynamic allocation failure falls through to named-resource miss',0x100,0x103,0x10001,0x9000,{allocFail:true},0],
    ['empty dynamic menu serialization reaches attachment seam',0x100,0x103,0x10001,0x9000,{visible:true},0],
    ['NULL HWND rejected despite registry first-empty-slot semantics',0,0,0,0,{},0],
  ])check(name,()=>{
    const direct=fixture(module,opts),adapted=fixture(module,opts);
    direct.write(M,old);adapted.write(M,old);
    assert.equal(direct.e.find(h32),h32===0x10001?0:h32===0?1:-1);
    const result=direct.handler(h32,m32);
    assert.equal(result,h32===0x30003||h32===0||m32===77?0:1,'actual HWND/HMENU admission and retained tagged fallback');
    assert.equal(adapted.adapter(h,m),Number(result!==0),'preserve full actual handler BOOL');
    assert.deepEqual(adapted.calls,direct.calls);
    if(name.startsWith('NULL menu')){
      assert.equal(adapted.read(M),0);assert.deepEqual(adapted.calls.slice(0,2),[['drop',old],['free',old-8]]);
    }
    if(h32===0x30003&&result!==0)assert.ok(adapted.calls.some(x=>x[0]==='trace'&&x[3]===1));
    if(name.startsWith('missing resource'))assert.ok(adapted.calls.some(x=>x[0]==='trace'&&x[3]===4));
    if(name.startsWith('empty dynamic'))assert.deepEqual(adapted.calls.find(x=>x[0]==='source-seam'),['source-seam',h32,0x10000,4,m32]);
    if(result===0)assert.deepEqual(adapted.calls,[],'invalid HWND rejected before every menu/host seam');
  });
  check('unmapped Win16 handle traps before bridge; no invented failure BOOL',()=>{
    const f=fixture(module);f.write(R+16,SP);f.word(SP+6,0x200);f.word(SP+4,0);
    assert.throws(()=>f.e.adapter(),WebAssembly.RuntimeError);assert.equal(f.read(R+16),SP);
    assert.equal(f.e.win16_in_call32.value,0);assert.equal(f.calls[0][0],'diagnostic');
  });
  const abi=closure(true),abiModule=new WebAssembly.Module(abi.bytes);
  for(const value of [0,1,2,0x8000,0xffff,0x10000,0x80000000,0x80000001,0xffffffff])
    check(`secondary BOOL-handler seam full EAX ${value.toString(16)}`,()=>{
      const f=fixture(abiModule,{bool:value});assert.equal(f.adapter(0x100,0x101),Number(value!==0));
      assert.deepEqual(f.calls,[['bool-handler-seam',0x10001,0xbe0042,0,0,0,0]]);
    });
  if(artifacts){fs.mkdirSync(artifacts,{recursive:true});fs.writeFileSync(path.join(artifacts,'production.wat'),c.wat);
    fs.writeFileSync(path.join(artifacts,'production.wasm'),c.bytes);fs.writeFileSync(path.join(artifacts,'dependencies.json'),JSON.stringify({dependencies:c.dependencies,functions:c.functions},null,2));
    fs.writeFileSync(path.join(artifacts,'bool-seam.wat'),abi.wat);fs.writeFileSync(path.join(artifacts,'bool-seam.wasm'),abi.bytes);
    fs.writeFileSync(path.join(artifacts,'cases.json'),JSON.stringify(cases,null,2)+'\n');}
  console.log(JSON.stringify(cases,null,2));assert.equal(cases.filter(x=>!x.pass).length,0,'SetMenu hypothesis characterization');
}
if(require.main===module)run(process.argv[2]);module.exports={closure,fixture,run};
