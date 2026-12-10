#!/usr/bin/env node
'use strict';

// Fold vs µop tier: which one runs a hot loop that both could take.
//
// The µop tier has priority by construction (docs/uop-tier-design.md §35):
//   - its compile is triggered by the hot-head counter at taken transfers
//     ($bx_hot_bump -> $uop_try) and lowers the GUEST BYTES (07e), so a
//     decode-time fold in the threaded stream cannot hide a loop from it;
//   - once a head has a program, the re-decoded block starts with the enter
//     op (470) ahead of everything else ($decode_block), so the folded handler
//     behind it runs only as the threaded fallback (the entries before the head
//     got hot, and exits);
//   - a program never enters a fold handler: a form the tier does not lower
//     natively goes to $svc, i.e. 06's per-instruction executor.
// A fold therefore runs in steady state only where the tier refuses the loop.
//
// This pins that order on the shipped module (synthetic PE, no game files)
// with LUT_RUN (07b, H418, `$loop_lut_emit_enabled`, on by default): a
// dst[i] = table[src[i]] loop, called M times with K bytes per call.
//   tier on   the loop is compiled and entered; the fold runs only on the
//             calls before the head got hot (the hot threshold is 256 taken
//             transfers into the head), and the program runs the rest.
//   tier off  the fold runs on every call and retires every byte.
// Every arm must leave the same guest state as plain threaded code.
//
// A RUN fold retires a whole call's loop in one dispatch, so with the fold on
// the head is bumped once per call (the CALL into it) instead of once per
// iteration (its own back edge): the tier still gets the loop, it just gets
// it after 256 calls rather than 256 iterations. The driver loop around the
// call heats at the same rate and is compiled too, and its program then runs
// the remaining calls itself, so installs are the same in both tier-on arms
// while enters (program entries, not calls) can only drop with the fold on.

const assert = require('assert');
const { bootFixture, le32 } = require('./fold-fixture');

const M = 3000;    // calls
const K = 16;      // bytes per call

// driver:  mov edx,M / top: mov ecx,K / call lut / dec edx / jnz top / ret
// lut:     xor eax,eax / mov al,[esi] / inc esi / mov al,[ebx+eax]
//          mov [edi],al / inc edi / dec ecx / jnz lut / ret
function code(base) {
  const lutBody = [
    0x31, 0xC0,             // xor eax,eax
    0x8A, 0x06,             // mov al,[esi]
    0x46,                   // inc esi
    0x8A, 0x04, 0x03,       // mov al,[ebx+eax]
    0x88, 0x07,             // mov [edi],al
    0x47,                   // inc edi
    0x49,                   // dec ecx
  ];
  const lut = [...lutBody, 0x75, (-(lutBody.length + 2)) & 0xFF, 0xC3];
  const driver = [0xBA, ...le32(M)];            // mov edx,M
  const top = driver.length;
  driver.push(0xB9, ...le32(K));                // mov ecx,K
  const callAt = driver.length;
  driver.push(0xE8, 0, 0, 0, 0);                // call lut (patched below)
  driver.push(0x4A);                            // dec edx
  driver.push(0x75, 0);                         // jnz top (patched)
  driver[driver.length - 1] = (top - driver.length) & 0xFF;
  driver.push(0xC3);                            // ret
  const lutAt = driver.length;
  const rel = lutAt - (callAt + 5);
  driver.splice(callAt + 1, 4, ...le32(rel));
  return { bytes: [...driver, ...lut], lutEip: (base + lutAt) >>> 0 };
}

