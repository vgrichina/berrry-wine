#!/usr/bin/env node
'use strict';

// Intel SDM vol.1, 253665-087US, table 4-8 (formerly 4-7): legacy
// arithmetic takes the first NaN, preserves its sign/payload and quiets it.
// Invalid non-NaN arithmetic produces the negative indefinite. Literal
// answers here are independent of both Wasm arithmetic and the interpreter.
const assert = require('assert');
const bench = require('../tools/bench-loops');
const { spawnSync } = require('child_process');

// Liftoff and TurboFan can select different NaN operands. Exercise the
// optimizing tier explicitly, without depending on background tier-up timing.
if (!process.execArgv.includes('--no-liftoff')) {
  const child = spawnSync(process.execPath, ['--no-liftoff', __filename],
    { stdio: 'inherit', timeout: 120000 });
  assert.strictEqual(child.status, 0, 'optimized Wasm scalar arithmetic');
}
const d32 = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
const upper = [0x7f812345, 0x80000000, 0xdeadbeef];
const common = [
  [0x7fc00011, 0xffc00022, 0x7fc00011], // two QNaNs, destination wins
  [0xffc00022, 0x7fc00011, 0xffc00022],
  [0x7f800011, 0xffc00022, 0x7fc00011], // SNaN before QNaN
  [0xffc00022, 0x7f800011, 0xffc00022], // QNaN before SNaN
  [0xff800022, 0x7f800011, 0xffc00022], // two SNaNs
  [0x3f800000, 0xff800022, 0xffc00022],
  [0x7f800011, 0x3f800000, 0x7fc00011],
  [0x3f800000, 0x7fc00011, 0x7fc00011],
];
const ops = [
  ['add', 0x58, [[0x7f800000, 0xff800000, 0xffc00000],
    [0x3fc00000, 0x40000000, 0x40600000], [0x80000000, 0x80000000, 0x80000000]]],
  ['mul', 0x59, [[0, 0x7f800000, 0xffc00000],
    [0x3fc00000, 0x40000000, 0x40400000], [0x80000000, 0x40000000, 0x80000000]]],
  ['sub', 0x5c, [[0x7f800000, 0x7f800000, 0xffc00000],
    [0x3fc00000, 0x40000000, 0xbf000000], [0x80000000, 0, 0x80000000]]],
  ['div', 0x5e, [[0, 0, 0xffc00000], [0x7f800000, 0x7f800000, 0xffc00000],
    [0x3fc00000, 0x40000000, 0x3f400000], [0x80000000, 0x40000000, 0x80000000]]],
];

function fixture(op, memorySource) {
  // Two static calls to one helper force R2's per-call-site clones. Each
  // iteration consumes two input pairs and records full XMM plus MOVD's GPR.
  const b = [];
  const calls = [];
  for (let k = 0; k < 2; k++) {
    calls.push(b.length); b.push(0xe8, 0, 0, 0, 0);
    b.push(0x83, 0xc6, 32, 0x83, 0xc7, 20);
  }
  b.push(0x49, 0x75, (-(b.length + 3)) & 255, 0xc3);
  const helper = b.length;
  b.push(0x0f, 0x10, 0x06, 0x0f, 0x10, 0x4e, 16,
    0xf3, 0x0f, op, ...(memorySource ? [0x46, 16] : [0xc1]),
    0x0f, 0x11, 0x07, 0x66, 0x0f, 0x7e, 0xc0, 0x89, 0x47, 16, 0xc3);
  for (const at of calls) b.splice(at + 1, 4, ...d32(helper - at - 5));
  return b;
}

