#!/usr/bin/env node
'use strict';

// Probe-before-fold: a fused x87 run or MMX copy line whose memory access
// would fault in the middle must leave exactly the state the unfused
// instructions leave at that fault.
//
// Every case puts one access of a foldable sequence on an unmapped guest page
// (the page after a committed sparse page) and arms --fault-unmapped=trap, so
// the run stops AT the faulting access; then it compares everything a guest
// handler could observe there: the x87 register file and exact-integer
// shadows, TOP/tags/status, the 80-bit image metadata, the MMX file (the
// canonical mantissas), the GPRs and the destination memory.
//
//   plain    every x87/MMX fold off: the per-instruction handlers
//   folds    every fold on, probing (the shipped configuration)
//   noprobe  every fold on, probe disabled (set_fold_probe(0)): the hazard
//            d1c848083 removed the folds for; at least one case must differ,
//            or this test would not be showing what the probe prevents.
//
// It boots the shipped module on a synthetic PE (test/x87-fold-fixture.js).

const assert = require('assert');
const { bootFixture, le32, fpuState } = require('./x87-fold-fixture');

const MAPPED = 0x30000000;     // committed sparse page
const HOLE = 0x30001000;       // the next page: never mapped

const COPY64_BODY = [
  0x0f, 0x18, 0x86, 0x38, 0x02, 0x00, 0x00, // prefetchnta [esi+0x238]
  0x0f, 0x6f, 0x06, 0x0f, 0x6f, 0x4e, 0x08,
  0x0f, 0x7f, 0x07, 0x0f, 0x7f, 0x4f, 0x08,
  0x0f, 0x6f, 0x56, 0x10, 0x0f, 0x6f, 0x5e, 0x18,
  0x0f, 0x7f, 0x57, 0x10, 0x0f, 0x7f, 0x5f, 0x18,
  0x0f, 0x6f, 0x46, 0x20, 0x0f, 0x6f, 0x4e, 0x28,
  0x0f, 0x7f, 0x47, 0x20, 0x0f, 0x7f, 0x4f, 0x28,
  0x0f, 0x6f, 0x56, 0x30, 0x0f, 0x6f, 0x5e, 0x38,
  0x0f, 0x7f, 0x57, 0x30, 0x0f, 0x7f, 0x5f, 0x38,
  0x83, 0xc6, 0x40, 0x83, 0xc7, 0x40, 0x49, 0x75, 0xb2,
];

const x87Cases = [
  {
    name: 'pipeline4 FLD/FADD[hole]/FADD/FSTP',
    code: () => [0xD9, 0x06, 0xD8, 0x05, ...le32(HOLE), 0xD8, 0x46, 0x08, 0xD9, 0x1F],
  },
  {
    name: 'pipeline4 FLD/FSTP[hole] (store faults)',
    code: () => [0xDD, 0x06, 0xDD, 0x1D, ...le32(HOLE + 8)],
  },
  {
    name: 'tree4 FLD/FLD[hole]/FADDP/FSTP',
    code: () => [0xD9, 0x06, 0xD9, 0x05, ...le32(HOLE), 0xDE, 0xC1, 0xD9, 0x1F],
  },
  {
    name: 'island with a faulting middle op',
    code: () => [0xD9, 0x06, 0xD8, 0x4E, 0x08, 0xD9, 0x46, 0x10, 0xDE, 0xC9,
      0xD9, 0xE0, 0xD8, 0x05, ...le32(HOLE), 0xD9, 0x1F, 0xDD, 0x5F, 0x08],
  },
  {
    name: 'island whose faulting op is the 2nd store',
    code: () => [0xDD, 0x06, 0xDC, 0x4E, 0x08, 0xDD, 0x46, 0x10, 0xD9, 0xC9,
      0xDD, 0x17, 0xDD, 0x1D, ...le32(HOLE + 16), 0xDD, 0x5F, 0x08],
  },
  {
    name: 'affine prepare, 4th load faults',
    code: () => [0xDB, 0x06, 0xDB, 0x46, 0x04, 0xD9, 0xC0, 0xD8, 0x4E, 0x08,
      0xD9, 0xCA, 0xDC, 0xC1, 0xD8, 0x0D, ...le32(HOLE), 0xD9, 0xC9, 0xD8, 0x4E, 0x0C],
  },
  {
    name: 'affine finish, last load faults',
    code: () => [0xD9, 0xE8, 0xD9, 0xEB, 0xD9, 0xEE,
      0xDC, 0xC1, 0xDE, 0xEA, 0xD8, 0x46, 0x08, 0xD9, 0xC9, 0xD8, 0x05, ...le32(HOLE)],
  },
];

