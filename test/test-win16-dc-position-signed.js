'use strict';

// Synthetic public NE DC state regression. No pixels, assets, test exports or
// retained run inputs. --source uses the complete current closure in RAM.
// Microsoft SDK POINT has two signed int16 fields; MoveToEx has an optional
// previous POINT and BOOL return. SetBrushOrg is separately documented 0..7.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/
// https://learn.microsoft.com/en-us/windows/win32/api/wingdi/nf-wingdi-movetoex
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
    ['query', 470, [0x300, 0x302, 0x304], 3],
    ['packed', 78, [0x300], 3],
    ['move', 483, [0x300, 0x302, 0x304, 0x306, 0x308], 3],
    ['brush', 148, [0x300, 0x302, 0x304], 3],
    ['createDC', 52, [0x300], 3], ['deleteDC', 68, [0x300], 3],
    ['saveDC', 30, [0x300], 3], ['restoreDC', 39, [0x300, 0x302], 3],
    ['select', 45, [0x300, 0x302], 3],
    ['createBrush', 66, [0x300, 0x302], 3], ['delete', 69, [0x300], 3],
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
    emit(0x66, 0x89, 0x16); word(0x314); // full EDX, including packed y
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

async function run(bytes) {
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
      // DC calls may touch only args + far return. This leaves an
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
        // BOOL DC calls preserve full EDX; packed POINT returns define DX.
        const packed = name === 'packed' || name === 'brush';
        const expected = windowLifecycle && reg === 'edx' ? 0 : packed && reg === 'edx' ? read16(data + 0x314) : value >>> 0;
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
      if (!windowLifecycle) assert.deepEqual(
        args.map((_, i) => read16(stack - args.length * 2 + i * 2)),
        args.slice().reverse().map(v => v & 65535), name + ' complete Pascal argument words unchanged');
      calls++;
      return e.guest_read32(data + 0x310) >>> 0;
    }
    const ds = e.get_sreg_ds();
    const dataIndex = e.win16_sel_to_index ? e.win16_sel_to_index(ds) : (ds >>> 3);
    const limit = e.win16_seg_limit(dataIndex);
    assert.equal(limit, 65536, 'fixture data/stack descriptor spans full far-offset range');
    const readBytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
    let queries = 0;
    function query(handle, expectedType, point, off = 0x101, sel = ds) {
      const p = e.win16_far_to_guest(sel, off), guard = p - 8;
      for (let i = 0; i < 32; i++) e.guest_write8(guard + i, 0xa5);
      const expected = readBytes(guard, 32);
      const sink = Buffer.from(new Uint8Array(h.memory.buffer, 0xf0, 16));
      if (point) point.forEach((v, i) => expected.writeInt16LE(v, 8 + i * 2));
      assert.equal(call('query', [handle, sel, off]), expectedType, 'query BOOL + zero upper EAX');
      const actual = readBytes(guard, 32);
      const bounds = [0, 1].map(i => actual.readInt16LE(8 + i * 2));
      assert.deepEqual(actual, expected, 'literal current position ' + JSON.stringify(bounds) + ' and output guards');
      assert.deepEqual(Buffer.from(new Uint8Array(h.memory.buffer, 0xf0, 16)), sink, 'NULL sink unchanged');
      queries++;
    }
    const mapsBefore = e.win16_handle_map_used();
    const dc = call('createDC', [0]), other = call('createDC', [0]);
    assert(e.win16_handle_map_used() >= mapsBefore + 2, 'wide backend HDCs cross real Win16 handle map');
    assert(dc && other && dc !== other && dc <= 65535 && other <= 65535);
    query(dc, 1, [0, 0]); query(other, 1, [0, 0]);
    const packed = (name, args, expected) => {
      const x = call(name, args);
      assert.deepEqual([x, e.guest_read32(data + 0x314) >>> 0],
        expected.map(v => v & 65535), name + ' DWORD split AX/DX, zero upper halves');
    };
    function move(x, y, old, off = 0x181, sel = ds) {
      const p = sel ? e.win16_far_to_guest(sel, off) : data + 0x181, guard = p - 8;
      for (let i = 0; i < 24; i++) e.guest_write8(guard + i, 0xa5);
      const expected = readBytes(guard, 24);
      const codeDecoy = off >= 8 && off < 0x800 ? readBytes(code + off - 8, 24) : null;
      if (sel) old.forEach((v, i) => expected.writeInt16LE(v, 8 + 2 * i));
      assert.equal(call('move', [dc, x, y, sel, off]), 1, 'MoveToEx BOOL');
      assert.deepEqual(readBytes(guard, 24), expected, 'previous POINT16 and exact output guards');
      if (codeDecoy) assert.deepEqual(readBytes(code + off - 8, 24), codeDecoy, 'same-offset wrong-selector decoy unchanged');
      query(dc, 1, [x, y]);
      packed('packed', [dc], [x, y]);
      query(other, 1, [0, 0]);
    }
    if (!process.argv.includes('--brush-only')) {
      move(12, -23, [0, 0]); // ordinary producer/query before sentinel probes
      let old = [12, -23];
      const minima = process.argv.includes('--min-y-first') ? [[19, -32768], [-32768, 17]] : [[-32768, 17], [19, -32768]];
      for (const point of [...minima, [32767, 21], [23, 32767],
        [-32768, -32768], [32767, 32767], [-1, -7], [123, 456], [0, 0]]) {
        move(...point, old); old = point;
      }
      move(-123, 234, old, 0, 0); // NULL optional output
      move(111, -222, [-123, 234], 0); // offset zero with nonzero selector is valid
      move(321, -456, [111, -222], limit - 4); // exact last POINT16
      move(-32768, 32767, [321, -456], 0xffff - 3); // far-offset end, no wrap
      query(dc, 1, [-32768, 32767], limit - 4);
      // Query requires its POINT; unlike MoveToEx, NULL is not optional.
      assert.equal(call('query', [dc, 0, 0]), 0);
      query(dc, 1, [-32768, 32767]);
      const saved = call('saveDC', [dc]); assert(saved);
      move(31, -41, [-32768, 32767]);
      assert.equal(call('restoreDC', [dc, saved]), 1);
      query(dc, 1, [-32768, 32767]);
      const first = call('saveDC', [dc]); assert(first);
      move(-11, 13, [-32768, 32767]);
      assert(call('saveDC', [dc])); move(29, -37, [-11, 13]);
      assert.equal(call('restoreDC', [dc, -1]), 1); query(dc, 1, [-11, 13]);
      assert.equal(call('restoreDC', [dc, first]), 1); query(dc, 1, [-32768, 32767]);
      assert.equal(call('restoreDC', [dc, -1]), 0); query(dc, 1, [-32768, 32767]);
      const wrong = call('createBrush', [0, 0x1234]); assert(wrong);
      const dead = call('createDC', [0]); assert.notEqual(dead, wrong);
      assert.equal(call('deleteDC', [dead]), 1);
      // Do not allocate anything until the stale handle has been tested;
      // handle-slot reuse would turn a deleted-DC probe into a type probe.
      for (const invalid of [0, 0x42, 0xffff, dead, wrong]) {
        const p = data + 0x201;
        for (let i = -8; i < 16; i++) e.guest_write8(p + i, 0xa5);
        const before = readBytes(p - 8, 24);
        assert.equal(call('move', [invalid, -32768, -32768, ds, 0x201]), 0, 'invalid DC BOOL');
        assert.deepEqual(readBytes(p - 8, 24), before, 'failed old-point output untouched');
        query(invalid, 0, null); query(dc, 1, [-32768, 32767]);
      }
      assert.equal(call('delete', [wrong]), 1);
    }
    // SDK SetBrushOrg coordinates must be 0..7: no out-of-contract signed
    // oracle, no invented GetBrushOrg ordinal, and no stock brush draw.
    const brush = call('createBrush', [0, 0x1234]); assert(brush);
    const stock = call('select', [other, brush]); assert(stock);
    packed('brush', [other, 7, 0], [0, 0]);
    packed('brush', [other, 0, 7], [7, 0]);
    const brushSave = call('saveDC', [other]); assert(brushSave);
    packed('brush', [other, 3, 5], [0, 7]);
    assert.equal(call('restoreDC', [other, brushSave]), 1);
    packed('brush', [other, 1, 2], [0, 7]);
    packed('brush', [other, 0, 0], [1, 2]);
    assert.equal(call('select', [other, stock]), brush);
    assert.equal(call('delete', [brush]), 1);
    assert.equal(call('deleteDC', [dc]), 1); assert.equal(call('deleteDC', [other]), 1);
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
    console.log(JSON.stringify({ result: 'PASS', calls, queries, moduleSha256: hash(bytes),
      fixtureSha256: hash(f.b), source: process.argv.includes('--source'),
      tailCalls: !process.argv.includes('--compat') }));
  } finally { h.hostCtx.stopAudio?.(); }
}

async function main() {
  const tailCalls = !process.argv.includes('--compat');
  const bytes = process.argv.includes('--source') ? compileSrcWasm(undefined, { tailCalls })
    : fs.readFileSync(tailCalls ? 'build/wine-assembly.wasm' : 'build/wine-assembly.compat.wasm');
  await run(bytes);
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { image, run };
