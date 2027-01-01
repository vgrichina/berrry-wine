#!/usr/bin/env node
'use strict';
// 07d SCANSKIP (--uop-opt2 0x100, uop-tier-design section 59): the loop
//   H: cmp [p],v ; jz out ; inc i ; add p,4 ; cmp i,n ; jl/jb H
// run threaded, compiled without the op, and compiled with it. Registers,
// flags at both exits, and every batch stop (EIP, registers, blocks) must
// agree, on both clocks, for every budget and match position, across page
// edges and backing that is not contiguous. Counters pin when it skips, and
// near misses of the idiom must never skip.

const assert = require('node:assert/strict');
const path = require('path');
const bench = require(path.join(__dirname, '..', 'tools', 'bench-loops.js'));

const R = { eax: 0, ecx: 1, edx: 2, ebx: 3, esp: 4, ebp: 5, esi: 6, edi: 7 };
const REGS = Object.keys(R);
const SCAN = 0x100, OPT2 = 0x59;
const STACK = 0x00900000, LIST = 0x00a00000;
let code = 0x00980000;
const d32 = (v) => [v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255];

// idiom: registers and encodings; `mutate` breaks one thing
function body(f) {
  const p = R[f.p], v = R[f.v], i = R[f.i], n = R[f.n];
  const cmpMem = [f.load ? 0x3B : 0x39, v << 3 | p];
  const inc = [0x40 | i], add = [0x83, 0xC0 | p, f.step || 4];
  const cmpN = f.cmp39 ? [0x39, 0xC0 | n << 3 | i] : [0x3B, 0xC0 | i << 3 | n];
  const second = [...(f.addFirst ? [...add, ...inc] : [...inc, ...add]), ...cmpN];
  const len = cmpMem.length + 2 + second.length + 2;
  // H ; (exhausted) pushfd-free exit: seto/setz via lahf would clobber: RET
  return [...cmpMem, f.jnz ? 0x75 : 0x74, second.length + 2 + 1, ...second,
    f.back || (f.unsigned ? 0x72 : 0x7C), (-len) & 255, 0xC3, 0xC3];
}

const forms = [
  { name: 'L\'Abbaye', p: 'ecx', v: 'edi', i: 'eax', n: 'edx' },
  { name: '3B, add first, jb', p: 'esi', v: 'ebx', i: 'ecx', n: 'edi', load: 1, addFirst: 1, unsigned: 1 },
  { name: 'cmp 39', p: 'edx', v: 'eax', i: 'ebp', n: 'ebx', cmp39: 1 },
  { name: 'value is the count', p: 'eax', v: 'edx', i: 'esi', n: 'edx' },
];
const misses = [
  { name: 'step 8', p: 'ecx', v: 'edi', i: 'eax', n: 'edx', step: 8 },
  { name: 'jle', p: 'ecx', v: 'edi', i: 'eax', n: 'edx', back: 0x7E },
  { name: 'jnz out', p: 'ecx', v: 'edi', i: 'eax', n: 'edx', jnz: 1 },
  { name: 'pointer is the value', p: 'ecx', v: 'ecx', i: 'eax', n: 'edx' },
];

