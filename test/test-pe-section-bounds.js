'use strict';
// Issue #43 Loader: load_pe validates the headers and the whole section table
// before it copies a byte (the #21 DLL preflight, now shared as
// $pe_image_preflight); every load_pe failure code is a named thrown error in
// lib/process-boot.js; base relocation types other than ABSOLUTE/HIGHLOW are
// applied (HIGH, LOW, HIGHADJ) or reject the image instead of being skipped.
// Synthetic images only; modeled on test-pe-import-reloc-bounds.js (#22).
const assert = require('assert');
const { bootRenderHarness } = require('./render-helper');
const RegionMap = require('../lib/region-map.generated.js');
const { stageAndLoadPe } = require('../lib/process-boot');

const PE = 0x80, OPT = PE + 24, SH = OPT + 0xe0;
const SEC_RVA = 0x1000, SEC_RAW = 0x200, PREFERRED = 0x400000;

// One section at RVA 0x1000, raw bytes at 0x200, SizeOfImage 0x2000.
function makeImage({ dll = false, sectionSize = 0x1000 } = {}) {
  const b = Buffer.alloc(SEC_RAW + sectionSize);
  b.writeUInt16LE(0x5a4d, 0); b.writeUInt32LE(PE, 0x3c); b.writeUInt32LE(0x4550, PE);
  b.writeUInt16LE(0x14c, PE + 4); b.writeUInt16LE(1, PE + 6); b.writeUInt16LE(0xe0, PE + 20);
  b.writeUInt16LE(dll ? 0x2102 : 0x0102, PE + 22); b.writeUInt16LE(0x10b, OPT);
  b.writeUInt32LE(dll ? 0 : 0x1000, OPT + 16);
  b.writeUInt32LE(PREFERRED, OPT + 28); b.writeUInt32LE(0x1000, OPT + 32);
  b.writeUInt32LE(0x200, OPT + 36); b.writeUInt32LE(SEC_RVA + sectionSize, OPT + 56);
  b.writeUInt32LE(0x200, OPT + 60); b.writeUInt32LE(16, OPT + 92);
  b.write('.text', SH, 'ascii'); b.writeUInt32LE(sectionSize, SH + 8); b.writeUInt32LE(SEC_RVA, SH + 12);
  b.writeUInt32LE(sectionSize, SH + 16); b.writeUInt32LE(SEC_RAW, SH + 20);
  b.writeUInt32LE(0xe0000060, SH + 36);
  b.fill(0xc3, SEC_RAW);
  return b;
}
const mutate = (fn, opts) => { const b = makeImage(opts); fn(b); return b; };
const sec = (b, i, field, v) => b.writeUInt32LE(v >>> 0, SH + i * 40 + field);
const VSIZE = 8, VADDR = 12, RAWSIZE = 16, RAWPTR = 20;
const off = rva => rva - SEC_RVA + SEC_RAW;