(async () => {
  // newInstance uses checkLoadPeEntry(e.load_pe(n)), never truthiness.
  const { e, mem, g2w, imageBase } = await bench.newInstance();
  e.set_current_thread_id(1);
  const a = bench.layout(imageBase, 0x20000);
  const dv = new DataView(mem.buffer);
  const defaultMask = e.get_uop_opt() >>> 0;
  let slot = 0, checks = 0, failures = 0;
  for (const [name, op, extra] of ops) for (const memorySource of [false, true]) {
    const rows = [...common, ...extra];
    // Both calls see every literal; use an even row count.
    const pairs = rows.flatMap(row => [row, row]);
    for (const clock of [0, 1]) for (const mode of ['off', 'zero', 'r2', 'default', 'service']) {
      const mask = mode === 'r2' ? 0x800 : mode === 'default' ? defaultMask : 0;
      e.set_branch_clock(clock);
      e.set_uop(mode === 'off' ? 0 : 1);
      e.set_uop_opt(mask);
      e.set_uop_sse(1);
      e.set_uop_sse_native(mode === 'service' ? 0 : 1);
      const at = a.code + slot++ * 0x1000;
      mem.set(fixture(op, memorySource), g2w(at));
      pairs.forEach(([x, y], i) => {
        [x, ...upper, y, 0x12345678, 0x76543210, 0xffffffff].forEach((v, k) =>
          dv.setUint32(g2w(a.buf + i * 32 + k * 4), v, true));
      });
      mem.fill(0xa5, g2w(a.buf + 0x10000), g2w(a.buf + 0x11000));
      const inputs = Buffer.from(mem.subarray(g2w(a.buf), g2w(a.buf) + pairs.length * 32));
      const contexts = e.uop_opt_stat(16), native = e.uop_cstat(38);
      if (mode !== 'off') {
        const pc = e.uop_compile(at);
        assert(pc, `${name} ${mode} compiles`);
        e.uop_install(at, pc);
        if (mode === 'r2') assert(e.uop_opt_stat(16) > contexts, 'R2 clones the helper');
        if (mode !== 'service') assert(e.uop_cstat(38) > native, 'native SSE emitted');
      }
      for (const [r, value] of Object.entries({ eax: 17, ebx: 34, ecx: pairs.length / 2,
        edx: 51, ebp: 68, esi: a.buf, edi: a.buf + 0x10000, esp: a.stackTop, eip: at }))
        e['set_' + r](value);
      dv.setUint32(g2w(a.stackTop), 0, true);
      const enters = e.uop_stats(4);
      for (let k = 0; k < 200 && e.get_eip(); k++) e.run(7);
      assert.strictEqual(e.get_eip(), 0, 'bounded return');
      if (mode !== 'off') assert(e.uop_stats(4) > enters, 'compiled entry executed');
      assert.strictEqual(e.get_esp() >>> 0, a.stackTop + 4, 'balanced calls');
      assert.strictEqual(e.get_ecx(), 0, 'all pairs executed');
      assert.strictEqual(e.get_esi() >>> 0, a.buf + pairs.length * 32, 'input traversal');
      assert.strictEqual(e.get_edi() >>> 0, a.buf + 0x10000 + pairs.length * 20, 'output traversal');
      assert.deepStrictEqual(Buffer.from(mem.subarray(g2w(a.buf), g2w(a.buf) + inputs.length)), inputs, 'source preserved');
      assert.strictEqual(dv.getUint32(g2w(a.buf + 0x10000 + pairs.length * 20), true), 0xa5a5a5a5, 'output tail guard');
      for (const r of ['ebx', 'edx', 'ebp'])
        assert.strictEqual(e['get_' + r](), { ebx: 34, edx: 51, ebp: 68 }[r], 'unrelated GPR preserved');
      pairs.forEach(([, , expected], i) => {
        const actual = Array.from({ length: 5 }, (_, k) => dv.getUint32(g2w(a.buf + 0x10000 + i * 20 + k * 4), true));
        checks++;
        try { assert.deepStrictEqual(actual, [expected, ...upper, expected]); }
        catch (err) {
          failures++;
          console.error(`FAIL ${name} mem=${memorySource} clock=${clock} mode=${mode} row=${i} expected=${expected.toString(16)} actual=${actual.map(v => v.toString(16))}`);
        }
      });
      console.log(`checked ${name} mem=${memorySource} clock=${clock} mode=${mode}`);
    }
  }
  assert.strictEqual(failures, 0, `${failures}/${checks} scalar SSE literal results differ`);
  console.log(`PASS ${checks} scalar SSE literal results`);
})().catch(err => { console.error(err); process.exitCode = 1; });
