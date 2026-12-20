'use strict';

// Authored public NE GDI.100 calls and real FAR PASCAL callbacks. No raster,
// game assets, test exports, retained run input or Windows tie-breaking oracle.
// SDK3: signed int16 endpoints, endpoint excluded, opaque lpData preserved.
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr1/#linedda
// https://www.pcjs.org/documents/books/mspl13/win/w3sdkr2/
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { checkLoadPeEntry } = require('../lib/process-boot');
const hash = b => createHash('sha256').update(b).digest('hex');

function image() {
  const b = Buffer.from(modalImage().b), c = [], relocs = [];
  b.fill(0, 0x200);
  b.writeUInt16LE(3, 0x80 + 0x1e);
  b.writeUInt16LE(12, 0x80 + 0x94);
  b[0x80 + 0xbc] = 3; b.write('GDI', 0x80 + 0xbd);
  const emit = (...v) => c.push(...v), word = v => emit(v & 255, v >>> 8 & 255);
  const mem = off => { emit(0xff, 0x36); word(off); };
  const api = (ordinal, module) => {
    emit(0x9a); relocs.push({ at: c.length, ordinal, module }); word(0xffff); word(0);
  };
  // Use the public procedure-instance API, then its actual returned DX:AX.
  emit(0x0e, 0x68); const cbref = c.length; word(0); emit(0x1e); api(51, 2);
  emit(0xa3); word(0x330); emit(0x89, 0x16); word(0x332);
  emit(0x8c, 0xd8, 0x8e, 0xe0, 0x8c, 0xc0, 0x8e, 0xe8); // FS=DS, GS=ES
  emit(0x66, 0xba, 0xef, 0xcd, 0xab, 0x89); // restore EDX canary after FARPROC result
  for (const off of [0x300, 0x302, 0x304, 0x306, 0x332, 0x330, 0x30a, 0x308]) mem(off);
  api(100, 3);
  emit(0x8c, 0x26); word(0x350); emit(0x8c, 0x2e); word(0x352);
  emit(0xc7, 0x06); word(0x31e); word(0x600d); emit(0xeb, 0xfe);
  const release = c.length;
  mem(0x332); mem(0x330); api(52, 2);
  emit(0xc7, 0x06); word(0x31e); word(0x600d); emit(0xeb, 0xfe);
  const callback = c.length; c[cbref] = callback & 255; c[cbref + 1] = callback >>> 8;
  // Preserve all non-result registers ourselves as a conforming callback.
  emit(0x55, 0x8b, 0xec, 0x66, 0x50, 0x66, 0x53);
  // Park before any ninth record even if a future run-budget bug stops polls.
  emit(0x83, 0x3e); word(0x340); emit(8, 0x72, 2, 0xeb, 0xfe);
  emit(0x8b, 0x1e); word(0x340); emit(0xc1, 0xe3, 5); // BX=count*32
  // Each record: x,y,opaque DWORD, returnIP/CS, frame BP, six selectors.
  for (const [at, off] of [[12, 0], [10, 2], [6, 4], [8, 6], [2, 8], [4, 10]]) {
    emit(0x8b, 0x46, at, 0x89, 0x87); word(0x400 + off);
  }
  emit(0x89, 0xe8, 0x89, 0x87); word(0x40c);
  for (const [modrm, off] of [[0xc8, 14], [0xd8, 16], [0xc0, 18], [0xd0, 20], [0xe0, 22], [0xe8, 24]]) {
    emit(0x8c, modrm, 0x89, 0x87); word(0x400 + off);
  }
  emit(0xff, 0x06); word(0x340);
  emit(0x66, 0x5b, 0x66, 0x58, 0x5d, 0xca, 8, 0); // real RETF 8
  assert(c.length < 0x1000);
  b.set(c, 0x200); b.writeUInt16LE(relocs.length, 0x1200);
  relocs.forEach((r, i) => {
    const p = 0x1202 + i * 8;
    b[p] = 3; b[p + 1] = 1; b.writeUInt16LE(r.at, p + 2);
    b.writeUInt16LE(r.module, p + 4); b.writeUInt16LE(r.ordinal, p + 6);
  });
  // Actual exported callback, with no MULTIPLEDATA prologue rewrite.
  b.writeUInt16LE(0xc0, 0x84); b.writeUInt16LE(7, 0x86);
  b.set([1, 1, 1, callback & 255, callback >>> 8, 0, 0], 0x140);
  return { b, relocs, callback, release };
}

