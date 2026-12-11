'use strict';
// Full canonical module and generated PE, loader-resolved x86 Win32 calls.
// Public API controls establish menu identities; no test-only Wasm exports.
// Real host/renderer/menu code; read-only wrappers observe effects. Shared
// instances model guest threads, without launching host threads.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const {bootRenderHarness} = require('./render-helper');
const {createHostImports} = require('../lib/host-imports');
const {makeFixture, iat} = require('../tools/kernel32-native-fixture');
const {BASE, REGIONS} = require('../lib/region-map.generated');
const u32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
function fixture() {
  const b = makeFixture(), raw = rva => rva - 0x1000 + 0x200;
  const w = (rva, n) => b.writeUInt32LE(n >>> 0, raw(rva));
  // RT_MENU -> two resource IDs -> language -> data entries.
  b.writeUInt32LE(0x2200, 0x80 + 24 + 112);
  b.writeUInt32LE(0x400, 0x80 + 24 + 116);
  b.writeUInt16LE(1, raw(0x220e)); w(0x2210, 4); w(0x2214, 0x80000020);
  b.writeUInt16LE(2, raw(0x222e));
  for (let i = 0; i < 2; i++) {
    w(0x2230 + i * 8, 301 + i); w(0x2234 + i * 8, 0x80000040 + i * 24);
    const lang = 0x2240 + i * 24;
    b.writeUInt16LE(1, raw(lang + 14)); w(lang + 16, 1033); w(lang + 20, 0x80 + i * 16);
    let p = 0x2400 + i * 0x100;
    const start = p;
    const u16 = n => { b.writeUInt16LE(n, raw(p)); p += 2; };
    const str = s => { for (const c of s) u16(c.charCodeAt(0)); u16(0); };
    u16(0); u16(0); u16(0x90); str('File');
    u16(0); u16(600); str('Target');
    u16(0x10); str('Branch');
    u16(0x80); u16(601); str('Leaf');
    u16(0x80); u16(602); str('Last');
    w(0x2280 + i * 16, start); w(0x2284 + i * 16, p - start);
  }
  // Two named aliases of the same authored menu resource.
  b.writeUInt16LE(2, raw(0x222c)); b.writeUInt16LE(2, raw(0x222e));
  for(let i=0;i<2;i++) {w(0x2240+i*8,301+i);w(0x2244+i*8,0x80000060+i*24);}
  // Relocate the two language directories and update ordinal entries.
  for(let i=0;i<2;i++) {
    b.writeUInt16LE(1,raw(0x2260+i*24+14));w(0x2270+i*24,1033);w(0x2274+i*24,0xb0+i*16);
    w(0x22b0+i*16,0x2400+i*0x100);w(0x22b4+i*16,0x80);
    w(0x2230+i*8,0x800000e0+i*16);w(0x2234+i*8,0x80000060);
    const name=i?'WIDE':'TEST';b.writeUInt16LE(4,raw(0x22e0+i*16));
    for(let j=0;j<4;j++)b.writeUInt16LE(name.charCodeAt(j),raw(0x22e2+i*16+j*2));
  }
  return b;
}

