#!/usr/bin/env node
'use strict';

const assert = require('node:assert/strict');
const GS = require('../lib/gpu-stream');
const { bootGpsDevice } = require('./helpers/d3dim-gps-device');

// Use normal DirectDraw surfaces and D3DIM draws. The validating executor
// consumes the actual GPU commands without raster scratch writes that could
// share a watched page with the small source textures.
const extraWat = String.raw`
  (func $tc_cache (result i32) (call $d3g_tc (call $d3g_pb)))
  (func (export "tc_slots") (result i32) (call $gtc_slots (call $tc_cache)))
  (func (export "tc_budget") (result i32) (i32.load offset=8 (call $tc_cache)))
  (func (export "tc_entry_at") (param $index i32) (result i32)
    (i32.load (call $gtc_entry (call $tc_cache) (local.get $index))))
  (func (export "tc_pin") (param $i i32)
    (call $gtc_use (call $tc_cache) (local.get $i)))
  (func (export "tc_unpin")
    (call $gtc_unpin (call $tc_cache)))
  (func (export "tc_victim") (result i32)
    (call $gtc_victim (call $tc_cache) (i32.const 0) (i32.const 1)))
`;

async function main() {
  const g = await bootGpsDevice({ extraWat, makeExecutor: () => new GS.NullExecutor() });
  const { e } = g;
  const device = g.device(g.surface(4, 4));
  const vertices = e.guest_alloc(96);
  g.vertices(vertices, [[0,0,0.5,1,0xffffffff,0,0,0], [3,0,0.5,1,0xffffffff,0,1,0],
    [0,3,0.5,1,0xffffffff,0,0,1]]);
  const draw = texture => {
    e.gd_bind(device, 0, texture);
    e.gd_draw(device, 4, vertices, 3);
  };
  const uploads = () => e.d3dim_gps_stat(8) >>> 0;
  const slots = e.tc_slots();
  assert.equal(e.tc_budget(), 32 * 1024 * 1024);
  const rotation = 640;
  const textures = Array.from({ length: Math.max(rotation, slots + 1) }, (_, i) => {
    const texture = g.surface(4, 4, { caps: 0x1000 });
    g.fill32(texture, 0xff000000 | i);
    return texture;
  });
  e.gps_tex_diag(1);
  textures.slice(0, rotation).forEach(draw);
  assert.equal(uploads(), rotation, 'each cold texture fills once');
  textures.slice(0, rotation).forEach(draw);
  assert.equal(uploads(), rotation, 'second round retains all 640 small textures under 32 MiB');
  assert.equal(e.gps_stat(2, 16), rotation, 'diagnostics include slots beyond 511');

  textures.slice(rotation, slots).forEach(draw);
  draw(textures[0]);
  const beforeEviction = uploads();
  draw(textures[slots]);
  assert.equal(uploads(), beforeEviction + 1);
  assert.equal(e.gps_stat(2, 20), 1, 'entry pressure evicts once');
  draw(textures[0]);
  assert.equal(uploads(), beforeEviction + 1, 'recently touched texture survived');
  draw(textures[1]);
  assert.equal(uploads(), beforeEviction + 2, 'least recently used texture was evicted');

  g.fill32(textures[0], 0xff345678);
  draw(textures[0]);
  assert.equal(uploads(), beforeEviction + 3, 'notified write invalidates the indexed texture');
  draw(textures[0]);
  assert.equal(uploads(), beforeEviction + 3, 'rewritten texture reuses its current upload');

  for (let i = 0; i < slots - 1; i++) e.tc_pin(i);
  assert.equal(e.tc_victim(), slots - 1, 'pinned slots cannot be chosen under entry pressure');
  e.tc_unpin();
  assert.equal(e.tc_victim(), slots - 1, 'unpin preserves the LRU order');
  assert(e.tc_entry_at(slots - 1), 'victim remains live until dropped by the producer');
  e.d3dim_gps_sync_all();
  assert.equal(e.d3dim_gps_stat(1), 0, 'all draws used the GPU-stream producer');
  console.log('PASS D3DIM texture rotation, LRU eviction, write invalidation and pinning');
}

main().catch(error => { console.error(error); process.exitCode = 1; });
