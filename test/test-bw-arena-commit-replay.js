#!/usr/bin/env node
'use strict';

// Replay the exact allocator state Black & White 2 asks for its level arena
// in, in seconds.
//
// Reaching that state by playing the game costs a box and a quarter of an
// hour of software rendering, so it is worth exactly one data point. The
// state itself is durable: the allocation observer captured every sparse map
// record at batch 3389, at the block that pushes the 10848128-byte request
// and calls the allocator (0x009a81c1), before anything was placed.
// test/fixtures/ holds them.
//
// What the capture says, and so what this asserts. The first capture
// (run 89033, Sep 2026, 512MB host) found a FRAGMENTED primary pool: 96MB
// free in total, no gap as large as the arena, and the guest got NULL -- the
// split fallback was built for that. The re-capture on the current build is a
// different picture, and the test follows the evidence rather than the old
// story:
//
//   - The primary pool is not fragmented, it is FULL: 532KB free in total
//     against a 10.4MB arena. No placement in it, split or whole, can exist.
//     (On a 512MB host this game now fills the pool at boot, long before the
//     arena; that is why lib/apps.js gives it bigMemory.)
//   - 169 of the 418 records already live in the extension window above
//     0x20000000, which has a gap of more than a gigabyte.
//
// So the question is "on the memory the game actually runs with, does this
// commit place, in ONE contiguous extent of the extension window, without
// touching any live backing" -- not a split. The split fallback's contract
// stays pinned by test/test-virtual-map-split-commit.js on a synthetic pool.
//
// The records are absolute guest and backing addresses. VIRTUAL_BACKING_BASE
// is pinned at 0x08000000 and the extension window starts at the region
// map's end, so they stay valid across a region-layout change; only the
// table's own address moves, and that comes from the region map.

const assert = require('assert');
const path = require('path');
const { compileSrcWasm } = require('./compile-src');
const { createHostImports } = require('../lib/host-imports');
const RegionMap = require('../lib/region-map.generated.js');
const fs = require('fs');

// The capture needs a Black & White 2 run to (re)take. Without one that
// matches this build's pool there is nothing to replay: say so as a SKIP
// (run-core-tests counts it as such, never as a pass) rather than a failure.
const CAPTURE = path.join(__dirname, 'fixtures', 'bw-alloc-capture-3389.json');
if (!fs.existsSync(CAPTURE)) {
  console.log(`SKIP  ${path.relative(path.join(__dirname, '..'), CAPTURE)} not present ` +
    '(needs a Black & White 2 allocation capture)');
  process.exit(0);
}
const capture = JSON.parse(fs.readFileSync(CAPTURE, 'utf8'));

const MAP_STATE = RegionMap.BASE.VIRTUAL_MAP_STATE;
const MAP_TABLE = RegionMap.BASE.VIRTUAL_MAP_TABLE;
const UNMAPPED = 0xf0;

const extraWat = String.raw`
  (func (export "test_backing_base") (result i32) (global.get $VIRTUAL_BACKING_BASE))
  (func (export "test_backing_size") (result i32) (global.get $VIRTUAL_BACKING_BASE_SIZE))
  (func (export "test_ext_base") (result i32) (call $virtual_backing_ext_base))
  (func (export "test_ext_end") (result i32) (call $virtual_backing_ext_end))
  (func (export "test_virtual_reset")
    (call $zero_memory (global.get $VIRTUAL_MAP_STATE)
      (i32.add (global.get $VIRTUAL_MAP_STATE_SIZE)
        (global.get $VIRTUAL_MAP_TABLE_SIZE)))
    (call $zero_memory (global.get $GUEST_PAGE_TABLE)
      (global.get $GUEST_PAGE_TABLE_SIZE))
    (i32.store (i32.add (global.get $VIRTUAL_MAP_STATE) (i32.const 4))
      (global.get $VIRTUAL_BACKING_BASE))
    (global.set $virtual_alloc_top (global.get $VIRTUAL_ALLOC_TOP_INIT)))
  (func (export "test_virtual_commit") (param $guest i32) (param $size i32) (result i32)
    (call $virtual_map_commit (local.get $guest) (local.get $size)))
  (func (export "test_virtual_release") (param $guest i32) (result i32)
    (call $virtual_map_release (local.get $guest)))
  (func (export "test_virtual_write32") (param $guest i32) (param $value i32)
    (call $gs32 (local.get $guest) (local.get $value)))
  (func (export "test_virtual_read32") (param $guest i32) (result i32)
    (call $gl32 (local.get $guest)))
`;

// Free bytes in total and the largest single gap of [lo, hi) not covered by
// the given [start, end) intervals.
function census(intervals, lo, hi) {
  const sorted = intervals.slice().sort((a, b) => a[0] - b[0]);
  let cursor = lo, largest = 0, free = 0;
  for (const [start, end] of [...sorted, [hi, hi]]) {
    if (start > cursor) { largest = Math.max(largest, start - cursor); free += start - cursor; }
    cursor = Math.max(cursor, end);
  }
  return { free, largest };
}