async function runArm({ uop, fold }) {
  const fx = await bootFixture();
  const { e, mem, dv, g2w, imageBase } = fx;
  const at = (imageBase + 0x30000) >>> 0;
  const table = (imageBase + 0x50000) >>> 0;
  const src = (imageBase + 0x60000) >>> 0;
  const out = (imageBase + 0x100000) >>> 0;
  const stack = (imageBase + 0xD00000) >>> 0;
  e.set_uop(0);
  e.set_loop_lut_emit(fold ? 1 : 0);
  for (let i = 0; i < 256; i++) mem[g2w(table + i)] = (i * 157 + 41) & 255;
  for (let i = 0; i < M * K; i++) mem[g2w(src + i)] = (i * 73 + 19) & 255;
  mem.fill(0xCC, g2w(out), g2w(out) + M * K);
  const { bytes } = code(at);
  mem.set(bytes, g2w(at));
  e.set_esi(src); e.set_edi(out); e.set_ebx(table); e.set_eax(0x12345678);
  e.set_esp(stack); dv.setUint32(g2w(stack), 0, true);
  e.set_uop(uop ? 1 : 0);
  const runs0 = e.get_loop_lut_runs() >>> 0;
  const bytes0 = e.get_loop_lut_bytes();
  const enters0 = e.uop_stats(4) >>> 0;
  const installs0 = e.uop_stats(2) >>> 0;
  e.set_eip(at);
  let k = 0;
  for (; k < 1 << 16 && (e.get_eip() >>> 0) !== 0; k++) { e.clear_yield(); e.run(0x7FFFFFFF); }
  assert.strictEqual(e.get_eip() >>> 0, 0, 'the driver must return');
  return {
    gprs: ['eax', 'ecx', 'edx', 'ebx', 'esi', 'edi'].map(r => e[`get_${r}`]() >>> 0).join(','),
    out: Buffer.from(mem.slice(g2w(out), g2w(out) + M * K)).toString('base64'),
    runs: (e.get_loop_lut_runs() >>> 0) - runs0,
    bytes: Number(e.get_loop_lut_bytes() - bytes0),
    enters: (e.uop_stats(4) >>> 0) - enters0,
    installs: (e.uop_stats(2) >>> 0) - installs0,
  };
}

function sameState(name, a, ref) {
  for (const k of ['gprs', 'out']) assert.strictEqual(a[k], ref[k], `${name}: ${k} differs from plain threaded code`);
}

(async () => {
  const plain = await runArm({ uop: false, fold: false });
  const foldOnly = await runArm({ uop: false, fold: true });
  const tierOnly = await runArm({ uop: true, fold: false });
  const both = await runArm({ uop: true, fold: true });
  for (const [n, a] of [['fold only', foldOnly], ['tier only', tierOnly], ['tier + fold', both]]) sameState(n, a, plain);
  assert.strictEqual(plain.runs, 0, 'fold off: LUT_RUN never runs');
  // (b) tier off: the fold takes every call, and every byte.
  assert.strictEqual(foldOnly.runs, M, 'tier off: the fold runs on every call');
  assert.strictEqual(foldOnly.bytes, M * K, 'tier off: the fold retires every byte');
  // (a) tier on: the loop is compiled and entered whether the fold is on or not.
  assert(tierOnly.installs > 0 && tierOnly.enters > 0, 'tier on: the loop is compiled and entered');
  assert(both.installs > 0 && both.enters > 0, 'tier + fold: the fold does not keep the loop from the tier');
  assert.strictEqual(both.installs, tierOnly.installs, 'the fold changes no tier decision (installs)');
  assert(both.runs > 0 && both.runs < M / 4,
    `tier + fold: the fold runs only before the head got hot (${both.runs} of ${M} calls)`);
  assert.strictEqual(both.bytes, both.runs * K, 'tier + fold: each fold run retires one whole call');
  assert(both.enters <= tierOnly.enters,
    `tier + fold: the fold adds no program entries (${both.enters} vs ${tierOnly.enters})`);
  console.log(`  ok LUT_RUN loop, ${M} calls x ${K} bytes: tier off -> fold runs ${foldOnly.runs}; ` +
    `tier + fold -> fold runs ${both.runs}, ${both.installs} installs, ${both.enters} enters ` +
    `(tier only: ${tierOnly.installs} installs, ${tierOnly.enters} enters)`);
  console.log('PASS fold/uop priority: the tier takes what it lowers, the fold keeps only the cold calls');
})().catch(err => { console.error(err && err.stack || err); process.exit(1); });
