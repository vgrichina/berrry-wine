#!/usr/bin/env node
'use strict';

// tl;dr: the native MSVC small-block-heap scan ($fast_msvc_sbh_scan) must
// stop exactly where the ordinary x86 loop stops, for every block budget,
// under both the block clock and --branch-clock.
//
//   node test/test-sbh-scan-branch-clock.js
//
// The loop is the one AoE I runs at 0x51e48b (EDI scans, ESI pages):
//
//   A: mov eax,[edi] / cmp eax,ebx / jl C
//   B: cmp [edi+4],ebx / jbe C        (falls into the allocate path)
//   C: add edi,8 / add esi,0x1000 / cmp edi,ebp / jb A
//
// $run recognises the head bytes and runs the whole walk natively. Every
// block entry after the first costs one unit, exactly as the threaded
// terminator making that transfer would charge it. The scan used to bill
// nothing, so --no-uop (which takes this path) and the micro-op program
// stopped in different places at the same budget.
//
// The ordinary arm is byte-for-byte the same loop, except that `cmp eax,ebx`
// is spelled 39 D8 instead of 3B C3, which the matcher does not accept. Both
// arms are compared with each other and with a JS model of the unit count:
// EIP, EAX/EDI/ESI and the lazy CMP flags. Two heaps are used, one that
// allocates from its sixth descriptor and one that runs off the end.

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { bootRenderHarness } = require('./render-helper');

const EXTRA_WAT = `
  (func (export "test_sbh_cf") (result i32) (call $get_cf))
  (func (export "test_sbh_zf") (result i32) (call $get_zf))
  (func (export "test_sbh_sf") (result i32) (call $get_sf))
  (func (export "test_sbh_of") (result i32) (call $get_of))
  (func (export "test_sbh_heads") (result i32)
    (i32.or (global.get $sbh_eip_a) (global.get $sbh_eip_b)))
`;

const ALLOC_AT = 0x0B;
const DONE_AT = 0x2E;
function loopBytes(cmpEaxEbx) {
  const b = new Uint8Array(0x30).fill(0x90);
  b.set([0x8b, 0x07], 0x00);           // mov eax,[edi]
  b.set(cmpEaxEbx, 0x02);              // cmp eax,ebx
  b.set([0x7c, 0x1b], 0x04);           // jl +0x21
  b.set([0x39, 0x5f, 0x04], 0x06);     // cmp [edi+4],ebx
  b.set([0x76, 0x16], 0x09);           // jbe +0x21
  b.set([0xc3], ALLOC_AT);             // ret (stands in for the allocate path)
  b.set([0x83, 0xc7, 0x08], 0x21);     // add edi,8
  b.set([0x81, 0xc6, 0x00, 0x10, 0x00, 0x00], 0x24); // add esi,0x1000
  b.set([0x3b, 0xfd], 0x2a);           // cmp edi,ebp
  b.set([0x72, 0xd2], 0x2c);           // jb +0x00
  b.set([0xc3], DONE_AT);              // ret
  return b;
}

const REQUEST = 5;
// [first, size] per descriptor: jl taken, jbe taken, jl taken, jbe taken,
// jbe taken, then one that allocates (first >= 5, size > 5).
const HEAP_ALLOC = [[1, 9], [7, 3], [-4, 99], [5, 5], [6, 0], [8, 6], [9, 9]];
// Never allocates: the walk runs off the end of the table.
const HEAP_DONE = [[1, 9], [7, 3], [6, 2], [2, 40]];

// Block entries of the unfolded loop, in order, with the state at each
// entry. Budget k stops at entry k (0-based; $run billed entry 0).
function model(heap, table, page0) {
  const out = [];
  let edi = table; let esi = page0; let eax = 0xdeadbeef; let flags = null;
  const at = (off, extra = {}) => out.push({ off, eax, edi, esi, flags, ...extra });
  const cmp = (a, b) => ({ a: a >>> 0, b: b >>> 0 });
  const end = (table + heap.length * 8) >>> 0;
  at(0);
  for (;;) {
    const i = (edi - table) / 8;
    const [first, size] = heap[i];
    eax = first >>> 0; flags = cmp(first, REQUEST);
    if ((first | 0) >= REQUEST) {
      at(0x06);
      flags = cmp(size, REQUEST);
      if ((size >>> 0) > REQUEST) { at(ALLOC_AT); return out; }
    }
    at(0x21);
    edi = (edi + 8) >>> 0; esi = (esi + 0x1000) >>> 0; flags = cmp(edi, end);
    if (edi >= end) { at(DONE_AT); return out; }
    at(0);
  }
}

