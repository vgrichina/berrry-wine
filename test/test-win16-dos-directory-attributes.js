'use strict';
// Public DOS3Call and INT 21h on an authored NE, using the real VFS.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const path = require('node:path');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const cases = [
  { path: 'C:\\WINDOWS\\TEMP', attrs: 0x10, expected: 0x10 },
  { path: 'C:\\ARCHIVE.DAT', attrs: 0x20, expected: 0x20 },
  { path: 'C:\\READONLY.DAT', attrs: 0x01, expected: 0x01 },
  { path: 'C:\\HIDDEN.DAT', attrs: 0x86, expected: 0x06 },
  { path: 'C:\\ABSENT.DAT', missing: true },
];
function image() {
  const { b } = modalImage();
  b.fill(0, 0x200);
  const c = [], relocs = [];
  const emit = (...bytes) => c.push(...bytes);
  const word = n => emit(n & 255, n >>> 8 & 255);
  const store = (prefix, offset) => { emit(...prefix); word(offset); };
  for (let route = 0; route < 2; route++) {
    for (let i = 0; i < cases.length; i++) {
      const output = (route * cases.length + i) * 16;
      b.write(cases[i].path + '\0', 0x1900 + i * 64, 'ascii');
      store([0x89, 0x26], output); // MOV [output],SP
      store([0x8c, 0x1e], output + 2); // MOV [output+2],DS
      emit(0xba); word(0x100 + i * 64); // DS:DX pathname
      emit(0xb9); word(0x5aa5); // untouched CX on failure
      emit(0xb8); word(0x4300);
      emit(0xf9); // STC: success must explicitly clear carry
      if (!route) {
        emit(0x9a); relocs.push(c.length); word(0xffff); word(0);
      } else emit(0xcd, 0x21);
      // Record all outputs before any flag-changing instruction.
      store([0xa3], output + 4);
      store([0x89, 0x0e], output + 6);
      emit(0x9c, 0x5a); // PUSHF; POP DX
      store([0x89, 0x16], output + 8);
      store([0x89, 0x26], output + 10);
      store([0x8c, 0x1e], output + 12);
    }
  }
  emit(0xc7, 0x06); word(0xf0); word(0x600d);
  emit(0xeb, 0xfe);
  assert(c.length < 0x1000);
  b.set(c, 0x200);
  b.writeUInt16LE(relocs.length, 0x1200);
  for (let i = 0; i < relocs.length; i++) {
    const p = 0x1202 + i * 8;
    b[p] = 3; b[p + 1] = 1; b.writeUInt16LE(relocs[i], p + 2);
    b.writeUInt16LE(2, p + 4); b.writeUInt16LE(102, p + 6);
  }
  return b;
}
(async () => {
  const module = new WebAssembly.Module(fs.readFileSync(process.env.WINE_TEST_WASM ||
    path.resolve(__dirname, '../build/wine-assembly.wasm')));
  const { exports: e, memory, hostCtx } = await require('./render-helper').bootRenderHarness({
    prebuiltModule: module, fonts: 'none',
  });
  for (const row of cases.filter(row => !row.missing && row.attrs !== 0x10)) {
    hostCtx.vfs.files.set(row.path.toLowerCase(), { data: Uint8Array.of(1, 2, 3), attrs: row.attrs });
  }
  assert(hostCtx.vfs.dirs.has('c:\\windows\\temp'));
  const bytes = image();
  new Uint8Array(memory.buffer).set(bytes, e.get_staging());
  assert(e.load_ne(bytes.length), 'genuine NE loader');
  const data = e.win16_seg_base_of(3);
  const get = offset => e.guest_read8(data + offset) | e.guest_read8(data + offset + 1) << 8;
  for (let n = 0; n < 20 && get(0xf0) !== 0x600d; n++) { e.clear_yield(); e.run(1000); }
  assert.equal(get(0xf0), 0x600d, 'both public routes completed');
  for (let route = 0; route < 2; route++) {
    for (let i = 0; i < cases.length; i++) {
      const row = cases[i], offset = (route * cases.length + i) * 16;
      const label = `${route ? 'INT21' : 'KERNEL.102'} ${row.path}`;
      assert.equal(get(offset + 10), get(offset), label + ' balanced stack');
      assert.equal(get(offset + 12), get(offset + 2), label + ' preserved DS');
      assert.equal(get(offset + 8) & 1, row.missing ? 1 : 0, label + ' carry');
      if (row.missing) {
        assert.equal(get(offset + 4), 2, label + ' file-not-found');
        assert.equal(get(offset + 6), 0x5aa5, label + ' no attribute output on failure');
      } else assert.equal(get(offset + 6), row.expected, label + ' DOS attributes');
    }
  }
  console.log('PASS DOS directory/file attributes, carry, stack and DS on KERNEL.102 and INT21');
})().catch(error => { console.error(error); process.exitCode = 1; });
