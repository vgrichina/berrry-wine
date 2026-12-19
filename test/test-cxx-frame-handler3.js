#!/usr/bin/env node
'use strict';
// Authored MSVC x86 metadata, PE imports and guest FS registrations. No game
// inputs, private runtime exports, patched handler results or host transfers.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { pe, BASE } = require('./test-dll-lifecycle-real-pe');
const le = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const raw = r => r - 0x1000 + 0x200;
function fixture() {
  const b = pe([]), o = 0x80 + 24;
  b.fill(0, raw(0x1800), raw(0x1e00));
  b.writeUInt32LE(0x1900, raw(0x1800)); b.writeUInt32LE(0x1880, raw(0x180c));
  b.writeUInt32LE(0x1900, raw(0x1810)); b.write('MSVCR80.dll\0', raw(0x1880));
  ['_CxxThrowException', '__CxxFrameHandler3'].forEach((name, i) => {
    b.writeUInt32LE(0x1a00 + i * 64, raw(0x1900 + i * 4));
    b.write(name + '\0', raw(0x1a02 + i * 64));
  });
  b.writeUInt32LE(40, o + 108); return b;
}
(async () => {
  const bytes = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  console.log('Module SHA-256: ' + crypto.createHash('sha256').update(bytes).digest('hex'));
  const exits = [];
  const { exports: e, memory } = await bootRenderHarness({
    prebuiltModule: new WebAssembly.Module(bytes), fonts: 'none',
    extraHostOverrides: { exit: c => exits.push(c >>> 0) },
  });
  const image = fixture(); new Uint8Array(memory.buffer).set(image, e.get_staging());
  assert.equal(e.load_pe(image.length) >>> 0, BASE + 0x2000);
  const put = (a, v) => e.guest_write32(a, v), get = a => e.guest_read32(a) >>> 0;
  const data = words => { const p = e.guest_alloc(Math.max(4, words.length * 4)); words.forEach((v, i) => put(p + i * 4, v)); return p; };
  const code = bytes => { const p = e.guest_alloc(bytes.length); bytes.forEach((v, i) => e.guest_write8(p + i, v)); return p; };
  const type = name => { const p = e.guest_alloc(64); Buffer.from(name + '\0').forEach((v, i) => e.guest_write8(p + 8 + i, v)); return p; };
  const tib = e.guest_alloc(64), stack = e.guest_alloc(0x10000) + 0xf000, out = e.guest_alloc(128);
  const stop = code([0xeb, 0xfe]);
  const td = type('.?AVAuthored@@'), sameName = type('.?AVAuthored@@'), wrong = type('.?AVOther@@');
  const obj = data([0x13572468, 0xabcdef98, 0, 0, 0, 0, 0, 0]);
  const mark = n => [0xa1, ...le(out), 0x6b, 0xc0, 10, 0x83, 0xc0, n, 0xa3, ...le(out)];
  const dtor = code([...mark(9), 0x89, 0x0d, ...le(out + 16), 0xc3]);
  const act1 = code([...mark(1), 0xc3]), act2 = code([...mark(2), 0xc3]);
  const copy = code([...mark(5), 0x8b, 0x44, 0x24, 4, 0x8b, 0x00, 0x89, 0x01, 0xc2, 4, 0]);
  const copyv = code([...mark(5), 0x8b, 0x44, 0x24, 8, 0xa3, ...le(out + 24),
    0x8b, 0x44, 0x24, 4, 0x8b, 0x00, 0x89, 0x01, 0xc2, 8, 0]);
  const obj2 = data([0x13572468, 0, 0, 0, 0, 0, 0, 0]), pointerTD = type('.PAVAuthored@@');
  const catches = [];
  for (const uop of [0, 1]) for (const mode of [
    'reference', 'nonmatch', 'catchall', 'second', 'const-decline', 'refonly-decline',
    'value', 'copy', 'copyvirtual', 'pointer-virtual', 'adjust', 'virtual', 'unwind', 'rethrow', 'newthrow', 'nested', 'unhandled',
  ]) {
    for (let k = 0; k < 128; k += 4) put(out + k, 0);
    exits.length = 0; e.set_uop(uop); e.set_fs_base(tib); put(tib, 0xffffffff);
    const rn = stack + 0x180, inner = stack + 0x100, ebp = rn + 12;
    const pointer = mode === 'pointer-virtual';
    put(obj, pointer ? obj2 : 0x13572468); put(obj + 4, pointer ? 0xf1230000 : data([0, 8]));
    if (pointer) put(obj2 + 4, data([0, 8]));
    const caught = code([...mark(3), 0x8b, 0x45, 0xe0, 0xa3, ...le(out + 8),
      0x89, 0x2d, ...le(out + 12), 0xb8, ...le(stop), 0xc3]);
    const rethrow = code([...mark(4), 0x6a, 0, 0x6a, 0, 0xff, 0x15, ...le(BASE + 0x1900), 0xcc]);
    const attrs = ['value', 'copy', 'copyvirtual', 'pointer-virtual', 'refonly-decline'].includes(mode) ? 0 : 8;
    const ct = data([pointer ? 1 : mode === 'refonly-decline' ? 2 : mode === 'copyvirtual' ? 4 : 0, pointer ? pointerTD : td, ['adjust', 'virtual', 'pointer-virtual'].includes(mode) ? 4 : 0, (pointer || mode === 'virtual') ? 4 : -1, (pointer || mode === 'virtual') ? 4 : 0, 4, mode === 'copy' ? copy : mode === 'copyvirtual' ? copyv : 0]);
    const ti = data([mode === 'const-decline' ? 1 : 0, pointer ? 0 : dtor, 0, data([1, ct])]);
    const ti2 = data([0, dtor, 0, data([1, ct])]);
    const newThrow = code([...mark(4), 0x68, ...le(ti2), 0x68, ...le(obj2), 0xff, 0x15, ...le(BASE + 0x1900), 0xcc]);
    const h = data([attrs, ['catchall', 'unhandled'].includes(mode) ? 0 : mode === 'nonmatch' ? wrong : pointer ? pointerTD : sameName, -32, caught]);
    const hm = mode === 'second' ? data([8, wrong, -32, 0, attrs, sameName, -32, caught]) : h;
    let tm = data([0, 2, 3, mode === 'second' ? 2 : 1, hm]);
    const um = data([-1, 0, 0, act1, 1, act2, -1, 0]);
    let actualUM = um, maxState = 4;
    if (mode === 'nested') {
      const rejoin = code([...mark(6), 0xb8, ...le(stop), 0xc3]);
      const nestedCaught = code([...mark(7), 0x8b, 0x45, 0xe0, 0xa3, ...le(out + 8),
        0x89, 0x2d, ...le(out + 12), 0xb8, ...le(rejoin), 0xc3]);
      const enclosingCaught = code([...mark(4), 0x89, 0x25, ...le(rn - 4),
        0x6a, 0, 0x6a, 0, 0xff, 0x15, ...le(BASE + 0x1900), 0xcc]);
      tm = data([3, 4, 5, 1, data([8, sameName, -32, nestedCaught]),
                 0, 2, 6, 1, data([8, sameName, -32, enclosingCaught])]);
      actualUM = data([-1, 0, 0, act1, 1, act2, 0, 0, 3, 0, 3, 0, 0, 0]); maxState = 7;
    }
    const fi = data([0x19930522, maxState, actualUM, mode === 'unhandled' ? 0 : mode === 'nested' ? 2 : 1, tm, 0, 0, 0, 1]);
    const thunk = code([0xb8, ...le(fi), 0xff, 0x25, ...le(BASE + 0x1904)]);
    // Guest writes FS:[0], RN saved ESP and state, matching a real prolog.
    const register = (r, next, handler, state, saved) => [
      0xc7, 0x05, ...le(r - 4), ...le(saved), 0xc7, 0x05, ...le(r), ...le(next),
      0xc7, 0x05, ...le(r + 4), ...le(handler), 0xc7, 0x05, ...le(r + 8), ...le(state),
      0x64, 0xc7, 0x05, ...le(0), ...le(r),
    ];
    let regs = register(rn, 0xffffffff, thunk, 2, stack + 32);
    if (['unwind', 'rethrow', 'newthrow'].includes(mode)) {
      const it = data([0, 2, 3, 1, data([8, sameName, -24, mode === 'newthrow' ? newThrow : rethrow])]);
      const ifi = data([0x19930522, 4, um, mode !== 'unwind' ? 1 : 0, it, 0, 0, 0, 1]);
      const ithunk = code([0xb8, ...le(ifi), 0xff, 0x25, ...le(BASE + 0x1904)]);
      regs.push(...register(inner, rn, ithunk, 2, stack + 16));
    }
    const caller = code([...regs, 0x68, ...le(ti), 0x68, ...le(obj), 0xff, 0x15, ...le(BASE + 0x1900),
      0xc7, 0x05, ...le(out + 4), ...le(1), 0xeb, 0xfe]);
    put(ebp - 32, 0xfeedfeed); put(rn + 16, 0xdeadbeef);
    e.set_esp(stack); e.set_eip(caller); e.clear_yield();
    for (let n = 0; n < 100 && !exits.length && (e.get_eip() >>> 0) !== stop; n++) e.run(100);
    assert.equal(get(out + 4), 0, `${mode}: throw cannot return`);
    const declines = ['nonmatch', 'const-decline', 'refonly-decline', 'unhandled'].includes(mode);
    if (declines) {
      assert.deepEqual(exits, [(0xe06d7363 | 0xde00) >>> 0], mode);
      assert.equal(get(out), 0, `${mode}: no unwind or catch during search`);
      assert.equal(e.get_eip() >>> 0, 0); assert.equal(e.get_yield_reason(), 2);
    } else {
      assert.deepEqual(exits, [], mode);
      assert.equal(e.get_eip() >>> 0, stop, `${mode}: real funclet continuation`);
      assert.equal(get(out), pointer ? 213 : mode === 'unwind' ? 212139 : mode === 'rethrow' ? 2142139 : mode === 'newthrow' ? 21492139 : mode === 'nested' ? 214769 : ['copy', 'copyvirtual'].includes(mode) ? 52139 : 2139, `${mode}: cleanup/catch/object destructor order`);
      assert.equal(get(out + 12), ebp, `${mode}: EBP=RN+12`);
      if (mode !== 'catchall') assert.equal(get(out + 8), pointer ? obj2 + 16 : ['value', 'copy', 'copyvirtual'].includes(mode) ? 0x13572468 : mode === 'newthrow' ? obj2 : obj + (mode === 'adjust' ? 4 : mode === 'virtual' ? 16 : 0), `${mode}: real catch object`);
      if (mode === 'copyvirtual') assert.equal(get(out + 24), 1, 'virtual-base copy constructor mostDerived argument');
      assert.equal(get(out + 16), pointer ? 0 : mode === 'newthrow' ? obj2 : obj, `${mode}: destructor this`);
      assert.equal(get(tib), rn, `${mode}: target registration retained`);
      assert.equal(e.get_esp() >>> 0, stack + 32, `${mode}: saved ESP at RN-4`);
      assert.equal(get(rn + 8), mode === 'nested' ? 5 : 3); assert.equal(get(rn + 16), 0xdeadbeef);
    }
    catches.push(mode);
  }
  console.log(`PASS __CxxFrameHandler3: ${catches.length} public PE/FS cases (uop 0/1)`);
})().catch(err => { console.error(err); process.exitCode = 1; });
