'use strict';

// Only the verbatim production GetTopWindow/registry closure is compiled.
// createWindowHost is the production import factory spread by host-imports.
// ProcessDesktop.attach/rows/publish/snapshot run unchanged. Its synchronous
// transport is a fixture supplying authority order; no socket/worker/OS IPC,
// CreateWindow, renderer compositor, Windows oracle or full runtime is claimed.
// Locks, slot reset, class/title/generation metadata and placement are seams.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {sourceFunction} = require('./wat-source-function');
const {compile} = require('../tools/watx');
const {createWindowHost} = require('../lib/host-window');
const {ProcessDesktop} = require('../lib/process-desktop');
const root = path.resolve(__dirname, '..');
const R = 256, S = 2048, W = 4096, T = 5000, O = 5100, Z = 5200;
const A = 0x10001, B = A + 1, C = A + 2, D = A + 3, F = 0x20001;
const V = 0x10000000, CHILD = 0x40000000, POPUP = 0x80000000, DISABLED = 0x08000000;
const hash = b => crypto.createHash('sha256').update(b).digest('hex');
function closure(read = f => fs.readFileSync(path.join(root, f), 'utf8')) {
  const registry = read('src/09c0-window-table.wat'), functions = [];
  for (const n of ['wnd_record_addr', 'wnd_thread_addr', 'wnd_table_find', 'wnd_table_set',
    'wnd_get_style', 'wnd_set_style', 'wnd_get_parent', 'wnd_set_parent', 'wnd_get_owner',
    'wnd_set_owner', 'wnd_find_first_child', 'wnd_find_child_z', 'wnd_slot_z_above',
    'wnd_lookup_retired', 'wnd_lookup_slot', 'wnd_z_addr_for_slot',
    'wnd_z_assign_top', 'wnd_z_init_slot', 'wnd_z_get', 'wnd_z_raise'])
    functions.push([n, sourceFunction(registry, n)]);
  functions.push(['wnd_slot_hwnd', sourceFunction(read('src/09c3-controls.wat'), 'wnd_slot_hwnd')]);
  functions.push(['handle_GetTopWindow', sourceFunction(read('src/09a5b-handlers-window-late.wat'), 'handle_GetTopWindow')]);
  const layout = registry.match(/\(layout WndRecord[\s\S]*?\(field state_ptr i32\)\)/)[0];
  const hints = ['wnd_find_hint0', 'wnd_find_hint1'].map(n =>
    registry.match(new RegExp(`\\(global \\$${n} \\(mut i32\\) \\(i32.const -1\\)\\)`))[0]);
  const hostImport = read('src/01-header.wat').split('\n').find(l => l.includes('(import "host" "get_window_related"'));
  const globals = {reg_base: R, WND_RECORDS: W, WND_THREAD_TABLE: T, OWNER_TABLE: O,
    WND_Z_ORDER_TABLE: Z, MAX_WINDOWS: 8, current_thread_id: 1};
  const exports = {query: 'handle_GetTopWindow', set: 'wnd_table_set', find: 'wnd_table_find',
    style: 'wnd_set_style', parent: 'wnd_set_parent', owner: 'wnd_set_owner',
    wnd_get_parent: 'wnd_get_parent', wnd_get_owner: 'wnd_get_owner',
    wnd_get_style_export: 'wnd_get_style', wnd_z_get: 'wnd_z_get', raise: 'wnd_z_raise'};
  const wat = `${hostImport}
    (import "seam" "noop" (func $lock_wnd_acquire))
    (import "seam" "noop" (func $lock_wnd_release))
    (import "seam" "slot" (func $wnd_slot_reset (param i32)))
    (import "seam" "noop" (func $gdi_refresh_window_dc_system_clips))
    (memory 1 1 shared) (export "memory" (memory 0)) ${layout} ${hints.join('\n')}
    ${Object.entries(globals).map(([n,v]) => `(global $${n} i32 (i32.const ${v}))`).join('\n')}
    (region.declare $WND_LOOKUP_RETIRED (size 8) (align 16))
    ${functions.map(([,s]) => s).join('\n')}
    ${Object.entries(exports).map(([n,f]) => `(export "${n}" (func $${f}))`).join('\n')}`;
  const compiled = compile(wat, new Map(), {mode: 'production'});
  assert.ok(compiled.success && compiled.wasmBinary, compiled.error || 'GetTopWindow closure compilation');
  return {wat, bytes: compiled.wasmBinary,
    hashes: Object.fromEntries([...functions, ['layout', layout], ['hostImport', hostImport]].map(([n,s]) => [n,hash(s)]))};
}
function fixture(module, mode) {
  const windows = {}, ctx = {renderer: {windows}};
  const imports = createWindowHost(ctx, {}).imports, calls = [];
  const e = new WebAssembly.Instance(module, {host: {get_window_related: (h,c) => {
    calls.push([h >>> 0,c]); return imports.get_window_related(h,c);
  }}, seam: {noop() {}, slot() {}}}).exports;
  ctx.getMemory = () => e.memory.buffer;
  // Only metadata/liveness adapters are fixtures; slot/parent/owner/style/z
  // publications below call actual production WAT over actual WND_RECORDS.
  ctx.exports = {...e, wnd_lookup_live: h => e.find(h) >= 0,
    wnd_lookup_generation: () => 1n, wnd_lookup_class: () => 0x80, wnd_lookup_title: () => 0};
  let published = [], snapshots = 0;
  const remote = [], authorityOrder = new Map();
  if (mode === 'broker') {
    const desktop = Object.create(ProcessDesktop.prototype);
    Object.assign(desktop, {contexts: [], hwndBase: A, processId: 1000});
    desktop.call = request => {
      if (request.op === 'publish') {published = request.rows; return true;}
      assert.equal(request.op, 'snapshot'); snapshots++;
      return {rows: [...published.map(r => ({...r, order: authorityOrder.get(r.hwnd) ?? r.z})), ...remote]};
    };
    desktop.attach(ctx, imports);
  }
  function create(h, style = V, parent = 0, owner = 0, rendered = true) {
    e.set(h, 0); e.style(h, style); e.parent(h, parent); e.owner(h, owner);
    assert.ok(e.find(h) >= 0);
    if (rendered) windows[h] = {hwnd: h, style: style >>> 0, isChild: !!(style & CHILD),
      parentHwnd: parent, ownerHwnd: owner, zOrder: e.wnd_z_get(h),
      visible: !!(style & V), enabled: !(style & DISABLED)};
  }
  function raise(h) {e.raise(h); if (windows[h]) windows[h].zOrder = e.wnd_z_get(h);}
  function query(h, expected, host = true) {
    calls.length = 0;
    const dv = new DataView(e.memory.buffer);
    for (let i = 0; i < 32; i += 4) dv.setUint32(R + i, 0x12340000 + i, true);
    dv.setUint32(R + 16, S, true);
    const before = Buffer.from(new Uint8Array(e.memory.buffer));
    e.query(h, 0, 0, 0, 0, 0);
    assert.equal(dv.getUint32(R, true), expected >>> 0, `HWND ${h.toString(16)}`);
    assert.equal(dv.getUint32(R + 16, true), S + 8, 'stdcall RET + one argument');
    for (const i of [4,8,12,20,24,28]) assert.equal(dv.getUint32(R+i,true), 0x12340000+i);
    assert.deepEqual(calls, host ? [[h >>> 0,5]] : []);
    // wnd_table_find hints may change during production broker publication.
    assert.deepEqual(Buffer.from(e.memory.buffer).subarray(W), before.subarray(W), 'registry and parallel tables read-only');
  }
  return {e, windows, remote, authorityOrder, create, raise, query,
    published: () => published, snapshots: () => snapshots};
}
function run(artifacts, extracted = closure()) {
  const module = new WebAssembly.Module(extracted.bytes), cases = [];
  const check = (name, fn) => {try {fn(); cases.push({name,pass:true});}
    catch(error) {cases.push({name,pass:false,error:error.stack});}};
  for (const mode of ['host','broker']) {
    check(`${mode}: creation/slot order contradicts top-level Z`, () => {
      const f = fixture(module, mode); f.create(A); f.create(B);
      assert.equal(f.e.wnd_lookup_slot(0), A); assert.equal(f.e.wnd_lookup_slot(1), B);
      f.query(0, B); f.query(0x10000, B);
    });
    check(`${mode}: reordered local windows without changing slots`, () => {
      const f = fixture(module, mode); f.create(A); f.create(B); f.raise(A);
      f.query(0, A); f.raise(B); f.query(0, B); f.raise(A); f.query(0, A);
      assert.equal(f.e.wnd_lookup_slot(0), A);
    });
    for (const style of [0, DISABLED, V | DISABLED, V]) check(`${mode}: top style ${style}`, () => {
      const f = fixture(module, mode); f.create(A); f.create(B, style); f.query(0, B);
    });
    check(`${mode}: owned popup included, WS_CHILD excluded`, () => {
      const f = fixture(module, mode); f.create(A); f.create(B, POPUP, 0, A);
      f.create(C, CHILD | V, A); f.query(0, B); f.query(0x10000, B);
      if (mode === 'broker') {
        assert.deepEqual(f.published().map(r => [r.hwnd,r.parent,r.owner]), [[A,0,0],[B,0,A],[C,A,0]]);
      }
    });
    check(`${mode}: no windows`, () => {
      const f = fixture(module, mode); f.query(0, 0); f.query(0x10000, 0);
    });
    check(`${mode}: nonNULL child behavior and stdcall preserved`, () => {
      const f = fixture(module, mode); f.create(A); f.create(B,CHILD|V,A); f.create(C,CHILD|V,A);
      f.create(D,CHILD|V,B);
      // Direct registry allocation here assigns top rank, unlike the actual
      // CreateWindowEx child-bottom insertion covered by the public suite.
      // Parent queries follow native sibling rank, never slot order.
      f.query(A,C,false); f.raise(B); f.query(A,B,false);
      f.raise(C); f.query(A,C,false); f.query(B,D,false); f.query(C,0);
    });
    check(`${mode}: owned popup is not nonNULL owner's child`, () => {
      const f = fixture(module, mode); f.create(A); f.create(B,POPUP|V,0,A); f.query(A,0);
    });
    check(`${mode}: host-only valid parent/child fallback`, () => {
      const f = fixture(module, mode); f.create(A);
      if (mode === 'host') {
        f.windows[F] = {hwnd:F,isChild:false,zOrder:10};
        f.windows[F+1] = {hwnd:F+1,isChild:true,parentHwnd:F,zOrder:20};
      } else f.remote.push({hwnd:F,parent:0,z:10,order:10}, {hwnd:F+1,parent:F,z:20,order:20});
      f.query(F,F+1);
    });
  }
  check('broker: higher foreign top-level beats every local slot', () => {
    const f = fixture(module,'broker'); f.create(A); f.create(B);
    f.remote.push({hwnd:F,parent:0,owner:0,z:1,order:99999,visible:false,enabled:false});
    f.query(0,F); f.query(0x10000,F); assert.ok(f.snapshots() >= 2);
  });
  check('broker: authority order takes priority over local renderer Z', () => {
    const f = fixture(module,'broker'); f.create(A); f.create(B);
    f.authorityOrder.set(A,20); f.authorityOrder.set(B,10); f.query(0,A);
    f.authorityOrder.set(B,30); f.query(0,B);
  });
  check('broker: unrendered actual registry publication still ordered', () => {
    const f = fixture(module,'broker'); f.create(A); f.create(B,POPUP|DISABLED,0,A,false);
    f.query(0,B);
    const row = f.published().find(r => r.hwnd === B);
    assert.deepEqual([row.parent,row.owner,row.z,row.visible,row.enabled], [0,A,f.e.wnd_z_get(B),false,false]);
  });
  const summary = {passed: cases.filter(c => c.pass).length, failed: cases.filter(c => !c.pass).length,
    scope: 'tiny production WAT + actual host/broker methods; explicit transport and metadata seams',
    moduleHash:hash(extracted.bytes), hashes:extracted.hashes, cases};
  if (artifacts) {
    fs.mkdirSync(artifacts,{recursive:true}); fs.writeFileSync(path.join(artifacts,'closure.wat'),extracted.wat);
    fs.writeFileSync(path.join(artifacts,'closure.wasm'),extracted.bytes);
    fs.writeFileSync(path.join(artifacts,'results.json'),JSON.stringify(summary,null,2)+'\n');
  }
  console.log(JSON.stringify(summary,null,2)); assert.equal(summary.failed,0,'GetTopWindow desktop order');
  return summary;
}
if (require.main === module) run(process.argv[2]);
module.exports = {closure,run};
