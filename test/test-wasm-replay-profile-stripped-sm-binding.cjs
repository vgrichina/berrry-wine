'use strict';
const assert = require('node:assert/strict');
const P = require('../tools/wasm-replay-profile.cjs');
// Release SpiderMonkey's real stripped-module label format. Its embedded
// wasm-function index must not bypass the native creation-site/range binding.
const map = { moduleSha256: 'a'.repeat(64), functions: Array.from({ length: 8 }, (_, index) => ({ index, imported: false, names: [] })) };
const symbol = 'Wasm: /fixture/replay.js line 324 > WebAssembly.Module: Function wasm-function[7] [optimized] (WASM:7)';
const range = { begin: 0x1000n, end: 0x1100n, symbol, functionIndex: 7, moduleSha256: map.moduleSha256, tier: 'optimized' };
const sample = (ip = '1001', label = symbol) => `js 17/17 1.0: 40 cpu-clock:u: ${ip} ${label} (jit.so)`;
const decode = (ranges, ip, label) => P.decodeSamples(sample(ip, label), map, 17, ranges);
const good = decode([range]);
assert.equal(good.rows[0].category, 'wasm');
assert.equal(good.rows[0].name, 'wasm-function[7] (name unknown)');
for (const ranges of [[], [range, range], [{ ...range, moduleSha256: 'b'.repeat(64) }], [{ ...range, tier: 'baseline' }], [{ ...range, symbol: symbol.replace('line 324', 'line 325') }]]) {
  const result = decode(ranges);
  assert.notEqual(result.rows[0].category, 'wasm');
  assert.equal(result.samples, 1);
  assert.equal(result.period, 40);
}
assert.notEqual(decode([range], '1100').rows[0].category, 'wasm');
assert.notEqual(decode([range], 'fff').rows[0].category, 'wasm');
assert.notEqual(decode([range], '1001', symbol.replace('(WASM:7)', '(WASM:6)')).rows[0].category, 'wasm');
// Actual native exports also label fast-entry/exit trampolines with a function
// index. Their CPU is engine boundary work, not the target Wasm function body.
for (const suffix of ['fast entry', 'fast exit']) {
  const trampoline = symbol.replace('Wasm: ', 'WasmTrampoline: ').replace('[optimized]', suffix);
  const result = decode([range], '1001', trampoline);
  assert.equal(result.rows[0].category, 'native-or-js-residual');
  assert.equal(result.rows[0].period, 40);
  assert.equal(result.rows[0].symbol, trampoline);
}
const importMap = { ...map, functions: map.functions.map(f => ({ ...f, imported: true })) };
const importExit = symbol.replace('Wasm: ', 'WasmTrampoline: ').replace('[optimized]', 'fast exit');
assert.notEqual(P.decodeSamples(sample('1001', importExit), importMap, 17).rows[0].category, 'wasm');
assert.equal(good.guestPcShares, null);
assert.equal(good.internalUopShares, null);
console.log('PASS stripped SM labels require exact unique optimized module/range/symbol binding; unresolved samples retained');
