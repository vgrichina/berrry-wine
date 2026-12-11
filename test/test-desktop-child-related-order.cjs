'use strict';

// Extracts tiny actual registry/native-creation closures; no full emulator.
// Supplementary matrix run by test-desktop-child-order-contract.js, whose
// independent public PE controls also exercise the real authority transport.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {sourceFunction} = require('./wat-source-function');
const {compile} = require('../tools/watx');
const {createWindowHost} = require('../lib/host-window');
const vm = require('node:vm');
// Evaluate only actual desktop methods used here; no authority, worker or socket startup.
function desktopPrototype(source) {
  const names = ['read','rows','publish','snapshot','attach'];
  const methods = names.map((name, i) => {
    const start = source.indexOf('  '+name+'(');
    const end = source.indexOf('\n  }', start)+4;
    assert.ok(start >= 0 && end > start);
    return source.slice(start,end);
  });
  return vm.runInNewContext('(class ProcessDesktop {\n'+methods.join('\n')+'\n})',
    {WS_VISIBLE: 0x10000000, WS_DISABLED: 0x08000000, fault: code => Error(code)}).prototype;
}
const desktopSource = fs.readFileSync(path.join(__dirname,'../lib/process-desktop.js'),'utf8');
const desktopProto = desktopPrototype(desktopSource);
const {Win98Renderer} = require('../lib/renderer');
const root = path.resolve(__dirname, '..');
const R=256, S=2048, A=0x10001, B=A+1, C=A+2, D=A+3, E=A+4, F=A+5;
const CHILD=0x40000000, VISIBLE=0x10000000;
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
const inputs = ['src/09c0-window-table.wat','src/09c3-controls.wat',
  'src/09c3a-dialog-runtime.wat','src/09a5-handlers-window.wat','src/01-header.wat'];
