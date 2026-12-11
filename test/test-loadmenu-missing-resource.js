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
      'GetWindowThreadProcessId', 'SetMenu', 'GetMenu', 'LoadMenuA', 'CreateMenu', 'CreatePopupMenu', 'AppendMenuA', 'GetMenuItemCount', 'GetClientRect', 'GetSubMenu', 'GetMenuItemID', 'DestroyMenu', 'IsMenu', 'LoadMenuW', 'RemoveMenu', 'GetMenuStringA', 'SetMenuItemInfoA', 'GetMenuItemInfoA', 'ShowWindow', 'DrawMenuBar']) {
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

  const check=(name,fn)=>{try{fn();cases.push({name,pass:true});console.log('PASS '+name)}catch(e){cases.push({name,pass:false,error:e.stack});console.error('FAIL '+name+' '+e.stack)}};
  a.root=create(a);
  const dllBase=0x600000,dll=fixture();
  dll.writeUInt16LE(dll.readUInt16LE(0x96)|0x2000,0x96);
  dll.writeUInt32LE(0,0xa8); // Resource-only DLL: no DllMain.
  // Give this module a distinct ordinal and resource name.
  const rawRva=r=>r-0x1000+0x200;
  dll.writeUInt32LE(401,rawRva(0x2240));
  for(let i=0;i<4;i++)dll.writeUInt16LE('DLLM'.charCodeAt(i),rawRva(0x22e2+2*i));
  new Uint8Array(memory.buffer).set(dll,main.get_staging());
  assert.equal(main.load_dll(dll.length,dllBase),0);
  const attachedLabel=()=>{const p=main.menu_child_label_ptr(a.root,0,0),n=main.menu_child_label_len(a.root,0,0);assert(p&&n);return Buffer.from(memory.buffer,p,n).toString()};
  const keyNodes=()=>{const out=[];let p=new DataView(memory.buffer).getUint32(BASE.MENU_TRACKING+44,true);while(p){assert(out.length<128);out.push([p,rd(p+4)]);p=rd(p)}return out};
  for(const which of ['LoadMenuA','LoadMenuW'])for(const inst of [0,0x400000,dllBase,0x7bad0000])for(const kind of ['ordinal','name'])check(which+' missing '+kind+' module='+inst.toString(16),()=>{
    const key=kind==='ordinal'?999:input(Buffer.from('ABSENT\0',which==='LoadMenuW'?'utf16le':'latin1'));
    const before=keyNodes();trace.length=0;const m=api(a,which,inst,key);
    console.log('OBS '+JSON.stringify({which,inst,kind,key,result:m,isMenu:api(a,'IsMenu',m)}));
    assert.equal(m,0,'documented LoadMenu failure is NULL');assert.deepEqual(keyNodes(),before,'miss publishes no provenance');assert.deepEqual(trace,[]);
  });
  for(const which of ['LoadMenuA','LoadMenuW'])for(const inst of [0,0x400000,dllBase])for(const kind of ['ordinal','name'])check(which+' valid '+kind+' module='+inst.toString(16),()=>{
    const key=kind==='ordinal'?(inst===dllBase?401:301):input(Buffer.from((inst===dllBase?'DLLM':'TEST')+'\0',which==='LoadMenuW'?'utf16le':'latin1'));
    const m=api(a,which,inst,key);assert(m);assert.equal(api(a,'IsMenu',m),1);
    assert.equal(api(a,'SetMenu',a.root,m),1);assert.equal(main.menu_bar_count(a.root),1);assert.equal(attachedLabel(),'Target');assert.equal(api(a,'DrawMenuBar',a.root),1);
    const detached=api(a,'GetMenu',a.root);assert(detached);assert.equal(api(a,'SetMenu',a.root,0),1);
    assert.equal(api(a,'SetMenu',a.root,detached),1);assert.equal(attachedLabel(),'Target');
    assert.equal(api(a,'SetMenu',a.root,0),1);
  });
  for(const which of ['LoadMenuA','LoadMenuW'])check(which+' selects DLL and restores EXE context after miss',()=>{
    const enc=which==='LoadMenuW'?'utf16le':'latin1';
    assert.equal(api(a,which,dllBase,301),0,'EXE ordinal cannot satisfy DLL request');
    assert.equal(api(a,which,0x400000,401),0,'DLL ordinal cannot satisfy EXE request');
    assert.equal(api(a,which,0,input(Buffer.from('DLLM\0',enc))),0);
    assert.equal(api(a,which,dllBase,input(Buffer.from('TEST\0',enc))),0);
    assert(api(a,which,0,301));assert(api(a,which,dllBase,401));assert(api(a,which,0x400000,301));
  });
  check('shared named resource provenance survives a failed later load',()=>{
    const name=str('TEST'),m=api(b,'LoadMenuA',0x400000,name);assert.equal(m,name);
    assert.equal(api(a,'LoadMenuW',0,input(Buffer.from('ABSENT\0','utf16le'))),0);
    assert.equal(api(a,'IsMenu',m),1);assert.equal(api(a,'SetMenu',a.root,m),1);
    assert.equal(main.menu_bar_count(a.root),1);assert.equal(api(a,'SetMenu',a.root,0),1);
  });
  check('failed ANSI lookup preserves a pending Wide DLL menu context',()=>{
    const key=input(Buffer.from('DLLM\0','utf16le')),m=api(a,'LoadMenuW',dllBase,key);assert(m);
    assert.equal(api(a,'LoadMenuA',0,str('ABSENT')),0);
    assert.equal(api(a,'SetMenu',a.root,m),1);assert.equal(main.menu_bar_count(a.root),1);
    assert.equal(attachedLabel(),'Target');assert.equal(api(a,'SetMenu',a.root,0),1);
  });
  check('materialized resource submenu survives detach and later miss',()=>{
    const m=api(a,'LoadMenuA',0,302),sub=api(a,'GetSubMenu',m,0);assert(sub);
    assert.equal(api(a,'GetMenuItemID',sub,0),600);assert.equal(api(a,'RemoveMenu',sub,0,0x400),1);
    assert.equal(api(a,'SetMenu',a.root,m),1);const identity=api(a,'GetMenu',a.root);
    assert.equal(api(a,'SetMenu',a.root,0),1);assert.equal(api(a,'LoadMenuA',0,999),0);
    assert.equal(api(a,'SetMenu',a.root,identity),1);assert.equal(api(a,'GetMenuItemID',api(a,'GetSubMenu',api(a,'GetMenu',a.root),0),0),-1>>>0);
    assert.equal(api(a,'SetMenu',a.root,0),1);
  });
  assert.equal(api(a,'DestroyWindow',a.root),1);
  const summary={passed:cases.filter(x=>x.pass).length,failed:cases.filter(x=>!x.pass).length,calls,cases};
  console.log(JSON.stringify(summary,null,2));assert.equal(summary.failed,0,'public LoadMenu resource failure contract');
  require('./test-loadmenu-win16.cjs').run();
}
if(require.main===module)run().catch(e=>{console.error(e.stack||e);process.exitCode=1});
module.exports={run};
