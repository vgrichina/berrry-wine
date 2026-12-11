'use strict';
// Full canonical module and generated PE, loader-resolved x86 Win32 calls.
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
      'GetWindowThreadProcessId', 'SetMenu', 'GetMenu', 'LoadMenuA', 'CreateMenu', 'CreatePopupMenu', 'AppendMenuA', 'GetMenuItemCount', 'GetClientRect', 'GetSubMenu', 'GetMenuItemID']) {
      a.entries[name] = call(a, rd(iat('GetProcAddress')), user, str(name)); assert(a.entries[name], name);
    }
    a.notices = alloc(1024); raw(a.notices, 1024).fill(0);
    // Count guest window notifications and accept WM_NCCREATE.
    const proc = input([0x8b, 0x44, 0x24, 8, 0x3d, 0, 1, 0, 0, 0x73, 8,
      0xb9, ...u32(a.notices), 0xff, 0x04, 0x81,
      0x81, 0x7c, 0x24, 8, 0x81, 0, 0, 0, 0xb8, 0, 0, 0, 0, 0x0f, 0x94, 0xc0, 0xc2, 16, 0]);
    a.klass = str('SetMenuGuestThread' + a.tid); const wc = alloc(40); raw(wc, 40).fill(0);
    wr(wc + 4, proc); wr(wc + 16, 0x400000); wr(wc + 36, a.klass);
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
  const state = () => JSON.parse(JSON.stringify({
    regions: Object.fromEntries(['WND_RECORDS','MENU_DATA_TABLE','PAINT_FLAGS'].map(n=>[n,digest(Buffer.from(memory.buffer,BASE[n],REGIONS[n].size))])),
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
  assert.equal(call(a,a.currentTid),a.tid);assert.equal(call(b,b.currentTid),b.tid);
  assert.notEqual(a.root,b.root); assert.equal(main.get_window_thread(b.root),b.tid);
  const menu=newMenu(), resource=api(a,'LoadMenuA',0x400000,301);
  assert(resource); assert.equal(api(a,'GetMenuItemCount',resource),1,'materialize detached alias through public query');
  const resources=[0,menu,api(a,'LoadMenuA',0x400000,302),resource];
  for(const owner of [a,b]) check('live '+(owner===a?'local':'foreign')+' dynamic/resource/detach controls',()=>{
    const empty=geometry(owner.root);
    for(const selected of [menu,resources[2],resource]) {
      trace.length=0;assert.equal(api(a,'SetMenu',owner.root,selected),1);
      const current=api(a,'GetMenu',owner.root),sub=api(a,'GetSubMenu',current,0);assert(sub);
      assert.equal(api(a,'GetMenuItemID',sub,0),selected===menu?731:600,'original authored command survives attachment');
      assert.equal(main.menu_bar_count(owner.root),1);assert.equal(api(a,'GetMenuItemCount',api(a,'GetMenu',owner.root)),1);
      assert.equal(trace.filter(t=>t[0]==='set_menu'&&t[1]===owner.root).length,1);
      assert(renderer.windows[owner.root]._menuId);assert(renderer.windows[owner.root]._menuLoaded);
      assert(geometry(owner.root)[3]<empty[3],'menu reduces client height');
      assert.equal(api(a,'SetMenu',owner.root,0),1);assert.equal(api(a,'GetMenu',owner.root),0);
      assert.equal(main.menu_bar_count(owner.root),0);assert.equal(renderer.windows[owner.root]._menuId,0);
      assert.deepEqual(geometry(owner.root),empty);
    }
  });
  assert.equal(api(a,'SetMenu',a.root,menu),1);
  assert.equal(api(b,'SetMenu',b.root,resources[2]),1);
  const dead=create(a), slot=Array.from({length:256},(_,i)=>i).find(i=>main.wnd_lookup_slot(i)===dead);
  assert.notEqual(slot,undefined);assert.equal(api(a,'IsWindow',dead),1);assert.equal(api(a,'DestroyWindow',dead),1);
  const replacement=create(a);assert.notEqual(replacement,dead);assert.equal(main.wnd_lookup_slot(slot),replacement,'actual slot reuse');
  const retired=create(a);main.wnd_lookup_retire(retired);assert(renderer.windows[retired]);
  for(const [label,target] of [['NULL',0],['unknown odd',0x7bad1235],['unknown even',0x7bad1234],
    ['negative',-1],['destroyed reused slot',dead],['retired published',retired]]) {
    for(const selected of resources) check(label+' rejects menu '+selected+' atomically',()=>{
      const before=state();trace.length=0;
      const result=api(a,'SetMenu',target,selected), effects=trace.slice(), after=state();
      console.log('OBS '+JSON.stringify({label,target,selected,result,effects,unchanged:JSON.stringify(after)===JSON.stringify(before)}));
      assert.equal(result,0);assert.deepEqual(effects,[]);assert.deepEqual(after,before);
    });
  }
  check('new slot lifetime remains attachable',()=>{
    assert.equal(api(a,'SetMenu',replacement,menu),1);assert.equal(main.menu_bar_count(replacement),1);
  });
  check('recycled numeric HWND names its new live lifetime',()=>{
    main.set_hwnd_base(dead);const recycled=create(a);assert.equal(recycled,dead);
    main.set_hwnd_base(0x20001);
    assert.equal(api(a,'SetMenu',recycled,menu),1);assert.equal(main.menu_bar_count(recycled),1);
    assert.equal(api(a,'SetMenu',recycled,0),1);assert.equal(api(a,'DestroyWindow',recycled),1);
  });
  check('live local row without renderer or WNDPROC remains admitted',()=>{
    const hwnd=0x6bad1235;main.wnd_table_set(hwnd,0);assert.equal(main.wnd_lookup_live(hwnd),1);
    assert.equal(api(a,'SetMenu',hwnd,menu),1);assert.equal(main.menu_bar_count(hwnd),1);
    assert.equal(api(a,'SetMenu',hwnd,0),1);main.destroy_dialog_frame(hwnd);
  });
  check('registered renderer-only lifecycle remains admitted',()=>{
    const hwnd=0x6bad1234;renderer.createWindow(hwnd,0x10cf0000,0,0,200,100,'Renderer only',0);
    assert.equal(main.wnd_lookup_live(hwnd),0);assert.equal(main.wnd_lookup_generation(hwnd),0n);
    assert.equal(api(a,'IsWindow',hwnd),1);trace.length=0;
    assert.equal(api(a,'SetMenu',hwnd,resources[2]),1);
    assert.equal(trace.filter(t=>t[0]==='set_menu'&&t[1]===hwnd).length,1);
    assert.equal(renderer.windows[hwnd]._menuId,302);
    assert.equal(api(a,'SetMenu',hwnd,0),1);assert.equal(renderer.windows[hwnd]._menuId,0);
    assert.equal(api(a,'DestroyWindow',hwnd),1);
  });
  check('host retirement reentry rejects retired HWND',()=>{
    const target=create(a), nested=alloc(16384)+12288;let seen=0;
    onDestroy=hwnd=>{
      if(hwnd!==target)return;onDestroy=null;
      assert.equal(main.wnd_lookup_retired(target),1);
      const saved={};for(const r of ['eax','ebx','ecx','edx','ebp','esi','edi','esp','eip'])saved[r]=main['get_'+r]();
      const outer=a.stack;a.stack=nested;
      try{const before=state();trace.length=0;assert.equal(api(a,'SetMenu',target,menu),0);
        assert.deepEqual(trace,[]);assert.deepEqual(state(),before);seen++;}
      finally{a.stack=outer;for(const [r,v]of Object.entries(saved))main['set_'+r](v);}
    };
    assert.equal(api(a,'DestroyWindow',target),1);assert.equal(seen,1);
  });
  main.destroy_dialog_frame(retired);
  for(const target of [a.root,b.root,replacement]) assert.equal(api(target===b.root?b:a,'DestroyWindow',target),1);
  console.log(JSON.stringify({cases,calls,passed:cases.filter(c=>c.pass).length,failed:cases.filter(c=>!c.pass).length},null,2));
  assert.equal(cases.filter(c=>!c.pass).length,0,'SetMenu public target admission');
  require('./test-setmenu-invalid-window.cjs').run();
}
if(require.main===module)run().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
module.exports={run};