function closure(read = f => fs.readFileSync(path.join(root,f),'utf8')) {
  const sources=Object.fromEntries(inputs.map(f=>[f,read(f)]));
  const registry=sources[inputs[0]], functions=[];
  const take=(file,n)=>functions.push([n,sourceFunction(sources[file],n)]);
  for(const n of ['wnd_record_addr','wnd_thread_addr','wnd_table_find','wnd_table_set',
    'wnd_table_get','wnd_get_style','wnd_set_style','wnd_get_parent','wnd_set_parent',
    'wnd_get_owner','wnd_set_owner','wnd_lookup_slot','wnd_z_addr_for_slot',
    'wnd_z_assign_top','wnd_z_init_slot','wnd_z_get','wnd_z_raise','wnd_z_set_after']) take(inputs[0],n);
  for(const n of ['wnd_slot_hwnd','ctrl_geom_addr','ctrl_geom_set','ctrl_geom_sync',
    'ctrl_get_xy_packed','ctrl_get_wh_packed','ctrl_slot_addr','ctrl_table_set']) take(inputs[1],n);
  take(inputs[2],'ctrl_create_child');
  const creation=sourceFunction(sources[inputs[3]],'handle_CreateWindowExA');
  const start=creation.indexOf('    (if (i32.ne (i32.and (local.get $arg3) (i32.const 0x40000000))',
    creation.indexOf(';; hWndParent means geometry parent'));
  const end=creation.indexOf('    ;; Child window: hMenu param',start);
  assert.ok(start>=0&&end>start);
  const publication=creation.slice(start,end);
  const layout=registry.match(/\(layout WndRecord[\s\S]*?\(field state_ptr i32\)\)/)[0];
  const hints=['wnd_find_hint0','wnd_find_hint1'].map(n=>registry.match(
    new RegExp(`\\(global \\$${n} \\(mut i32\\) \\(i32.const -1\\)\\)`))[0]);
  const hostNames=['set_parent','set_window_zorder'];
  const imports=sources[inputs[4]].split('\n').filter(l=>hostNames.some(n=>l.includes(`(import "host" "${n}"`))).join('\n');
  const seams={lock_wnd_acquire:[0,0],lock_wnd_release:[0,0],wnd_slot_reset:[1,0],
    gdi_refresh_window_dc_system_clips:[0,0],heap_alloc:[1,1],wnd_send_message:[4,1],
    heap_free:[1,0],win16_is_far_proc:[1,1],ctrl_table_get_class:[1,1],wnd_get_bg_brush:[1,1],
    gdi_native_fill_rect:[6,1],invalidate_hwnd:[1,0],wnd_next_child_slot:[2,1],
    windowpos_expose_vacated:[4,0],update_invalidate_full:[1,0],paint_flag_set_inv:[1,0],
    paint_clear_subtree:[1,0],defwndproc_do_nccalcsize:[1,0],wnd_client_screen_x:[1,1],
    wnd_client_screen_y:[1,1],client_rect_get_l:[1,1],client_rect_get_r:[1,1],
    client_rect_get_t:[1,1],client_rect_get_b:[1,1],mdi_client_size_children:[1,0],
    windowpos_finish_paint:[2,0],host_alloc_window_dc:[2,1],host_release_dc:[1,1]};
  const globals={reg_base:R,WND_RECORDS:4096,WND_THREAD_TABLE:5000,OWNER_TABLE:5100,
    WND_Z_ORDER_TABLE:5200,MAX_WINDOWS:16,current_thread_id:1,CONTROL_GEOM:6000,
    WINDOW_RECT_SCRATCH:6400,WINDOWPOS_DEPTH_MAX:8,WINDOWPOS_SLOT:28,
    CONTROL_TABLE:7000,WNDPROC_CTRL_NATIVE:-65534};
  const exports={nativecreate:'ctrl_create_child',find:'wnd_table_find',slot:'wnd_slot_hwnd',
    wnd_get_parent:'wnd_get_parent',wnd_get_owner:'wnd_get_owner',wnd_get_style_export:'wnd_get_style',
    wnd_z_get:'wnd_z_get',zafter:'wnd_z_set_after'};
  const wat=`${imports}
    ${Object.entries(seams).map(([n,[p,r]])=>`(import "seam" "${n}" (func $${n} ${p?`(param ${Array(p).fill('i32').join(' ')})`:''} ${r?'(result i32)':''}))`).join('\n')}
    (memory 1 1 shared) (export "memory" (memory 0)) ${layout} ${hints.join('\n')}
    ${Object.entries(globals).map(([n,v])=>`(global $${n} i32 (i32.const ${v}))`).join('\n')}
    ${['next_hwnd','last_error','code16','windowpos_depth','windowpos_ring','paint_pending','main_hwnd'].map(n=>`(global $${n} (mut i32) (i32.const 0)) (export "${n}" (global $${n}))`).join('\n')}
    (func $g2w (param $p i32) (result i32) (local.get $p))
    (func $gl32 (param $p i32) (result i32) (i32.load (local.get $p)))
    ${functions.map(([n,s])=>s).join('\n')}
    (func (export "publish") (param $hwnd i32) (param $arg3 i32) (param $parent_hwnd i32)
      (call $wnd_table_set (local.get $hwnd) (i32.const 1234))
      (drop (call $wnd_set_style (local.get $hwnd) (local.get $arg3)))
      ${publication}
      (call $ctrl_geom_set (call $wnd_table_find (local.get $hwnd)) (i32.const 10) (i32.const 20) (i32.const 30) (i32.const 40)))
    ${Object.entries(exports).map(([n,f])=>`(export "${n}" (func $${f}))`).join('\n')}`;
  return {wat,bytes:compile(wat,new Map(),{mode:'production'}).wasmBinary,
    hashes:Object.fromEntries(functions.map(([n,s])=>[n,hash(s)]))};
}