// Literal expected points: horizontal/vertical and 45-degree lines have no
// uncertain half-pixel choices. Cross-zero short lines expose unsigned WORD
// widening through actual direction/count, even though callback WORDs alias.
const cases = [
  ['ordinary', [-3, 7, 0, 7], [[-3, 7], [-2, 7], [-1, 7]]],
  ['positive', [4, 5, 7, 8], [[4, 5], [5, 6], [6, 7]]],
  ['zero', [7, -9, 7, -9], []],
  ['min-x-start', [-32768, 11, -32765, 11], [[-32768, 11], [-32767, 11], [-32766, 11]]],
  ['min-x-end', [-32765, 11, -32768, 11], [[-32765, 11], [-32766, 11], [-32767, 11]]],
  ['min-y-start', [13, -32768, 13, -32765], [[13, -32768], [13, -32767], [13, -32766]]],
  ['min-y-end', [13, -32765, 13, -32768], [[13, -32765], [13, -32766], [13, -32767]]],
  ['max-x', [32764, -11, 32767, -11], [[32764, -11], [32765, -11], [32766, -11]]],
  ['max-x-reverse', [32767, -11, 32764, -11], [[32767, -11], [32766, -11], [32765, -11]]],
  ['max-y', [-13, 32764, -13, 32767], [[-13, 32764], [-13, 32765], [-13, 32766]]],
  ['max-y-reverse', [-13, 32767, -13, 32764], [[-13, 32767], [-13, 32766], [-13, 32765]]],
  ['min-diagonal', [-32768, -32768, -32765, -32765], [[-32768, -32768], [-32767, -32767], [-32766, -32766]]],
  ['min-diagonal-reverse', [-32765, -32765, -32768, -32768], [[-32765, -32765], [-32766, -32766], [-32767, -32767]]],
  ['max-diagonal', [32764, 32767, 32767, 32764], [[32764, 32767], [32765, 32766], [32766, 32765]]],
  ['max-diagonal-reverse', [32767, 32764, 32764, 32767], [[32767, 32764], [32766, 32765], [32765, 32766]]],
  ['cross-x', [-1, 9, 2, 9], [[-1, 9], [0, 9], [1, 9]]],
  ['cross-x-reverse', [2, 9, -1, 9], [[2, 9], [1, 9], [0, 9]]],
  ['cross-y', [9, -1, 9, 2], [[9, -1], [9, 0], [9, 1]]],
  ['cross-y-reverse', [9, 2, 9, -1], [[9, 2], [9, 1], [9, 0]]],
  ['zero-min', [-32768, -32768, -32768, -32768], []],
  ['zero-max', [32767, 32767, 32767, 32767], []],
];

