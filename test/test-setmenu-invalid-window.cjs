'use strict';

// Verbatim production SetMenu + real registry lookup/hints/lifetime queries, compiled in a tiny
// module only. Seams: memory placement, direct registry publish/retire (not
// Create/DestroyWindow), and ALL menu/host/layout/visibility calls below.
// Trace assertions cover routing and ordering, not real menu rendering, Windows
// execution, or concurrent destruction safety. No exact LastError assertion.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {sourceFunction} = require('./wat-source-function');
const {compile} = require('../tools/watx');
const root = path.resolve(__dirname, '..');
const REGS = 256, WINDOWS = 4096, OWNERS = 8192;
const A = 0x10001, B = 0x10002, C = 0x10003, DYNAMIC = 0x800001, ALIAS = 0x800002;
const hash = text => crypto.createHash('sha256').update(text).digest('hex');

function closure() {
  const handler = sourceFunction(fs.readFileSync(path.join(root, 'src/09a4-handlers-gdi.wat'), 'utf8'), 'handle_SetMenu');
  const registry = fs.readFileSync(path.join(root, 'src/09c0-window-table.wat'), 'utf8');
  const names = ['wnd_record_addr', 'wnd_table_find', 'wnd_thread_addr', 'wnd_get_thread', 'wnd_lookup_live', 'wnd_lookup_retired'];
  const funcs = names.map(name => sourceFunction(registry, name));
  const layout = registry.match(/\(layout WndRecord[\s\S]*?\(field state_ptr i32\)\)/)[0];
  const imports = [
    ['host_get_window_info', '(param i32 i32) (result i32)'],
    ['menu_handle_is_valid', '(param i32) (result i32)'],
    ['menu_detached_existing', '(param i32) (result i32)'],
    ['menu_set_bar_from_dynamic', '(param i32 i32) (result i32)'],
    ['host_set_menu', '(param i32 i32)'], ['menu_load', '(param i32 i32)'],
    ['defwndproc_do_nccalcsize', '(param i32)'],
    ['wnd_is_effectively_visible', '(param i32) (result i32)'],
    ['defwndproc_do_ncpaint', '(param i32)'], ['paint_flag_set_inv', '(param i32)'],
  ].map(([name, signature]) => `(import "seam" "${name}" (func $${name} ${signature}))`).join('\n');
  const wat = `${imports}
    (memory 1 1 shared) (export "memory" (memory 0))
    ${layout}
    (region.declare-fixed $WND_LOOKUP_RETIRED (base 10240) (size 8) (align 1))
    (global $reg_base i32 (i32.const ${REGS}))
    (global $WND_RECORDS i32 (i32.const ${WINDOWS}))
    (global $WND_THREAD_TABLE i32 (i32.const ${OWNERS}))
    (global $MAX_WINDOWS i32 (i32.const 8))
    (global $wnd_find_hint0 (mut i32) (i32.const -1))
    (global $wnd_find_hint1 (mut i32) (i32.const -1))
    ${funcs.join('\n')}
    ${handler}
    (export "setMenu" (func $handle_SetMenu))
    (export "find" (func $wnd_table_find))
    (export "owner" (func $wnd_get_thread))
    (func (export "retire") (param $slot i32)
      (i32.store8 (i32.add (region.addr $WND_LOOKUP_RETIRED 0) (local.get $slot)) (i32.const 1)))`;
  return {wat, bytes: compile(wat, new Map(), {mode: 'production'}).wasmBinary,
    hashes: Object.fromEntries([['handle_SetMenu', hash(handler)], ['WndRecord', hash(layout)],
      ...names.map((name, i) => [name, hash(funcs[i])])])};
}

function fixture(module, visible = true) {
  const trace = [], hostLive = new Set(), menus = new Map([[A, 91], [B, 92]]);
  const record = (name, ...args) => trace.push([name, ...args]);
  const e = new WebAssembly.Instance(module, {seam: {
    host_get_window_info: (h, prop) => Number(prop === 4 && hostLive.has(h)),
    menu_handle_is_valid: () => 1, // Menu validity is an explicit seam in this HWND-only suite.
    menu_detached_existing: key => {record('alias', key); return key === 0xbe0007 ? ALIAS : 0;},
    menu_set_bar_from_dynamic: (h, key) => {
      record('dynamic', h, key);
      if (key !== DYNAMIC && key !== ALIAS) return 0;
      menus.set(h, key); return 1;
    },
    menu_load: (h, key) => {record('load', h, key); menus.set(h, key);},
    host_set_menu: (h, key) => record('host', h, key),
    defwndproc_do_nccalcsize: h => record('calc', h),
    wnd_is_effectively_visible: h => {record('visible', h); return Number(visible);},
    defwndproc_do_ncpaint: h => record('paint', h),
    paint_flag_set_inv: h => record('invalidate', h),
  }}).exports;
  const view = new DataView(e.memory.buffer);
  const read = p => view.getUint32(p, true), write = (p, value) => view.setUint32(p, value, true);
  const publish = (slot, h, owner = 1) => {write(OWNERS + slot * 4, owner); write(WINDOWS + slot * 24, h);};
  publish(0, A); publish(7, B, 2);
  const call = (h, menu) => {
    trace.length = 0; write(REGS, 0xdeadbeef); write(REGS + 16, 2048);
    e.setMenu(h, menu, 0, 0, 0, 0);
    return {bool: read(REGS), esp: read(REGS + 16), trace: trace.slice(), menus: [...menus]};
  };
  return {e, publish, call, hostLive};
}

