#!/usr/bin/env node
'use strict';

// Two calls clone the same flag-producing helper. In R2 the cloned result
// names must retain their context through recipe construction. This is the
// InstallShield 5 heap-tag/parity pattern, reduced to two numerical answers.
const assert = require('assert');
const bench = require('../tools/bench-loops');
const bytes = Buffer.from(
  '516a05e81a000000598907516a01e80f0000005989470483c604490f85dfffffff' +
  'c38b442404a87a0f840500000033c0c2040050e808000000f7d81bc040c20400' +
  '518a442408b10184c0884c24000f84130000008ad080e20132cad0e80f85f1ff' +
  'ffff884c24008b44240025ff00000059c20400', 'hex');

(async () => {
  // newInstance validates the PE entry with checkLoadPeEntry(e.load_pe(n)).
  const { e, mem, g2w, imageBase } = await bench.newInstance();
  e.set_current_thread_id(1);
  const a = bench.layout(imageBase, 0x20000);
  const dv = new DataView(mem.buffer);
  const fixtures = [
    ['parity', bytes, [0, 1]],
    ['imul-overflow', Buffer.from('516800000040e817000000598907516a01e80c00000059894704490f85dfffffffc38b4424046bc0030f90c00fb6c0c20400', 'hex'), [1, 0]],
  ];
  let slot = 0;
  for (const [name, code, expected] of fixtures) {
    for (const clock of [0, 1]) {
      e.set_branch_clock(clock);
      for (const mask of [-1, 0, 0x800, 0x26ffdb7]) {
        const at = a.code + slot++ * 0x1000;
        mem.set(code, g2w(at));
        e.set_uop(mask < 0 ? 0 : 1);
        e.set_uop_opt(mask < 0 ? 0 : mask);
        if (mask >= 0) {
          const contexts = e.uop_opt_stat(16);
          const pc = e.uop_compile(at);
          assert(pc, 'helper compiles');
          e.uop_install(at, pc);
          if (mask & 0x800) assert(e.uop_opt_stat(16) > contexts, 'R2 clones a call context');
        }
        for (const [r, value] of Object.entries({ eax: 17, ebx: 34, ecx: 1,
          edx: 51, ebp: 68, esi: a.buf, edi: a.buf + 0x10000,
          esp: a.stackTop, eip: at })) e['set_' + r](value);
        dv.setUint32(g2w(a.stackTop), 0, true);
        dv.setUint32(g2w(a.buf + 0x10000), 0xdeadbeef, true);
        dv.setUint32(g2w(a.buf + 0x10004), 0xdeadbeef, true);
        const enters = e.uop_stats(4);
        for (let n = 0; n < 100 && e.get_eip(); n++) e.run(1000);
        assert.strictEqual(e.get_eip(), 0, 'helper returns within the execution bound');
        if (mask >= 0) assert(e.uop_stats(4) > enters, 'execution enters compiled code');
        // Parity: both tags pass mask 0x7a; 5 is even, 1 is odd.
        // IMUL: 0x40000000 * 3 overflows signed 32 bits; 1 * 3 does not.
        assert.deepStrictEqual([dv.getUint32(g2w(a.buf + 0x10000), true),
          dv.getUint32(g2w(a.buf + 0x10004), true)], expected, `${name} mask ${mask}`);
        console.log(`PASS context/${name} clock ${clock} mask ${mask}`);
      }
    }
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
