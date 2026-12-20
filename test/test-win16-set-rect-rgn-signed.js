'use strict';

// Authored NE imports, no game assets or retained observations. Default: shipped
// module. --source compiles the actual full source closure in RAM; --compat
// selects the other shipped compiler mode. Neither mode writes a module.
// Win98 emulator compatibility: SetRectRgn signed INT16 geometry.
// SDK3.0 describes a void return; AX success/failure below is existing
// emulator bridge policy, not a historical Windows return-value guarantee.
// Microsoft Windows 3.0 SDK Reference vol.1 SetRectRgn, vol.2 int/RECT.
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
    ['set', 172, [0x300, 0x302, 0x304, 0x306, 0x308], 3],
    ['delete', 69, [0x300], 3],
    ['getDC', 66, [0x300], 1], ['releaseDC', 68, [0x300, 0x302], 1],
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
      args.forEach((v, i) => write16(data + 0x300 + i * 2, v));
      write16(data + 0x31e, 0);
      e.set_esp(stack); e.set_eax(0xfacea55a);
      for (const [reg, value] of Object.entries(guards)) e['set_' + reg](value);
      // Only args + far return may touch the caller's stack. This leaves an
      // immediate two-byte guard on each side, plus a larger lower sentinel.
      for (let i = -48; i < 16; i++) e.guest_write8(stack + i, 0xa5);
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
      for (const [reg, value] of Object.entries(guards))
        assert.equal(e['get_' + reg]() >>> 0, value >>> 0, name + ' preserves ' + reg);
      assert.deepEqual(segments.map(n => e['get_sreg_' + n]()), savedSegments, name + ' preserves selectors');
      assert.equal(read16(data + 0x320), savedSegments[1], name + ' nonzero FS canary');
      assert.equal(read16(data + 0x322), savedSegments[2], name + ' nonzero GS canary');
      assert.notEqual(read16(data + 0x320), 0);
      assert.notEqual(read16(data + 0x322), 0);
      assert.equal(read16(data + 0x324), read16(data + 0x320), name + ' FS');
      assert.equal(read16(data + 0x326), read16(data + 0x322), name + ' GS');
      for (let i = -48; i < -4 - 2 * args.length; i++)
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
    const region = call('create', [10, 20, 30, 40]);
    assert(region && region <= 0xffff, 'real public mapped HRGN');
    query(region, 2, [10, 20, 30, 40]); // Consumer control before producer.
    let mutations = 0;
    function set(input, expectedType, expected) {
      assert.equal(call('set', [region, ...input]), 1, 'existing bridge success AX');
      try { query(region, expectedType, expected); }
      catch (error) {
        console.error(JSON.stringify({ producer: 'GDI.172 SetRectRgn', input,
          expected, expectedType, moduleSha256: hash(bytes), fixtureSha256: hash(f.b) }));
        throw error;
      }
      mutations++;
    }
    // Each argument independently carries 0x8000 or 0x7fff. Reversed inputs
    // exercise existing region normalization, with literal normalized bounds.
    // All nonempty widths/heights stay <= 32767; no wrapped-zero expectation.
    set([-32768, 2, -32760, 12], 2, [-32768, 2, -32760, 12]);
    set([2, -32768, 12, -32760], 2, [2, -32768, 12, -32760]);
    set([-32760, 2, -32768, 12], 2, [-32768, 2, -32760, 12]);
    set([2, -32760, 12, -32768], 2, [2, -32768, 12, -32760]);
    set([32767, 2, 32760, 12], 2, [32760, 2, 32767, 12]);
    set([2, 32767, 12, 32760], 2, [2, 32760, 12, 32767]);
    set([32760, 2, 32767, 12], 2, [32760, 2, 32767, 12]);
    set([2, 32760, 12, 32767], 2, [2, 32760, 12, 32767]);
    set([-32768, -32768, -32760, -32760], 2, [-32768, -32768, -32760, -32760]);
    set([-90, -80, -10, -5], 2, [-90, -80, -10, -5]);
    set([1, 2, 11, 12], 2, [1, 2, 11, 12]);
    set([-7, -9, 8, 10], 2, [-7, -9, 8, 10]);
    set([11, 12, 1, 2], 2, [1, 2, 11, 12]);
    set([0, 0, 0, 0], 1, [0, 0, 0, 0]);
    set([-32768, 2, -32768, 12], 1, [0, 0, 0, 0]);
    set([2, -32768, 12, -32768], 1, [0, 0, 0, 0]);
    set([32767, 2, 32767, 12], 1, [0, 0, 0, 0]);
    set([2, 32767, 12, 32767], 1, [0, 0, 0, 0]);
    // Mutation replaces a genuinely complex region rather than extending it.
    const left = call('create', [1, 2, 11, 12]);
    const right = call('create', [21, 22, 31, 42]);
    assert.equal(call('combine', [region, left, right, 2]), 3);
    query(region, 3, [1, 2, 31, 42]);
    set([-32768, -6, -32760, 5], 2, [-32768, -6, -32760, 5]);
    // Invalid/deleted/wrong-type objects preserve the live region. Error AX
    // and untouched query output retain existing emulator policy.
    const deleted = call('create', [1, 2, 3, 4]);
    assert.equal(call('delete', [deleted]), 1);
    const dc = call('getDC', [0]); assert(dc);
    for (const invalid of [0, 0x42, 0xffff, deleted, dc]) {
      assert.equal(call('set', [invalid, -32768, -8, -32760, 8]), 0);
      query(invalid, 0, null);
      query(region, 2, [-32768, -6, -32760, 5]);
    }
    assert.equal(call('releaseDC', [0, dc]), 1);
    // A nonempty rectangle after repeated empty/error cases proves recovery.
    set([-10, -20, 30, 40], 2, [-10, -20, 30, 40]);
    for (const r of [region, left, right]) assert.equal(call('delete', [r]), 1);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'backend guest spans closed');
    console.log(JSON.stringify({ result: 'PASS', calls, queries, mutations, moduleSha256: hash(bytes),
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