function fixture(module) {
  const windows={}, publications=[], requests=[], metadata=new Map();
  const renderer={windows,_nextZ:1,_clampToolbarWidth:()=>false,
    _clampToolbarClientWidth:(w,n)=>n,_toolbarWidthLimit:()=>false,
    createWindow:Win98Renderer.prototype.createWindow,
    _growBackingForFixedOverhang(){},notifyShellWindow(){},
    _computeClientRect(){},scheduleRepaint(){}};
  const ctx={renderer,recordWindowText(){}};
  const host=createWindowHost(ctx,{readStr:p=>{assert.equal(p,0);return '';}}).imports;
  const desktop=Object.create(desktopProto);
  Object.assign(desktop,{contexts:[],hwndBase:A,processId:1000});
  let published=new Map(), order=0;
  desktop.call=request=>{
    requests.push(request.op);
    if(request.op==='publish') {
      publications.push(structuredClone(request.rows));
      const next=new Map();
      // Controlled transport mirrors serve() publication metadata, including
      // retaining order for unchanged generation/z. No IPC is exercised.
      for(const input of request.rows) {
        const old=published.get(input.hwnd);
        next.set(input.hwnd,{...input,session:'recording-session',processId:1000,
          order:old?.generation===input.generation&&old.z===input.z?old.order:++order});
      }
      published=next;return true;
    }
    assert.equal(request.op,'snapshot');
    return {rows:[...published.values()].map(r=>({...r})),foreground:0};
  };
  desktop.attach(ctx,host);
  let next=12000;
  const seam=new Proxy({heap_alloc:n=>{const p=next;next+=n;return p;},
    wnd_next_child_slot:()=>-1},{get:(o,k)=>o[k]||(()=>0)});
  const e=new WebAssembly.Instance(module,{host,seam}).exports;
  ctx.getMemory=()=>e.memory.buffer;
  // Class/title/lifetime are controlled seams; slots, parent/style/rank and
  // native child creation are actual production registry exports.
  ctx.exports={...e,wnd_lookup_live:h=>e.find(h)>=0,wnd_lookup_generation:()=>1n,
    wnd_lookup_class:h=>metadata.get(h)?.classPtr??0x80,
    wnd_lookup_class_wide:h=>+(metadata.get(h)?.wide??false),
    wnd_lookup_title:h=>metadata.get(h)?.titlePtr??0};
  let stringAt=20000;
  function text(s,wide=false) {
    const p=stringAt,v=new DataView(e.memory.buffer);stringAt+=(s.length+1)*(wide?2:1);
    for(let i=0;i<=s.length;i++)wide?v.setUint16(p+i*2,s.charCodeAt(i)||0,true):v.setUint8(p+i,s.charCodeAt(i)||0);
    return p;
  }
  function create(h,style=VISIBLE,parent=0,surface=true) {
    if(surface)host.create_window(h,style,10,20,30,40,0,0);
    e.publish(h,style,parent);desktop.publish();
  }
  function native(h,parent=A,style=CHILD|VISIBLE) {
    e.next_hwnd.value=h;
    assert.equal(e.nativecreate(parent,1,100,10,20,30,40,style,0),h);
    assert.equal(windows[h],undefined);desktop.publish();
  }
  function z(h,after) {e.zafter(h,after);host.set_window_zorder(h,after);}
  const registry=p=>Array.from({length:16},(_,i)=>e.slot(i)).filter(h=>h&&e.wnd_get_parent(h)===p)
    .sort((a,b)=>e.wnd_z_get(b)-e.wnd_z_get(a));
  function page(parent, reverse=false) {
    const found=[];
    let h=host.get_window_related(parent,5);
    if(reverse && h) h=host.get_window_related(h,1);
    for(let i=0;i<17;i++) {
      if(!h)return found;
      assert.ok(!found.includes(h),'pagination must advance');found.push(h);
      h=host.get_window_related(h,reverse?3:2);
    }
    assert.fail('pagination exceeded registry capacity');
  }
  return {e,ctx,host,windows,desktop,create,native,z,registry,page,text,metadata,
    publications,requests,snapshot:()=>[...published.values()]};
}

