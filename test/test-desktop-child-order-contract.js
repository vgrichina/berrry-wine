'use strict';

// Guest USER compatibility through the canonical public PE thunks. Literal
// child order is independent of authority publication order and renderer ranks.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindow
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-findwindowexa
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { ProcessDesktop } = require('../lib/process-desktop');
const u32 = n => [n, n >>> 8, n >>> 16, n >>> 24].map(v => v & 255);
let passed = 0, failed = 0;
function check(label, actual, expected) {
  try { assert.deepEqual(actual, expected); passed++; }
  catch (error) { failed++; console.error('FAIL ' + label + ': ' + error.message); }
}
async function actor(module, desktop, base) {
  const f = await bootRenderHarness({ fonts: 'none', prebuiltModule: module,
    beforeInstantiate(ctx, host) { desktop?.attach(ctx, host); } });
  const e = f.exports, allocations = [], live = new Set(), entries = {};
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const wr = (p, v) => e.guest_write32(p, v >>> 0);
  const rd = p => e.guest_read32(p) >>> 0;
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const input = b => { const p = alloc(b.length); put(p, b); return p; };
  const text = s => input(Buffer.from(s + '\0'));
  const pe = makeFixture(); new Uint8Array(f.memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0); e.set_hwnd_base(base);
  if (desktop) e.set_process_id(desktop.processId);
  const counter = alloc(4); wr(counter, 0);
  const continuation = input([0xff, 0x05, ...u32(counter), 0xc3]);
  const stackBase = alloc(16384), stack = stackBase + 12288;
  function call(entry, ...args) {
    put(stackBase, Buffer.alloc(16384, 0xa5)); wr(stack, continuation);
    args.forEach((v, i) => wr(stack + 4 + i * 4, v)); wr(stack + 4 + args.length * 4, 0);
    const count = rd(counter), frame = read(stack, 4096);
    const upper = read(stack + 8 + args.length * 4, 4096 - 8 - args.length * 4);
    const saved = { ebx: 0x12345678, ebp: 0x23456789, esi: 0x3456789a, edi: 0x456789ab };
    for (const [r, v] of Object.entries(saved)) e['set_' + r](v);
    e.set_esp(stack); e.set_eip(entry); e.clear_yield();
    for (let i = 0; i < 128 && e.get_eip() && !e.get_yield_reason(); i++) e.run(2048);
    assert.equal(e.get_eip(), 0, 'bounded public return'); assert.equal(e.get_yield_reason(), 0);
    assert.equal(e.get_esp(), stack + 8 + args.length * 4, 'stdcall + continuation RET');
    assert.equal(rd(counter), count + 1, 'continuation exactly once');
    for (const [r, v] of Object.entries(saved)) assert.equal(e['get_' + r]() >>> 0, v, r);
    assert.equal(e.get_sync_msg_depth(), 0);
    if (['GetWindow','GetTopWindow','FindWindowExA'].some(n => entries[n] === entry))
      assert.deepEqual(read(stack,4096),frame,'complete query frame');
    assert.deepEqual(read(stack + 8 + args.length * 4, upper.length), upper, 'upper frame');
    assert(read(stackBase, 4096).every(b => b === 0xa5), 'lower stack guard');
    return e.get_eax() >>> 0;
  }
  const user = call(rd(iat('GetModuleHandleA')), text('user32.dll'));
  for (const name of ['CreateWindowExA', 'DestroyWindow', 'GetWindow', 'GetTopWindow',
    'FindWindowExA', 'SetWindowPos', 'SetWindowTextA', 'EnableWindow', 'CreateDialogIndirectParamA']) {
    entries[name] = call(rd(iat('GetProcAddress')), user, text(name)); assert(entries[name], name);
  }
  const api = (name, ...args) => call(entries[name], ...args);
  function create(h, style, parent = 0, title = 'match', klass = 'STATIC') {
    assert.equal(api('CreateWindowExA', 0, text(klass), text(title), style,
      31, 47, 80, 60, parent, 0, 0x400000, 0), h, 'literal assigned HWND');
    live.add(h); desktop?.publish(); return h;
  }
  const state = () => JSON.stringify({
    windows: Object.values(f.renderer.windows).map(w =>
      [w.hwnd, w.ownerHwnd, w.parentHwnd, w.style, w.visible, w.enabled, w.zOrder]),
    user: Array.from({ length: 256 }, (_, i) => e.wnd_lookup_slot(i)).filter(h => h > 0).map(h =>
      [h, e.wnd_lookup_live(h), String(e.wnd_lookup_generation(h)), e.wnd_get_owner(h),
        e.wnd_get_parent(h), e.wnd_get_style_export(h), e.wnd_z_get(h)]),
    focus: e.get_focus_hwnd(), capture: e.get_capture_hwnd(), main: e.get_main_hwnd(), quit: e.get_quit_flag(),
    input: f.renderer.inputQueue, foreground: f.renderer._foregroundWindow?.hwnd || 0,
    heap: Array.from({length:8},(_,i)=>String(e.heap_stat(i))),
  });
  function query(label, name, args, expected) {
    call(rd(iat('SetLastError')), 0x12345678); const before = state();
    check(label, api(name, ...args), expected);
    assert.equal(state(), before, 'query has no USER/renderer side effects');
    assert.equal(call(rd(iat('GetLastError'))), 0x12345678, 'existing LastError');
  }
  function destroy(h) { assert.equal(api('DestroyWindow', h), 1); live.delete(h); desktop?.publish(); }
  function pos(h, after) { assert(api('SetWindowPos', h, after, 0, 0, 0, 0, 0x13)); desktop?.publish(); }
  function dialog(h) {
    const template=Buffer.alloc(78);
    template.writeUInt32LE(0x80000000,0); template.writeUInt16LE(2,8);
    template.writeUInt16LE(100,14); template.writeUInt16LE(60,16);
    // Empty menu/class/title ends at byte24. Two DWORD-aligned items,
    // each with a STATIC ordinal and an empty title/creation-data field.
    for(const [at,id] of [[24,100],[52,101]]) {
      template.writeUInt32LE(0x40000000,at);
      template.writeUInt16LE(40,at+12); template.writeUInt16LE(12,at+14);
      template.writeUInt16LE(id,at+16); template.writeUInt16LE(0xffff,at+18);
      template.writeUInt16LE(0x82,at+20);
    }
    const proc=input([0x31,0xc0,0xc2,16,0]);
    assert.equal(api('CreateDialogIndirectParamA',0x400000,input(template),0,proc,0),h);
    live.add(h); desktop?.publish();
    assert.equal(f.renderer.windows[h+1],undefined,'resource control has no renderer surface');
    assert.equal(f.renderer.windows[h+2],undefined,'second native resource control');
  }
  return { ...f, e, api, create, query, destroy, pos, text, live, dialog,
    cleanup() {
      for (const h of [...live].reverse()) if (e.wnd_lookup_live(h)) destroy(h);
      for (const p of allocations.reverse()) e.guest_free(p);
      f.hostCtx.stopAudio?.(); assert.equal(Object.keys(f.renderer.windows).length, 0);
      for(let i=0;i<256;i++) {
        const h=e.wnd_lookup_slot(i);
        assert(!h || !e.wnd_lookup_live(h),'all guest child lifetimes closed');
      }
    } };
}
async function run(module, broker) {
  let d, peer, a, b;
  try {
    if (broker) { d = new ProcessDesktop({ endpoint: null }); peer = new ProcessDesktop({ endpoint: d.endpoint }); }
    a = await actor(module, d, 0x10001);
    const P = 0x10001, B = 0x10002, C = 0x10003, D = 0x10004, O = 0x10005;
    a.create(P, 0x80000000);
    a.create(B, 0x50000000, P, 'skip', 'BUTTON');
    a.create(C, 0x40000000, P); // hidden child
    a.create(D, 0x58000000, P); // disabled child
    a.create(O, 0x80000000, P); // hidden enabled owned popup
    a.create(0x10006, 0x40000000, C); // grandchild
    a.create(0x10007, 0x80000000); // unrelated top-level
    a.create(0x10008, 0x40000000, 0x10007);
    const clients = () => b ? [a, b] : [a];
    function order(label, parent, want) {
      console.log('OBS ' + JSON.stringify({ broker, label, parent, want,
        ranks: want.map(h => [h, a.e.wnd_z_get(h)]), rows: d?.snapshot().rows.map(r => [r.hwnd,r.parent,r.z,r.order]) }));
      for (const c of clients()) {
        c.query(label + ' GetTopWindow', 'GetTopWindow', [parent], want[0] || 0);
        c.query(label + ' CHILD', 'GetWindow', [parent, 5], want[0] || 0);
        c.query(label + ' find first', 'FindWindowExA', [parent, 0, 0, 0], want[0] || 0);
        for (let i = 0; i < want.length; i++) {
          const h = want[i];
          for (const [cmd, value] of [[0,want[0]],[1,want.at(-1)],[2,want[i+1]||0],[3,want[i-1]||0]])
            c.query(label + ' relation ' + cmd, 'GetWindow', [h, cmd], value);
          c.query(label + ' find after', 'FindWindowExA', [parent, h, 0, 0], want[i+1] || 0);
          c.query(label + ' child has no owner', 'GetWindow', [h,4], 0);
        }
      }
    }
    order('public creation', P, [B,C,D]);
    if (broker) { b = await actor(module, peer, 0x20001); b.create(0x20001,0x80000000); }
    function controls() {
      for (const c of clients()) {
        c.query('owned popup excluded from children', 'GetWindow', [O,4], P);
        c.query('hidden enabled popup cmd6 preserved', 'GetWindow', [P,6], O);
        c.query('nested child only', 'GetTopWindow', [C], 0x10006);
        c.query('separate parent only', 'FindWindowExA', [0x10007,0,0,0], 0x10008);
        for (const after of [P,O,0x10006,0x10008,0x76543210])
          c.query('reject nonsibling after', 'FindWindowExA', [P,after,0,0], 0);
        c.query('missing parent', 'FindWindowExA', [0x76543210,0,0,0], 0);
      }
    }
    controls(); order('two clients creation', P, [B,C,D]);
    a.pos(D,0); order('TOP disabled child', P, [D,B,C]);
    a.pos(B,1); order('BOTTOM', P, [D,C,B]);
    a.pos(B,D); order('after sibling', P, [D,B,C]);
    for (const c of clients()) {
      c.query('class/title first', 'FindWindowExA', [P,0,c.text('sTaTiC'),c.text('MaTcH')], D);
      c.query('filter after nonmatching sibling', 'FindWindowExA', [P,B,0x82,c.text('MATCH')], C);
      c.query('filter exhausted', 'FindWindowExA', [P,C,0x82,0], 0);
      c.query('class absent', 'FindWindowExA', [P,0,c.text('absent'),0], 0);
      c.query('title absent', 'FindWindowExA', [P,0,0,c.text('absent')], 0);
    }
    a.api('SetWindowTextA',C,a.text('renamed')); d?.publish();
    order('title cannot reorder', P, [D,B,C]);
    a.pos(C,0); order('hidden TOP', P, [C,D,B]);
    // Global top-level order is a separate authority protocol. A remote window
    // is deliberately inserted between two local windows; child moves cannot
    // change it. Literals come from these public insertions, never a comparator.
    if (broker) b.pos(0x20001,O);
    const global = broker ? [0x10007,O,0x20001,P] : [0x10007,O,P];
    for (const c of clients()) {
      c.query('global top', 'GetTopWindow', [0], global[0]);
      c.query('desktop alias top', 'GetTopWindow', [0x10000], global[0]);
      for (let i=0;i<global.length;i++) {
        for(const [cmd,want]of [[0,global[0]],[1,global.at(-1)],[2,global[i+1]||0],[3,global[i-1]||0]])
          c.query('global relation '+cmd, 'GetWindow', [global[i],cmd], want);
        c.query('global find after', 'FindWindowExA', [0,global[i],0,0], global[i+1]||0);
      }
    }
    if(broker) {
      b.pos(0x20001,P);
      for(const c of clients()) {
        c.query('foreign insertion below local root','GetWindow',[P,2],0x20001);
        c.query('foreign insertion find below root','FindWindowExA',[0,P,0,0],0x20001);
        c.query('foreign insertion end','FindWindowExA',[0,0x20001,0,0],0);
      }
      b.pos(0x20001,O);
    }
    a.pos(B,0); order('child move preserves global',P,[B,C,D]);
    for(const c of clients())c.query('global after child move','GetWindow',[O,2],broker?0x20001:P);
    a.destroy(D); order('destroy child',P,[B,C]);
    for(const c of clients())c.query('retired after invalid','FindWindowExA',[P,D,0,0],0);
    a.e.set_hwnd_base(D); a.create(D,0x40000000,P); order('same HWND new lifetime',P,[B,C,D]);
    controls();
    a.e.set_hwnd_base(0x10010); a.dialog(0x10010);
    a.create(0x10013,0x40000000,0x10010);
    // The dialog loader appends each resource item at HWND_BOTTOM (see
    // dlg_load_impl), preserving template order. CreateWindowEx also appends.
    // Public insertions below independently establish both alternative orders.
    order('actual native and rendered children',0x10010,[0x10011,0x10012,0x10013]);
    a.pos(0x10011,0); order('native TOP',0x10010,[0x10011,0x10012,0x10013]);
    a.pos(0x10011,1); order('native BOTTOM',0x10010,[0x10012,0x10013,0x10011]);
    a.pos(0x10013,0x10012); order('rendered after native',0x10010,[0x10012,0x10013,0x10011]);
    a.destroy(0x10010);
    if(broker) {
      peer.retire();
      a.query('retired remote session removed','GetWindow',[O,2],P);
      order('local children survive remote retirement',P,[B,C,D]);
    }
  } finally {
    b?.cleanup(); a?.cleanup(); await peer?.close(); await d?.close();
    if(d?.directory)assert(!fs.existsSync(d.directory),'owned endpoint removed');
  }
}
if(require.main===module)(async()=>{
  // Supplementary registry/transport seams retain the complete original
  // focused assertion matrices; the public contract below is independent.
  if(!process.argv.includes('--public-only')) {
    for(const file of ['./test-desktop-child-related-order.cjs','./test-desktop-child-find-order.cjs'])
      assert.equal(require(file).run().failed,0,file);
  }
  const bytes=process.env.WINE_TEST_WASM ? fs.readFileSync(process.env.WINE_TEST_WASM)
    : require('./compile-src').compileSrcWasm();
  console.log('module SHA256='+require('node:crypto').createHash('sha256').update(bytes).digest('hex'));
  const module=new WebAssembly.Module(bytes);
  await run(module,false); await run(module,true);
  console.log(JSON.stringify({passed,failed,scope:'public PE thunks, actual children, two real desktop socket/Worker clients'}));
  assert.equal(failed,0,'public child order contract');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
