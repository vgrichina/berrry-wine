'use strict';
// An EXE whose SizeOfImage runs past the end of the GUEST_BASE region (the
// Neverwinter Nights demo's nwmain.exe is ~34 MB past it) used to be loaded
// at GUEST_BASE + rva all the way, so its tail landed on the emulator tables
// allocated after GUEST_BASE (heap arena, page directory, regfile, uop arenas,
// FPU/XMM files...). $load_pe now page-backs the part at rva >= GUEST_BASE
// size ($pe_image_tail_map) and the direct window gets a hole there
// ($g2w_direct_end / $g2w_hole_end). This test loads a synthetic EXE 16 MB
// larger than the region and proves:
//   (a) no linear byte in the would-be overlay changes beyond what loading a
//       small image changes (the emulator's own tables) -- nothing of the
//       image reaches them;
//   (b) every page of the image translates into image-owned memory: GUEST_BASE
//       + rva below the region's end, one contiguous VIRTUAL_BACKING extent
//       past it, with the section bytes, the BSS zero fill, and guest reads
//       and writes (host accessors and interpreted x86, including dwords that
//       straddle the head/tail boundary) all landing there;
//   (c) the host-side translators in lib/mem-utils.js agree.
// Usage: node test/test-pe-large-image-backing.js [module.wasm]
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const RegionMap = require('../lib/region-map.generated.js');
const memUtils = require('../lib/mem-utils.js');

const GB = RegionMap.SIZE.GUEST_BASE;              // GUEST_BASE region size
const GUEST_BASE = RegionMap.GUEST_BASE;
const GB_END = GUEST_BASE + GB;                    // linear end of the region
const VB = RegionMap.BASE.VIRTUAL_BACKING_BASE;
const VB_END = VB + RegionMap.SIZE.VIRTUAL_BACKING_BASE;
const IMAGE_BASE = 0x400000;
const TAIL = 0x1000000;                            // 16 MB past the region
const SIZE_OF_IMAGE = GB + TAIL;
const PE = 0x80, OPT = PE + 24, SH = OPT + 0xe0;
const hex = v => '0x' + (v >>> 0).toString(16);
const le = n => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255];
const pat = (i, k) => (i * 7 + k) & 255;

// Guest addresses the checks and the x86 program use.
const G = rva => (IMAGE_BASE + rva) >>> 0;
const STRADDLE = G(GB - 2);           // a dword crossing the head/tail edge
const T_BSS = G(GB + 0x2000);         // in the tail BSS
const T_BSS2 = G(GB + 0x2010);
const T_RAW = G(GB + 0x800000);       // start of the tail section with raw data