function run(artifacts) {
  const extracted = closure(), module = new WebAssembly.Module(extracted.bytes), cases = [], observations = [];
  const check = (name, fn) => {try {fn(); cases.push({name, pass: true});}
    catch (error) {cases.push({name, pass: false, error: error.stack});}};
  for (const [label, h, retire] of [
    ['NULL with empty registry slots', 0], ['unknown odd', 0x90001],
    ['unknown even', 0x90002], ['negative', -1],
    ['retired cached slot', A, 0], ['cached slot reused for another HWND', B, C],
  ]) for (const menu of [0, DYNAMIC, 0xbe0009]) {
    const f = fixture(module);
    if (retire !== undefined) {
      assert.ok(f.e.find(h) >= 0); // Populate the actual production cache first.
      f.publish(h === A ? 0 : 7, retire, 2);
      assert.equal(f.e.find(h), -1);
    }
    const result = f.call(h, menu), title = `${label}, menu ${menu}`;
    observations.push({name: title, ...result});
    check(`${title}: failure BOOL`, () => assert.equal(result.bool, 0));
    check(`${title}: no menu/host/layout/visibility calls or mutation`, () => {
      assert.deepEqual(result.trace, []); assert.deepEqual(result.menus, [[A, 91], [B, 92]]);
    });
    check(`${title}: stdcall pops 12 bytes`, () => assert.equal(result.esp, 2060));
  }
  for (const [label, h, reuse] of [['current-thread live', A], ['foreign-thread live', B],
    ['reused slot new HWND', C, true], ['recycled same numeric HWND', B, 'same']]) {
    for (const visible of [false, true]) for (const [menu, key, dynamic] of [
      [0, 0, false], [DYNAMIC, DYNAMIC, true], [0xbe0007, ALIAS, true],
      [0xbe0009, 9, false], [0x80001, 1, false], [0x401234, 0x401234, false],
    ]) check(`${label}, visible ${visible}, menu ${menu}: preserved routing/BOOL/cleanup`, () => {
      const f = fixture(module, visible);
      if (reuse) {assert.equal(f.e.find(B), 7); f.publish(7, 0); f.publish(7, h, 2);}
      assert.equal(f.e.owner(h), h === A ? 1 : 2);
      const result = f.call(h, menu);
      assert.equal(result.bool, 1); assert.equal(result.esp, 2060);
      const selected = menu === 0xbe0007 ? ALIAS : menu;
      const expected = [['alias', menu], ['dynamic', h, selected]];
      if (!dynamic) expected.push(['load', h, key], ['calc', h]);
      expected.push(['host', h, key], ['visible', h]);
      if (visible) expected.push(['paint', h], ['invalidate', h]);
      assert.deepEqual(result.trace, expected);
      assert.equal(new Map(result.menus).get(h), key);
      assert.equal(new Map(result.menus).get(h === A ? B : A), h === A ? 92 : 91);
    });
  }
  for (const hostPublished of [false, true]) check('retired row rejected despite host publication '+hostPublished, () => {
    const f = fixture(module); f.e.retire(0); if (hostPublished) f.hostLive.add(A);
    const result = f.call(A, DYNAMIC); assert.equal(result.bool, 0); assert.deepEqual(result.trace, []);
  });
  check('absent row with authoritative host lifecycle admitted', () => {
    const f = fixture(module); f.hostLive.add(C); const result = f.call(C, DYNAMIC);
    assert.equal(result.bool, 1); assert.equal(new Map(result.menus).get(C), DYNAMIC);
  });
  const summary = {passed: cases.filter(c => c.pass).length, failed: cases.filter(c => !c.pass).length,
    hashes: extracted.hashes, observations, cases};
  if (artifacts) {
    fs.mkdirSync(artifacts, {recursive: true});
    fs.writeFileSync(path.join(artifacts, 'closure.wat'), extracted.wat);
    fs.writeFileSync(path.join(artifacts, 'closure.wasm'), extracted.bytes);
    fs.writeFileSync(path.join(artifacts, 'cases.json'), JSON.stringify(summary, null, 2) + '\n');
  }
  console.log(JSON.stringify(summary, null, 2));
  assert.equal(summary.failed, 0, 'SetMenu invalid HWND production closure');
}
if (require.main === module) run(process.argv[2]);
module.exports = {closure, fixture, run};