(async () => {
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none' });
  const staging = e.get_staging() >>> 0;
  const stagingSize = e.get_staging_size() >>> 0;
  const bytes = () => new Uint8Array(memory.buffer);
  const view = () => new DataView(memory.buffer);
  const wa = guest => RegionMap.g2w(guest, PREFERRED);
  const quiet = () => {};

  const good = makeImage();
  bytes().set(good, staging);
  assert.strictEqual(e.load_pe(good.length) >>> 0, 0x401000, 'valid fixture loads');

  // -- load_pe rejects before touching the image or the process -------------
  const SENTINEL = 0x5a5aa5a5;
  const rejectsExe = (b, code, label, size = b.length) => {
    view().setUint32(wa(0x401000), SENTINEL, true);
    view().setUint32(wa(0x400000), SENTINEL, true);
    const imageSize = e.get_exe_size_of_image() >>> 0;
    bytes().set(b.subarray(0, Math.min(b.length, stagingSize)), staging);
    assert.strictEqual(e.load_pe(size) | 0, code, label);
    assert.strictEqual(view().getUint32(wa(0x401000), true) >>> 0, SENTINEL, label + ': no section copied');
    assert.strictEqual(view().getUint32(wa(0x400000), true) >>> 0, SENTINEL, label + ': no header copied');
    assert.strictEqual(e.get_exe_size_of_image() >>> 0, imageSize, label + ': process state untouched');
  };
  rejectsExe(good, -6, 'staged size below 0x40', 0x3f);
  rejectsExe(good, -6, 'staged size beyond the staging buffer', stagingSize + 1);
  rejectsExe(mutate(b => b.writeUInt32LE(b.length - 2, 0x3c)), -2, 'e_lfanew past the file');
  rejectsExe(mutate(b => b.writeUInt16LE(0x8664, PE + 4)), -6, 'x86-64 machine');
  rejectsExe(mutate(b => b.writeUInt16LE(0x20b, OPT)), -6, 'PE32+ optional header');
  rejectsExe(mutate(b => b.writeUInt16LE(0x60, PE + 20)), -6, 'optional header without data directories');
  rejectsExe(mutate(b => b.writeUInt32LE(0, OPT + 56)), -6, 'SizeOfImage 0');
  rejectsExe(mutate(b => b.writeUInt32LE(0x10000, OPT + 60)), -6, 'SizeOfHeaders past the file');
  rejectsExe(mutate(b => b.writeUInt16LE(200, PE + 6)), -7, 'section table past the file');
  rejectsExe(mutate(b => sec(b, 0, RAWPTR, 0x10000)), -7, 'section raw data starting past the file');
  rejectsExe(mutate(b => sec(b, 0, VSIZE, 0x1001)), -8, 'VirtualSize past SizeOfImage');
  rejectsExe(mutate(b => sec(b, 0, VADDR, 0x3000)), -8, 'VirtualAddress past SizeOfImage');
  rejectsExe(mutate(b => { sec(b, 0, VADDR, 0xfffff000); sec(b, 0, VSIZE, 0x2000); }), -8, 'section extent that wraps');
  rejectsExe(mutate(b => { sec(b, 0, VSIZE, 0); sec(b, 0, RAWSIZE, 0x1200); }), -8,
    'Watcom VirtualSize 0 with SizeOfRawData past SizeOfImage');
  const stackRoom = RegionMap.BASE.GUEST_STACK - RegionMap.GUEST_BASE;
  rejectsExe(mutate(b => b.writeUInt32LE(stackRoom + 0x1000, OPT + 56)), -9, 'SizeOfImage reaching the guest stack');
  rejectsExe(mutate(b => b.writeUInt32LE(0xfffff000, OPT + 28)), -9, 'image_base + SizeOfImage wrapping');

  // -- tolerated forms ------------------------------------------------------
  {
    // Alien Shooter: .rsrc SizeOfRawData passes SizeOfImage by 0x14 bytes past
    // its VirtualSize. The tail is clamped, not written past the image.
    const b = makeImage({ sectionSize: 0x1200 });
    b.writeUInt32LE(0x2000, OPT + 56); sec(b, 0, VSIZE, 0xe00); b.fill(0x77, off(0x1f00), off(0x2200));
    bytes().fill(0, wa(0x402000), wa(0x402200));
    bytes().set(b, staging);
    assert.strictEqual(e.load_pe(b.length) >>> 0, 0x401000, 'raw tail past SizeOfImage accepted');
    assert.strictEqual(bytes()[wa(0x401fff)], 0x77, 'raw bytes inside SizeOfImage copied');
    // The process heap starts at the image end and writes its own headers
    // there, so look for the section's bytes rather than an intact sentinel.
    for (let a = 0x402000; a < 0x402200; a += 4)
      assert.notStrictEqual(view().getUint32(wa(a), true) >>> 0, 0x77777777, 'raw tail past SizeOfImage not written');
  }
  {
    // Windows ME calc.exe: the last section's raw data runs past the end of
    // the file. Load it and zero the missing tail rather than leave old bytes.
    const b = makeImage().subarray(0, SEC_RAW + 0x800);
    bytes().fill(0xee, wa(0x401000), wa(0x402000));
    bytes().set(b, staging);
    assert.strictEqual(e.load_pe(b.length) >>> 0, 0x401000, 'short final raw tail accepted');
    assert.strictEqual(bytes()[wa(0x4017ff)], 0xc3, 'file bytes copied');
    assert.ok(bytes().subarray(wa(0x401800), wa(0x402000)).every(x => x === 0), 'missing raw tail zero filled');
  }

  // -- every failure code is a named error from the JS boot path ------------
  const named = (b, re, label) => assert.throws(() => stageAndLoadPe(e, memory.buffer, b, quiet), re, label);
  named(mutate(b => b.writeUInt16LE(0, 0)), /load_pe -1\): no MZ header/, '-1');
  named(mutate(b => b.writeUInt32LE(0, PE)), /load_pe -2\): no PE or NE header/, '-2');
  named(mutate(b => b.writeUInt16LE(0x8664, PE + 4)), /load_pe -6\): malformed or unsupported PE headers/, '-6');
  named(mutate(b => sec(b, 0, RAWPTR, 0x10000)), /load_pe -7\): section table or section raw data/, '-7');
  named(mutate(b => sec(b, 0, VSIZE, 0x1001)), /load_pe -8\): a section lies outside SizeOfImage/, '-8');
  named(mutate(b => b.writeUInt32LE(stackRoom + 0x1000, OPT + 56)), /load_pe -9\): SizeOfImage does not fit/, '-9');
  const fake = result => ({
    get_staging: () => staging, get_staging_size: () => stagingSize,
    get_guest_base: () => RegionMap.GUEST_BASE, load_pe: () => result,
  });
  for (const [result, re] of [[0, /load_pe 0\): could not allocate the static TLS/],
      [-3, /load_pe -3\): NE image has more segments/], [-4, /load_pe -4\): a previous Win16 process/],
      [-5, /load_pe -5\): malformed import directory/], [-77, /load_pe -77\): unknown failure code/]])
    assert.throws(() => stageAndLoadPe(fake(result), memory.buffer, good, quiet), re, String(result));
  assert.strictEqual(stageAndLoadPe(e, memory.buffer, good, quiet).entry, 0x401000, 'valid image after rejections');

  // An executable larger than staging: its tails are prehydrated by the host,
  // which owns the raw-data checks the WAT loader cannot make past the prefix.
  {
    const big = Buffer.alloc(stagingSize + 0x3000);
    makeImage().copy(big);
    big.writeUInt16LE(3, PE + 6); big.writeUInt32LE(0x5000, OPT + 56);
    big.write('.tail', SH + 40, 'ascii');
    sec(big, 1, VSIZE, 0x2000); sec(big, 1, VADDR, 0x2000); sec(big, 1, RAWSIZE, 0x2000);
    sec(big, 1, RAWPTR, stagingSize + 0x2000); sec(big, 1, 36, 0x40000040);
    big.fill(0x66, stagingSize + 0x2000);
    sec(big, 2, VSIZE, 0x1000); sec(big, 2, VADDR, 0x4000); sec(big, 2, 36, 0x40000040);
    sec(big, 2, RAWSIZE, 0x1000); sec(big, 2, RAWPTR, big.length + 0x1000);
    assert.throws(() => stageAndLoadPe(e, memory.buffer, big, quiet),
      /load_pe -7\): section \.tail|load_pe -7\): section .*past the/, 'oversized: raw data past the file');
    sec(big, 2, RAWPTR, 0); sec(big, 2, RAWSIZE, 0);
    bytes().fill(0xee, wa(0x402000), wa(0x404000));
    assert.strictEqual(stageAndLoadPe(e, memory.buffer, big, quiet).entry, 0x401000, 'oversized image loads');
    assert.strictEqual(bytes()[wa(0x402fff)], 0x66, 'prehydrated tail copied');
    assert.ok(bytes().subarray(wa(0x403000), wa(0x404000)).every(x => x === 0),
      'prehydrated raw tail past the file zero filled');
  }

  // -- DLLs share the preflight ---------------------------------------------
  let nextBase = 0x600000;
  const take = size => { const base = nextBase; nextBase += Math.ceil((size + 0x10000) / 0x10000) * 0x10000; return base; };
  const loadDll = (b, base) => {
    bytes().set(b, staging);
    const count = e.get_dll_count() >>> 0;
    const result = e.load_dll(b.length, base) >>> 0;
    return { published: (e.get_dll_count() >>> 0) === count + 1, result };
  };
  const rejectsDll = (b, label) => {
    const { published, result } = loadDll(b, take(0x2000));
    assert.ok(!published && result === 0, label + ': DLL rejected');
    assert.strictEqual(e.get_last_loaded_dll_index() | 0, -1, label + ': rejection, not a no-entry DLL');
  };
  rejectsDll(mutate(b => b.writeUInt16LE(0x8664, PE + 4), { dll: true }), 'DLL x86-64 machine');
  rejectsDll(mutate(b => sec(b, 0, VSIZE, 0x1001), { dll: true }), 'DLL VirtualSize past SizeOfImage');
  rejectsDll(mutate(b => sec(b, 0, RAWSIZE, 0x1001), { dll: true }), 'DLL raw data past the file');
  {
    const b = makeImage({ dll: true, sectionSize: 0x1200 });
    b.writeUInt32LE(0x2000, OPT + 56); sec(b, 0, VSIZE, 0xe00);
    const base = take(0x2000);
    view().setUint32(wa(base + 0x2000), SENTINEL, true);
    assert.ok(loadDll(b, base).published, 'DLL raw tail past SizeOfImage accepted');
    assert.strictEqual(view().getUint32(wa(base + 0x2000), true) >>> 0, SENTINEL, 'DLL raw tail clamped');
  }

  // -- relocation types -----------------------------------------------------
  // Block at RVA 0x1000 covering the fixups below; directory at 0x1800.
  const HL = 0x1100, HI = 0x1110, LO = 0x1120, ADJ = 0x1130;
  const relocImage = entries => {
    const b = makeImage({ dll: true });
    b.writeUInt32LE(0x12345678, off(HL));
    b.writeUInt16LE(0x0040, off(HI)); b.writeUInt16LE(0x1234, off(LO)); b.writeUInt16LE(0x0040, off(ADJ));
    b.writeUInt32LE(0x1000, off(0x1800)); b.writeUInt32LE(8 + entries.length * 2, off(0x1804));
    entries.forEach((v, i) => b.writeUInt16LE(v, off(0x1808 + i * 2)));
    b.writeUInt32LE(0x1800, OPT + 96 + 5 * 8); b.writeUInt32LE(8 + entries.length * 2, OPT + 100 + 5 * 8);
    return b;
  };
  {
    const LOW_HALF = 0x9234;  // a negative s16: HIGHADJ must sign-extend it
    const b = relocImage([0x3000 | (HL & 0xfff), 0x1000 | (HI & 0xfff), 0x2000 | (LO & 0xfff),
      0x4000 | (ADJ & 0xfff), LOW_HALF, 0]);
    const base = take(0x2000) + 0x3000;  // a delta with a non-zero low half
    assert.ok(loadDll(b, base).published, 'HIGH/LOW/HIGHADJ image accepted');
    const delta = (view().getUint32(wa(base + HL), true) - 0x12345678) >>> 0;
    assert.ok(delta !== 0, 'image was rebased');
    assert.strictEqual(view().getUint16(wa(base + HI), true), (0x0040 + (delta >>> 16)) & 0xffff, 'HIGH');
    assert.strictEqual(view().getUint16(wa(base + LO), true), (0x1234 + delta) & 0xffff, 'LOW');
    const adj = ((((0x0040 << 16) + ((LOW_HALF << 16) >> 16) + delta + 0x8000) >>> 16) & 0xffff);
    assert.strictEqual(view().getUint16(wa(base + ADJ), true), adj, 'HIGHADJ');
  }
  // A directory holding its block twice (Hydorah's MinGW saudio.dll) adds the
  // delta once, not twice; a different block for the same page still applies.
  {
    const b = makeImage({ dll: true });
    b.writeUInt32LE(0x12345678, off(HL)); b.writeUInt32LE(0x11111111, off(HL + 4));
    const block = [0x1000, 12, 0x3000 | (HL & 0xfff), 0];
    const other = [0x1000, 12, 0x3000 | ((HL + 4) & 0xfff), 0];
    const words = [block, block, other];
    let p = 0x1800;
    for (const [page, size, e0, e1] of words) {
      b.writeUInt32LE(page, off(p)); b.writeUInt32LE(size, off(p + 4));
      b.writeUInt16LE(e0, off(p + 8)); b.writeUInt16LE(e1, off(p + 10)); p += size;
    }
    b.writeUInt32LE(0x1800, OPT + 96 + 5 * 8); b.writeUInt32LE(p - 0x1800, OPT + 100 + 5 * 8);
    const base = take(0x2000) + 0x3000;
    assert.ok(loadDll(b, base).published, 'repeated relocation block accepted');
    const delta = (view().getUint32(wa(base + HL + 4), true) - 0x11111111) >>> 0;
    assert.ok(delta !== 0, 'repeated-block image was rebased');
    assert.strictEqual(view().getUint32(wa(base + HL), true) >>> 0, (0x12345678 + delta) >>> 0,
      'a byte-identical repeated block is applied once');
  }
  const untouched = (b, label) => {
    const base = take(0x2000) + 0x3000;
    const { published } = loadDll(b, base);
    assert.ok(!published, label + ': rejected');
    assert.strictEqual(view().getUint32(wa(base + HL), true) >>> 0, 0x12345678, label + ': no fixup written');
  };
  untouched(relocImage([0x3000 | (HL & 0xfff), 0x4000 | (ADJ & 0xfff)]), 'HIGHADJ with no low-half entry');
  untouched(relocImage([0x3000 | (HL & 0xfff), 0x5000 | (HI & 0xfff), 0]), 'type 5 (MIPS_JMPADDR)');
  untouched(relocImage([0x3000 | (HL & 0xfff), 0xa000 | (HI & 0xfff), 0]), 'type 10 (DIR64) in a PE32 image');
  untouched(relocImage([0x3000 | (HL & 0xfff), 0x1000 | 0xfff, 0]), 'HIGH fixup ending past SizeOfImage');

  console.log('PASS PE section bounds: headers, section table, raw data, SizeOfImage and guest window checked ' +
    'before load_pe copies; every load_pe code is a named error; HIGH/LOW/HIGHADJ applied, other types rejected');
})().catch(error => { console.error(error.stack || error.message); process.exit(1); });