function makeImage(big) {
  const sections = big ? [
    // name, rva, vsize, rawSize, rawOff, characteristics
    ['.text', 0x1000, 0x1000, 0x200, 0x400, 0x60000020],
    ['.data', GB - 0x1000, 0x2000, 0x2000, 0x600, 0xc0000040],   // straddles the edge
    ['.bss', GB + 0x1000, 0x7ff000, 0, 0, 0xc0000080],
    ['.tail', GB + 0x800000, 0x800000, 0x1000, 0x2600, 0xc0000040],
  ] : [['.text', 0x1000, 0x1000, 0x200, 0x400, 0x60000020]];
  const b = Buffer.alloc(big ? 0x3600 : 0x600);
  b.writeUInt16LE(0x5a4d, 0); b.writeUInt32LE(PE, 0x3c); b.writeUInt32LE(0x4550, PE);
  b.writeUInt16LE(0x14c, PE + 4); b.writeUInt16LE(sections.length, PE + 6);
  b.writeUInt16LE(0xe0, PE + 20); b.writeUInt16LE(0x0102, PE + 22); b.writeUInt16LE(0x10b, OPT);
  b.writeUInt32LE(0x1000, OPT + 16);                       // entry
  b.writeUInt32LE(IMAGE_BASE, OPT + 28); b.writeUInt32LE(0x1000, OPT + 32);
  b.writeUInt32LE(0x200, OPT + 36);
  b.writeUInt32LE(big ? SIZE_OF_IMAGE : 0x2000, OPT + 56);
  b.writeUInt32LE(0x400, OPT + 60); b.writeUInt32LE(0x100000, OPT + 72);
  b.writeUInt32LE(0x1000, OPT + 76); b.writeUInt32LE(16, OPT + 92);
  sections.forEach(([name, rva, vsize, rawSize, rawOff, chr], i) => {
    const s = SH + i * 40;
    b.write(name, s, 'ascii'); b.writeUInt32LE(vsize, s + 8); b.writeUInt32LE(rva, s + 12);
    b.writeUInt32LE(rawSize, s + 16); b.writeUInt32LE(rawOff, s + 20); b.writeUInt32LE(chr >>> 0, s + 36);
  });
  // .text: the x86 program (see the end of the test for what it proves).
  const code = [
    0xb8, ...le(0x12345678),                  // mov eax, 0x12345678
    0xa3, ...le(T_BSS),                       // mov [T_BSS], eax
    0x8b, 0x1d, ...le(STRADDLE),              // mov ebx, [STRADDLE]
    0x89, 0x1d, ...le(T_BSS2),                // mov [T_BSS2], ebx
    0x8b, 0x15, ...le(T_RAW),                 // mov edx, [T_RAW]
    0x50, 0x59,                               // push eax / pop ecx (stack is above the hole)
    0xc7, 0x05, ...le(STRADDLE), ...le(0xa1b2c3d4), // mov dword [STRADDLE], 0xa1b2c3d4
    0xeb, 0xfe,                               // jmp $
  ];
  b.fill(0x90, 0x400, 0x600); Buffer.from(code).copy(b, 0x400);
  if (big) {
    for (let i = 0; i < 0x2000; i++) b[0x600 + i] = pat(i, 3);
    for (let i = 0; i < 0x1000; i++) b[0x2600 + i] = pat(i, 101);
  }
  return b;
}