(async () => {
  const inst = await bench.newInstance(), { e, g2w } = inst;
  const view = () => new DataView(e.memory.buffer);
  const mem = () => new Uint8Array(e.memory.buffer);
  e.set_uop_trace_heads(0);
  let checks = 0;
  const snap = () => REGS.map((r) => e['get_' + r]() >>> 0);

  // mode 0 threaded, 1 tier, 2 tier + SCAN
  function run(at, regs, budget, clock, mode) {
    e.set_branch_clock(clock);
    e.set_uop(mode ? 1 : 0);
    e.set_uop_opt2(OPT2 | (mode === 2 ? SCAN : 0));   // drops every program
    if (mode) {
      const pc = e.uop_compile(at);
      assert.ok(pc, 'must compile');
      e.uop_install(at, pc);
    }
    for (const r of REGS) e['set_' + r](regs[r] || 0);
    e.set_esp(STACK);
    view().setUint32(g2w(STACK), 0, true);
    e.set_eip(at);
    const skips = e.uop_scan_stats(0), stops = [];
    for (let k = 0; k < 20000 && e.get_eip() !== 0; k++) {
      e.run(budget);
      // at the loop head the flags are dead (its cmp writes them all)
      const eip = e.get_eip() >>> 0;
      stops.push([eip && eip - at, e.get_last_run_blocks(), ...snap(), eip === at ? 'head' : e.get_eflags() & 0x8D5]);
    }
    assert.equal(e.get_eip(), 0, 'must return');
    return { stops, skips: e.uop_scan_stats(0) - skips };
  }
  function compare(f, at, regs, budget, label, want) {
    for (const clock of [0, 1]) {
      const [t, u, s] = [0, 1, 2].map((m) => run(at, regs, budget, clock, m));
      const tag = `${f.name}: ${label} budget ${budget} clock ${clock}`;
      assert.deepEqual(s.stops, u.stops, tag + ' (tier without the op)');
      assert.deepEqual(s.stops.at(-1).slice(2), t.stops.at(-1).slice(2), tag + ' (threaded, final state)');
      if (clock) assert.deepEqual(s.stops, t.stops, tag + ' (threaded, batch stops)');
      assert.equal(u.skips, 0, tag + ' skipped with the bit off');
      if (want !== undefined) assert.equal(s.skips > 0, want, tag + ` skips ${s.skips}`);
      checks++;
    }
  }
  const place = (f) => { const at = code; code += 0x1000; mem().set(body(f), g2w(at)); e.invalidate_code_range?.(at, 64); return at; };
  const V = 0x01234560;
  const fill = (ga, n) => { for (let k = 0; k < n; k++) view().setUint32(g2w(ga + 4 * k), V + 0x10000 + k, true); };
  const regsFor = (f, ga, i, n, v = V) => { const r = {}; for (const q of REGS) r[q] = 0x1111 * (R[q] + 1);
    r[f.v] = v; r[f.p] = ga; r[f.i] = i; r[f.n] = n; return r; };

  for (const f of forms) {
    const at = place(f), same = f.v === f.n, list = LIST + 0xF80;   // crosses a page after 32
    for (const n of [1, 2, 4, 5, 6, 13, 40, 300]) {
      const v = same ? n : V;
      for (const m of [-1, 0, 1, 3, 4, 7, 8, 31, 32, 33, n - 2, n - 1]) {
        if (m >= n) continue;
        fill(list, 320);
        if (m >= 0) view().setUint32(g2w(list + 4 * m), v, true);
        const first = m < 0 ? n - 1 : m;
        compare(f, at, regsFor(f, list, 0, n, v), 100000, `n ${n} match ${m}`, n >= 5 ? (first > 0) : false);
      }
    }
    fill(list, 320);
    const v = same ? 300 : V;
    for (let b = 1; b <= 40; b++) compare(f, at, regsFor(f, list, 0, 300, v), b, 'no match');
    compare(f, at, regsFor(f, list, 7, 300, v), 100000, 'starts at 7', true);
    compare(f, at, regsFor(f, list + 2, 0, 300, v), 100000, 'unaligned', false);
    if (!f.unsigned) compare(f, at, regsFor(f, list, -20, 250, same ? 250 : V), 100000, 'negative index');
    compare(f, at, regsFor(f, list, 9, 3, same ? 3 : V), 100000, 'already past the end', false);
  }
  for (const f of misses) {
    const at = place(f);
    fill(LIST, 640);
    compare(f, at, regsFor(f, LIST, 0, 60, f.p === f.v ? LIST : V), 100000, 'near miss', false);
  }

  // pages whose backing is not contiguous, and an absent page past the match
  {
    const f = forms[0], at = place(f), A = 0x26400000;
    for (const ga of [A, 0x28400000, A + 0x1000]) assert.equal(e.test_virtual_map_commit(ga, 4096) >>> 0, ga);
    assert.notEqual(g2w(A + 4096), g2w(A) + 4096, 'fixture must be discontiguous');
    fill(A, 2048);
    compare(f, at, regsFor(f, A, 0, 2048), 100000, 'sparse, no match', true);
    compare(f, at, regsFor(f, A + 0x800, 0, 1536), 77, 'sparse, small batches', true);
    for (const m of [1023, 1024, 1025, 2047]) {
      fill(A, 2048);
      view().setUint32(g2w(A + 4 * m), V, true);
      compare(f, at, regsFor(f, A, 0, 2048), 100000, `sparse match ${m}`, true);
      compare(f, at, regsFor(f, A, 0, 9000), 100000, `match ${m}, count runs off the mapping`, true);
    }
  }

  // random lists, starts and budgets
  let seed = 12345;
  const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return (seed >>> 8) % n; };
  for (const f of forms.slice(0, 3)) {
    const at = place(f);
    for (let t = 0; t < 60; t++) {
      const n = 1 + rnd(200), ga = LIST + 4 * rnd(1024);
      fill(ga, n);
      if (rnd(3)) view().setUint32(g2w(ga + 4 * rnd(n)), V, true);
      compare(f, at, regsFor(f, ga, 0, n), 1 + rnd(200), `random ${t}`);
    }
  }

  // a guest store into the loop kills the program: the patched step runs
  {
    const f = forms[0], at = place(f), poke = code; code += 0x1000;
    mem().set([0xC6, 0x05, ...d32(at + 7), 8, 0xC3], g2w(poke));   // mov byte [add's imm8], 8
    fill(LIST, 640);
    const regs = regsFor(f, LIST, 0, 100);
    const before = run(at, regs, 100000, 0, 2);
    assert.ok(before.skips > 0);
    e.set_esp(STACK); view().setUint32(g2w(STACK), 0, true); e.set_eip(poke);
    while (e.get_eip() !== 0) e.run(1000);
    const skips = e.uop_scan_stats(0);
    for (const r of REGS) e['set_' + r](regs[r]);
    e.set_esp(STACK); view().setUint32(g2w(STACK), 0, true); e.set_eip(at);
    while (e.get_eip() !== 0) e.run(100000);
    assert.equal(e.uop_scan_stats(0), skips, 'skipped through a patched loop');
    assert.equal(e.get_ecx() >>> 0, LIST + 800, 'the patched step must run');
  }
  console.log(`PASS uop scan skip: ${checks} comparisons`);
})().catch((x) => { console.error('FAIL', x.message.slice(0, 1500)); process.exit(1); });
