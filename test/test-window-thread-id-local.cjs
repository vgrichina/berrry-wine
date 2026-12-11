'use strict';

// Tiny verbatim production handler/registry closure. No full guest runtime or
// Windows run: lock/reset/z-order and host metadata are explicit seams; memory
// placement and slot retirement are fixtures. Real wnd_table_set publishes the
// creator, and real lookup/getter resolve it. No concurrent teardown is tested.
const fs = require('node:fs'), path = require('node:path');
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const {sourceFunction} = require('./wat-source-function');
const {compile} = require('../tools/watx');
const root = path.resolve(__dirname, '..');
const REGS = 256, STACK = 2048, OUT = 3000, WINDOWS = 4096, THREADS = 5100, PID = 5200;
const A = 0x10001, B = 0x10002, C = 0x10003;
const hash = b => crypto.createHash('sha256').update(b).digest('hex');

function closure() {
  const registry = fs.readFileSync(path.join(root, 'src/09c0-window-table.wat'), 'utf8');
  const handler = sourceFunction(fs.readFileSync(path.join(root, 'src/09a5b-handlers-window-late.wat'), 'utf8'),
    'handle_GetWindowThreadProcessId');
  const names = ['wnd_record_addr', 'wnd_table_find', 'wnd_table_set', 'wnd_thread_addr',
    'wnd_get_thread', 'current_process_id'];
  const functions = names.map(n => [n, sourceFunction(registry, n)]);
  const layout = registry.match(/\(layout WndRecord[\s\S]*?\(field state_ptr i32\)\)/)[0];
  const hints = ['wnd_find_hint0', 'wnd_find_hint1'].map(n =>
    registry.match(new RegExp(`\\(global \\$${n} \\(mut i32\\) \\(i32.const -1\\)\\)`))[0]);
  // Retirement is a read-only seam here; public lifetime coverage lives in
  // test-window-thread-pid-retired-target.js. Preserve these creator fixtures.
  const imports = {wnd_lookup_retired: '(param i32) (result i32)', host_get_window_info: '(param i32 i32) (result i32)', gs32: '(param i32 i32)',
    lock_wnd_acquire: '', lock_wnd_release: '', wnd_slot_reset: '(param i32)', wnd_z_init_slot: '(param i32)'};
  const constants = {reg_base: REGS, WND_RECORDS: WINDOWS, WND_THREAD_TABLE: THREADS,
    SHARED_PROCESS_ID: PID, MAX_WINDOWS: 8};
  const wat = `${Object.entries(imports).map(([n, sig]) => `(import "seam" "${n}" (func $${n} ${sig}))`).join('\n')}
    (memory 1 1 shared) (export "memory" (memory 0))
    ${layout}
    ${Object.entries(constants).map(([n, v]) => `(global $${n} i32 (i32.const ${v}))`).join('\n')}
    (global $current_thread_id (mut i32) (i32.const 1))
    (export "current" (global $current_thread_id))
    ${hints.join('\n')}
    ${functions.map(([, s]) => s).join('\n')}
    ${handler}
    (export "query" (func $handle_GetWindowThreadProcessId))
    (export "set" (func $wnd_table_set)) (export "find" (func $wnd_table_find))
    (export "owner" (func $wnd_get_thread))`;
  return {wat, bytes: compile(wat, new Map(), {mode: 'production'}).wasmBinary,
    hashes: Object.fromEntries([...functions, ['handler', handler], ['layout', layout],
      ...hints.map((s, i) => [`hint${i}`, s])].map(([n, s]) => [n, hash(s)]))};
}

function fixture(module) {
  const host = new Map(), trace = [];
  let write;
  const e = new WebAssembly.Instance(module, {seam: {
    wnd_lookup_retired: () => 0,
    host_get_window_info: (h, prop) => {assert.equal(prop, 3); trace.push(['host', h, prop]); return host.get(h >>> 0) || 0;},
    gs32: (p, v) => {trace.push(['store', p, v >>> 0]); write(p, v);},
    lock_wnd_acquire: () => {}, lock_wnd_release: () => {},
    wnd_slot_reset: () => {}, wnd_z_init_slot: () => {},
  }}).exports;
  const view = new DataView(e.memory.buffer), read = p => view.getUint32(p, true);
  write = (p, v) => view.setUint32(p, v, true);
  write(PID, 4242);
  function create(h, creator, proc = 0x401000) {
    const current = e.current.value; e.current.value = creator; e.set(h, proc); e.current.value = current;
    assert.ok(e.find(h) >= 0); assert.equal(e.owner(h) >>> 0, creator >>> 0);
    return e.find(h);
  }
  function call(h, output = OUT) {
    trace.length = 0;
    for (let i = 0; i < 32; i += 4) write(REGS + i, 0x12340000 + i);
    write(REGS + 16, STACK);
    for (let i = -4; i <= 4; i += 4) write(OUT + i, 0xa5a5a5a5);
    write(0, 0xdeadbeef);
    const registry = Buffer.from(e.memory.buffer).subarray(WINDOWS, PID).toString('hex');
    e.query(h, output, 0, 0, 0, 0);
    assert.equal(read(REGS + 16), STACK + 12);
    for (const i of [4, 8, 12, 20, 24, 28]) assert.equal(read(REGS + i), 0x12340000 + i);
    assert.equal(read(OUT - 4), 0xa5a5a5a5); assert.equal(read(OUT + 4), 0xa5a5a5a5);
    assert.equal(read(0), 0xdeadbeef);
    assert.equal(Buffer.from(e.memory.buffer).subarray(WINDOWS, PID).toString('hex'), registry);
    return {tid: read(REGS), pid: read(OUT), trace: trace.slice()};
  }
  return {e, host, read, write, create, call};
}