(async () => {
  const file = process.argv[2] || path.join(__dirname, '..', 'build', 'wine-assembly.wasm');
  const mod = await WebAssembly.compile(fs.readFileSync(file));
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const imports = {};
  for (const i of WebAssembly.Module.imports(mod))
    (imports[i.module] ||= {})[i.name] = i.kind === 'memory' ? memory : () => 0;
  const e = new WebAssembly.Instance(mod, imports).exports;
  const mem = new Uint8Array(memory.buffer);
  const dv = new DataView(memory.buffer);
  const g2w = ga => e.guest_to_wasm(ga >>> 0) >>> 0;
  let checks = 0;
  const ok = (c, m) => { assert.ok(c, m); checks++; };

  const overlay = () => Buffer.from(mem.subarray(GB_END, GB_END + TAIL));
  const changed = (before, after) => {
    const out = new Set();
    for (let i = 0; i < before.length; i++) if (before[i] !== after[i]) out.add(i);
    return out;
  };

  // (a) Control: what a small image's load changes in the overlay range is
  // the emulator's own table traffic. Then put the range back exactly and
  // load the big image from the same starting bytes.
  const s0 = overlay();
  const small = makeImage(false);
  mem.set(small, e.get_staging() >>> 0);
  assert.equal(e.load_pe(small.length) >>> 0, 0x401000, 'small control image loads');
  const mSmall = changed(s0, overlay());
  mem.set(s0, GB_END);

  const big = makeImage(true);
  mem.set(big, e.get_staging() >>> 0);
  const entry = e.load_pe(big.length) | 0;
  assert.equal(entry >>> 0, 0x401000, `oversized image loads (load_pe ${entry})`);
  const mBig = changed(s0, overlay());
  const stray = [...mBig].filter(i => !mSmall.has(i));
  ok(stray.length === 0, `loading the image changed ${stray.length} emulator bytes a small image ` +
    `does not (first at linear ${hex(GB_END + (stray[0] || 0))})`);

  // (b) Translation of every page.
  let tailBase = null;
  for (let rva = 0; rva < SIZE_OF_IMAGE; rva += 0x1000) {
    const wa = g2w(G(rva));
    if (rva < GB) {
      if (wa !== GUEST_BASE + rva) assert.fail(`head rva ${hex(rva)} -> ${hex(wa)}, want ${hex(GUEST_BASE + rva)}`);
    } else {
      if (tailBase === null) tailBase = wa;
      if (wa !== tailBase + (rva - GB)) assert.fail(`tail rva ${hex(rva)} -> ${hex(wa)} is not contiguous from ${hex(tailBase)}`);
    }
  }
  checks++;
  ok(tailBase >= VB && tailBase + TAIL <= VB_END,
    `the tail is backed inside VIRTUAL_BACKING_BASE (${hex(tailBase)}..${hex(tailBase + TAIL)})`);
  const regions = require('../tools/region-layout').layout().regions;
  for (const r of regions) {
    if (r.kind === 'span' || r.name === '$VIRTUAL_BACKING_BASE' || r.size === 0) continue;
    const overlaps = r.base < tailBase + TAIL && tailBase < r.base + r.size;
    if (overlaps && !(r.base >= VB && r.base + r.size <= VB_END))
      assert.fail(`tail backing overlaps ${r.name}`);
  }
  checks++;

  // Section bytes: the straddling .data, the tail section, and zero BSS.
  for (let i = 0; i < 0x2000; i += 0x7f)
    if (e.guest_read8(G(GB - 0x1000 + i)) !== pat(i, 3)) assert.fail(`.data byte ${hex(i)}`);
  ok(e.guest_read8(G(GB - 1)) === pat(0xfff, 3) && e.guest_read8(G(GB)) === pat(0x1000, 3),
    '.data bytes on both sides of the edge');
  for (let i = 0; i < 0x1000; i += 0x3d)
    if (mem[tailBase + 0x800000 + i] !== pat(i, 101)) assert.fail(`.tail byte ${hex(i)} at its backing`);
  ok(mem.subarray(tailBase + 0x801000, tailBase + 0x802000).every(x => x === 0), '.tail zero fill past raw data');
  ok(mem.subarray(tailBase + 0x1000, tailBase + 0x3000).every(x => x === 0), '.bss zero filled in the backing');

  // Host accessors: writes land in the backing, not at GUEST_BASE + rva.
  const before = overlay();
  for (const rva of [GB, GB + 0x123458, GB + TAIL - 4]) {
    e.guest_write32(G(rva), 0xc0ffee00 + (rva & 0xff));
    ok((e.guest_read32(G(rva)) >>> 0) === ((0xc0ffee00 + (rva & 0xff)) >>> 0), `round trip at rva ${hex(rva)}`);
    ok((dv.getUint32(tailBase + rva - GB, true) >>> 0) === ((0xc0ffee00 + (rva & 0xff)) >>> 0),
      `rva ${hex(rva)} is stored in its backing`);
  }
  e.guest_write32(STRADDLE, 0x44332211);
  ok(mem[GB_END - 2] === 0x11 && mem[GB_END - 1] === 0x22 && mem[tailBase] === 0x33 && mem[tailBase + 1] === 0x44,
    'a straddling dword splits between the head and the tail backing');
  ok((e.guest_read32(STRADDLE) >>> 0) === 0x44332211, 'and reads back whole');
  ok(changed(before, overlay()).size === 0, 'no accessor write reached the emulator tables');

  // (c) The host translators agree with the module.
  for (const ga of [G(0), G(GB - 1), G(GB), G(GB + 0x777777), G(SIZE_OF_IMAGE - 1), T_RAW]) {
    ok(memUtils.g2w(ga, IMAGE_BASE, memory) === g2w(ga), `mem-utils g2w ${hex(ga)}`);
  }
  ok(memUtils.g2wSpan(G(GB - 16), 64, IMAGE_BASE, memory) === 16, 'g2wSpan stops at the head/tail edge');
  ok(memUtils.g2wSpan(G(GB), 0x3000, IMAGE_BASE, memory) === 0x3000, 'g2wSpan runs on through the tail');

  // Interpreted x86: the threaded handlers' inline direct test, gl32/gs32's
  // page-crossing path and the stack all respect the hole.
  dv.setUint32(tailBase + 0x2000, 0, true);
  dv.setUint32(tailBase + 0x2010, 0, true);
  e.guest_write32(STRADDLE, 0x0d0c0b0a);
  e.clear_yield();
  e.set_eip(0x401000);
  for (let i = 0; i < 4; i++) e.run(16);
  ok((dv.getUint32(tailBase + 0x2000, true) >>> 0) === 0x12345678, 'mov [tail], eax stored into the backing');
  ok((e.get_ebx() >>> 0) === 0x0d0c0b0a, 'mov ebx, [straddle] read both halves');
  ok((dv.getUint32(tailBase + 0x2010, true) >>> 0) === 0x0d0c0b0a, 'and stored it in the tail');
  ok((e.get_edx() >>> 0) === ((pat(0, 101) | pat(1, 101) << 8 | pat(2, 101) << 16 | pat(3, 101) << 24) >>> 0),
    'mov edx, [tail section] read its raw bytes');
  ok((e.get_ecx() >>> 0) === 0x12345678, 'push/pop through the stack above the hole');
  ok(mem[GB_END - 2] === 0xd4 && mem[GB_END - 1] === 0xc3 && mem[tailBase] === 0xb2 && mem[tailBase + 1] === 0xa1,
    'mov dword [straddle], imm split between head and tail');
  // Running code legitimately updates the emulator's own tables in this range
  // (decode cache, page directory, register file), so look for the program's
  // stores where the old placement would have put them instead.
  for (const rva of [0x2000, 0x2010])
    ok((dv.getUint32(GB_END + rva, true) >>> 0) !== 0x12345678 &&
       (dv.getUint32(GB_END + rva, true) >>> 0) !== 0x0d0c0b0a,
      `no program store at GUEST_BASE + rva ${hex(GB + rva)}`);
  ok(!(mem[GB_END] === 0xb2 && mem[GB_END + 1] === 0xa1), 'the straddling store did not continue linearly');

  // The host stager (lib/process-boot.js): a file larger than PE_STAGING has
  // its raw bytes past the staging prefix prehydrated by the host. Those at
  // RVAs in the tail must land in the tail backing, after load_pe has mapped
  // it, and nothing may be written at GUEST_BASE + rva.
  const { stageAndLoadPe } = require('../lib/process-boot');
  const cap = e.get_staging_size() >>> 0;
  const exe3 = Buffer.alloc(cap + 0x3000);
  big.copy(exe3, 0, 0, 0x2600);                         // headers, .text, .data
  const SH_TAIL = SH + 3 * 40;
  exe3.writeUInt32LE(0x2000, SH_TAIL + 16);              // .tail SizeOfRawData
  exe3.writeUInt32LE(cap + 0x1000, SH_TAIL + 20);        // past the staging prefix
  for (let i = 0; i < 0x2000; i++) exe3[cap + 0x1000 + i] = pat(i, 59);
  const marker = Buffer.from(exe3.subarray(cap + 0x1000, cap + 0x1100));
  const logs = [];
  const { entry: e3 } = stageAndLoadPe(e, memory.buffer, exe3, m => logs.push(m));
  ok(e3 >>> 0 === 0x401000, 'oversized file with tail raw data loads through stageAndLoadPe');
  const tail3 = g2w(G(GB));
  ok(logs.some(m => /more past the GUEST_BASE region follow load_pe/.test(m)) &&
    logs.some(m => /wrote 8192 section bytes into the page-backed image tail/.test(m)), 'tail bytes deferred past load_pe');
  for (let i = 0; i < 0x2000; i += 0x101)
    if (e.guest_read8(T_RAW + i) !== pat(i, 59)) assert.fail(`prehydrated .tail byte ${hex(i)}`);
  ok(Buffer.from(mem.subarray(tail3 + 0x800000, tail3 + 0x800100)).equals(marker), 'prehydrated bytes in the backing');
  ok(mem.subarray(tail3 + 0x802000, tail3 + 0x803000).every(x => x === 0), 'past the raw data stays zero');
  const ov = overlay();
  ok(ov.indexOf(marker) < 0, 'no prehydrated bytes at GUEST_BASE + rva');

  console.log(`test-pe-large-image-backing: ${checks} checks passed (tail backed at ${hex(tailBase)})`);
})().catch(err => { console.error(err); process.exitCode = 1; });