function run(artifacts) {
  const extracted=closure(),module=new WebAssembly.Module(extracted.bytes),cases=[],observations=[];
  const check=(name,fn)=>{try {fn();cases.push({name,pass:true});}
    catch(e){cases.push({name,pass:false,error:e.stack});}};
  const setup=()=>{const f=fixture(module);f.create(A);f.create(B,CHILD|VISIBLE,A);
    f.native(C);f.create(D,CHILD|VISIBLE,A);return f;};
  const expect=(f,p,want)=>{
    assert.deepEqual(f.registry(p),want,'committed registry sibling order');
    assert.deepEqual(Array.from(f.desktop.rows()).filter(r=>r.parent===p)
      .sort((a,b)=>b.z-a.z).map(r=>r.hwnd),want,'actual rows registry rank scale');
    assert.equal(f.host.get_window_related(p,5),want[0]||0,'GW_CHILD immediate top');
    assert.deepEqual(f.page(p),want,'GW_HWNDNEXT pagination');
    assert.deepEqual(f.page(p,true),want.slice().reverse(),'GW_HWNDPREV pagination');
    for(let i=0;i<want.length;i++) {
      const h=want[i];
      assert.equal(f.host.get_window_related(h,0),want[0],'FIRST from every sibling');
      assert.equal(f.host.get_window_related(h,1),want.at(-1),'LAST from every sibling');
      assert.equal(f.host.get_window_related(h,2),want[i+1]||0,'NEXT and end boundary');
      assert.equal(f.host.get_window_related(h,3),want[i-1]||0,'PREV and start boundary');
    }
  };
  for(const [name,ops,want] of [
    ['creation',[],[C,B,D]],
    ['rendered TOP',[[D,0]],[D,C,B]],
    ['rendered BOTTOM',[[B,1]],[C,D,B]],
    ['native TOP',[[C,0]],[C,B,D]],
    ['native BOTTOM',[[C,1]],[B,D,C]],
    ['rendered after native',[[B,C]],[C,B,D]],
    ['native after rendered',[[C,D]],[B,D,C]],
    ['repeated TOP then after native',[[B,0],[D,0],[D,C]],[B,C,D]],
  ])check(name,()=>{
    const f=setup();for(const [h,a]of ops)f.z(h,a);
    observations.push({name,registry:f.registry(A),next:f.page(A),prev:f.page(A,true),
      child:f.host.get_window_related(A,5),
      relations:f.registry(A).map(hwnd=>({hwnd,
        first:f.host.get_window_related(hwnd,0),last:f.host.get_window_related(hwnd,1),
        next:f.host.get_window_related(hwnd,2),prev:f.host.get_window_related(hwnd,3)})),
      rows:f.snapshot().filter(r=>r.parent===A).map(({hwnd,z,order})=>({hwnd,z,order}))});
    expect(f,A,want);
  });
  check('repeat publication, changed title, then another BOTTOM and after',()=>{
    const f=setup();f.z(B,1);const before=f.snapshot(),count=f.publications.length;
    f.desktop.publish();f.desktop.publish();assert.equal(f.publications.length,count);
    f.metadata.set(C,{titlePtr:f.text('Changed')});f.desktop.publish();
    assert.equal(f.publications.length,count+1);
    assert.deepEqual(f.snapshot().map(r=>r.order),before.map(r=>r.order));
    expect(f,A,[C,D,B]);f.z(C,1);expect(f,A,[D,B,C]);
    f.z(C,D);f.desktop.publish();expect(f,A,[D,C,B]);
    assert.ok(f.requests.includes('publish')&&f.requests.includes('snapshot'));
  });
  check('hidden native and rendered siblings remain navigable',()=>{
    const f=setup();f.native(E,A,CHILD);f.create(F,CHILD,A);
    f.z(E,0);f.z(F,C);expect(f,A,[E,C,F,B,D]);
    assert.equal(f.desktop.rows().find(r=>r.hwnd===E).visible,false);
    assert.equal(f.desktop.rows().find(r=>r.hwnd===F).visible,false);
    assert.equal(f.windows[E],undefined);assert.ok(f.windows[F]);
  });
  check('separate parents, descendants, empty and singleton groups',()=>{
    const f=setup();f.create(E);f.native(F,E);f.create(F+1,CHILD|VISIBLE,E);
    f.native(F+2,B);f.z(D,0);
    expect(f,A,[D,C,B]);expect(f,E,[F,F+1]);expect(f,B,[F+2]);
    assert.equal(f.host.get_window_related(C,5),0);
    assert.equal(f.host.get_window_related(F+2,5),0);
    f.z(F+1,0);expect(f,E,[F+1,F]);expect(f,A,[D,C,B]);
  });
  const topRows=f=>f.snapshot().filter(r=>!r.parent)
    .sort((a,b)=>b.order-a.order||b.z-a.z);
  const preserveTop=f=>{
    const want=topRows(f).map(r=>r.hwnd);
    assert.equal(f.host.get_window_related(0,5),want[0]||0);
    assert.equal(f.host.get_window_related(0x10000,5),want[0]||0);
    for(let i=0;i<want.length;i++) {
      for(const [cmd,result]of [[0,want[0]],[1,want.at(-1)],[2,want[i+1]||0],[3,want[i-1]||0]])
        assert.equal(f.host.get_window_related(want[i],cmd),result,'preserved top-level comparator');
    }
  };
  check('top-level publication priority and owned popup sibling order unchanged',()=>{
    const f=setup();f.create(E);f.create(F,0x90000000,A);
    assert.equal(f.e.wnd_get_owner(F),A);assert.equal(f.e.wnd_get_parent(F),0);
    preserveTop(f);
    for(const [h,after]of [[A,0],[E,1],[F,A]]) {
      f.host.set_window_zorder(h,after);preserveTop(f);
    }
  });
  check('GW_OWNER preserved on top-level, owned popup, rendered and native children',()=>{
    const f=setup();f.create(E,0x90000000,A);
    for(const [h,owner]of [[A,0],[B,0],[C,0],[D,0],[E,A]])
      assert.equal(f.host.get_window_related(h,4),owner);
    f.z(B,1);f.z(C,D);assert.equal(f.host.get_window_related(E,4),A);
  });
  check('GW_ENABLEDPOPUP keeps enabled filter, publication priority and fallback',()=>{
    const f=setup();f.create(E,0x88000000,A,false); // disabled registry-only popup
    f.create(F,0x80000000,A); // hidden rendered popup is still eligible
    assert.equal(f.host.get_window_related(A,6),F);
    f.create(F+1,0x90000000,A);f.create(F+2);
    assert.equal(f.desktop.rows().find(r=>r.hwnd===E).enabled,false);
    const expected=h=>topRows(f).find(r=>r.owner===h&&r.enabled!==false)?.hwnd||h;
    for(const h of [A,B,E,F+2])assert.equal(f.host.get_window_related(h,6),expected(h));
    assert.equal(f.host.get_window_related(A,6),F+1);
    f.host.set_window_zorder(F,0);
    assert.equal(f.host.get_window_related(A,6),expected(A));
    f.host.set_window_zorder(F,1);
    f.desktop.publish();assert.equal(f.host.get_window_related(A,6),expected(A));
    assert.equal(f.host.get_window_related(B,6),B);
  });
  check('missing handles, unsupported commands, null and desktop compatibility preserved',()=>{
    const f=setup();const invalid=0x76543210;
    for(let cmd=0;cmd<9;cmd++)assert.equal(f.host.get_window_related(invalid,cmd),0);
    for(const h of [A,B,C,0,0x10000])assert.equal(f.host.get_window_related(h,99),0);
    const want=topRows(f).map(r=>r.hwnd);
    // Null/desktop FIRST/LAST/NEXT compatibility is existing wrapper behavior;
    // Microsoft does not promise navigation from a null HWND.
    for(const h of [0,0x10000]) {
      for(const [cmd,result]of [[0,want[0]],[1,want.at(-1)],[2,want[0]],[3,0],[4,0],[5,want[0]]])
        assert.equal(f.host.get_window_related(h,cmd),result);
      // Since 6eddb8dff, cmd6 requires an actual target row. Neither the
      // NULL alias nor the phantom desktop is an enabled-popup owner row.
      assert.equal(f.host.get_window_related(h,6),0);
    }
  });
  const summary={passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length,
    cases,observations,moduleHash:hash(extracted.bytes),functionHashes:extracted.hashes,
    desktopMethodsHash:hash(['read','rows','publish','snapshot','attach'].map(n=>String(desktopProto[n])).join('\n')),
    limitations:'Tiny verbatim registry/native-creation closure plus actual host/renderer operations and extracted ProcessDesktop read/rows/publish/snapshot/attach methods. Class/title/lifetime, paint/callbacks/allocation and identity guest map are seams. Controlled recording transport mirrors authority publication metadata only; no broker/socket IPC, actual authority execution, cross-process query, full module, CPU, SetWindowPos core, compositor or Windows reference run. Null/desktop non-GW_CHILD queries are compatibility preservation only.'};
  if(artifacts){fs.mkdirSync(artifacts,{recursive:true});for(const [n,b]of [
    ['closure.wat',extracted.wat],['closure.wasm',extracted.bytes],['results.json',JSON.stringify(summary,null,2)+'\n']])fs.writeFileSync(path.join(artifacts,n),b);}
  console.log(JSON.stringify(summary));return summary;
}
if(require.main===module) {const summary=run(process.argv[2]);process.exitCode=summary.failed?1:0;}
module.exports={run,closure,inputs};