function flagsOf(f) {
  const r = (f.a - f.b) >>> 0;
  return {
    cf: f.a < f.b ? 1 : 0, zf: r === 0 ? 1 : 0, sf: r >>> 31,
    of: (((f.a ^ f.b) & (f.a ^ r)) >>> 31) & 1,
  };
}

(async () => {
  const { exports: e, memory } = await bootRenderHarness({ extraWat: EXTRA_WAT, fonts: 'none' });
  const fixture = fs.readFileSync(path.join(__dirname, 'binaries', 'notepad.exe'));
  let bytes = new Uint8Array(memory.buffer);
  bytes.set(fixture, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(fixture.length)), 'fixture PE loads');

  const imageBase = e.get_image_base() >>> 0;
  const guestBase = e.get_guest_base() >>> 0;
  const wa = ga => e.test_g2w ? e.test_g2w(ga) >>> 0 : (ga - imageBase + guestBase) >>> 0;
  const codeBase = (imageBase + 0x2600) >>> 0;
  const arena = e.guest_alloc(0x80000) >>> 0;
  bytes = new Uint8Array(memory.buffer);
  const table = (arena + 0x1000) >>> 0;
  const stack = (arena + 0x70000) >>> 0;
  const page0 = 0x00a00000;

  const install = (offset, cmpBytes) => {
    const ga = (codeBase + offset) >>> 0;
    bytes = new Uint8Array(memory.buffer);
    bytes.set(loopBytes(cmpBytes), wa(ga));
    return ga;
  };
  const scanCode = install(0x000, [0x3b, 0xc3]);
  const plainCode = install(0x100, [0x39, 0xd8]);

  function run(code, heap, budget) {
    heap.forEach(([first, size], i) => {
      e.guest_write32(table + i * 8, first >>> 0);
      e.guest_write32(table + i * 8 + 4, size >>> 0);
    });
    e.guest_write32(stack, 0);
    e.set_eax(0xdeadbeef); e.set_ecx(0x11111111); e.set_edx(0x22222222);
    e.set_ebx(REQUEST); e.set_esp(stack); e.set_ebp(table + heap.length * 8);
    e.set_esi(page0); e.set_edi(table);
    e.set_eip(code);
    // A leftover harness yield would spend run()'s first block on halting.
    e.clear_yield();
    e.run(budget);
    const eip = e.get_eip() >>> 0;
    return {
      at: eip === 0 ? 'ret' : `+0x${(eip - code).toString(16)}`,
      eax: e.get_eax() >>> 0, edi: e.get_edi() >>> 0, esi: e.get_esi() >>> 0,
      cf: e.test_sbh_cf(), zf: e.test_sbh_zf(), sf: e.test_sbh_sf(), of: e.test_sbh_of(),
    };
  }

  // Warm-up to completion: spends the harness's one-shot first-run halts and
  // decodes both copies, so the scan copy's head is recognised.
  for (const code of [scanCode, plainCode]) {
    run(code, HEAP_ALLOC, 100000);
    assert.strictEqual(e.get_eip() >>> 0, 0, 'warm-up walk returns');
  }
  const heads = e.test_sbh_heads() >>> 0;
  assert(heads === scanCode || (heads & scanCode) === scanCode,
    `the 3B C3 copy is a recognised SBH head (slots ${heads.toString(16)})`);

  let compared = 0;
  for (const clock of [0, 1]) {
    e.set_branch_clock(clock);
    try {
      for (const [name, heap] of [['alloc', HEAP_ALLOC], ['done', HEAP_DONE]]) {
        const entries = model(heap, table, page0);
        for (let budget = 1; budget <= entries.length + 1; budget++) {
          const tag = `clock ${clock} ${name} budget ${budget}`;
          const scan = run(scanCode, heap, budget);
          const plain = run(plainCode, heap, budget);
          assert.deepStrictEqual(scan, plain, `${tag}: native scan and ordinary x86 stop at the same state`);
          if (budget < entries.length) {
            const want = entries[budget];
            assert.strictEqual(plain.at, `+0x${want.off.toString(16)}`, `${tag}: stop is entry ${budget}`);
            assert.strictEqual(plain.edi, want.edi, `${tag}: edi`);
            assert.strictEqual(plain.esi, want.esi, `${tag}: esi`);
            if (want.flags) {
              assert.strictEqual(plain.eax, want.eax, `${tag}: eax`);
              assert.deepStrictEqual(
                { cf: plain.cf, zf: plain.zf, sf: plain.sf, of: plain.of },
                flagsOf(want.flags), `${tag}: flags`);
            }
          }
          compared++;
        }
      }
    } finally {
      e.set_branch_clock(0);
    }
  }
  console.log(`PASS  SBH scan stops where ordinary x86 does under both clocks (${compared} budgets)`);
})().catch(error => {
  console.error(error.stack || error);
  process.exit(1);
});
