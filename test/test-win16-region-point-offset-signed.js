'use strict';

// Authored NE imports, no game assets or retained observations. Default: shipped
// module. --source compiles the actual full source closure in RAM; --compat
// selects the other shipped compiler mode. Neither mode writes a module.
// Win98 emulator compatibility: PtInRegion / OffsetRgn signed INT16 geometry.
// Shared public NE ABI harness follows the existing signed SetRectRgn test.
// Oracles below are literal geometry, independent of production conversion.
// Microsoft SDK3.0 vol.1 PtInRegion/OffsetRgn; vol.2 int = signed 16-bit.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { compileSrcWasm } = require('./compile-src');
const { checkLoadPeEntry } = require('../lib/process-boot');
const hash = b => createHash('sha256').update(b).digest('hex');

function image() {
  const b = Buffer.from(modalImage().b), code = [], relocs = [], entries = {};
  b.fill(0, 0x200);
  // USER, KERNEL retain the common fixture's module indices; add GDI.
  b.writeUInt16LE(3, 0x80 + 0x1e);
  b.writeUInt16LE(12, 0x80 + 0x94);
  b[0x80 + 0xbc] = 3; b.write('GDI', 0x80 + 0xbd);
  const emit = (...v) => code.push(...v);
  const word = v => emit(v & 255, (v >>> 8) & 255);
  const pushMem = off => { emit(0xff, 0x36); word(off); };
  const api = (ordinal, module = 3) => {
    emit(0x9a); relocs.push({ at: code.length, ordinal, module });
    word(0xffff); word(0);
  };
  // Each entry is ordinary guest code with its own relocated public far CALL.
  // Host chooses an entry and supplies argument data, never modifies code.
  for (const [name, ordinal, args, module] of [
    ['query', 134, [0x300, 0x302, 0x304], 3],
    ['create', 64, [0x300, 0x302, 0x304, 0x306], 3],
    ['combine', 47, [0x300, 0x302, 0x304, 0x306], 3],
    ['point', 161, [0x300, 0x302, 0x304], 3],
    ['offset', 101, [0x300, 0x302, 0x304], 3],
    ['delete', 69, [0x300], 3],
    ['getDC', 66, [0x300], 1], ['releaseDC', 68, [0x300, 0x302], 1],
    ['createWindow', 41, Array.from({ length: 15 }, (_, i) => 0x300 + i * 2), 1],
    ['windowRect', 32, [0x300, 0x302, 0x304], 1],
    ['destroyWindow', 53, [0x300], 1],
  ]) {
    entries[name] = code.length;
    args.forEach(pushMem);
    // Real guest instructions give FS/GS valid nonzero selector canaries.
    emit(0x8c, 0xd8, 0x8e, 0xe0, 0x8c, 0xc0, 0x8e, 0xe8);
    emit(0x8c, 0x26); word(0x320); emit(0x8c, 0x2e); word(0x322); // FS/GS
    api(ordinal, module);
    emit(0x8c, 0x26); word(0x324); emit(0x8c, 0x2e); word(0x326);
    // Store full EAX: catches a DWORD/handle return or unmasked upper bits.
    emit(0x66, 0xa3); word(0x310);
    emit(0xc7, 0x06); word(0x31e); word(0x600d);
    emit(0xeb, 0xfe);
  }
  assert(code.length < 0x1000);
  b.set(code, 0x200); b.writeUInt16LE(relocs.length, 0x1200);
  relocs.forEach((r, i) => {
    const p = 0x1202 + i * 8;
    b[p] = 3; b[p + 1] = 1; b.writeUInt16LE(r.at, p + 2);
    b.writeUInt16LE(r.module, p + 4); b.writeUInt16LE(r.ordinal, p + 6);
  });
  return { b, entries, relocs };
}