async function runX87(testCase, arm) {
  const fx = await bootFixture();
  const { e, mem, dv, g2w, imageBase } = fx;
  assert.strictEqual(e.test_virtual_map_commit(MAPPED, 4096) >>> 0, MAPPED, 'sparse page commits');
  const code = (imageBase + 0x30000) >>> 0;
  const data = (imageBase + 0x50000) >>> 0;
  const out = (imageBase + 0x51000) >>> 0;
  const stack = (imageBase + 0xD00000) >>> 0;
  dv.setFloat32(g2w(data), 1.375, true);
  dv.setInt32(g2w(data + 4), -7, true);
  dv.setFloat64(g2w(data + 8), -2.0625, true);
  dv.setFloat64(g2w(data + 16), 1e-310, true);   // a denormal
  dv.setFloat32(g2w(data + 12), 3.5, true);
  mem.fill(0xCC, g2w(out), g2w(out) + 64);
  mem.set([0xDB, 0xE3, ...testCase.code(), 0xC3], g2w(code));   // FNINIT; body; RET
  dv.setUint32(g2w(stack), 0, true);
  configure(e, arm);
  e.set_esi(data); e.set_edi(out); e.set_esp(stack); e.set_eip(code);
  return capture(fx, () => e.run(100000), [out, 64]);
}

async function runCopy(arm) {
  const fx = await bootFixture();
  const { e, mem, dv, g2w, imageBase } = fx;
  assert.strictEqual(e.test_virtual_map_commit(MAPPED, 4096) >>> 0, MAPPED, 'sparse page commits');
  const code = (imageBase + 0x2600) >>> 0;
  const dst = (imageBase + 0x60000) >>> 0;
  const stack = (imageBase + 0xD00000) >>> 0;
  // Line 0 and line 1 are clean; line 2 starts 32 bytes before the hole, so
  // its first four loads and two stores complete and its fifth load faults.
  const src = (HOLE - 2 * 64 - 32) >>> 0;
  for (let i = 0; i < 4096; i++) mem[g2w(MAPPED + i)] = (i * 73 + 19) & 255;
  mem.fill(0xEE, g2w(dst), g2w(dst) + 512);
  mem.set([...COPY64_BODY, 0xC3], g2w(code));
  dv.setUint32(g2w(stack), 0, true);
  configure(e, arm);
  e.set_esi(src); e.set_edi(dst); e.set_ecx(6); e.set_esp(stack); e.set_eip(code);
  const runCode = () => {
    // Run the loop once with a clean source first, so the block is decoded
    // and folded before the faulting call (the fold is a decode-time rewrite).
    e.set_esi((MAPPED + 0x100) >>> 0); e.set_edi(dst); e.set_ecx(2); e.set_esp(stack);
    e.set_eip(code); e.run(100000);
    assert.strictEqual(e.get_eip() >>> 0, 0, 'warm-up returns');
    mem.fill(0xEE, g2w(dst), g2w(dst) + 512);
    e.set_esi(src); e.set_edi(dst); e.set_ecx(6); e.set_esp(stack); e.set_eip(code);
    e.run(100000);
  };
  return capture(fx, runCode, [dst, 512]);
}

