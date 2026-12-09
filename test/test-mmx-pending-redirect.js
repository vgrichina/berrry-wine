'use strict';

// Production-module dispatch regression, using synthetic guest instructions.
// A register-only binary op cannot itself fault. A real m64 access violation
// creates the pending redirect: the next RR must be abandoned, an earlier RR
// must remain committed, and the selected handler must start fresh. This does
// not claim to invoke th_mmx_rr with an artificially seeded redirect flag.
// Literal extended images follow Intel SDM MMX/x87 alias semantics: MMn names
// physical n independent of TOP; only a written destination gets SE=FFFF.
const { checkLoadPeEntry } = require('../lib/process-boot');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const crypto = require('crypto');
const le = x => [x & 255, x >>> 8 & 255, x >>> 16 & 255, x >>> 24];
const ONE = 0x8000000000000000n, THREE = 0xc000000000000000n;
const vectors = [
  {name: 'por-source', op: [0x0f, 0xeb, 0xc6], dst: 0, value: THREE},
  {name: 'pand-self', op: [0x0f, 0xdb, 0xf6], dst: 6, value: THREE},
  {name: 'pxor-self', op: [0x0f, 0xef, 0xf6], dst: 6, value: 0n},
];

async function run(file = process.env.WINE_ASSEMBLY_WASM || 'build/wine-assembly.wasm') {
  const bytes = fs.readFileSync(file), mod = await WebAssembly.compile(bytes);
  const memory = new WebAssembly.Memory({initial: 8192, maximum: 8192, shared: true});
  const imports = {}; let faults = [];
  for (const i of WebAssembly.Module.imports(mod)) {
    (imports[i.module] ||= {})[i.name] = i.kind === 'memory' ? memory
      : i.name === 'unmapped_trace' ? (addr, pc) => faults.push([addr >>> 0, pc >>> 0])
      : i.name === 'math_log2' ? Math.log2 : i.name === 'math_pow2' ? x => 2 ** x : () => 0;
  }
  const e = (await WebAssembly.instantiate(mod, imports)).exports;
  const mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
  // Only the ordinary PE loader fixture is used; its application never runs.
  const pe = fs.readFileSync(path.join(__dirname, 'binaries/notepad.exe'));
  mem.set(pe, e.get_staging()); assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_uop(0);
  e.set_fault_unmapped(3);
  const base = e.get_image_base(), init = base + 0x18000, env = base + 0x2000;
  const frame = env + 64, scope = env + 128, fsSlot = env + 256;
  const marker = env + 272, saved = env + 512, handlerSaved = env + 768;
  const filter = init + 256, registered = init + 272, sp = 0x1108000;
  const unmapped = 0x7ff00000;
  const write = (at, code) => code.forEach((v, i) => e.guest_write8(at + i, v));
  const poke = (at, v) => e.guest_write32(at, v);
  const wa = at => e.guest_to_wasm(at) >>> 0;
  const save = at => [0xdd, 0x35, ...le(at)];
  const mark = n => [0xc7, 5, ...le(marker), ...le(n)];
  // Starting TOP=7, push into physical6, calculate 2 then 3 without returning
  // to the host. The last arithmetic write leaves an unmaterialized image.
  const lazyThree = [0xd9, 0xe8, 0xd8, 0xc0, 0xd9, 0xe8, 0xde, 0xc1];
  const loadEnv = [0xd9, 0x25, ...le(env)];
  function execute(pc) { e.clear_yield(); e.set_eip(pc); e.run(1); }
  function initialize() {
    [0x037f, 7 << 11, 0xffff, 0, 0, 0, 0].forEach((v, i) => poke(env + i * 4, v));
    execute(init);
    poke(frame, -1); poke(frame + 4, registered); poke(frame + 8, scope); poke(frame + 12, 0);
    poke(scope, -1); poke(scope + 4, filter); poke(scope + 8, currentBody);
    poke(fsSlot, frame); e.set_fs_base(fsSlot); e.set_esp(sp); poke(sp, 0);
    poke(marker, 0); mem.fill(0x6b, wa(saved) - 8, wa(handlerSaved) + 116);
    faults = [];
  }
  function image(at) {
    return {
      top: dv.getUint16(wa(at) + 4, true) >>> 11 & 7,
      tag: dv.getUint16(wa(at) + 8, true),
      cw: dv.getUint16(wa(at), true),
      regs: Array.from({length: 8}, (_, i) => ({
        mant: dv.getBigUint64(wa(at) + 28 + 10 * i, true),
        se: dv.getUint16(wa(at) + 36 + 10 * i, true),
      })),
    };
  }
  function expectImages(actual, top, tag, changed, label) {
    assert.equal(actual.top, top, label + ' TOP');
    assert.equal(actual.tag, tag, label + ' architectural tags');
    assert.equal(actual.cw, 0x037f, label + ' control word');
    // FNSAVE slots are logical ST(i); MMn aliases physical n regardless of TOP.
    for (let physical = 0; physical < 8; physical++) {
      assert.deepEqual(actual.regs[(physical - top + 8) & 7], changed[physical] || {mant: ONE, se: 0x3fff},
        label + ' physical ' + physical);
    }
  }
  write(filter, [0xb8, ...le(1), 0xc3]); write(registered, [0x55, 0xc3]);
  // Keep code and fault policy unchanged between passes: either write or
  // set_fault_unmapped would invalidate the decoded blocks being tested.
  write(init, [0xdb, 0xe3, ...Array(8).fill([0xd9, 0xe8]).flat(),
    0xdb, 0xe3, ...loadEnv, 0xeb, 0]);
  const rows = []; let currentBody;
  // Validate registration, fresh body selection and its explicit return stack
  // independently of MMX's split m64 accessor.
  const control = init + 320, controlBody = init + 384;
  write(control, [0xa1, ...le(unmapped), 0x0f, 0xef, 0xf6, ...mark(7), 0xc3]);
  write(controlBody, [...mark(1), 0xbc, ...le(sp), 0xc3]);
  currentBody = controlBody; initialize();
  const controlRetired = e.get_mmx_exec_count();
  execute(control);
  assert.deepEqual(faults, [[unmapped, control]]);
  assert.equal(e.get_eip() >>> 0, controlBody);
  assert.equal(e.get_esp() >>> 0, frame);
  assert.equal(e.get_ebp() >>> 0, frame + 16);
  assert.equal(e.guest_read32(frame + 12) >>> 0, 0xffffffff);
  assert.equal(e.guest_read32(fsSlot) >>> 0, 0xffffffff);
  assert.equal(e.guest_read32(marker), 0);
  assert.equal(e.get_mmx_exec_count(), controlRetired);
  e.run(100);
  assert.equal(e.get_eip(), 0);
  assert.equal(e.get_esp() >>> 0, sp + 4);
  assert.equal(e.get_yield_reason(), 0);
  assert.equal(e.guest_read32(marker), 1);
  assert.equal(faults.length, 1);
  // Also fault only the high dword, after a mapped low half was read.
  const page = 0xe6300000;
  assert(e.test_virtual_map_commit(page, 4096));
  poke(page + 4092, 0x12345678);
  for (const v of vectors) for (const beforeFault of [false, true])
    for (const address of [unmapped, page + 4092]) {
    // Initialization compiles its entire page. Give each case a fresh page
    // so the cold pass actually exercises uncached dispatch.
    const pc = init + 0x1000 + rows.length * 0x1000, body = pc + 128;
    currentBody = body;
    // A real fault on mm6's m64 source must not publish the computed result
    // or MMX entry. Neither the following self-XOR nor its marker may execute.
    write(pc, [...lazyThree, ...(beforeFault ? v.op : []),
      0x0f, 0xfc, 0x35, ...le(address), 0x0f, 0xef, 0xf6, ...mark(7), 0xc3]);
    write(body, [...save(saved), ...loadEnv, ...lazyThree, ...v.op,
      ...save(handlerSaved), ...mark(1), 0xbc, ...le(sp), 0xc3]);
    for (const cached of [false, true]) {
      initialize();
      const compiles = e.get_page_compiles(), misses = e.get_page_misses();
      const hits = e.get_page_hits(), fast = e.get_page_fast();
      const retired = e.get_mmx_exec_count();
      execute(pc);
      assert.equal(e.get_mmx_exec_count() - retired, beforeFault ? 2 : 1,
        'faulting memory op executes, following RR is abandoned');
      // Stop at the first faulting half. Its diagnostic must still name the
      // interrupted block, before the handler changes EIP.
      assert.deepEqual(faults, [[address === unmapped ? address : address + 4, pc]]);
      assert.equal(e.get_eip() >>> 0, body, 'redirect selects exception body before executing it');
      assert.equal(e.get_esp() >>> 0, frame, 'frame selected');
      assert.equal(e.get_ebp() >>> 0, frame + 16, 'handler frame established');
      assert.equal(e.guest_read32(frame + 12) >>> 0, 0xffffffff, 'scope left once');
      assert.equal(e.guest_read32(fsSlot) >>> 0, 0xffffffff, 'frame unwound once');
      assert.equal(e.guest_read32(marker), 0, 'abandoned RR/marker and handler have not run');
      assert.equal(e.get_fpu_top(), beforeFault ? 0 : 6, 'fault does not enter MMX');
      assert.equal(e.get_fpu_tags(), beforeFault ? 255 : 64, 'fault preserves occupancy');
      const changed = {6: {mant: THREE, se: 0x4000}};
      if (beforeFault) changed[v.dst] = {mant: v.value, se: 0xffff};
      // Handler's first FNSAVE observes the fault boundary independently of
      // get_mmx; its second save observes a fresh successful lazy RR operation.
      e.run(100);
      assert.equal(e.get_mmx_exec_count() - retired, beforeFault ? 3 : 2,
        'fresh handler RR executes exactly once');
      if (cached) {
        assert.equal(e.get_page_compiles(), compiles, 'cached dispatch does not compile');
        assert.equal(e.get_page_misses(), misses, 'cached dispatch does not miss');
        assert(e.get_page_hits() > hits || e.get_page_fast() > fast,
          'cached dispatch uses decoded code');
      } else {
        assert(e.get_page_compiles() > compiles, 'uncached dispatch compiles');
        assert(e.get_page_misses() > misses, 'uncached dispatch misses');
      }
      assert.equal(e.get_eip(), 0, 'handler returns without resuming abandoned block');
      assert.equal(e.get_esp() >>> 0, sp + 4, 'fresh handler uses explicit return context');
      assert.equal(e.get_yield_reason(), 0, 'no unhandled exception');
      assert.equal(e.guest_read32(marker), 1); assert.equal(faults.length, 1);
      expectImages(image(saved), beforeFault ? 0 : 6, beforeFault ? 0 : 0xcfff,
        changed, v.name + ' fault boundary');
      const handlerChanged = {...changed, 6: {mant: THREE, se: 0x4000},
        [v.dst]: {mant: v.value, se: 0xffff}};
      expectImages(image(handlerSaved), 0, 0, handlerChanged, v.name + ' handler result');
      for (const at of [saved, handlerSaved]) {
        assert(mem.subarray(wa(at) - 8, wa(at)).every(x => x === 0x6b));
        assert(mem.subarray(wa(at) + 108, wa(at) + 116).every(x => x === 0x6b));
      }
      rows.push({name: v.name, beforeFault, address, cached, faults: faults.length,
        compiles: e.get_page_compiles() - compiles, misses: e.get_page_misses() - misses,
        hits: e.get_page_hits() - hits, fast: e.get_page_fast() - fast});
    }
  }
  // A successful split m64 load must still gather both halves, including
  // noncontiguous sparse backing. Interleave another allocation before the
  // second page; distinct dwords catch skipped reads and wrong assembly.
  assert(e.test_virtual_map_commit(page + 0x10000, 4096));
  assert(e.test_virtual_map_commit(page + 4096, 4096));
  assert.notEqual(wa(page + 4096), wa(page) + 4096);
  poke(page + 4096, 0x9abcdef0);
  const success = init + 0x30000;
  write(success, [...lazyThree, 0x0f, 0x6f, 0x35, ...le(page + 4092),
    ...save(saved), ...mark(3), 0xc3]);
  for (const cached of [false, true]) {
    initialize();
    const compiles = e.get_page_compiles(), misses = e.get_page_misses();
    const hits = e.get_page_hits(), fast = e.get_page_fast();
    execute(success);
    assert.deepEqual(faults, []);
    assert.equal(e.get_eip(), 0);
    assert.equal(e.get_yield_reason(), 0);
    assert.equal(e.get_esp() >>> 0, sp + 4);
    assert.equal(e.guest_read32(marker), 3);
    expectImages(image(saved), 0, 0,
      {6: {mant: 0x9abcdef012345678n, se: 0xffff}}, 'successful split m64');
    assert.equal(e.guest_read32(page + 4092) >>> 0, 0x12345678);
    assert.equal(e.guest_read32(page + 4096) >>> 0, 0x9abcdef0);
    if (cached) {
      assert.equal(e.get_page_compiles(), compiles);
      assert.equal(e.get_page_misses(), misses);
      assert(e.get_page_hits() > hits || e.get_page_fast() > fast);
    } else {
      assert(e.get_page_compiles() > compiles);
      assert(e.get_page_misses() > misses);
    }
    rows.push({name: 'successful-split-m64', cached, faults: faults.length});
  }
  return {cases: rows.length, pass: true, module: file,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'), rows};
}
module.exports = {run};
if (require.main === module) run().then(r => console.log(JSON.stringify(r)))
  .catch(err => { console.error(err); process.exitCode = 1; });