async function main() {
  const wasmBytes = compileSrcWasm((filename, source) =>
    filename === '13-exports.wat' ? `${source}\n${extraWat}\n` : source);
  // The memory the game ran with: the bigMemory size, so the extension window
  // the captured records point into exists here too.
  assert(Number.isSafeInteger(capture.memoryBytes) && capture.memoryBytes % 65536 === 0,
    'the capture records the memory size it was taken with');
  const pages = capture.memoryBytes / 65536;
  const memory = new WebAssembly.Memory({ initial: pages, maximum: pages, shared: true });
  const context = {
    getMemory: () => memory.buffer,
    renderer: null,
    resourceJson: { menus: {}, dialogs: {}, strings: {}, bitmaps: {} },
    onExit: () => {},
  };
  const imports = createHostImports(context);
  imports.host.memory = memory;
  for (const name of ['create_thread', 'exit_thread', 'terminate_thread',
    'create_event', 'set_event', 'reset_event', 'wait_single', 'wait_multiple']) {
    imports.host[name] = () => 0;
  }
  imports.host.com_create_instance = () => 0x80004002;
  const { instance } = await WebAssembly.instantiate(wasmBytes, imports);
  const wasm = instance.exports;
  context.exports = wasm;
  const state = new DataView(memory.buffer);

  // The capture is only meaningful against the pool it was taken from.
  assert.strictEqual(wasm.test_backing_base() >>> 0, capture.backingBase,
    'the backing pool base is pinned; a moved one invalidates every record');
  assert.strictEqual(wasm.test_ext_base() >>> 0, capture.ext.base,
    'the extension window starts at the region map end; a moved one invalidates its records');
  assert.strictEqual(wasm.test_ext_end() >>> 0, capture.ext.base + capture.ext.bytes,
    'the extension window ends at this memory\'s size');
  // A resized pool (the thread cache was carved from its tail once already)
  // puts some captured records outside it. The records cannot be rebased
  // without changing the state they exist to reproduce, so the capture is
  // stale, not the allocator wrong: skip, naming both sizes.
  const poolBytes = wasm.test_backing_size() >>> 0;
  if (poolBytes !== capture.backingBytes) {
    const outside = capture.records.filter(([, size, backing]) =>
      backing < capture.ext.base && backing + size > capture.backingBase + poolBytes).length;
    console.log(`SKIP  capture taken against a ${capture.backingBytes}-byte backing pool; ` +
      `this build's is ${poolBytes} (${outside} of ${capture.records.length} records fall outside it). ` +
      'Re-capture from Black & White 2 before this replay means anything.');
    process.exit(0);
  }
  assert.deepStrictEqual(capture.recordFields, ['guest', 'size', 'backing', 'protect']);

  const poolEnd = capture.backingBase + capture.backingBytes;
  const extEnd = capture.ext.base + capture.ext.bytes;
  const inPool = ([, size, backing]) => backing >= capture.backingBase && backing + size <= poolEnd;
  const inExt = ([, size, backing]) => backing >= capture.ext.base && backing + size <= extEnd;
  for (const r of capture.records) assert(inPool(r) || inExt(r), `record ${r} lies in neither backing window`);

  wasm.test_virtual_reset();
  for (const [i, [guest, size, backing, protect]] of capture.records.entries()) {
    const rec = MAP_TABLE + i * 16;
    state.setUint32(rec, guest, true);
    state.setUint32(rec + 4, size, true);
    state.setUint32(rec + 8, backing, true);
    state.setUint32(rec + 12, protect, true);
  }
  state.setUint32(MAP_STATE, capture.records.length, true);
  state.setUint32(MAP_STATE + 4, capture.backingCursor, true);
  state.setUint32(MAP_STATE + 8, capture.reservationTop, true);
  state.setUint32(MAP_STATE + 24, capture.ext.cursor, true);

  // What the guest actually asked for: $heap_sparse_alloc rounds its need up
  // to a page, floors it at 1MB and then rounds to a 64KB granule.
  const need = capture.requestBytes;
  const arena = ((Math.max((need + 0xfff) & ~0xfff, 0x100000) + 0xffff) & ~0xffff) >>> 0;
  assert.strictEqual(arena, 10878976, 'the replayed arena must be the size the game asks for');

  // Independently re-derive the constraint from the seeded table, so this
  // fixture cannot quietly become trivial if the capture is ever replaced:
  // the primary pool cannot take the arena even in pieces, so the only place
  // for it is the extension window.
  const backings = r => [r[2], r[2] + r[1]];
  const pool = census(capture.records.filter(inPool).map(backings), capture.backingBase, poolEnd);
  const ext = census(capture.records.filter(inExt).map(backings), capture.ext.base, extEnd);
  assert(pool.free < arena,
    `the fixture is void unless the primary pool cannot hold the arena at all: free ${pool.free} vs arena ${arena}`);
  assert(ext.largest >= arena,
    `the fixture is void unless the extension window has one gap for it: ${ext.largest} vs arena ${arena}`);
  assert.strictEqual(pool.largest, capture.largestFreeBackingGap,
    'the re-derived largest pool gap must agree with the one the observer recorded');
  assert.strictEqual(pool.free, capture.freeBackingBytes,
    'the re-derived pool free total must agree with the one the observer recorded');
  assert.strictEqual(ext.largest, capture.ext.largestFreeGap,
    'the re-derived largest extension gap must agree with the one the observer recorded');

  // A guest range of its own, below the instance's downward reservation
  // cursor and clear of every range the capture already maps. (The shared
  // reservation top at state+8 is low in this capture, 0x083f0000, and an
  // arena below it falls inside the direct window, where g2w never consults
  // the page table -- so it is the wrong anchor here.)
  const guest = ((capture.virtualAllocTop - arena) & 0xFFFF0000) >>> 0;
  for (const [base, size] of capture.records.map(r => [r[0], r[1]])) {
    assert(guest + arena <= base || guest >= base + size,
      'the replayed arena must not overlap a mapped guest range');
  }
  for (let offset = 0; offset < arena; offset += 4096) {
    assert.strictEqual(wasm.guest_to_wasm(guest + offset) >>> 0, UNMAPPED,
      `the replayed arena's page +0x${offset.toString(16)} must be unmapped before the commit`);
  }

  const placed = wasm.test_virtual_commit(guest, arena) >>> 0;
  assert.strictEqual(placed, guest,
    'the arena Black & White 2 loads a level into must be placed, not refused');
  const records = state.getUint32(MAP_STATE, true);
  assert.strictEqual(records, capture.records.length + 1,
    `a window with a gigabyte free must place it whole, in one extent, not split (records ${records})`);
  const newRec = MAP_TABLE + capture.records.length * 16;
  const placedBacking = state.getUint32(newRec + 8, true) >>> 0;
  assert.strictEqual(state.getUint32(newRec, true) >>> 0, guest);
  assert.strictEqual(state.getUint32(newRec + 4, true) >>> 0, arena);
  assert(placedBacking >= capture.ext.base && placedBacking + arena <= extEnd,
    `the arena's backing 0x${placedBacking.toString(16)} must be in the extension window`);
  for (const [, size, backing] of capture.records) {
    assert(placedBacking + arena <= backing || placedBacking >= backing + size,
      'the arena must not share backing with any live captured mapping');
  }
  // The captured records themselves are untouched: nothing live moved.
  for (const [i, [g, size, backing]] of capture.records.entries()) {
    const rec = MAP_TABLE + i * 16;
    if (state.getUint32(rec, true) >>> 0 !== g || state.getUint32(rec + 4, true) >>> 0 !== size ||
        state.getUint32(rec + 8, true) >>> 0 !== backing) assert.fail(`captured record ${i} changed`);
  }

  // Every page of it is real, distinct, contiguous storage.
  for (let offset = 0; offset < arena; offset += 4096) {
    const physical = wasm.guest_to_wasm(guest + offset) >>> 0;
    assert.notStrictEqual(physical, UNMAPPED, `page +0x${offset.toString(16)} must translate`);
    assert.strictEqual(physical, placedBacking + offset,
      `page +0x${offset.toString(16)} must sit at its offset in the one extent`);
    assert.strictEqual(wasm.test_virtual_read32(guest + offset) >>> 0, 0,
      `page +0x${offset.toString(16)} must be zeroed`);
  }
  // The arena is one flat buffer to the guest, which is what it will memset
  // and fill with level data.
  const probes = [0, (arena >> 1) - 4, arena >> 1, arena - 4];
  probes.forEach((offset, i) => wasm.test_virtual_write32(guest + offset, 0xbb000000 + i));
  probes.forEach((offset, i) => assert.strictEqual(
    wasm.test_virtual_read32(guest + offset) >>> 0, 0xbb000000 + i,
    `offset +0x${offset.toString(16)} must read back what was written to it`));

  assert.strictEqual(wasm.test_virtual_release(guest) >>> 0, 1,
    'releasing the arena must succeed');
  assert.strictEqual(state.getUint32(MAP_STATE, true), capture.records.length,
    'release must give the extent back');
  assert.strictEqual(wasm.guest_to_wasm(guest) >>> 0, UNMAPPED);

  console.log(`PASS  replayed B&W arena: ${arena} bytes placed whole in the extension window ` +
    `at 0x${placedBacking.toString(16)}; the primary pool had ${pool.free} bytes free in total ` +
    `(largest gap ${pool.largest}) across ${capture.records.filter(inPool).length} records`);
}

main().catch(error => {
  console.error(error && error.stack || error);
  process.exit(1);
});
