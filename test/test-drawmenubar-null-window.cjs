'use strict';

// Extract production code verbatim; compile only this tiny closure. Seams are
// memory placement, direct slot publication/retirement (not Create/DestroyWindow),
// and every menu/paint/host function imported below. Traces verify calls/order,
// not actual serialization, pixels, Windows execution, or destruction races.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const {sourceFunction} = require('./wat-source-function');
const {compile} = require('../tools/watx');
const root = path.resolve(__dirname, '..');
const REGS = 256, WINDOWS = 4096, RETIRED = 8192, A = 0x10001, B = 0x10002, C = 0x10003;
const hash = text => crypto.createHash('sha256').update(text).digest('hex');

function closure() {
  const handler = sourceFunction(fs.readFileSync(path.join(root, 'src/09c5-menu.wat'), 'utf8'), 'handle_DrawMenuBar');
  const registry = fs.readFileSync(path.join(root, 'src/09c0-window-table.wat'), 'utf8');
  const funcs = ['wnd_record_addr', 'wnd_table_find', 'wnd_lookup_live', 'wnd_lookup_retired'].map(n => sourceFunction(registry, n));
  const layout = registry.match(/\(layout WndRecord[\s\S]*?\(field state_ptr i32\)\)/)[0];
  const hints = ['wnd_find_hint0', 'wnd_find_hint1'].map(n => {
    const text = registry.match(new RegExp(`\\(global \\$${n} \\(mut i32\\) \\(i32.const -1\\)\\)`));
    assert.ok(text, n); return text[0];
  });
  const imports = [
    ['host_get_window_info', '(param i32 i32) (result i32)'],
    ['menu_source_get', '(param i32) (result i32)'],
    ['dynamic_menu_state_w', '(param i32) (result i32)'],
    ['menu_set_bar_from_dynamic', '(param i32 i32) (result i32)'],
    ['defwndproc_do_ncpaint', '(param i32)'], ['host_invalidate_frame', '(param i32)'],
  ].map(([n, sig]) => `(import "seam" "${n}" (func $${n} ${sig}))`).join('\n');
  const wat = `${imports}
    (memory 1 1 shared) (export "memory" (memory 0))
    ${layout}
    (region.declare-fixed $WND_LOOKUP_RETIRED (base ${RETIRED}) (size 8) (align 1))
    (global $reg_base i32 (i32.const ${REGS}))
    (global $WND_RECORDS i32 (i32.const ${WINDOWS}))
    (global $MAX_WINDOWS i32 (i32.const 8))
    ${hints.join('\n')}
    ${funcs.join('\n')}
    ${handler}
    (export "draw" (func $handle_DrawMenuBar))
    (export "find" (func $wnd_table_find))
    (export "hint0" (global $wnd_find_hint0))
    (export "hint1" (global $wnd_find_hint1))`;
  return {wat, bytes: compile(wat, new Map(), {mode: 'production'}).wasmBinary,
    hashes: {handler: hash(handler), layout: hash(layout), hints: hints.map(hash), registry: funcs.map(hash)}};
}

function fixture(module, source = 0, dynamic = false, serializeResult = 1) {
  const trace = [], versions = new Map(), snapshots = new Map(), hostLive = new Set();
  const record = (n, ...args) => trace.push([n, ...args]);
  const e = new WebAssembly.Instance(module, {seam: {
    host_get_window_info: (h, prop) => Number(prop === 4 && hostLive.has(h)),
    menu_source_get: h => {record('source', h); return source;},
    dynamic_menu_state_w: s => {record('state', s); return Number(dynamic);},
    menu_set_bar_from_dynamic: (h, s) => {
      record('serialize', h, s, versions.get(s));
      snapshots.set(h, versions.get(s)); return serializeResult;
    },
    defwndproc_do_ncpaint: h => record('paint', h, snapshots.get(h) ?? null),
    host_invalidate_frame: h => record('host', h),
  }}).exports;
  const view = new DataView(e.memory.buffer);
  const read = p => view.getUint32(p, true), write = (p, v) => view.setUint32(p, v, true);
  const publish = (slot, h) => write(WINDOWS + slot * 24, h);
  const retire = slot => view.setUint8(RETIRED + slot, 1);
  const call = h => {
    trace.length = 0;
    // Sentinels catch writes to registers besides EAX/ESP, including LastError-like additions.
    for (let i = 0; i < 32; i += 4) write(REGS + i, 0x12340000 + i);
    write(REGS + 16, 2048);
    e.draw(h, 0, 0, 0, 0, 0);
    const result = {bool: read(REGS), esp: read(REGS + 16), trace: trace.slice()};
    for (const i of [4, 8, 12, 20, 24, 28]) assert.equal(read(REGS + i), 0x12340000 + i);
    return result;
  };
  return {e, publish, retire, hostLive, call, versions, snapshots};
}