function configure(e, arm) {
  const on = arm !== 'plain';
  e.set_uop(0);
  e.set_x87_folds(on ? 1 : 0);
  e.set_x87_pipeline4_fusion(on ? 1 : 0);
  e.set_x87_affine_fusion(on ? 1 : 0);
  e.set_x87_island_predecode(1);
  e.set_x87_fuse_debug(31, 0, -1);
  e.set_mmx_copy64(on ? 1 : 0);
  e.set_fold_probe(arm === 'noprobe' ? 0 : 1);
  e.set_fault_unmapped(2);
}

function capture(fx, body, [memAddr, memLen]) {
  const { e, mem, g2w } = fx;
  let trapped = false;
  try { body(); } catch (err) {
    if (!(err instanceof WebAssembly.RuntimeError)) throw err;
    trapped = true;
  }
  const s = fpuState(fx);
  return {
    trapped,
    ...s,
    gprs: ['eax', 'ecx', 'edx', 'ebx', 'esp', 'ebp', 'esi', 'edi'].map(r => e[`get_${r}`]() >>> 0),
    memory: Buffer.from(mem.slice(g2w(memAddr), g2w(memAddr) + memLen)).toString('hex'),
    fallbacks: e.get_fold_probe_fallbacks() >>> 0,
  };
}

function diff(a, b) {
  return ['trapped', 'file', 'images', 'mmx', 'top', 'tag', 'raw', 'sw', 'cw', 'gprs', 'memory']
    .filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
}

(async () => {
  let unprobedDiverged = 0;
  for (const testCase of x87Cases) {
    const plain = await runX87(testCase, 'plain');
    const folds = await runX87(testCase, 'folds');
    const noprobe = await runX87(testCase, 'noprobe');
    assert(plain.trapped, `${testCase.name}: the unfused run must fault`);
    // Only a fused handler can count a fallback, so this also proves the
    // sequence was folded (a refused run returns before its run counter).
    assert(folds.fallbacks > 0, `${testCase.name}: a fused handler's probe must have refused the run`);
    assert.strictEqual(plain.fallbacks, 0, `${testCase.name}: unfused arm cannot fall back`);
    const d = diff(folds, plain);
    assert.deepStrictEqual(d, [], `${testCase.name}: probed fold differs from unfused at the fault in ` +
      d.map(k => `${k}\n  folds: ${JSON.stringify(folds[k])}\n  plain: ${JSON.stringify(plain[k])}`).join('\n'));
    if (diff(noprobe, plain).length) unprobedDiverged++;
    console.log(`  ok ${testCase.name}${diff(noprobe, plain).length ? ' (unprobed fold diverges: ' +
      diff(noprobe, plain).join(',') + ')' : ''}`);
  }
  {
    const plain = await runCopy('plain');
    const folds = await runCopy('folds');
    const noprobe = await runCopy('noprobe');
    assert(plain.trapped, 'copy64: the unfused run must fault');
    assert(folds.fallbacks > 0, 'copy64: the probe must have refused the faulting line');
    const d = diff(folds, plain);
    assert.deepStrictEqual(d, [], `copy64: probed fold differs from unfused at the fault in ${d.join(',')}`);
    if (diff(noprobe, plain).length) unprobedDiverged++;
    console.log(`  ok MMX copy64 line crossing into an unmapped page${diff(noprobe, plain).length ?
      ' (unprobed fold diverges: ' + diff(noprobe, plain).join(',') + ')' : ''}`);
  }
  assert(unprobedDiverged > 0, 'with the probe off at least one fold must show the mid-run hazard');
  console.log(`PASS fold probe: ${x87Cases.length + 1} mid-fold faults match the unfused state ` +
    `(${unprobedDiverged} diverge with the probe off)`);
})().catch(err => { console.error(err && err.stack || err); process.exit(1); });