async function run({bytes: suppliedBytes} = {}) {
  const file = process.argv.find(a => a.endsWith('.wasm')) || process.env.WINE_TEST_WASM;
  const bytes = suppliedBytes || (file ? fs.readFileSync(file) : require('./compile-src').compileSrcWasm());
  console.log('module SHA256=' + crypto.createHash('sha256').update(bytes).digest('hex'));
  const module = new WebAssembly.Module(bytes), cases = [], trace = [];
  let calls = 0, onDestroy;
  const observe = host => {
    for (const name of ['set_menu', 'get_window_rect', 'invalidate_rect', 'destroy_window']) {
      if (!host[name]) continue;
      const original = host[name];
      host[name] = (...args) => {
        trace.push([name, ...args]);
        const result = original(...args);
        if (name === 'destroy_window' && onDestroy) onDestroy(args[0]);
        return result;
      };
    }
  };
  const h = await bootRenderHarness({fonts:'none', prebuiltModule:module,
    beforeInstantiate:(_ctx, host) => observe(host)});
  const {exports: main, memory, renderer, canvas} = h;
  const pe = fixture(); new Uint8Array(memory.buffer).set(pe, main.get_staging());
  assert(checkLoadPeEntry(main.load_pe(pe.length))); main.set_api_log(0);
  const ctx = {getMemory: () => memory.buffer, renderer, resourceJson: h.hostCtx.resourceJson, onExit: () => {}};
  const imports = createHostImports(ctx); imports.host.memory = memory; imports.host.get_ticks = () => 0; observe(imports.host);
  const instance = new WebAssembly.Instance(module, imports), worker = instance.exports;
  ctx.exports = worker; ctx.instance = instance; ctx.wasmMemory = memory;
  worker.init_thread(1, main.get_image_base(), main.get_code_start(), main.get_code_end(),
    main.get_thunk_base(), main.get_thunk_end(), main.get_num_thunks(), main.get_rsrc_rva());
  worker.set_hwnd_base(0x18001); worker.set_api_log(0);
  const alloc = n => {const p = main.guest_alloc(n) >>> 0; assert(p); return p;};
  const raw = (p, n) => new Uint8Array(memory.buffer, main.guest_to_wasm(p) >>> 0, n);
  const rd = p => main.guest_read32(p) >>> 0, wr = (p, v) => main.guest_write32(p, v >>> 0);
  const input = b => {const p = alloc(b.length); raw(p, b.length).set(b); return p;};
  const str = s => input(Buffer.from(s + '\0'));
  const actors = [main, worker].map((e, i) => ({e, tid: i + 1, stack: alloc(16384) + 12288, entries: {}}));
  function call(a, entry, ...args) {
    calls++;
    const {e, stack} = a;
    wr(stack, 0); args.forEach((v, i) => wr(stack + 4 + i * 4, v)); wr(stack + 4 + args.length * 4, 0xa5c3a5c3);
    const saved = {ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab};
    for (const [r, v] of Object.entries(saved)) e['set_' + r](v);
    e.set_esp(stack); e.set_eip(entry); e.clear_yield();
    for (let i = 0; i < 64 && e.get_eip() && !e.get_yield_reason(); i++) e.run(2048);
    assert.equal(e.get_eip(), 0, 'public x86 return'); assert.equal(e.get_yield_reason(), 0);
    assert.equal(e.get_esp(), stack + 4 + args.length * 4, 'stdcall cleanup');
    assert.equal(rd(stack + 4 + args.length * 4), 0xa5c3a5c3, 'caller guard');
    for (const [r, v] of Object.entries(saved)) assert.equal(e['get_' + r]() >>> 0, v, r);
    assert.equal(e.get_current_thread_id(), a.tid); assert.equal(e.get_sync_msg_depth(), 0);
    return e.get_eax() >>> 0;
  }
  const api = (a, name, ...args) => call(a, a.entries[name], ...args);
  for (const a of actors) {
    const user = call(a, rd(iat('GetModuleHandleA')), str('user32.dll'));
    const kernel = call(a, rd(iat('GetModuleHandleA')), str('kernel32.dll'));
    a.currentTid = call(a, rd(iat('GetProcAddress')), kernel, str('GetCurrentThreadId'));
    for (const name of ['CreateWindowExA', 'RegisterClassA', 'DestroyWindow', 'IsWindow',
      'GetWindowThreadProcessId', 'SetMenu', 'GetMenu', 'LoadMenuA', 'CreateMenu', 'CreatePopupMenu', 'AppendMenuA', 'GetMenuItemCount', 'GetClientRect', 'GetSubMenu', 'GetMenuItemID', 'DestroyMenu', 'IsMenu', 'LoadMenuW', 'RemoveMenu', 'GetMenuStringA', 'SetMenuItemInfoA', 'GetMenuItemInfoA', 'ShowWindow']) {
      a.entries[name] = call(a, rd(iat('GetProcAddress')), user, str(name)); assert(a.entries[name], name);
    }
    a.notices = alloc(1024); raw(a.notices, 1024).fill(0);
    // Count guest window notifications and accept WM_NCCREATE.
    const proc = input([0x8b, 0x44, 0x24, 8, 0x3d, 0, 1, 0, 0, 0x73, 8,
      0xb9, ...u32(a.notices), 0xff, 0x04, 0x81,
      0x81, 0x7c, 0x24, 8, 0x81, 0, 0, 0, 0xb8, 0, 0, 0, 0, 0x0f, 0x94, 0xc0, 0xc2, 16, 0]);
    a.klass = str('SetMenuGuestThread' + a.tid); const wc = alloc(40); raw(wc, 40).fill(0);
    a.wc=wc;wr(wc + 4, proc); wr(wc + 16, 0x400000); wr(wc + 36, a.klass);
    assert(api(a, 'RegisterClassA', wc));
  }
  const title = str('Menu admission');
  const create = a => {
    const hwnd = api(a, 'CreateWindowExA', 0, a.klass, title, 0x90000000,
      0, 0, 40, 30, 0, 0, 0x400000, 0);
    assert(hwnd); assert.equal(api(a, 'IsWindow', hwnd), 1);
    assert.equal(api(a, 'GetWindowThreadProcessId', hwnd, 0), a.tid);
    assert.equal(main.get_window_thread(hwnd), a.tid); return hwnd;
  };

  const [a,b] = actors;
  const itemId = (menu,pos) => {
    const info=alloc(48);raw(info,48).fill(0);wr(info,48);wr(info+4,2);wr(info+16,0xa5a5a5a5);
    assert.equal(api(a,'GetMenuItemInfoA',menu,pos,1,info),1);return rd(info+16);
  };
  const check = (name, fn) => {try {fn(); cases.push({name,pass:true}); console.log('PASS '+name);}
    catch(error) {cases.push({name,pass:false,error:error.stack}); console.error('FAIL '+name+'\n'+error.stack);}};
  const newMenu = () => {
    const sub = api(a,'CreatePopupMenu'), menu = api(a,'CreateMenu');
    assert(sub && menu); assert.equal(api(a,'AppendMenuA',sub,0,731,str('Child')),1);
    assert.equal(api(a,'AppendMenuA',menu,0x10,sub,str('Dynamic')),1);
    return menu;
  };
  const rect = alloc(16);
  const geometry = hwnd => {assert.equal(api(a,'GetClientRect',hwnd,rect),1);return [0,4,8,12].map(o=>rd(rect+o));};
  const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
  const watched = [];
  const watch = (p,n) => watched.push([p,n]);
  const resourceKeys = () => {
    const nodes=[];let p=new DataView(memory.buffer).getUint32(BASE.MENU_TRACKING+44,true);
    while(p) {assert(nodes.length<1024,'bounded published resource-key list');nodes.push([p,rd(p),rd(p+4)]);p=rd(p);}
    return nodes;
  };
  const state = () => JSON.parse(JSON.stringify({
    watched:watched.map(([p,n])=>[p,digest(raw(p,n))]),
    heap:[main.get_heap_ptr(),main.get_heap_sparse_ptr()],resourceKeys:resourceKeys(),
    regions: Object.fromEntries(['WND_RECORDS','MENU_DATA_TABLE','MENU_TRACKING','PAINT_FLAGS'].map(n=>[n,digest(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))])),
    menuBlobs: Array.from({length:REGIONS.MENU_DATA_TABLE.size/4},(_,i)=>{
      const p=new DataView(memory.buffer).getUint32(BASE.MENU_DATA_TABLE+i*4,true);
      if(!p)return null;
      const size=rd(p-4);assert(size<1048576,'bounded menu blob');return digest(raw(p-8,size+8));
    }),
    windows: Object.entries(renderer.windows).map(([id,w])=>[id,w._menuId,w._menuLoaded,w.clientRect,w.visible,w.style]),
    counts: actors.map(x=>digest(Buffer.from(raw(x.notices,1024)))),
    pixels:digest(canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data),
    hostMenus:JSON.stringify(h.hostCtx._hostMenus ? [...h.hostCtx._hostMenus] : [])
  }));

  a.root=create(a); b.root=create(b);
  const menu=newMenu(), independent=newMenu();
  const resource=api(a,'LoadMenuA',0x400000,301);
  check('public dynamic/resource identity and contents controls',()=>{
    assert.equal(api(a,'IsMenu',menu),1);assert.equal(api(a,'IsMenu',resource),1);
    assert.equal(api(a,'GetMenuItemCount',resource),1);
    for(const selected of [menu,resource]) {
      assert.equal(api(a,'SetMenu',a.root,selected),1);
      const current=api(a,'GetMenu',a.root),sub=api(a,'GetSubMenu',current,0);assert(sub);
      assert.equal(api(a,'GetMenuItemID',sub,0),selected===menu?731:600);
      assert.equal(api(a,'SetMenu',a.root,0),1);
      assert.equal(api(a,'IsMenu',selected),1);
    }
  });

  let resourceIdentity;
  check('untouched resource GetMenu identity detaches and reattaches',()=>{
    const m=api(a,'LoadMenuA',0x400000,302);
    assert.equal(api(a,'SetMenu',a.root,m),1);const identity=api(a,'GetMenu',a.root);assert(identity);resourceIdentity=identity;
    assert.equal(api(a,'SetMenu',a.root,0),1);
    api(a,'LoadMenuA',0x400000,301);
    assert.equal(api(a,'SetMenu',a.root,identity),1);
    assert.equal(main.menu_bar_count(a.root),1);assert.equal(api(a,'SetMenu',a.root,0),1);
  });
  check('heap named LoadMenu A/W identities survive later loads and detach',()=>{
    const names=[str('TEST'),input(Buffer.from('WIDE\0','utf16le'))];
    const menus=names.map((p,i)=>api(a,i?'LoadMenuW':'LoadMenuA',0x400000,p));
    assert.deepEqual(menus,names);
    for(let i=0;i<menus.length;i++) {
      // Establish the appropriate width using the public load, then make the
      // other load current; ANSI old identities must remain attachable.
      if(i)api(a,'LoadMenuW',0x400000,names[i]);
      assert.equal(api(a,'SetMenu',a.root,menus[i]),1);assert.equal(main.menu_bar_count(a.root),1);
      assert.equal(api(a,'GetMenu',a.root),menus[i]);
      assert.equal(api(a,'SetMenu',a.root,0),1);
    }
  });
  assert.equal(api(a,'SetMenu',b.root,independent),1);

  check('class-owned heap named GetMenu identity survives detach and later loads',()=>{
    const wc=alloc(40);raw(wc,40).set(raw(a.wc,40));const name=str('TEST'),klass=str('ClassNamedResource');
    wr(wc+32,name);wr(wc+36,klass);assert(api(a,'RegisterClassA',wc));
    const target=create({...a,klass});assert.equal(main.menu_bar_count(target),1);
    const identity=api(a,'GetMenu',target);assert.equal(identity,name);
    assert.equal(api(a,'SetMenu',target,0),1);api(a,'LoadMenuA',0x400000,301);
    assert.equal(api(a,'SetMenu',target,identity),1);assert.equal(main.menu_bar_count(target),1);
    assert.equal(api(a,'SetMenu',target,0),1);assert.equal(api(a,'DestroyWindow',target),1);
  });
  check('named resource loaded by another guest instance remains attachable',()=>{
    const name=str('TEST'),m=api(b,'LoadMenuA',0x400000,name);assert.equal(m,name);
    api(a,'LoadMenuA',0x400000,301);
    assert.equal(api(a,'SetMenu',a.root,m),1);assert.equal(main.menu_bar_count(a.root),1);
    assert.equal(api(a,'GetMenu',a.root),m);assert.equal(api(a,'SetMenu',a.root,0),1);
  });
  check('zero-ID commands and nested dynamic menus survive attach/detach',()=>{
    const parent=api(a,'CreateMenu'),child=api(a,'CreatePopupMenu'),leaf=api(a,'CreatePopupMenu');
    assert.equal(api(a,'AppendMenuA',leaf,0,0,str('Zero command')),1);
    assert.equal(itemId(leaf,0),0,'public pre-attachment zero-ID control');
    assert.equal(api(a,'AppendMenuA',child,0x10,leaf,str('Nested')),1);
    assert.equal(api(a,'AppendMenuA',parent,0x10,child,str('Root')),1);
    for(const target of [a.root,b.root]) {
      assert.equal(api(a,'SetMenu',target,parent),1);
      const current=api(a,'GetMenu',target),sub=api(a,'GetSubMenu',current,0),nested=api(a,'GetSubMenu',sub,0);
      assert.equal(sub,child);assert.equal(nested,leaf);assert.equal(api(a,'IsMenu',nested),1);
      assert.equal(api(a,'GetMenuItemCount',nested),1);assert.equal(itemId(nested,0),0);
      assert.equal(api(a,'SetMenu',target,0),1);
    }
    assert.equal(api(a,'DestroyMenu',parent),1);
    for(const m of [parent,child,leaf])assert.equal(api(a,'IsMenu',m),0,'recursive public retirement');
  });
  check('detached resource edits and nested aliases remain authoritative',()=>{
    const m=api(a,'LoadMenuA',0x400000,302);
    const sub=api(a,'GetSubMenu',m,0),nested=api(a,'GetSubMenu',sub,1);assert(sub&&nested);
    const info=alloc(48),text=str('Edited zero');raw(info,48).fill(0);wr(info,48);wr(info+4,0x42);wr(info+16,0);wr(info+36,text);
    assert.equal(api(a,'SetMenuItemInfoA',nested,0,1,info),1);
    assert.equal(itemId(nested,0),0,'public detached zero-ID control');
    for(let i=0;i<2;i++) {
      assert.equal(api(a,'SetMenu',a.root,m),1);
      const current=api(a,'GetMenu',a.root),top=api(a,'GetSubMenu',current,0),deep=api(a,'GetSubMenu',top,1);
      assert.equal(api(a,'GetMenuItemCount',deep),1);assert.equal(itemId(deep,0),0);
      const out=alloc(64);assert.equal(api(a,'GetMenuStringA',deep,0,out,64,0x400),11);
      assert.equal(Buffer.from(raw(out,11)).toString(),'Edited zero');
      assert.equal(api(a,'SetMenu',a.root,0),1);
    }
    // Leave this independent resource tree live while invalid inputs are tried.
    watch(nested,1296);
  });
  check('NULL detach and independent menus remain live',()=>{
    assert.equal(api(a,'SetMenu',a.root,menu),1);assert.equal(api(a,'SetMenu',a.root,0),1);
    assert.equal(api(a,'GetMenu',a.root),0);assert.equal(api(a,'IsMenu',menu),1);
    assert.equal(api(a,'GetMenuItemID',api(a,'GetSubMenu',menu,0),0),731);
    assert.equal(api(a,'SetMenu',b.root,independent),1);
    api(a,'DestroyMenu',0); // Its legacy host BOOL is outside SetMenu admission.
    assert.equal(api(a,'IsMenu',resource),1);assert.equal(api(a,'IsMenu',menu),1);
  });
  assert.equal(cases.filter(c=>!c.pass).length,0,'independent public oracle/setup must PASS before invalid assertions');
  const destroyed=api(a,'CreateMenu');assert(destroyed);
  assert.equal(api(a,'IsMenu',destroyed),1);
  assert.equal(api(a,'DestroyMenu',destroyed),1);
  assert.equal(api(a,'IsMenu',destroyed),0,'public destroy invalidates identity');
  watch(menu,1296);watch(independent,1296);watch(destroyed,1296);
  const recursiveParent=newMenu(),recursiveChild=api(a,'GetSubMenu',recursiveParent,0);
  assert.equal(api(a,'DestroyMenu',recursiveParent),1);
  const missingName=str('MISSING'),missingNamed=api(a,'LoadMenuA',0x400000,missingName);
  assert.equal(missingNamed,0,'LoadMenu missing-name failure returns NULL');
  const badObject=alloc(1296);raw(badObject,1296).fill(0);watch(badObject,1296);
  for(const [label,invalid] of [['unknown low',77],['unknown aligned zero low word',0x10000],['unknown zero low word',0x12340000],['destroyed',destroyed],['recursively destroyed child',recursiveChild],['ordinary allocated nonmenu',badObject],['unresolved named resource key',missingName]]) {
    assert.equal(api(a,'IsMenu',invalid),0,'public invalid identity '+label);
    for(const visible of [false,true]) for(const attached of [false,true]) check(label+' attached='+attached+' visible='+visible+' rejected atomically',()=>{
      api(a,'ShowWindow',a.root,visible?5:0);
      assert.equal(api(a,'SetMenu',a.root,attached?menu:0),1);
      const before=state();trace.length=0;
      const result=api(a,'SetMenu',a.root,invalid),effects=trace.slice(),after=state();
      console.log('OBS '+JSON.stringify({label,invalid,attached,result,effects,unchanged:JSON.stringify(before)===JSON.stringify(after)}));
      assert.equal(result,0);assert.deepEqual(effects,[]);assert.deepEqual(after,before);
    });
  }
  check('live local zero-procedure and renderer-backed targets accept valid menus',()=>{
    const local=0x6bad1235,rendered=0x6bad1234;
    main.wnd_table_set(local,0);assert.equal(main.wnd_lookup_live(local),1);
    assert.equal(api(a,'SetMenu',local,menu),1);assert.equal(main.menu_bar_count(local),1);
    assert.equal(api(a,'SetMenu',local,0),1);main.destroy_dialog_frame(local);
    renderer.createWindow(rendered,0x10cf0000,0,0,200,100,'Renderer only',0);
    assert.equal(api(a,'IsWindow',rendered),1);assert.equal(main.wnd_lookup_live(rendered),0);
    assert.equal(api(a,'SetMenu',rendered,resourceIdentity),1);assert(renderer.windows[rendered]._menuId);
    assert.equal(api(a,'SetMenu',rendered,0),1);assert.equal(api(a,'DestroyWindow',rendered),1);
  });
  check('independent target-HWND guard remains ahead of menu processing',()=>{
    for(const target of [0,0x7bad1235])for(const selected of [0,menu,destroyed]) {
      const before=state();trace.length=0;assert.equal(api(a,'SetMenu',target,selected),0);
      assert.deepEqual(trace,[]);assert.deepEqual(state(),before);
    }
  });
  for(const target of [a.root,b.root]) assert.equal(api(target===b.root?b:a,'DestroyWindow',target),1);
  const summary={cases,calls,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length};
  console.log(JSON.stringify(summary,null,2));
  assert.equal(summary.failed,0,'SetMenu public HMENU admission');
  require('./test-setmenu-invalid-menu.cjs').run();
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
