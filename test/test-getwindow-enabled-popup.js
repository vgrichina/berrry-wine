'use strict';

// Original guest USER compatibility: canonical module, public PE thunks and
// actual Create/Destroy/EnableWindow. Desktop mode uses two real synchronous
// socket/Worker clients and the production authority, without a Windows oracle.
// https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-getwindow
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { ProcessDesktop } = require('../lib/process-desktop');
const u32 = n => [n, n >>> 8, n >>> 16, n >>> 24].map(v => v & 255);
let passed = 0, failed = 0;
function check(label, actual, expected) {
  if (actual === expected) passed++;
  else { failed++; console.error(`FAIL ${label}: HWND ${actual.toString(16)} expected ${expected.toString(16)}`); }
}
async function actor(module, desktop, base) {
  const trace = [];
  const f = await bootRenderHarness({ fonts: 'none', prebuiltModule: module,
    beforeInstantiate(ctx, host) {
      desktop?.attach(ctx, host);
      const related = host.get_window_related;
      host.get_window_related = (h, cmd) => {
        trace.push([h >>> 0, cmd]);
        return process.env.GETWINDOW_NEGATIVE === '1' && cmd === 6 ? h : related(h, cmd);
      };
    } });
  const e = f.exports, allocations = [], live = new Set();
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const wr = (p, v) => e.guest_write32(p, v >>> 0);
  const input = b => { const p = alloc(b.length); put(p, b); return p; };
  const text = s => input(Buffer.from(s + '\0'));
  const pe = makeFixture(); new Uint8Array(f.memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0); e.set_hwnd_base(base);
  if (desktop) e.set_process_id(desktop.processId);
  const stack = alloc(8192) + 4096;
  function call(entry, ...args) {
    wr(stack, 0); args.forEach((v, i) => wr(stack + 4 + i * 4, v));
    const saved = { ebx: 0x12345678, ebp: 0x23456789, esi: 0x3456789a, edi: 0x456789ab };
    for (const [r, v] of Object.entries(saved)) e['set_' + r](v);
    e.set_esp(stack); e.set_eip(entry); e.clear_yield();
    for (let i = 0; i < 128 && e.get_eip() && !e.get_yield_reason(); i++) e.run(2048);
    assert.equal(e.get_eip(), 0, 'finite public return'); assert.equal(e.get_yield_reason(), 0);
    assert.equal(e.get_esp(), stack + 4 + args.length * 4, 'stdcall cleanup');
    for (const [r, v] of Object.entries(saved)) assert.equal(e['get_' + r]() >>> 0, v, r);
    assert.equal(e.get_sync_msg_depth(), 0); return e.get_eax() >>> 0;
  }
  const user = call(e.guest_read32(iat('GetModuleHandleA')), text('user32.dll'));
  const entries = {};
  for (const name of ['CreateWindowExA', 'DestroyWindow', 'GetWindow', 'EnableWindow']) {
    entries[name] = call(e.guest_read32(iat('GetProcAddress')), user, text(name)); assert(entries[name], name);
  }
  const api = (name, ...args) => call(entries[name], ...args);
  const klass = text('STATIC'), title = text('enabled popup');
  function create(expected, style, parent = 0) {
    assert.equal(api('CreateWindowExA', 0, klass, title, style, 31, 47, 80, 60, parent, 0, 0x400000, 0), expected,
      'literal handle from assigned base and public creation sequence');
    assert.equal(e.wnd_get_owner(expected) >>> 0, style & 0x40000000 ? 0 : parent, 'creation owner control');
    live.add(expected); return expected;
  }
  const state = () => JSON.stringify({
    renderer: Object.values(f.renderer.windows).map(w =>
      [w.hwnd, w.ownerHwnd, w.parentHwnd, w.style, w.visible, w.enabled, w.zOrder]),
    user: Array.from({ length: 256 }, (_, i) => e.wnd_lookup_slot(i)).filter(h => h > 0).map(h =>
      [h, e.wnd_lookup_live(h), String(e.wnd_lookup_generation(h)), e.wnd_get_owner(h),
        e.wnd_get_parent(h), e.wnd_get_style_export(h), e.wnd_z_get(h)]),
    focus: e.get_focus_hwnd(), capture: e.get_capture_hwnd(), main: e.get_main_hwnd(), quit: e.get_quit_flag(),
    input: f.renderer.inputQueue, foreground: f.renderer._foregroundWindow?.hwnd || 0,
  });
  function query(label, h, expected) {
    call(e.guest_read32(iat('SetLastError')), 0x12345678);
    const before = state(), seen = trace.length;
    check(label, api('GetWindow', h, 6), expected);
    assert.equal(state(), before, 'relationship query leaves renderer unchanged');
    if (e.wnd_lookup_live(h)) assert.deepEqual(trace.slice(seen), [[h, 6]], 'public WAT host path');
    if (e.wnd_lookup_retired(h)) assert.equal(trace.length, seen, 'retired guard avoids host');
    assert.equal(call(e.guest_read32(iat('GetLastError'))), 0x12345678, 'query keeps LastError');
  }
  function destroy(h) { assert.equal(api('DestroyWindow', h), 1); live.delete(h); }
  return { ...f, e, api, create, query, destroy, live, trace,
    cleanup() {
      for (const h of [...live].reverse()) if (e.wnd_lookup_live(h)) destroy(h);
      for (const p of allocations.reverse()) e.guest_free(p);
      f.hostCtx.stopAudio?.(); assert.equal(Object.keys(f.renderer.windows).length, 0);
    } };
}
async function run(module, broker) {
  let d, peer, a, b;
  try {
    if (broker) { d = new ProcessDesktop({ endpoint: null }); peer = new ProcessDesktop({ endpoint: d.endpoint }); }
    a = await actor(module, d, 0x10001);
    // Literals follow solely from the assigned base, creation order, ownership
    // and enabled state. No resolver computes any expected HWND.
    a.create(0x10001, 0x80000000); // owner
    a.create(0x10002, 0x80000000, 0x10001); // hidden enabled
    a.query('hidden enabled owned popup', 0x10001, 0x10002);
    a.create(0x10003, 0x98000000, 0x10001); // visible disabled, higher
    a.query('skip visible disabled', 0x10001, 0x10002);
    a.create(0x10004, 0x40000000, 0x10001); // child, higher still
    a.create(0x10005, 0x80000000); // unrelated
    a.query('skip child and unrelated', 0x10001, 0x10002);
    a.api('EnableWindow', 0x10002, 0);
    a.query('all owned popups disabled: owner fallback', 0x10001, 0x10001);
    a.api('EnableWindow', 0x10003, 1);
    a.query('EnableWindow updates selection', 0x10001, 0x10003);
    a.api('EnableWindow', 0x10002, 1);
    a.query('first enabled in NEXT order', 0x10001, 0x10003);
    a.create(0x10006, 0x88000000, 0x10003);
    a.create(0x10007, 0x80000000, 0x10006);
    a.query('disabled chain is direct ownership', 0x10003, 0x10003);
    a.query('disabled owner can have enabled popup', 0x10006, 0x10007);
    a.query('child does not acquire owner', 0x10004, 0x10004);
    a.destroy(0x10003);
    a.query('destroy removes first candidate', 0x10001, 0x10002);
    a.query('retired target remains rejected', 0x10003, 0);
    a.e.set_hwnd_base(0x10003);
    a.create(0x10003, 0x80000000, 0x10001);
    a.e.set_hwnd_base(0x10008);
    a.query('same HWND new lifetime selected', 0x10001, 0x10003);
    a.create(0x10008, 0, 0x10001); // owned overlapped window, not a child
    a.query('owned overlapped participates', 0x10001, 0x10008);
    a.api('EnableWindow', 0x10008, 0);
    a.query('disabled overlapped skipped', 0x10001, 0x10003);
    if (broker) {
      b = await actor(module, peer, 0x20001);
      b.create(0x20001, 0x80000000, 0x10001); // newer authority order, hidden
      peer.publish(); // ordinary producer publication after the guest batch
      a.query('local owner foreign first popup', 0x10001, 0x20001);
      b.query('foreign owner foreign first popup', 0x10001, 0x20001);
      b.query('foreign owner no popup fallback', 0x10003, 0x10003);
      b.api('EnableWindow', 0x20001, 0); peer.publish();
      a.query('disabled remote skipped', 0x10001, 0x10003);
      b.destroy(0x20001);
      a.query('destroyed remote absent', 0x10001, 0x10003);
      b.e.set_hwnd_base(0x20001); b.create(0x20001, 0x80000000, 0x10001);
      peer.publish();
      a.query('remote reused lifetime ranked anew', 0x10001, 0x20001);
      peer.retire();
      a.query('retired desktop session absent', 0x10001, 0x10003);
    }
  } finally {
    b?.cleanup(); a?.cleanup(); await peer?.close(); await d?.close();
    if (d?.directory) assert(!fs.existsSync(d.directory), 'owned endpoint removed');
  }
}
if (require.main === module) (async () => {
  // Keep the small direct-import matrix in the mandatory unit entry too.
  if (!process.argv.includes('--public-only')) require('./test-getwindow-enabled-popup.cjs');
  const file = process.env.WINE_TEST_WASM;
  const bytes = file ? fs.readFileSync(file) : require('./compile-src').compileSrcWasm();
  console.log('module SHA256=' + require('node:crypto').createHash('sha256').update(bytes).digest('hex'));
  const module = new WebAssembly.Module(bytes);
  await run(module, false); await run(module, true);
  console.log(JSON.stringify({ passed, failed, scope: 'canonical public WAT, local host and real ProcessDesktop socket/Worker transport' }));
  assert.equal(failed, 0, 'public enabled-popup contract');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
