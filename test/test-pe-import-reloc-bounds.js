'use strict';
// Issue #22 items 1-2: the import-descriptor/thunk walks and the base
// relocation walk read RVAs out of the image, so a crafted image must be a
// clean load failure, never a walk out of the image or the thunk zone.
// Synthetic images only; modeled on test-pe-truncated-dll-raw.js (#21).
const assert = require('assert');
const { bootRenderHarness } = require('./render-helper');
const RegionMap = require('../lib/region-map.generated.js');
const { loadDll, importsByDll, detectRequiredDlls } = require('../lib/dll-loader');
const { stageAndLoadPe } = require('../lib/process-boot');

const PE = 0x80, OPT = PE + 24, SH = OPT + 0xe0;
const SEC_RVA = 0x1000, SEC_RAW = 0x200, PREFERRED = 0x400000;

// One section at RVA 0x1000 whose raw bytes run to SizeOfImage, so every
// RVA the cases name below is backed by file bytes.
function makeImage(sectionSize = 0x1000) {
  const b = Buffer.alloc(SEC_RAW + sectionSize);
  b.writeUInt16LE(0x5a4d, 0); b.writeUInt32LE(PE, 0x3c); b.writeUInt32LE(0x4550, PE);
  b.writeUInt16LE(0x14c, PE + 4); b.writeUInt16LE(1, PE + 6); b.writeUInt16LE(0xe0, PE + 20);
  b.writeUInt16LE(0x2102, PE + 22); b.writeUInt16LE(0x10b, OPT);
  b.writeUInt32LE(0, OPT + 16);                       // no entry point
  b.writeUInt32LE(PREFERRED, OPT + 28); b.writeUInt32LE(0x1000, OPT + 32);
  b.writeUInt32LE(0x200, OPT + 36); b.writeUInt32LE(SEC_RVA + sectionSize, OPT + 56);
  b.writeUInt32LE(0x200, OPT + 60); b.writeUInt32LE(16, OPT + 92);
  b.write('.text', SH, 'ascii'); b.writeUInt32LE(sectionSize, SH + 8); b.writeUInt32LE(SEC_RVA, SH + 12);
  b.writeUInt32LE(sectionSize, SH + 16); b.writeUInt32LE(SEC_RAW, SH + 20);
  b.writeUInt32LE(0xe0000060, SH + 36);
  return b;
}
const off = rva => rva - SEC_RVA + SEC_RAW;
const u32 = (b, rva, v) => b.writeUInt32LE(v >>> 0, off(rva));
const str = (b, rva, s) => { b.write(s + '\0', off(rva), 'ascii'); };
const setDir = (b, index, rva, size) => {
  b.writeUInt32LE(rva >>> 0, OPT + 96 + index * 8); b.writeUInt32LE(size >>> 0, OPT + 100 + index * 8);
};
const imageSize = b => b.readUInt32LE(OPT + 56);

// A valid image: one name import (KERNEL32!GetTickCount) and one HIGHLOW
// fixup whose target holds a preferred-base address.
const FIXUP_RVA = 0x11f0, FIXUP_VALUE = PREFERRED + 0x1234;
function valid() {
  const b = makeImage();
  u32(b, 0x1000, 0x1040); u32(b, 0x100c, 0x1080); u32(b, 0x1010, 0x1060);   // descriptor
  u32(b, 0x1040, 0x10a0); u32(b, 0x1060, 0x10a0);                          // ILT / IAT
  str(b, 0x1080, 'kernel32.dll'); str(b, 0x10a2, 'GetTickCount');
  setDir(b, 1, 0x1000, 40);
  u32(b, 0x1100, 0x1000); u32(b, 0x1104, 12);
  b.writeUInt16LE(0x3000 | (FIXUP_RVA - 0x1000), off(0x1108));
  setDir(b, 5, 0x1100, 12);
  u32(b, FIXUP_RVA, FIXUP_VALUE);
  return b;
}
const mutate = fn => { const b = valid(); fn(b); return b; };