async function run(bytes) {
  const h = await bootRenderHarness({ fonts: 'none', width: 16, height: 16,
    prebuiltModule: new WebAssembly.Module(bytes) });
  try {
    const e = h.exports, f = image();
    new Uint8Array(h.memory.buffer).set(f.b, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(f.b.length)), 'public NE loader');
    assert.equal(e.is_win16(), 1);
    const code = e.win16_seg_base_of(1), data = e.win16_seg_base_of(3);
    const r16 = p => e.guest_read8(p) | e.guest_read8(p + 1) << 8;
    const w16 = (p, v) => { e.guest_write8(p, v & 255); e.guest_write8(p + 1, v >>> 8 & 255); };
    for (const r of f.relocs) {
      const off = r16(code + r.at);
      assert.equal(r16(code + r.at + 2), e.win16_thunk_sel());
      assert.equal(e.win16_thunk_module(off), r.module === 2 ? 1 : 3);
      assert.equal(e.win16_thunk_ordinal(off), r.ordinal);
    }
    // Each callback owns44 continuation bytes; retain the exact BP check
    // and the same74-byte lower guard below its deepest saved register.
    const stack = e.get_esp(), selectors = ['cs', 'ds', 'es', 'ss'].map(n => e['get_sreg_' + n]());
    const regs = { ebx: 0x13572468, ecx: 0x24681357, edx: 0x89abcdef,
      ebp: 0x3579468a, esi: 0x468a579b, edi: 0x579b68ac };
    let total = 0, callbacks = 0;
    const only = process.argv.find(x => x.startsWith('--case='))?.slice(7);
    for (const [name, endpoints, expected] of cases) {
      if (only && only !== name) continue;
      const opaque = total % 2 ? 0x8123fedc : 0xfedc8123;
      endpoints.forEach((v, i) => w16(data + 0x300 + i * 2, v));
      e.guest_write32(data + 0x308, opaque); w16(data + 0x31e, 0); w16(data + 0x340, 0);
      for (let i = 0; i < 32 * 8; i++) e.guest_write8(data + 0x400 + i, 0xa5);
      for (let i = -140; i < 16; i++) e.guest_write8(stack + i, 0xa5);
      e.set_esp(stack); e.set_eax(0xfacea55a);
      for (const [n, v] of Object.entries(regs)) e['set_' + n](v);
      e.clear_yield(); e.set_eip(code);
      let seen = 0;
      // A single finite guest block per poll. A bad sentinel cannot run an
      // unbounded expanded walk; fail on the first newly recorded wrong point.
      for (let budget = 0; budget < 512 && r16(data + 0x31e) !== 0x600d; budget++) {
        e.run(1); assert.equal(e.get_yield_reason(), 0, name + ' synchronous');
        const count = r16(data + 0x340);
        assert(count <= expected.length, name + ' callback count/end exclusion');
        while (seen < count) {
          const p = data + 0x400 + seen * 32;
          assert.deepEqual([r16(p), r16(p + 2)].map(v => v << 16 >> 16), expected[seen], name + ' callback point ' + seen);
          assert.equal(e.guest_read32(p + 4) >>> 0, opaque, name + ' opaque LPARAM identity');
          assert.equal(r16(p + 8), 0xff90, name + ' actual callback continuation');
          assert.equal(r16(p + 10), e.win16_thunk_sel(), name + ' callback return selector');
          assert.equal(r16(p + 12), (stack - 58) & 65535, name + ' callback frame BP');
          assert.deepEqual([14, 16, 18, 20, 22, 24].map(o => r16(p + o)),
            [...selectors, selectors[1], selectors[2]], name + ' callback selectors');
          for (let i = 26; i < 32; i++) assert.equal(e.guest_read8(p + i), 0xa5, name + ' record guard');
          seen++;
        }
      }
      assert.equal(r16(data + 0x31e), 0x600d, name + ' finite execution budget/real far return');
      assert.equal(seen, expected.length, name + ' complete callback count');
      assert.equal(e.get_esp(), stack, name + ' exact Pascal cleanup');
      assert.equal(e.get_eax(), 0, name + ' existing void-result policy');
      for (const [n, v] of Object.entries(regs)) assert.equal(e['get_' + n]() >>> 0, v >>> 0, name + ' preserves ' + n);
      assert.deepEqual([...['cs', 'ds', 'es', 'ss'].map(n => e['get_sreg_' + n]()), r16(data + 0x350), r16(data + 0x352)],
        [...selectors, selectors[1], selectors[2]], name + ' caller selectors');
      for (let i = -140; i < -66; i++) assert.equal(e.guest_read8(stack + i), 0xa5, name + ' lower stack guard');
      for (let i = 0; i < 16; i++) assert.equal(e.guest_read8(stack + i), 0xa5, name + ' upper stack guard');
      for (let i = seen * 32; i < 8 * 32; i++) assert.equal(e.guest_read8(data + 0x400 + i), 0xa5, name + ' callback buffer perimeter');
      assert.equal(r16(data + 0x330), f.callback); assert.equal(r16(data + 0x332), selectors[0]);
      w16(data + 0x31e, 0); e.set_eip(code + f.release);
      for (let i = 0; i < 32 && r16(data + 0x31e) !== 0x600d; i++) e.run(1);
      assert.equal(r16(data + 0x31e), 0x600d, name + ' public FreeProcInstance returns');
      assert.equal(e.get_esp(), stack, name + ' release Pascal cleanup');
      callbacks += seen; total++;
    }
    console.log(JSON.stringify({ result: 'PASS', lines: total, callbacks, publicCalls: total * 3, moduleSha256: hash(bytes), fixtureSha256: hash(f.b), source: process.argv.includes('--source'), tailCalls: !process.argv.includes('--compat') }));
  } finally { h.hostCtx.stopAudio?.(); }
}
async function main() {
  const tailCalls = !process.argv.includes('--compat');
  const bytes = process.argv.includes('--source') ? compileSrcWasm(undefined, { tailCalls })
    : fs.readFileSync(tailCalls ? 'build/wine-assembly.wasm' : 'build/wine-assembly.compat.wasm');
  await run(bytes);
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { image, run, cases };