function run(artifacts) {
  const extracted = closure(), module = new WebAssembly.Module(extracted.bytes), cases = [], observations = [];
  const check = (name, fn) => {try {fn(); cases.push({name, pass: true});}
    catch (error) {cases.push({name, pass: false, error: error.stack});}};
  function expect(f, h, output, tid, pid) {
    const r = f.call(h, output); observations.push({hwnd: h, output, ...r});
    assert.equal(r.tid, tid >>> 0); assert.equal(r.pid, output && pid ? pid >>> 0 : 0xa5a5a5a5);
    assert.deepEqual(r.trace.filter(t => t[0] === 'store'), output && pid ? [['store', output, pid >>> 0]] : []);
  }
  for (const creator of [1, 2, 7, 16, 0x12345678, 0x80000002])
    for (const proc of [0, 0x401000]) for (const mirror of [0, 4242]) for (const output of [0, OUT]) {
      check(`creator=${creator} reader=3 proc=${proc} mirror=${mirror} output=${output}`, () => {
        const f = fixture(module); f.e.current.value = 3; f.create(A, creator, proc); f.host.set(A, mirror);
        expect(f, A, output, creator, 4242);
      });
    }
  for (const output of [0, OUT]) for (const partial of [false, true]) for (const h of [0, A, -1, 0x90002]) {
    check(`invalid hwnd=${h} partial=${partial} output=${output}: zero and conserve PID`, () => {
      const f = fixture(module); if (partial) f.create(B, 7, 0);
      expect(f, h, output, 0, 0);
    });
  }
  check('NULL with full table is still invalid', () => {
    const f = fixture(module); for (let i = 0; i < 8; i++) f.create(A + i, i + 2, 0);
    expect(f, 0, OUT, 0, 0);
  });
  for (const hint of [0, 1]) check(`retired hint${hint} cannot supply stale creator`, () => {
    const f = fixture(module); const slot = f.create(A, 7); if (hint) f.create(B, 16);
    f.write(WINDOWS + slot * 24, 0); expect(f, A, OUT, 0, 0);
  });
  check('recycled numeric HWND in different slot resolves current creator', () => {
    const f = fixture(module); const old = f.create(A, 7); f.write(WINDOWS + old * 24, 0);
    f.create(C, 16); const next = f.create(A, 2, 0); assert.notEqual(next, old);
    expect(f, A, OUT, 2, 4242);
  });
  check('same slot new HWND cannot lend old HWND its creator', () => {
    const f = fixture(module); const old = f.create(A, 7); f.write(WINDOWS + old * 24, 0);
    f.create(B, 16, 0); expect(f, A, OUT, 0, 0); expect(f, B, OUT, 16, 4242);
  });
  check('same HWND WNDPROC update retains original creator', () => {
    const f = fixture(module); f.create(A, 7); f.e.current.value = 16; f.e.set(A, 0);
    expect(f, A, OUT, 7, 4242);
  });
  check('standalone process ID fallback remains 1000', () => {
    const f = fixture(module); f.write(PID, 0); f.create(A, 7, 0); expect(f, A, OUT, 7, 1000);
  });
  check('host process ID precedence on a local record remains compatible', () => {
    const f = fixture(module); f.create(A, 7); f.host.set(A, 9000); expect(f, A, OUT, 7, 9000);
  });
  for (const output of [0, OUT]) check(`host-only foreign compatibility output=${output}`, () => {
    const f = fixture(module); f.host.set(A, 9000); expect(f, A, output, 1, 9000);
    // Historical 1 is compatibility only: no authoritative foreign thread metadata.
  });
  for (const mirror of [0, 4242]) check(`local unknown zero creator compatibility mirror=${mirror}`, () => {
    const f = fixture(module); f.create(A, 0, 0); f.host.set(A, mirror); expect(f, A, OUT, 1, 4242);
    // Zero metadata supplies no true creator ID. Preserve historical fallback 1.
  });
  const summary = {passed: cases.filter(c => c.pass).length, failed: cases.filter(c => !c.pass).length,
    hashes: extracted.hashes, observations, cases};
  if (artifacts) {
    fs.mkdirSync(artifacts, {recursive: true}); fs.writeFileSync(path.join(artifacts, 'closure.wat'), extracted.wat);
    fs.writeFileSync(path.join(artifacts, 'closure.wasm'), extracted.bytes);
    fs.writeFileSync(path.join(artifacts, 'cases.json'), JSON.stringify(summary, null, 2) + '\n');
  }
  console.log(JSON.stringify({passed: summary.passed, failed: summary.failed,
    failures: cases.filter(c => !c.pass).map(c => ({name: c.name, error: c.error}))}, null, 2));
  assert.equal(summary.failed, 0, 'GetWindowThreadProcessId local creator tiny production closure');
}
if (require.main === module) run(process.argv[2]);
module.exports = {closure, fixture, run};
