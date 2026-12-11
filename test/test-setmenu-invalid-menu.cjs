'use strict';
// Actual extracted registry, heap-arena classification, menu lifecycle, loader,
// resource lookup and SetMenu. Only this tiny closure is compiled. Seams are
// guest mapping, allocation, module-context selection, NE resource lookup,
// text codepage conversion, host/layout/painting and resource binding cleanup.
// Direct registry/arena/resource/provenance publication is fixture setup, not guest boot.
// Supplementary only: the .js suite runs this after whole-module public controls PASS.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {sourceFunction}=require('./wat-source-function');
const {compile}=require('../tools/watx');
const root=path.resolve(__dirname,'..'),R=256,W=4096,M=8192,ARENAS=12288,A=0x10001,B=0x10002,BASE=0x20000,RSRC=0x1000,HEAP=0x40000;
const hash=s=>crypto.createHash('sha256').update(s).digest('hex');
const signatures={g2w:[1,1],gl32:[1,1],heap_alloc:[1,1],heap_note_freed:[1,0],hg_transition:[2,1],hp_direct_transition:[2,1],heap_global_block_size:[2,1],page_watch_write_guest:[2,0],zero_memory:[2,0],memcpy:[3,0],
  push_rsrc_ctx:[1,0],pop_rsrc_ctx:[0,0],win16_find_resource:[2,1],win16_find_resource_ex:[3,1],
  resource_submenu_bindings_drop_parent:[1,0],resource_submenu_binding_forget_handle:[1,1],
  wide_wa_to_ansi_wa:[4,1],text_decode_code_page:[0,1],text_encode_utf16_ansi:[5,1],dpw_decode1252:[1,1],
  host_get_window_info:[2,1],host_set_menu:[2,0],defwndproc_do_nccalcsize:[1,0],wnd_is_effectively_visible:[1,1],
  defwndproc_do_ncpaint:[1,0],paint_flag_set_inv:[1,0],host_log_i32:[1,0]};