(async () => {
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none' });
  const staging = e.get_staging() >>> 0;
  const mem = () => new DataView(memory.buffer);
  const wa = guest => RegionMap.g2w(guest, PREFERRED);

  const exe = makeImage();
  exe.writeUInt32LE(0x1000, OPT + 16);
  new Uint8Array(memory.buffer).set(exe, staging);
  assert.strictEqual(e.load_pe(exe.length) >>> 0, 0x401000, 'fixture initializes the process image base');

  let nextBase = 0x500000;
  const take = size => { const base = nextBase; nextBase += Math.ceil((size + 0x10000) / 0x10000) * 0x10000; return base; };
  const stageDll = bytes => { new Uint8Array(memory.buffer).set(bytes, staging); };

  // -- valid images load, relocate and bind ---------------------------------
  {
    const b = valid(), base = take(imageSize(b));
    stageDll(b);
    const count = e.get_dll_count() >>> 0;
    e.load_dll(b.length, base);
    assert.strictEqual(e.get_dll_count() >>> 0, count + 1, 'valid image publishes a row');
    assert.strictEqual(mem().getUint32(wa(base + FIXUP_RVA), true) >>> 0,
      (FIXUP_VALUE + base - PREFERRED) >>> 0, 'HIGHLOW fixup applied with the load delta');
    const thunkGuest = RegionMap.BASE.THUNK_BASE - RegionMap.GUEST_BASE + PREFERRED;
    const slot = mem().getUint32(wa(base + 0x1060), true) >>> 0;
    assert.ok(slot - thunkGuest < RegionMap.SIZE.THUNK_BASE, 'IAT slot bound to a thunk inside the zone');
  }
  const accepts = (b, label) => {
    const base = take(imageSize(b));
    stageDll(b);
    const count = e.get_dll_count() >>> 0;
    e.load_dll(b.length, base);
    assert.strictEqual(e.get_dll_count() >>> 0, count + 1, label + ': accepted');
  };
  // DirectX 5's RFMDD.DLL: the Size covers the live descriptors, not the terminator.
  accepts(mutate(b => setDir(b, 1, 0x1000, 20)), 'directory Size excluding the terminator');
  accepts(mutate(b => setDir(b, 1, 0x1000, 0)), 'zero directory Size (bounded by SizeOfImage)');
  accepts(mutate(b => setDir(b, 1, 0x1000, 0x7fffffff)), 'out-of-image directory Size (bounded by SizeOfImage)');
  accepts(mutate(b => setDir(b, 5, 0x1100, 20)), 'zero SizeOfBlock padding ends the relocation walk');

  // -- malformed images are rejected without publishing a row ---------------
  const rejects = (b, label, check) => {
    const base = take(imageSize(b));
    stageDll(b);
    const count = e.get_dll_count() >>> 0;
    assert.strictEqual(e.load_dll(b.length, base) >>> 0, 0, label + ': loader result');
    assert.strictEqual(e.get_dll_count() >>> 0, count, label + ': no DLL row published');
    assert.strictEqual(e.get_last_loaded_dll_index() | 0, -1, label + ': rejection, not a no-entry DLL');
    if (check) check(base);
  };
  const end = 0x2000;
  rejects(mutate(b => setDir(b, 1, end - 0x10, 40)), 'import directory past SizeOfImage');
  rejects(mutate(b => { setDir(b, 1, 0x1000, 20); u32(b, 0x1014, 0x1040); u32(b, 0x1020, 0x1080); u32(b, 0x1024, 0x1060); }),
    'second live descriptor outside the declared directory Size');
  rejects(mutate(b => {
    setDir(b, 1, end - 20, 0);
    u32(b, end - 20, 0x1040); u32(b, end - 8, 0x1080); u32(b, end - 4, 0x1060);
  }), 'descriptor list with no terminator inside the image');
  rejects(mutate(b => u32(b, 0x100c, 0x5000)), 'DLL name RVA outside the image');
  rejects(mutate(b => { u32(b, 0x100c, end - 8); b.fill(0x41, off(end - 8)); }), 'DLL name with no NUL before SizeOfImage');
  rejects(mutate(b => u32(b, 0x1000, 0x7000)), 'OriginalFirstThunk outside the image');
  rejects(mutate(b => u32(b, 0x1010, end - 2)), 'FirstThunk (IAT) slot straddling SizeOfImage');
  rejects(mutate(b => { u32(b, 0x1000, end - 16); for (let r = end - 16; r < end; r += 4) u32(b, r, 0x80000001); }),
    'lookup list with no terminator inside the image');
  rejects(mutate(b => u32(b, 0x1040, 0x6000)), 'hint/name entry outside the image');
  rejects(mutate(b => setDir(b, 1, 0xffffffec, 40)), 'import RVA that wraps');
  {
    // Thunk zone overflow: more lookup entries than the $THUNK_BASE region holds.
    const entries = (RegionMap.SIZE.THUNK_BASE >>> 3) + 16;
    const size = (Math.ceil((entries * 4 + 0x200) / 0x1000) + 1) * 0x1000;
    const b = makeImage(size);
    u32(b, 0x1000, 0); u32(b, 0x100c, 0x1080); u32(b, 0x1010, 0x1200);
    str(b, 0x1080, 'zz.dll');
    for (let i = 0; i < entries; i++) u32(b, 0x1200 + i * 4, 0x80000001);
    setDir(b, 1, 0x1000, 40);
    const before = e.get_num_thunks() >>> 0;
    rejects(b, 'imports that cannot fit the thunk zone');
    assert.strictEqual(e.get_num_thunks() >>> 0, before, 'thunk zone overflow reserved no thunk');
  }

  const fixupUntouched = base => assert.strictEqual(mem().getUint32(wa(base + FIXUP_RVA), true) >>> 0,
    FIXUP_VALUE >>> 0, 'a rejected relocation directory writes no fixup');
  rejects(mutate(b => setDir(b, 5, end - 8, 12)), 'relocation directory past SizeOfImage', fixupUntouched);
  rejects(mutate(b => setDir(b, 5, 0xfffffff8, 12)), 'relocation RVA that wraps', fixupUntouched);
  rejects(mutate(b => { setDir(b, 5, 0x1100, 16); u32(b, 0x110c, 0xffffffff); }),
    'block header with fewer than 8 bytes left', fixupUntouched);
  rejects(mutate(b => { setDir(b, 5, 0x1100, 20); u32(b, 0x110c, 0x1000); u32(b, 0x1110, 4); }),
    'SizeOfBlock 4 (below the 8-byte header)', fixupUntouched);
  rejects(mutate(b => u32(b, 0x1104, 0x100)), 'SizeOfBlock beyond the remaining directory', fixupUntouched);
  rejects(mutate(b => {
    // A valid first fixup and a second whose 4 bytes end past SizeOfImage:
    // validation runs over the whole directory before the first write.
    u32(b, 0x1104, 12); setDir(b, 5, 0x1100, 24);
    u32(b, 0x110c, 0x1000); u32(b, 0x1110, 12); b.writeUInt16LE(0x3ffe, off(0x1114));
  }), 'HIGHLOW fixup ending past SizeOfImage', fixupUntouched);

  // The JS wrapper surfaces the same rejection as an error.
  assert.throws(() => loadDll(e, memory.buffer, mutate(b => u32(b, 0x100c, 0x5000)), 'bad.dll'),
    /loader rejected image/);

  // -- JS walks over file bytes stay inside the directory -------------------
  {
    // Every descriptor live to the end of the file: a walk bounded only by a
    // zero descriptor would run off the buffer (detectRequiredDlls threw).
    const b = valid();
    setDir(b, 1, 0x1000, 0);
    for (let r = 0x1000; r + 20 <= end; r += 20) { u32(b, r, 0x1040); u32(b, r + 12, 0x1080); u32(b, r + 16, 0x1060); }
    const names = detectRequiredDlls(b);
    assert.ok(names.length > 0 && names.length <= (end - 0x1000) / 20, 'detectRequiredDlls stays in the image');
    assert.ok(importsByDll(b).length <= (end - 0x1000) / 20, 'importsByDll stays in the image');
    setDir(b, 1, 0x1000, 40);
    // Size 40 = two live descriptors; the walk also reads the terminator slot
    // past it (RFMDD), which is live here, and nothing after that.
    assert.strictEqual(detectRequiredDlls(b).length, 3, 'a plausible Size bounds the walk');
    assert.strictEqual(importsByDll(b).length, 3);
    assert.deepStrictEqual(importsByDll(valid()), [{ dll: 'kernel32.dll', names: ['GetTickCount'], ordinals: 0 }]);
  }

  // -- the executable loader rejects the same directories -------------------
  {
    const bad = mutate(b => { b.writeUInt32LE(0x1000, OPT + 16); u32(b, 0x100c, 0x5000); });
    assert.throws(() => stageAndLoadPe(e, memory.buffer, bad, () => {}), /malformed import directory/);
    const entries = (RegionMap.SIZE.THUNK_BASE >>> 3) + 16;
    const size = (Math.ceil((entries * 4 + 0x200) / 0x1000) + 1) * 0x1000;
    const big = makeImage(size);
    big.writeUInt32LE(0x1000, OPT + 16);
    u32(big, 0x100c, 0x1080); u32(big, 0x1010, 0x1200); str(big, 0x1080, 'zz.dll');
    for (let i = 0; i < entries; i++) u32(big, 0x1200 + i * 4, 0x80000001);
    setDir(big, 1, 0x1000, 40);
    new Uint8Array(memory.buffer).set(big, staging);
    assert.strictEqual(e.load_pe(big.length) | 0, -5, 'EXE imports that cannot fit the thunk zone');
    const good = mutate(b => b.writeUInt32LE(0x1000, OPT + 16));
    assert.strictEqual(stageAndLoadPe(e, memory.buffer, good, () => {}).entry, 0x401000,
      'a valid executable still loads after a rejection');
    assert.ok((mem().getUint32(wa(0x401060), true) >>> 0) !== 0x10a0, 'EXE IAT slot bound');
  }
  console.log('PASS PE import/relocation bounds: malformed directories, slots, blocks and fixups rejected; ' +
    'RFMDD-style and zero directory Size accepted; thunk zone capped; JS walks bounded');
})().catch(error => { console.error(error.stack || error.message); process.exit(1); });
