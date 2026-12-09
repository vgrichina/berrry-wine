#!/usr/bin/env node
'use strict';
// The uop engine's dispatch loop is call-free (docs/uop-tier-design.md 27):
// $uop_fast, the loop $uop_run runs unless the op histogram is on, holds no
// call of any kind (call, call_indirect, return_call, memory.copy,
// memory.fill: the last two are instance calls in V8 and Ion), so neither
// engine spills $pc / $budget around one. $uop_fast_hist, the loop under the
// histogram, keeps the hook and every arm in place.
//
// Read from the compiled module (build/wine-assembly.wasm) with
// tools/uop-cost-census.js's disassembler, so a macro expansion that brought
// a call back is caught where it matters. Exactness of the handed-over arms
// is test-uop-compiler.js's (COPY/FILL/MCOPY/SSE cases, both clocks).
const assert = require('assert');
const path = require('path');
const { disasm } = require(path.join(__dirname, '..', 'tools', 'uop-cost-census.js'));
const WASM = process.env.UOP_WASM || path.join(__dirname, '..', 'build', 'wine-assembly.wasm');
const CALLS = /^(call|call_indirect|return_call\w*|memory\.copy|memory\.fill)\b/;

(async () => {
  const fast = await disasm(WASM, '$uop_fast');
  const hist = await disasm(WASM, '$uop_fast_hist');
  const calls = (lines) => lines.slice(1).filter((l) => CALLS.test(l));
  assert(fast.some((l) => l.startsWith('br_table')), '$uop_fast has its dispatch br_table');
  assert.deepStrictEqual(calls(fast), [], '$uop_fast is call-free');
  const h = calls(hist);
  assert(h.length > 0, '$uop_fast_hist keeps its hook and calling arms');
  assert(h.some((l) => /memory\.(copy|fill)/.test(l)), '$uop_fast_hist keeps COPY/FILL in place');
  console.log(`PASS ($uop_fast ${fast.length} insns, no calls; $uop_fast_hist ${h.length} call sites)`);
})().catch((e) => { console.error(e.stack || e); process.exit(1); });