async function run(bytes, { only } = {}) {
  const diagnostics = [];
  const h = await bootRenderHarness({ fonts: 'none', width: 32, height: 32,
    prebuiltModule: new WebAssembly.Module(bytes),
    beforeInstantiate(ctx, host) {
      host.log_i32 = value => diagnostics.push(value >>> 0);
    } });
  try {
    const e = h.exports, f = image();
    new Uint8Array(h.memory.buffer).set(f.b, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(f.b.length)), 'public image loader recognizes NE');
    assert.equal(e.is_win16(), 1);
    const code = e.win16_seg_base_of(1), data = e.win16_seg_base_of(3);
    const read16 = p => e.guest_read8(p) | e.guest_read8(p + 1) << 8;
    const write16 = (p, v) => { e.guest_write8(p, v & 255); e.guest_write8(p + 1, v >>> 8 & 255); };
    for (const r of f.relocs) {
      const off = read16(code + r.at);
      assert.equal(read16(code + r.at + 2), e.win16_thunk_sel(), 'real imported selector');
      assert.equal(e.win16_thunk_module(off), r.module === 1 ? 2 : r.module === 2 ? 1 : 3, 'public module binding');
      assert.equal(e.win16_thunk_ordinal(off), r.ordinal, 'public ordinal binding');
    }
    const stack = e.get_esp(), segments = ['cs', 'ds', 'es', 'ss'];
    const savedSegments = segments.map(n => e['get_sreg_' + n]());
    const guards = { ebx: 0x13572468, ecx: 0x24681357, edx: 0x89abcdef,
      ebp: 0x3579468a, esi: 0x468a579b, edi: 0x579b68ac };
    let calls = 0;
    function call(name, args) {
      const windowLifecycle = name === 'createWindow' || name === 'destroyWindow';
      args.forEach((v, i) => write16(data + 0x300 + i * 2, v));
      write16(data + 0x31e, 0);
      e.set_esp(stack); e.set_eax(0xfacea55a);
      for (const [reg, value] of Object.entries(guards)) e['set_' + reg](value);
      // Region calls may touch only args + far return. This leaves an
      // immediate two-byte guard on each side, plus a larger lower sentinel.
      for (let i = -48; i < 16; i++) e.guest_write8(stack + i, 0xa5);
      // USER creation can invoke its built-in procedure on the caller's stack;
      // reserve that callback frame only for the separate window control.
      if (windowLifecycle)
        for (let i = -512; i < -480; i++) e.guest_write8(stack + i, 0xa5);
      e.clear_yield(); e.set_eip(code + f.entries[name]);
      for (let n = 0; n < 32 && read16(data + 0x31e) !== 0x600d; n++) {
        try { e.run(32); }
        catch (error) {
          console.error(JSON.stringify({ entry: name, diagnostics,
            moduleSha256: hash(bytes), fixtureSha256: hash(f.b) }));
          throw error;
        }
        assert.equal(e.get_yield_reason(), 0, name + ' stays synchronous');
      }
      assert.equal(read16(data + 0x31e), 0x600d, name + ' returns to caller CS:IP');
      assert.equal(e.get_esp(), stack, name + ' removes exact Pascal argument/far-return bytes');
      for (const [reg, value] of Object.entries(guards)) {
        // The separate USER lifecycle clears DX on callback return. All
        // region calls must preserve the full EDX canary.
        const expected = windowLifecycle && reg === 'edx' ? 0 : value >>> 0;
        assert.equal(e['get_' + reg]() >>> 0, expected, name + ' preserves ' + reg);
      }
      assert.deepEqual(segments.map(n => e['get_sreg_' + n]()), savedSegments, name + ' preserves selectors');
      assert.equal(read16(data + 0x320), savedSegments[1], name + ' nonzero FS canary');
      assert.equal(read16(data + 0x322), savedSegments[2], name + ' nonzero GS canary');
      assert.notEqual(read16(data + 0x320), 0);
      assert.notEqual(read16(data + 0x322), 0);
      assert.equal(read16(data + 0x324), read16(data + 0x320), name + ' FS');
      assert.equal(read16(data + 0x326), read16(data + 0x322), name + ' GS');
      const lower = windowLifecycle ? [-512, -480] : [-48, -4 - 2 * args.length];
      for (let i = lower[0]; i < lower[1]; i++)
        assert.equal(e.guest_read8(stack + i), 0xa5, name + ' lower stack canary');
      for (let i = 0; i < 16; i++)
        assert.equal(e.guest_read8(stack + i), 0xa5, name + ' upper stack canary');
      calls++;
      return e.guest_read32(data + 0x310) >>> 0;
    }
    const ds = e.get_sreg_ds();
    const dataIndex = e.win16_sel_to_index ? e.win16_sel_to_index(ds) : (ds >>> 3);
    const limit = e.win16_seg_limit(dataIndex);
    assert(limit >= 0x400 && limit <= 65536, 'documented descriptor extent');
    const readBytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
    let queries = 0;
    function query(handle, expectedType, rect, off = 0x101, sel = ds) {
      const p = e.win16_far_to_guest(sel, off), guard = p - 8;
      for (let i = 0; i < 32; i++) e.guest_write8(guard + i, 0xa5);
      const expected = readBytes(guard, 32);
      const sink = Buffer.from(new Uint8Array(h.memory.buffer, 0xf0, 16));
      if (rect) rect.forEach((v, i) => expected.writeInt16LE(v, 8 + i * 2));
      assert.equal(call('query', [handle, sel, off]), expectedType, 'complexity + zero upper EAX');
      const actual = readBytes(guard, 32);
      const bounds = [0, 1, 2, 3].map(i => actual.readInt16LE(8 + i * 2));
      assert.deepEqual(actual, expected, 'literal signed bounds ' + JSON.stringify(bounds) + ' and output guards');
      assert.deepEqual(Buffer.from(new Uint8Array(h.memory.buffer, 0xf0, 16)), sink, 'NULL sink unchanged');
      queries++;
    }
    const resources = [];
    function create(rect) {
      const handle = call('create', rect);
      assert(handle && handle <= 0xffff, 'real public mapped HRGN');
      resources.push(handle);
      return handle;
    }
    let points = 0, offsets = 0;
    function point(region, x, y, expected) {
      assert.equal(call('point', [region, x, y]), expected,
        'PtInRegion literal ' + JSON.stringify([x, y, expected]));
      points++;
    }
    function offset(region, dx, dy, type, rect) {
      assert.equal(call('offset', [region, dx, dy]), type,
        'OffsetRgn complexity ' + JSON.stringify([dx, dy]));
      query(region, type, rect);
      offsets++;
    }
    // Public producer + public consumer control before either suspect API.
    const control = create([0, 0, 8, 10]);
    query(control, 2, [0, 0, 8, 10]);
    if (only !== 'offset') {
      const minX = create([-32768, 2, -32760, 12]);
      query(minX, 2, [-32768, 2, -32760, 12]);
      point(minX, -32768, 2, 1);
      point(minX, -32761, 11, 1);
      point(minX, -32760, 2, 0); // right excluded
      point(minX, -32768, 12, 0); // bottom excluded
      const minY = create([2, -32768, 12, -32760]);
      query(minY, 2, [2, -32768, 12, -32760]);
      point(minY, 2, -32768, 1);
      point(minY, 11, -32761, 1);
      point(minY, 12, -32768, 0);
      point(minY, 2, -32760, 0);
      const max = create([32760, 32760, 32767, 32767]);
      query(max, 2, [32760, 32760, 32767, 32767]);
      point(max, 32760, 32760, 1);
      point(max, 32766, 32766, 1);
      point(max, 32767, 32766, 0);
      point(max, 32766, 32767, 0);
      const ordinary = create([-9, -7, 11, 13]);
      for (const [x, y, expected] of [
        [-9, -7, 1], [-1, -1, 1], [0, 0, 1], [10, 12, 1],
        [-10, 0, 0], [0, -8, 0], [11, 0, 0], [0, 13, 0],
      ]) point(ordinary, x, y, expected);
      const hole = create([-4, -3, 5, 6]);
      const donut = create([0, 0, 0, 0]);
      assert.equal(call('combine', [donut, ordinary, hole, 4]), 3);
      query(donut, 3, [-9, -7, 11, 13]);
      for (const [x, y, expected] of [
        [-9, -7, 1], [-5, 0, 1], [-4, 0, 0], [0, 0, 0],
        [4, 5, 0], [5, 0, 1], [0, 6, 1], [11, 0, 0],
      ]) point(donut, x, y, expected);
      const empty = create([0, 0, 0, 0]);
      point(empty, 0, 0, 0); point(empty, -32768, -32768, 0);
    }
    if (only !== 'point') {
      // Small, valid shapes stay within INT16 throughout. These literal boxes
      // reject the sentinel's low WORD zero rather than accepting wraparound.
      offset(control, -32768, 0, 2, [-32768, 0, -32760, 10]);
      point(control, -32768, 0, 1); point(control, -32760, 0, 0);
      offset(control, 32767, 0, 2, [-1, 0, 7, 10]);
      offset(control, 1, 0, 2, [0, 0, 8, 10]);
      offset(control, 0, -32768, 2, [0, -32768, 8, -32758]);
      point(control, 0, -32768, 1); point(control, 0, -32758, 0);
      offset(control, 0, 32767, 2, [0, -1, 8, 9]);
      offset(control, 0, 1, 2, [0, 0, 8, 10]);
      offset(control, -32768, -32768, 2, [-32768, -32768, -32760, -32758]);
      point(control, -32768, -32768, 1);
      offset(control, 32767, 32767, 2, [-1, -1, 7, 9]);
      offset(control, 1, 1, 2, [0, 0, 8, 10]);
      offset(control, -9, -11, 2, [-9, -11, -1, -1]);
      point(control, -9, -11, 1); point(control, -1, -1, 0);
      offset(control, 12, 15, 2, [3, 4, 11, 14]);
      point(control, 3, 4, 1); point(control, 11, 14, 0);
      offset(control, -3, -4, 2, [0, 0, 8, 10]);
      const outer = create([0, 0, 20, 20]), hole = create([5, 5, 15, 15]);
      const complex = create([0, 0, 0, 0]);
      assert.equal(call('combine', [complex, outer, hole, 4]), 3);
      offset(complex, -32768, -32768, 3, [-32768, -32768, -32748, -32748]);
      point(complex, -32768, -32768, 1);
      point(complex, -32763, -32763, 0);
      point(complex, -32753, -32763, 1);
      point(complex, -32748, -32768, 0);
      offset(complex, 32767, 32767, 3, [-1, -1, 19, 19]);
      offset(complex, 1, 1, 3, [0, 0, 20, 20]);
      point(complex, 0, 0, 1); point(complex, 5, 5, 0);
      point(complex, 15, 5, 1); point(complex, 20, 0, 0);
      const empty = create([0, 0, 0, 0]);
      offset(empty, -32768, -32768, 1, [0, 0, 0, 0]);
      point(empty, -32768, -32768, 0);
    }
    const deleted = call('create', [1, 2, 3, 4]);
    assert.equal(call('delete', [deleted]), 1);
    const dc = call('getDC', [0]); assert(dc);
    for (const invalid of [0, 0x42, 0xffff, deleted, dc]) {
      point(invalid, -32768, -32768, 0);
      assert.equal(call('offset', [invalid, -32768, -32768]), 0, 'invalid offset ERROR');
      query(invalid, 0, null);
      query(control, 2, [0, 0, 8, 10]);
    }
    assert.equal(call('releaseDC', [0, dc]), 1);
    for (const r of resources) assert.equal(call('delete', [r]), 1);
    // The identical 0x8000 word still means CW_USEDEFAULT to USER window
    // placement. Exercise the public consumer, rather than reimplementing or
    // directly calling the global conversion helper.
    Buffer.from('STATIC\0', 'ascii').forEach((v, i) => e.guest_write8(data + 0x500 + i, v));
    const hwnd = call('createWindow', [ds, 0x500, 0, 0, 0x00cf, 0,
      -32768, 0, -32768, 17, 0, 0, 0, 0, 0]);
    assert(hwnd, 'public default-position window created');
    const windowOut = data + 0x600;
    for (let i = -8; i < 16; i++) e.guest_write8(windowOut + i, 0xa5);
    assert.equal(call('windowRect', [hwnd, ds, 0x600]), 1);
    assert.deepEqual([0, 2, 4, 6].map(i => (read16(windowOut + i) << 16) >> 16),
      [20, 20, 500, 341], 'unchanged CW_USEDEFAULT position pair and Win16 extent');
    for (let i = -8; i < 16; i++) if (i < 0 || i >= 8)
      assert.equal(e.guest_read8(windowOut + i), 0xa5, 'window RECT output guards');
    assert.equal(call('destroyWindow', [hwnd]), 1);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'backend guest spans closed');
    console.log(JSON.stringify({ result: 'PASS', calls, queries, points, offsets, moduleSha256: hash(bytes),
      fixtureSha256: hash(f.b), source: process.argv.includes('--source'),
      tailCalls: !process.argv.includes('--compat') }));
  } finally { h.hostCtx.stopAudio?.(); }
}

async function main() {
  const tailCalls = !process.argv.includes('--compat');
  const bytes = process.argv.includes('--source') ? compileSrcWasm(undefined, { tailCalls })
    : fs.readFileSync(tailCalls ? 'build/wine-assembly.wasm' : 'build/wine-assembly.compat.wasm');
  await run(bytes, { only: process.argv.includes('--offset-only') ? 'offset' : process.argv.includes('--point-only') ? 'point' : undefined });
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { image, run };
