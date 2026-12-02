'use strict';

// Arcanum's original loading census (2026-12-02): 296 disjoint mappings,
// 301,977,600 bytes retained, then a 1 MiB arena request. Reproduce the
// capacity boundary with real commits; never read retained run artifacts.
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { REGIONS } = require('../lib/region-map.generated');

const extraWat = `
  (func (export "commit") (param $guest i32) (param $size i32) (result i32)
    (call $virtual_map_commit (local.get $guest) (local.get $size)))
  (func (export "backing") (param $guest i32) (result i32)
    (call $g2w (local.get $guest)))
`;
const sizes = [0x8000, 0x8000, 0x28000, 0x8000, 0x8000, 0x8000,
  0x8000, 0x9d000, 0x8000, ...Array(287).fill(0x100000)];

(async () => {
  assert.equal(sizes.length, 296);
  assert.equal(sizes.reduce((a, b) => a + b, 0), 301977600);
  for (const pages of [8192, 32768]) {
    const { exports: e } = await bootRenderHarness({ fonts: 'none', extraWat,
      memory: new WebAssembly.Memory({ initial: pages, maximum: pages, shared: true }) });
    for (let i = 0; i < sizes.length; i++) {
      const guest = 0x10000000 + i * 0x200000;
      assert.equal(e.commit(guest, sizes[i]) >>> 0, guest, `mapping ${i}`);
      e.guest_write32(guest, i + 1);
      e.guest_write32(guest + sizes[i] - 4, 0x12340000 + i);
    }
    const next = 0x60000000;
    if (pages === 8192) {
      assert.equal(e.commit(next, 0x100000) >>> 0, 0, 'measured loading demand exhausts default backing');
    } else {
      assert.equal(e.commit(next, 0x100000) >>> 0, next, 'larger host serves the next loading arena');
      assert.ok((e.backing(next) >>> 0) >= REGIONS.THREAD_RPC.end, 'arena uses extension backing');
      e.guest_write32(next + 0x100000 - 4, 0x76543210);
      assert.equal(e.guest_read32(next + 0x100000 - 4) >>> 0, 0x76543210);
    }
    for (let i = 0; i < sizes.length; i++) {
      const guest = 0x10000000 + i * 0x200000;
      assert.equal(e.guest_read32(guest) >>> 0, i + 1, 'earlier map remains distinct');
      assert.equal(e.guest_read32(guest + sizes[i] - 4) >>> 0, 0x12340000 + i);
    }
  }
  console.log('PASS Arcanum measured loading demand: default refusal, extension success, existing bytes preserved');
})().catch(error => { console.error(error); process.exitCode = 1; });