function closure(handlerOverride){
  const files=['09a4-handlers-gdi.wat','09c0-window-table.wat','09c5-menu.wat','10-helpers.wat'];
  const sources=Object.fromEntries(files.map(f=>[f,fs.readFileSync(path.join(root,'src',f),'utf8')]));
  if(handlerOverride)sources['09a4-handlers-gdi.wat']=sources['09a4-handlers-gdi.wat'].replace(sourceFunction(sources['09a4-handlers-gdi.wat'],'handle_SetMenu'),handlerOverride);
  const names=['handle_SetMenu','menu_handle_is_valid','dynamic_menu_create','dynamic_menu_destroy','menu_source_get','menu_resource_key_remember'];
  const selected=new Map(),origins={};
  for(let i=0;i<names.length;i++){
    const n=names[i];if(selected.has(n)||signatures[n])continue;
    const f=files.find(f=>new RegExp('\\(func \\$'+n+'(?=[\\s(])').test(sources[f]));assert.ok(f,`missing ${n}`);
    const s=sourceFunction(sources[f],n);selected.set(n,s);origins[n]=f;
    for(const m of s.matchAll(/\(call \$([^\s()]+)/g))names.push(m[1]);
  }
  const functions=[...selected.values()].join('\n');
  const globals=[...new Set([...functions.matchAll(/\(global\.(?:get|set) \$([^\s()]+)/g)].map(m=>m[1]))];
  const declarations=Object.values(sources).join('\n')+['01-header.wat','03-registers.wat'].map(f=>fs.readFileSync(path.join(root,'src',f),'utf8')).join('\n');
  const types=new Map([...declarations.matchAll(/\(global \$([^\s()]+)\s+(?:\(mut\s+)?(i32|i64|f32|f64)/g)].map(m=>[m[1],m[2]]));
  const values={reg_base:R,WND_RECORDS:W,MAX_WINDOWS:4,MENU_DATA_TABLE:M,HEAP_ARENAS:ARENAS,MENU_TRACKING:16384,
    wnd_find_hint0:-1,wnd_find_hint1:-1,image_base:BASE,rsrc_rva:RSRC,rsrc_name_char_stride:1,
    HEAP_LARGE:0x100000,HEAP_BIN_MAX:256,DYNAMIC_MENU_BYTES:1296,DYNAMIC_MENU_ITEM_BYTES:20,DYNAMIC_MENU_OWNS_TEXT:0x80000000};
  const layout=sources['09c0-window-table.wat'].match(/\(layout WndRecord[\s\S]*?\(field state_ptr i32\)\)/)[0];
  const wat=`(region.declare-fixed $WND_LOOKUP_RETIRED (base 20480) (size 4) (align 1)) (memory 8 8 shared) (export "memory" (memory 0)) ${layout}
    ${Object.entries(signatures).map(([n,[p,r]])=>`(import "seam" "${n}" (func $${n} ${p?`(param ${Array(p).fill('i32').join(' ')})`:''} ${r?'(result i32)':''}))`).join('\n')}
    ${globals.map(n=>`(global $${n} (mut ${types.get(n)||'i32'}) (${types.get(n)||'i32'}.const ${values[n]??0})) (export "g_${n}" (global $${n}))`).join('\n')}
    ${functions}
    ${['handle_SetMenu','menu_handle_is_valid','dynamic_menu_create','dynamic_menu_destroy','menu_source_get','menu_resource_key_remember'].map(n=>`(export "${n}" (func $${n}))`).join('\n')}`;
  const built=compile(wat,new Map(),{mode:'production'});assert.ok(built.success,built.error||built.message);
  return {wat,bytes:built.wasmBinary,functions:Object.fromEntries([...selected].map(([n,s])=>[n,{file:origins[n],hash:hash(s)}])),layoutHash:hash(layout)};
}
function fixture(module,opts={}){
  let e,next=HEAP;const calls=[];let host=91;
  const dv=()=>new DataView(e.memory.buffer),read=p=>dv().getUint32(p,true),write=(p,v)=>dv().setUint32(p,v,true),word=(p,v)=>dv().setUint16(p,v,true);
  const rec=(n,...a)=>calls.push([n,...a]);
  const seam=Object.fromEntries(Object.keys(signatures).map(n=>[n,(...a)=>assert.fail(`unreached ${n} ${a}`)]));
  Object.assign(seam,{host_get_window_info:()=>0,g2w:p=>p>=0&&p<0x80000?p:0xf0,gl32:p=>read(p),
    heap_alloc:n=>{rec('alloc',n);if(opts.allocFail)return 0;const p=next+4,size=(n+11)&~7;next+=size;write(p-4,size);write(ARENAS+28,read(ARENAS+28)+size);return p},
    heap_note_freed:()=>{}, // Unarmed renderer coalescing is an explicit allocator-notification seam.
    heap_global_block_size:()=>assert.fail('unreached global free'),page_watch_write_guest:()=>{},zero_memory:(p,n)=>new Uint8Array(e.memory.buffer,p,n).fill(0),
    memcpy:(d,s,n)=>new Uint8Array(e.memory.buffer,d,n).set(new Uint8Array(e.memory.buffer,s,n)),
    resource_submenu_bindings_drop_parent:p=>rec('drop',p),resource_submenu_binding_forget_handle:()=>0,
    push_rsrc_ctx:h=>{rec('push',h);e.g_rsrc_ctx_base.value=opts.dllBase??BASE;e.g_rsrc_ctx_rva.value=RSRC},
    pop_rsrc_ctx:()=>{rec('pop');e.g_rsrc_ctx_base.value=0;e.g_rsrc_ctx_rva.value=0},
    win16_find_resource:()=>0,win16_find_resource_ex:(t,id,p)=>{if(!opts.neNamed)return 0;assert.equal(t,4);assert.equal(id,0);assert.equal(p,opts.neNamed);e.g_win16_res_len.value=18;return BASE+0x1200},text_decode_code_page:()=>0,dpw_decode1252:c=>c,
    host_set_menu:(h,m)=>{rec('host',h,m);host=m},defwndproc_do_nccalcsize:h=>rec('calc',h),
    wnd_is_effectively_visible:()=>Number(opts.visible??true),defwndproc_do_ncpaint:h=>rec('paint',h),paint_flag_set_inv:h=>rec('invalidate',h),
    host_log_i32:v=>rec('log',v)});
  e=new WebAssembly.Instance(module,{seam}).exports;
  write(W,A);write(W+24,B);write(ARENAS,1);write(ARENAS+16,HEAP);write(ARENAS+20,0x60000);write(ARENAS+24,0x60000);
  // Minimal real PE resource tree with id 1 and named TEST pointing at one
  // ordinary MENUITEMTEMPLATE. Name pointers can be aligned or heap-backed.
  const resource=(base=BASE)=>{const t=base+RSRC;word(t+14,1);write(t+16,4);write(t+20,0x80000020);
    word(t+0x20+12,1);word(t+0x20+14,1);write(t+0x30,0x80000090);write(t+0x34,0x80000050);
    write(t+0x38,1);write(t+0x3c,0x80000050);word(t+0x50+14,1);write(t+0x60,0x409);write(t+0x64,0x70);
    write(t+0x70,0x1200);write(t+0x74,18);word(t+0x90,4);for(let i=0;i<4;i++)word(t+0x92+2*i,'TEST'.charCodeAt(i));
    const b=base+0x1200;word(b,0);word(b+2,0);word(b+4,0x80);word(b+6,10);for(let i=0;i<4;i++)word(b+8+2*i,'File'.charCodeAt(i));word(b+16,0);};
  resource();
  const name=(p,wide=false)=>{for(let i=0;i<5;i++)wide?word(p+2*i,'TEST'.charCodeAt(i)||0):new Uint8Array(e.memory.buffer)[p+i]='TEST'.charCodeAt(i)||0;return p};
  const call=(m,h=A)=>{calls.length=0;for(let i=0;i<32;i+=4)write(R+i,0xa5100000+i);write(R+16,2048);
    e.handle_SetMenu(h,m,0,0,0,0);for(const i of [4,8,12,20,24,28])assert.equal(read(R+i),0xa5100000+i);
    return {bool:read(R),esp:read(R+16),calls:calls.slice(),host,source:e.menu_source_get(A),blob:read(M)};};
  const create=()=>e.dynamic_menu_create();
  return {e,calls,read,write,name,resource,create,call,host:()=>host};
}
function run(artifacts,handlerOverride){
  const c=closure(handlerOverride),module=new WebAssembly.Module(c.bytes),cases=[],observations=[];
  const check=(name,fn)=>{try{fn();cases.push({name,pass:true})}catch(e){cases.push({name,pass:false,error:e.stack})}};
  for(const kind of ['destroyed','destroyed linked','reused nonmenu','uninitialized arena object'])for(const attached of [false,true])for(const visible of [false,true]){
    const f=fixture(module,{visible});
    if(kind==='destroyed linked'){const earlier=f.create();assert.equal(f.e.dynamic_menu_destroy(earlier),1)}
    const invalid=f.create();assert.notEqual(invalid,0);assert.equal(f.e.menu_handle_is_valid(invalid),1);
    if(kind.startsWith('destroyed')){assert.equal(f.e.dynamic_menu_destroy(invalid),1);assert.equal(f.e.g_free_list.value,invalid-4);assert.ok(f.e.g_heap_stat_frees.value>=1)}else f.write(invalid,kind==='reused nonmenu'?0x11223344:0);
    assert.equal(f.e.menu_handle_is_valid(invalid),0,'actual classification after lifecycle');
    if(attached){const good=f.create();assert.equal(f.call(good).bool,1)}
    const oldBlob=f.read(M),oldHost=f.host(),oldBytes=Buffer.from(f.e.memory.buffer,oldBlob?oldBlob-8:0,oldBlob?12:0).toString('hex');
    const result=f.call(invalid);observations.push({name:`${kind}/${attached}/${visible}`,invalid,...result});
    check(`${kind} attached=${attached} visible=${visible}: failure BOOL`,()=>assert.equal(result.bool,0));
    check(`${kind} attached=${attached} visible=${visible}: attachment/layout/host preserved`,()=>{
      assert.equal(result.blob,oldBlob);assert.equal(result.host,oldHost);assert.deepEqual(result.calls,[]);
      assert.equal(Buffer.from(f.e.memory.buffer,oldBlob?oldBlob-8:0,oldBlob?12:0).toString('hex'),oldBytes)});
    check(`${kind} attached=${attached} visible=${visible}: 12-byte cleanup`,()=>assert.equal(result.esp,2060));
  }
  for(const label of ['dynamic','detached alias','tagged resource','legacy resource','raw resource','named','aligned named','heap named','wide heap named','NULL removal'])
    check(`${label}: supported behavior preserved`,()=>{
      const f=fixture(module);let menu;
      if(label==='dynamic'||label==='NULL removal')menu=f.create();
      else if(label==='detached alias'){const h=f.create();f.write(h+4,1);f.write(h+20,123);f.write(h+32,f.name(0x18040));f.e.g_detached_menus.value=0x18000;f.write(0x18000+4,7);f.write(0x18000+8,h);menu=0xbe0007}
      else if(label==='tagged resource')menu=0xbe0001;else if(label==='legacy resource')menu=0x80001;else if(label==='raw resource')menu=1;
      else {menu=f.name(label.includes('heap')?f.create():label==='aligned named'?0x10000:0x10004,label.startsWith('wide'));if(label.startsWith('wide')){f.e.g_last_load_menu_id.value=menu;f.e.g_last_load_menu_wide.value=1;}}
      if(label==='raw resource'||label.includes('named'))f.e.menu_resource_key_remember(menu);
      const result=f.call(menu);assert.equal(result.bool,1);assert.equal(result.esp,2060);assert.notEqual(result.blob,0);
      assert.equal(result.source,label==='tagged resource'||label==='legacy resource'?1:label==='detached alias'?f.read(0x18008):menu);
      if(label==='detached alias'){assert.equal(f.read(result.blob),1);assert.equal(f.read(result.blob+16),123);const off=f.read(result.blob+4);assert.equal(Buffer.from(f.e.memory.buffer,result.blob+off,4).toString(),'TEST')}
      if(label==='NULL removal'){const removed=f.call(0);assert.equal(removed.bool,1);assert.equal(removed.blob,0);assert.equal(removed.host,0);assert.equal(removed.esp,2060)}
    });
  for(const menu of [77,0xbe0042,0x10000])check(`missing resource ${menu}: public admission or retained tagged fallback`,()=>{
    const f=fixture(module);const result=f.call(menu);assert.equal(result.bool,menu===0xbe0042?1:0);assert.equal(result.blob,0);assert.equal(result.esp,2060);if(menu!==0xbe0042)assert.deepEqual(result.calls,[])});
  check('valid dynamic allocation failure remains distinct',()=>{const f=fixture(module);const m=f.create();
    // Replace allocation behavior using a second fixture containing a valid
    // MNUD at the same arena address; only its serializer allocation fails.
    const g=fixture(module,{allocFail:true});g.write(m,0x4d4e5544);g.write(m+8,64);
    const result=g.call(m);assert.equal(result.bool,1);assert.equal(result.blob,0);assert.ok(result.calls.some(x=>x[0]==='alloc'))});
  for(const h of [0,0xdead])check(`invalid HWND ${h}: guard preserved`,()=>{const f=fixture(module);const result=f.call(0,h);assert.equal(result.bool,0);assert.equal(result.esp,2060);assert.deepEqual(result.calls,[])});

  for(const wide of [false,true])for(const context of ['class','load','zero load'])check('heap resource name '+wide+'/'+context+': context and width retained',()=>{
    const dllBase=0x30000,f=fixture(module,{dllBase:context==='zero load'?BASE:dllBase});const name=f.name(f.create(),wide);
    if(context!=='zero load'){f.resource(dllBase);f.write(BASE+RSRC+14,0)}
    if(context==='class')f.e.g_class_menu_hinst.value=dllBase;
    if(context!=='class'||wide){f.e.g_last_load_menu_id.value=name;f.e.g_last_load_menu_hinst.value=context==='zero load'?0:dllBase;f.e.g_last_load_menu_wide.value=Number(wide)}
    f.e.menu_resource_key_remember(name); // Models the independently proven LoadMenu/class GetMenu provenance.
    const result=f.call(name);assert.equal(result.bool,1);assert.notEqual(result.blob,0);assert.equal(result.source,name);
    assert.equal(f.e.g_rsrc_ctx_base.value,0);assert.equal(f.e.g_rsrc_ctx_rva.value,0);
    const pushes=result.calls.filter(x=>x[0]==='push');assert.ok(pushes.length>=1);
    assert.equal(pushes.length,result.calls.filter(x=>x[0]==='pop').length);
    assert.ok(pushes.every(x=>x[1]===(context==='zero load'?0:dllBase)));
  });
  check('heap name NE resource fallback: lookup seam, actual loader/control flow',()=>{
    const p=HEAP+4,f=fixture(module,{neNamed:p});f.create();f.name(p);f.e.g_code16.value=1;
    // NE uses ANSI MENUITEMTEMPLATE labels. This one command has an end flag.
    new Uint8Array(f.e.memory.buffer,BASE+0x1200+8,6).set([70,105,108,101,0,0]);
    f.e.menu_resource_key_remember(p); // Public named-menu provenance, parser still exercises the NE seam.
    const result=f.call(p);assert.equal(result.bool,1);assert.notEqual(result.blob,0);assert.equal(result.source,p);
  });
  check('reused object is a new live menu: same numeric handle accepted',()=>{const f=fixture(module),p=f.create();assert.equal(f.e.dynamic_menu_destroy(p),1);f.write(p,0x4d4e5544);assert.equal(f.e.menu_handle_is_valid(p),1);assert.equal(f.call(p).bool,1)});
  check('unmapped stale arena pointer: permissive encoded-handle limitation retained',()=>{const f=fixture(module),p=f.create();f.e.dynamic_menu_destroy(p);f.write(ARENAS+16,0);assert.equal(f.e.menu_handle_is_valid(p),1);assert.equal(f.call(p).bool,1)});
  check('unknown nonheap encoded value: helper limitation retained',()=>{const f=fixture(module);assert.equal(f.e.menu_handle_is_valid(0x12340007),1);assert.equal(f.call(0x12340007).bool,1)});
  const summary={passed:cases.filter(x=>x.pass).length,failed:cases.filter(x=>!x.pass).length,functions:c.functions,layoutHash:c.layoutHash,observations,cases};
  if(artifacts){fs.mkdirSync(artifacts,{recursive:true});fs.writeFileSync(path.join(artifacts,'closure.wat'),c.wat);fs.writeFileSync(path.join(artifacts,'closure.wasm'),c.bytes);fs.writeFileSync(path.join(artifacts,'cases.json'),JSON.stringify(summary,null,2)+'\n')}
  console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'SetMenu invalid menu tiny production closure');
}
if(require.main===module)run(process.argv[2]);module.exports={closure,fixture,run};
