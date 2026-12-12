'use strict';
// PE32's directory count is variable. Short headers must load without treating
// the section table or omitted directory bytes as imports, resources or TLS.
const assert = require('assert/strict');
const fs = require('fs');
const {bootRenderHarness} = require('./render-helper');
const {checkLoadPeEntry} = require('../lib/process-boot');

const PE = 0x80, OPT = PE + 24, BASE = 0x400000;
function image(count, {capacity = count, dll = false, poison = false} = {}) {
  const b = Buffer.alloc(0x600), optionalSize = 96 + capacity * 8;
  const section = OPT + optionalSize;
  b.writeUInt16LE(0x5a4d, 0); b.writeUInt32LE(PE, 0x3c);
  b.writeUInt32LE(0x4550, PE); b.writeUInt16LE(0x14c, PE + 4);
  b.writeUInt16LE(1, PE + 6); b.writeUInt16LE(optionalSize, PE + 20);
  b.writeUInt16LE(dll ? 0x2102 : 0x102, PE + 22);
  b.writeUInt16LE(0x10b, OPT); b.writeUInt32LE(0x1000, OPT + 16);
  b.writeUInt32LE(BASE, OPT + 28); b.writeUInt32LE(0x1000, OPT + 32);
  b.writeUInt32LE(0x200, OPT + 36); b.writeUInt32LE(0x2000, OPT + 56);
  b.writeUInt32LE(0x200, OPT + 60); b.writeUInt32LE(count, OPT + 92);
  // These are physically in the optional header but excluded by its count.
  if (poison) for (let i = count; i < capacity; i++) {
    b.writeUInt32LE(0x7ffffff0, OPT + 96 + i * 8);
    b.writeUInt32LE(0x7ffffff0, OPT + 100 + i * 8);
  }
  b.write('.text', section, 'ascii'); b.writeUInt32LE(0x400, section + 8);
  b.writeUInt32LE(0x1000, section + 12); b.writeUInt32LE(0x400, section + 16);
  b.writeUInt32LE(0x200, section + 20); b.writeUInt32LE(0xe0000060, section + 36);
  b.fill(0xc3, 0x200);
  return b;
}

(async () => {
  const prebuiltModule = process.env.WINE_PE_TEST_WASM
    ? await WebAssembly.compile(fs.readFileSync(process.env.WINE_PE_TEST_WASM)) : null;
  const harness = await bootRenderHarness({fonts: 'none', prebuiltModule});
  const {exports: e, memory} = harness;
  const staging = e.get_staging() >>> 0, bytes = new Uint8Array(memory.buffer);
  const failures = []; let checks = 0;
  const check = (label, fn) => { checks++; try { fn(); } catch (error) { failures.push({label, error: error.message}); } };
  const stage = b => bytes.set(b, staging);
  const load = b => { stage(b); return checkLoadPeEntry(e.load_pe(b.length)); };

  for (const count of [0, 1, 2, 3, 5, 9, 10, 16]) {
    check('EXE short header with ' + count + ' directories', () => {
      assert.equal(load(image(count)), BASE + 0x1000);
      assert.equal(e.get_rsrc_rva(), 0);
    });
    check('DLL short header with ' + count + ' directories', () => {
      load(image(16)); const b = image(count, {dll: true}); stage(b);
      const before = e.get_dll_count();
      assert.equal(e.load_dll(b.length, 0x600000) >>> 0, 0x601000);
      assert.equal(e.get_dll_count(), before + 1);
    });
    check('EXE omitted entries ignore physical poison, count ' + count, () => {
      assert.equal(load(image(count, {capacity: 16, poison: true})), BASE + 0x1000);
      assert.equal(e.get_rsrc_rva(), 0);
    });
    check('DLL omitted entries ignore physical poison, count ' + count, () => {
      load(image(16)); const b = image(count, {capacity: 16, dll: true, poison: true}); stage(b);
      const before = e.get_dll_count();
      assert.equal(e.load_dll(b.length, 0x600000) >>> 0, 0x601000);
      assert.equal(e.get_dll_count(), before + 1);
    });
  }
  for (const [label, mutate] of [
    ['less than fixed PE32 header', b => b.writeUInt16LE(95, PE + 20)],
    ['directory count beyond optional size', b => b.writeUInt32LE(6, OPT + 92)],
    ['overflowing directory count', b => b.writeUInt32LE(0xffffffff, OPT + 92)],
    ['optional header past file', b => b.writeUInt16LE(0xffff, PE + 20)],
  ]) check(label + ' rejected without process writes', () => {
    load(image(16)); const b = image(5); mutate(b); stage(b);
    const oldImage = e.get_exe_size_of_image();
    assert.throws(() => checkLoadPeEntry(e.load_pe(b.length)), /load_pe -[67]/);
    assert.equal(e.get_exe_size_of_image(), oldImage);
  });
  // Process creation belongs to the main thread. Exercise the shared DLL
  // loader from separately initialized instances with real owning TIDs.
  load(image(16));
  for (let tid = 1; tid <= 16; tid++) {
    const t = tid === 1 ? e : (await bootRenderHarness({
      fonts: 'none', memory, prebuiltModule: harness.module,
    })).exports;
    if (tid !== 1) t.init_thread(tid - 1, e.get_image_base(), e.get_code_start(),
      e.get_code_end(), e.get_thunk_base(), e.get_thunk_end(), e.get_num_thunks(), e.get_rsrc_rva());
    check('short DLL under real TID ' + tid, () => {
      const b = image(5, {dll: true}), base = 0x600000 + tid * 0x10000;
      stage(b); const before = e.get_dll_count();
      assert.equal(t.load_dll(b.length, base) >>> 0, base + 0x1000);
      assert.equal(e.get_dll_count(), before + 1);
    });
  }
  console.log(JSON.stringify({checks, failed: failures.length, failures}));
  assert.equal(failures.length, 0, 'variable PE32 optional headers and absent-directory semantics');
  console.log('PASS short PE32 EXE/DLL headers, absent directory poison, bounded malformed headers, TIDs 1..16');
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
