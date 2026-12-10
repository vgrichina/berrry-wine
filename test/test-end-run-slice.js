#!/usr/bin/env node
'use strict';

// end_run_slice: a host import ends the running run() at the next block
// boundary, as an exhausted budget would, and get_last_run_blocks reports the
// blocks that actually ran, not the whole budget. The guest Worker calls it at
// the first empty input poll after a present (lib/guest-rpc.js), and the host
// reads get_last_run_blocks as a speed sample to size the next slice: a cut
// slice that claimed its full budget would inflate that sample.

const assert = require('assert/strict');
const { bootRenderHarness } = require('./render-helper');

(async () => {
  let e = null;
  let ticks = 0, cutAt = 0;
  const { exports } = await bootRenderHarness({
    fonts: 'none',
    extraHostOverrides: {
      get_ticks: () => {
        ticks++;
        if (cutAt && ticks === cutAt) e.end_run_slice();
        return ticks;
      },
    },
  });
  e = exports;
  assert.equal(typeof e.end_run_slice, 'function', 'end_run_slice is exported');
  const code = 0x00030000;
  // loop: rdtsc ; jmp loop  -- one block per iteration, one host import each.
  [0x0f, 0x31, 0xeb, 0xfc].forEach((b, i) => e.guest_write8(code + i, b));
  e.set_eip(code);

  e.run(50);
  assert.equal(e.get_last_run_blocks(), 50, 'an uncut run spends its whole budget');

  ticks = 0; cutAt = 3;
  e.run(100000);
  const ran = e.get_last_run_blocks();
  assert.ok(ran >= 3 && ran <= 4, `the cut run stops at the next block boundary (ran ${ran})`);
  assert.equal(ticks, ran, 'no block starts after the cut');
  assert.equal(e.get_eip(), code, 'it stops at a block boundary, not mid-block');

  ticks = 0; cutAt = 0;
  e.run(20);
  assert.equal(e.get_last_run_blocks(), 20, 'the next run gets its normal budget');

  // Outside run() it is a no-op: there is no budget to end.
  e.end_run_slice();
  e.run(7);
  assert.equal(e.get_last_run_blocks(), 7);
  console.log('PASS  end_run_slice ends run() at the next block and reports only the blocks that ran');
})().catch(err => { console.error(err && err.stack || err); process.exit(1); });
