#!/usr/bin/env node
'use strict';

// tl;dr: under --branch-clock, H437 (AoE's six-op grid FILL_RUN) must stop
// exactly where the ordinary x86 loop stops for every block budget.
//
//   node test/test-aoe-grid-fill-branch-clock.js
//
// A branch-clock block is one executed x86 branch, so run(b) of the unfolded
// loop executes b iterations (each ends in its `jl`) and stops at the jl's
// successor. The uop tier compiles the same loop from x86 and charges the
// same way. The fold must agree, or a run's stop points depend on whether
// H437 or a uop program owns the loop (AoE I default vs --no-aoe-fill).
// Every budget 1..MAX is compared folded vs ordinary: EIP, registers, final
// CMP flags and the filled bytes, from a fresh state, for a row that ends
// inside the budget window and one that does not.

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { bootRenderHarness } = require('./render-helper');

const EXTRA_WAT = `
  (func (export "test_aoe_fill_cf") (result i32) (call $get_cf))
  (func (export "test_aoe_fill_zf") (result i32) (call $get_zf))
  (func (export "test_aoe_fill_sf") (result i32) (call $get_sf))
  (func (export "test_aoe_fill_of") (result i32) (call $get_of))
`;

// The loop as AoE II 0x005def8e emits it, entered at its head with the
// pre-increment index (the game's own `xor eax,eax` precedes it with -1+1).
const LOOP = Uint8Array.from([
  0x8b, 0xbe, 0x08, 0x04, 0x00, 0x00, // mov edi,[esi+0x408]
  0x40,                               // inc eax
  0x3b, 0xc2,                         // cmp eax,edx
  0x8b, 0x3c, 0x8f,                   // mov edi,[edi+ecx*4]
  0xc6, 0x44, 0x07, 0xff, 0xff,       // mov byte [edi+eax-1],0xff
  0x7c, 0xed,                         // jl loop
  0xc3,
]);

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
  const object = (arena + 0x1000) >>> 0;
  const table = (arena + 0x2000) >>> 0;
  const row = (arena + 0x4000) >>> 0;
  const stack = (arena + 0x70000) >>> 0;
  const rowIndex = 3;
  // The arena can land in the sparse window, where guest - imageBase +
  // guestBase is not its backing, so the row goes through the guest exports.
  const fillRow = n => { for (let i = 0; i < n; i++) e.guest_write8(row + i, 0x31); };
  const readRow = n => Array.from({ length: n }, (_, i) => e.guest_read8(row + i) & 0xff);

  // Fresh code addresses per arm so neither arm reuses the other's decode.
  const install = offset => {
    const ga = (codeBase + offset) >>> 0;
    bytes.set(LOOP, wa(ga));
    return ga;
  };
  const ordinaryCode = install(0);
  const foldedCode = install(0x100);

  function run(code, enabled, end, budget) {
    fillRow(end + 8);
    e.guest_write32(object + 0x408, table);
    e.guest_write32(table + rowIndex * 4, row);
    e.guest_write32(stack, 0);
    e.set_loop_aoe_fill_emit(enabled ? 1 : 0);
    e.set_eax(0xffffffff); e.set_ecx(rowIndex); e.set_edx(end); e.set_ebx(0x33445566);
    e.set_esp(stack); e.set_ebp(0x778899aa); e.set_esi(object); e.set_edi(0xabcdef01);
    e.set_eip(code);
    // A leftover harness yield would spend run()'s first block on halting.
    e.clear_yield();
    e.run(budget);
    const eip = e.get_eip() >>> 0;
    return {
      at: eip === 0 ? 'ret' : `+0x${(eip - code).toString(16)}`,
      bytes: readRow(end + 8).join(','),
      eax: e.get_eax() >>> 0, ecx: e.get_ecx() >>> 0, edx: e.get_edx() >>> 0,
      edi: e.get_edi() >>> 0, esp: e.get_esp() >>> 0,
      cf: e.test_aoe_fill_cf(), zf: e.test_aoe_fill_zf(),
      sf: e.test_aoe_fill_sf(), of: e.test_aoe_fill_of(),
    };
  }

  // Warm-up to completion on a third copy: spends the harness's one-shot
  // first-run halts (input wake, startup yield) that would otherwise take
  // run(1)'s only block, and checks the loop really is the H437 shape.
  const warmCode = install(0x200);
  const warmMatches = e.get_loop_aoe_fill_matches();
  run(warmCode, true, 40, 100000);
  assert.strictEqual(e.get_eip() >>> 0, 0, 'warm-up fill returns');
  assert.strictEqual(e.get_loop_aoe_fill_matches(), warmMatches + 1, 'warm-up loop is H437');

  e.set_branch_clock(1);
  let compared = 0;
  try {
    for (const end of [5, 40]) {
      for (let budget = 1; budget <= 12; budget++) {
        const runs = e.get_loop_aoe_fill_runs();
        const folded = run(foldedCode, true, end, budget);
        assert(e.get_loop_aoe_fill_runs() > runs,
          `end ${end} budget ${budget}: the folded arm ran H437 `
          + `(matches ${e.get_loop_aoe_fill_matches()}, stop ${folded.at})`);
        const ordinary = run(ordinaryCode, false, end, budget);
        // One branch-clock block per iteration: b iterations, stop at the head.
        if (budget < end) {
          assert.strictEqual(ordinary.at, '+0x0', `end ${end} budget ${budget}: ordinary stops at the head`);
          assert.strictEqual(ordinary.eax, budget - 1, `end ${end} budget ${budget}: ordinary ran b iterations`);
        }
        assert.deepStrictEqual(folded, ordinary,
          `end ${end} budget ${budget}: folded and ordinary stop at the same state`);
        compared++;
      }
    }
  } finally {
    e.set_branch_clock(0);
    e.set_loop_aoe_fill_emit(1);
  }
  console.log(`PASS  AoE grid FILL_RUN stops where ordinary x86 does under --branch-clock (${compared} budgets)`);
})().catch(error => {
  console.error(error.stack || error);
  process.exit(1);
});