function run(artifacts) {
  const extracted = closure(), module = new WebAssembly.Module(extracted.bytes), cases = [], observations = [];
  const check = (name, fn) => {try {fn(); cases.push({name, pass: true});}
    catch (error) {cases.push({name, pass: false, error: error.stack});}};
  for (const [label, h, setup, slot] of [
    ['NULL empty', 0, () => {}, 0],
    ['NULL partially full', 0, f => {f.publish(0, A); f.publish(7, B);}, 1],
    ['NULL full', 0, f => {for (let i = 0; i < 8; i++) f.publish(i, A + i);}, -1],
    ['unknown odd', 0x90001, f => f.publish(0, A), -1],
    ['unknown even', 0x90002, f => f.publish(0, A), -1],
    ['negative', -1, f => f.publish(0, A), -1],
    ['retired hint0', A, f => {f.publish(0, A); f.e.find(A); f.publish(0, 0);}, -1],
    ['retired hint1', A, f => {f.publish(0, A); f.publish(7, B); f.e.find(A); f.e.find(B); f.publish(0, 0);}, -1],
    ['cached slot different handle', A, f => {f.publish(0, A); f.e.find(A); f.publish(0, C);}, -1],
    ['retired row still published at host', A, f => {f.publish(0, A); f.retire(0); f.hostLive.add(A);}, 0],
  ]) {
    const f = fixture(module, 0x800001, true); setup(f);
    check(`${label}: actual lookup semantics`, () => assert.equal(f.e.find(h), slot));
    const result = f.call(h); observations.push({name: label, ...result});
    check(`${label}: failure BOOL`, () => assert.equal(result.bool, 0));
    check(`${label}: no menu/paint/host calls or snapshot mutation`, () => {
      assert.deepEqual(result.trace, []); assert.equal(f.snapshots.size, 0);
    });
    check(`${label}: stdcall pops 8 bytes`, () => assert.equal(result.esp, 2056));
  }
  for (const [label, h, setup] of [
    ['live scan', A, f => f.publish(0, A)],
    ['hint0 hit', A, f => {f.publish(0, A); f.e.find(A);}],
    ['hint1 promotion', A, f => {f.publish(0, A); f.publish(7, B); f.e.find(A); f.e.find(B);}],
    ['reused slot new handle', C, f => {f.publish(7, B); f.e.find(B); f.publish(7, 0); f.publish(7, C);}],
    ['recycled numeric handle', B, f => {f.publish(7, B); f.e.find(B); f.publish(7, 0); f.publish(7, B);}],
    ['handle moved between slots', A, f => {f.publish(0, A); f.e.find(A); f.publish(0, C); f.publish(7, A);}],
    ['host-only lifecycle', C, f => f.hostLive.add(C)],
  ]) for (const [source, dynamic, serializeResult] of [[0, false, 1], [91, false, 1], [0x800001, true, 1], [0x800002, true, 0]]) {
    check(`${label}, source ${source}, serializer ${serializeResult}: routing and successive refresh`, () => {
      const f = fixture(module, source, dynamic, serializeResult); setup(f);
      for (const version of [11, 22]) {
        f.versions.set(source, version);
        const result = f.call(h), expected = [['source', h]];
        if (source) expected.push(['state', source]);
        if (dynamic) expected.push(['serialize', h, source, version]);
        expected.push(['paint', h, dynamic ? version : null], ['host', h]);
        assert.deepEqual(result, {bool: 1, esp: 2056, trace: expected});
      }
    });
  }
  const summary = {passed: cases.filter(c => c.pass).length, failed: cases.filter(c => !c.pass).length,
    hashes: extracted.hashes, observations, cases};
  if (artifacts) {
    fs.mkdirSync(artifacts, {recursive: true});
    fs.writeFileSync(path.join(artifacts, 'closure.wat'), extracted.wat);
    fs.writeFileSync(path.join(artifacts, 'closure.wasm'), extracted.bytes);
    fs.writeFileSync(path.join(artifacts, 'cases.json'), JSON.stringify(summary, null, 2) + '\n');
  }
  console.log(JSON.stringify(summary, null, 2));
  assert.equal(summary.failed, 0, 'DrawMenuBar HWND validation production closure');
}
if (require.main === module) run(process.argv[2]);
module.exports = {closure, fixture, run};
