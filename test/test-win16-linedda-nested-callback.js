'use strict';

// Public authored NE GDI.100; exported FAR PASCAL callbacks and KERNEL51/52.
// Functional emulated guest callbacks only. Literal short lines avoid any
// raster/tie-breaking oracle, game input, Wine or retained run dependency.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { bootRenderHarness } = require('./render-helper');
const { compileSrcWasm } = require('./compile-src');
const { checkLoadPeEntry } = require('../lib/process-boot');
const hash = b => createHash('sha256').update(b).digest('hex');

function image() {
  const b = Buffer.from(modalImage().b), c = [], relocs = [], refs = [];
  b.fill(0, 0x200); b.writeUInt16LE(3, 0x9e); b.writeUInt16LE(12, 0x114);
  b[0x13c] = 3; b.write('GDI', 0x13d);
  const emit = (...v) => c.push(...v), word = v => emit(v & 255, v >>> 8 & 255);
  const mem = off => { emit(0xff, 0x36); word(off); };
  const api = (ordinal, module) => {
    emit(0x9a); relocs.push({ at: c.length, ordinal, module }); word(0xffff); word(0);
  };
  const store = (off, value) => { emit(0xc7, 0x06); word(off); word(value); };
  const line = (base, proc) => {
    for (const off of [base, base + 2, base + 4, base + 6, proc + 2, proc, base + 10, base + 8]) mem(off);
    api(100, 3);
  };
  const snapshot = off => {
    // Full registers including ESP, followed by all six actual selectors.
    for (let r = 0; r < 8; r++) { emit(0x66, 0x89, 0x06 | r << 3); word(off + r * 4); }
    for (let r = 0; r < 6; r++) { emit(0x8c, 0x06 | r << 3); word(off + 32 + r * 2); }
  };
  for (const ptr of [0x330, 0x334]) {
    emit(0x0e, 0x68); refs.push(c.length); word(0); emit(0x1e); api(51, 2);
    emit(0xa3); word(ptr); emit(0x89, 0x16); word(ptr + 2);
  }
  emit(0x8c, 0xd8, 0x8e, 0xe0, 0x8c, 0xc0, 0x8e, 0xe8); // FS=DS, GS=ES
  emit(0x66, 0xba, 0xef, 0xcd, 0xab, 0x89);
  line(0x300, 0x330); snapshot(0x700); store(0x31c, 0x600d);
  // Sequential control executes the same second line after outer resumes.
  emit(0x83, 0x3e); word(0x31a); emit(0, 0x75); const skip = c.length; emit(0);
  line(0x360, 0x334); snapshot(0x740); c[skip] = c.length - skip - 1;
  store(0x31e, 0x600d); emit(0xeb, 0xfe);
  const release = c.length;
  for (const ptr of [0x330, 0x334]) { mem(ptr + 2); mem(ptr); api(52, 2); }
  store(0x31e, 0x600d); emit(0xeb, 0xfe);
  const callbacks = [];
  for (const tag of [1, 2]) {
    callbacks.push(c.length);
    emit(0x55, 0x8b, 0xec, 0x66, 0x50, 0x66, 0x53);
    emit(0x83, 0x3e); word(0x340); emit(8, 0x72, 2, 0xeb, 0xfe);
    emit(0x8b, 0x1e); word(0x340); emit(0xc1, 0xe3, 5);
    for (const [at, off] of [[12, 0], [10, 2], [6, 4], [8, 6], [2, 8], [4, 10]]) {
      emit(0x8b, 0x46, at, 0x89, 0x87); word(0x400 + off);
    }
    emit(0x89, 0xe8, 0x89, 0x87); word(0x40c);
    for (const [modrm, off] of [[0xc8, 14], [0xd8, 16], [0xc0, 18], [0xd0, 20], [0xe0, 22], [0xe8, 24]]) {
      emit(0x8c, modrm, 0x89, 0x87); word(0x400 + off);
    }
    emit(0xc7, 0x87); word(0x41a); word(tag);
    emit(0xff, 0x06); word(0x340);
    if (tag === 1) {
      emit(0x83, 0x3e); word(0x340); emit(1, 0x0f, 0x85); const countSkip = c.length; word(0);
      emit(0x83, 0x3e); word(0x31a); emit(0, 0x0f, 0x84); const modeSkip = c.length; word(0);
      snapshot(0x600); line(0x360, 0x334);
      // A corrupted outer return can re-enter this nested caller. Observe it
      // once, then park before it consumes the outer callback frame twice.
      emit(0xff, 0x06); word(0x314);
      emit(0x83, 0x3e); word(0x314); emit(1, 0x76, 2, 0xeb, 0xfe);
      snapshot(0x640);
      // Record the exact event count at the nested caller resumption.
      emit(0xa1); word(0x340); emit(0xa3); word(0x318); store(0x316, 0x600d);
      for (const at of [countSkip, modeSkip]) { const d = c.length - at - 2; c[at] = d & 255; c[at + 1] = d >>> 8; }
    }
    emit(0x66, 0x5b, 0x66, 0x58, 0x5d, 0xca, 8, 0);
  }
  refs.forEach((at, i) => { c[at] = callbacks[i] & 255; c[at + 1] = callbacks[i] >>> 8; });
  assert(c.length < 0x1000);
  b.set(c, 0x200); b.writeUInt16LE(relocs.length, 0x1200);
  relocs.forEach((r, i) => {
    const p = 0x1202 + i * 8;
    b[p] = 3; b[p + 1] = 1; b.writeUInt16LE(r.at, p + 2);
    b.writeUInt16LE(r.module, p + 4); b.writeUInt16LE(r.ordinal, p + 6);
  });
  b.writeUInt16LE(0xc0, 0x84); b.writeUInt16LE(10, 0x86);
  b.set([2, 1, 1, callbacks[0] & 255, callbacks[0] >>> 8,
    1, callbacks[1] & 255, callbacks[1] >>> 8, 0, 0], 0x140);
  return { b, relocs, callbacks, release };
}
const cases = [
  ['sequential', 0, [-3, 7, 0, 7], [10, -5, 10, -3], [[1, -3, 7], [1, -2, 7], [1, -1, 7], [2, 10, -5], [2, 10, -4]]],
  ['nested', 1, [-3, 7, 0, 7], [10, -5, 10, -3], [[1, -3, 7], [2, 10, -5], [2, 10, -4], [1, -2, 7], [1, -1, 7]]],
  ['nested-zero', 1, [-3, 7, 0, 7], [10, -5, 10, -5], [[1, -3, 7], [1, -2, 7], [1, -1, 7]]],
  ['nested-reverse', 1, [-1, -1, 2, 2], [10, -5, 8, -7], [[1, -1, -1], [2, 10, -5], [2, 9, -6], [1, 0, 0], [1, 1, 1]]],
  ['nested-vertical', 1, [-3, 7, -3, 10], [10, -5, 12, -5], [[1, -3, 7], [2, 10, -5], [2, 11, -5], [1, -3, 8], [1, -3, 9]]],
];
async function run(bytes) {
  const h = await bootRenderHarness({ fonts: 'none', width: 16, height: 16, prebuiltModule: new WebAssembly.Module(bytes) });
  try {
    const e = h.exports, f = image();
    console.log(JSON.stringify({ moduleSha256: hash(bytes), fixtureSha256: hash(f.b) }));
    new Uint8Array(h.memory.buffer).set(f.b, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(f.b.length)), 'public NE loader');
    const code = e.win16_seg_base_of(1), data = e.win16_seg_base_of(3), stack = e.get_esp();
    const r16 = p => e.guest_read8(p) | e.guest_read8(p + 1) << 8;
    const w16 = (p, v) => { e.guest_write8(p, v & 255); e.guest_write8(p + 1, v >>> 8 & 255); };
    for (const r of f.relocs) {
      const off = r16(code + r.at);
      assert.equal(r16(code + r.at + 2), e.win16_thunk_sel());
      assert.equal(e.win16_thunk_module(off), r.module === 2 ? 1 : 3);
      assert.equal(e.win16_thunk_ordinal(off), r.ordinal);
    }
    const selectors = ['cs', 'ds', 'es', 'ss'].map(n => e['get_sreg_' + n]());
    const segments = [selectors[2], selectors[0], selectors[3], selectors[1], selectors[1], selectors[2]];
    const regs = [0, 0x24681357, 0x89abcdef, 0x13572468, stack, 0x3579468a, 0x468a579b, 0x579b68ac];
    const regNames = ['eax', 'ecx', 'edx', 'ebx', 'esp', 'ebp', 'esi', 'edi'];
    const snapshot = (off, values, label) => {
      for (let i = 0; i < 8; i++) assert.equal(e.guest_read32(data + off + 4 * i) >>> 0, values[i] >>> 0, label + ' full ' + regNames[i]);
      assert.deepEqual(Array.from({ length: 6 }, (_, i) => r16(data + off + 32 + i * 2)), segments, label + ' six selectors');
    };
    const only = process.argv.find(x => x.startsWith('--case='))?.slice(7);
    for (const [name, mode, outer, inner, expected] of cases) {
      if (only && only !== name) continue;
      for (let i = 0; i < 0x500; i++) e.guest_write8(data + 0x300 + i, 0xa5);
      outer.forEach((v, i) => w16(data + 0x300 + i * 2, v));
      inner.forEach((v, i) => w16(data + 0x360 + i * 2, v));
      e.guest_write32(data + 0x308, 0xfedc8123); e.guest_write32(data + 0x368, 0x8123fedc);
      for (const off of [0x314, 0x316, 0x318, 0x31c, 0x31e, 0x340]) w16(data + off, 0);
      w16(data + 0x31a, mode);
      for (let i = -256; i < 16; i++) e.guest_write8(stack + i, 0xa5);
      regNames.forEach((n, i) => e['set_' + n](i ? regs[i] : 0xfacea55a));
      e.clear_yield(); e.set_eip(code);
      let seen = 0, nestedChecked = false;
      for (let budget = 0; budget < 1024 && r16(data + 0x31e) !== 0x600d; budget++) {
        try { e.run(1); } catch (error) {
          const count = r16(data + 0x340);
          const records = Array.from({ length: Math.min(count, 8) }, (_, i) => {
            const p = data + 0x400 + i * 32;
            return [r16(p + 26), r16(p) << 16 >> 16, r16(p + 2) << 16 >> 16];
          });
          throw new Error(name + ' guest continuation fault before outer caller resumes ' + JSON.stringify({
            records, nestedResumptions: r16(data + 0x314), nestedResumed: r16(data + 0x316), outerResumed: r16(data + 0x31c),
            eip: e.get_eip(), esp: e.get_esp(), stack, code, callbacks: f.callbacks,
          }), { cause: error });
        }
        assert.equal(e.get_yield_reason(), 0, name + ' synchronous');
        assert(r16(data + 0x314) <= 1, name + ' nested caller resumes exactly once; outer must resume separately (actual ' + r16(data + 0x314) + ')');
        if (mode && !nestedChecked && r16(data + 0x316) === 0x600d) {
          const before = regNames.map((_, i) => e.guest_read32(data + 0x600 + i * 4) >>> 0); before[0] = 0;
          snapshot(0x640, before, name + ' first nested resumption');
          assert.equal(r16(data + 0x318), name === 'nested-zero' ? 1 : 3, name + ' inner completes before outer continues');
          nestedChecked = true;
        }
        const count = r16(data + 0x340);
        assert(count <= expected.length, name + ' count/end exclusion');
        while (seen < count) {
          const p = data + 0x400 + seen * 32, tag = r16(p + 26);
          assert.deepEqual([tag, r16(p) << 16 >> 16, r16(p + 2) << 16 >> 16], expected[seen], name + ' outer/inner order and point ' + seen);
          assert.equal(e.guest_read32(p + 4) >>> 0, tag === 1 ? 0xfedc8123 : 0x8123fedc, name + ' LPARAM identity');
          assert.equal(r16(p + 8), 0xff90, name + ' callback return IP');
          assert.equal(r16(p + 10), e.win16_thunk_sel(), name + ' callback return CS');
          assert.equal(r16(p + 12), (stack - (tag === 2 && mode ? 124 : 58)) & 65535, name + ' exact callback frame BP');
          assert.deepEqual([14, 16, 18, 20, 22, 24].map(o => r16(p + o)), [...selectors, selectors[1], selectors[2]], name + ' callback selectors');
          for (let i = 28; i < 32; i++) assert.equal(e.guest_read8(p + i), 0xa5, name + ' record guard');
          seen++;
        }
      }
      assert.equal(r16(data + 0x31e), 0x600d, name + ' finite budget/outer caller resumes');
      assert.equal(r16(data + 0x31c), 0x600d, name + ' first outer call resumes');
      assert.equal(seen, expected.length, name + ' complete count/excluded endpoints');
      snapshot(0x700, regs, name + ' outer caller');
      if (!mode) snapshot(0x740, regs, name + ' sequential caller');
      else {
        assert(nestedChecked, name + ' nested resumption observed');
        assert.equal(r16(data + 0x314), 1, name + ' nested caller resumes once');
        assert.equal(r16(data + 0x316), 0x600d, name + ' nested caller resumes');
        assert.equal(r16(data + 0x318), name === 'nested-zero' ? 1 : 3, name + ' nested resumption event order');
        const before = regNames.map((_, i) => e.guest_read32(data + 0x600 + i * 4) >>> 0); before[0] = 0;
        snapshot(0x640, before, name + ' nested caller');
      }
      assert.equal(e.get_esp(), stack, name + ' full Pascal stack cleanup');
      regNames.forEach((n, i) => assert.equal(e['get_' + n]() >>> 0, regs[i] >>> 0, name + ' final ' + n));
      for (let i = -256; i < -192; i++) assert.equal(e.guest_read8(stack + i), 0xa5, name + ' lower stack guard');
      for (let i = 0; i < 16; i++) assert.equal(e.guest_read8(stack + i), 0xa5, name + ' upper stack guard');
      for (let i = seen * 32; i < 8 * 32; i++) assert.equal(e.guest_read8(data + 0x400 + i), 0xa5, name + ' buffer perimeter');
      f.callbacks.forEach((v, i) => { assert.equal(r16(data + 0x330 + i * 4), v); assert.equal(r16(data + 0x332 + i * 4), selectors[0]); });
      w16(data + 0x31e, 0); e.set_eip(code + f.release);
      for (let i = 0; i < 64 && r16(data + 0x31e) !== 0x600d; i++) e.run(1);
      assert.equal(r16(data + 0x31e), 0x600d, name + ' both public FreeProcInstance calls return');
      assert.equal(e.get_esp(), stack, name + ' release Pascal cleanup');
      console.log(name + ' PASS');
    }
    console.log(JSON.stringify({ result: 'PASS', moduleSha256: hash(bytes), fixtureSha256: hash(f.b) }));
  } finally { h.hostCtx.stopAudio?.(); }
}
async function main() {
  if (!process.argv.includes('--child')) {
    const child = require('node:child_process').spawnSync(process.execPath,
      [...process.execArgv, __filename, ...process.argv.slice(2), '--child'],
      { encoding: 'utf8', timeout: 90000, maxBuffer: 1 << 20 });
    process.stdout.write(child.stdout || ''); process.stderr.write(child.stderr || '');
    assert.ifError(child.error); assert.equal(child.signal, null, 'finite parent timeout');
    assert.equal(child.status, 0, 'bounded guest regression subprocess'); return;
  }
  const tailCalls = !process.argv.includes('--compat');
  const bytes = process.argv.includes('--source') ? compileSrcWasm(undefined, { tailCalls })
    : fs.readFileSync(tailCalls ? 'build/wine-assembly.wasm' : 'build/wine-assembly.compat.wasm');
  await run(bytes);
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { image, run, cases };
