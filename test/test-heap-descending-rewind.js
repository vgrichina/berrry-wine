'use strict';

// Original frees through the production allocator must reclaim a completely
// carved current arena without increasing its bounded ownership-proof budget.
// Run serially: one fixed 512 MiB memory is cleared between independent cases.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { compileSrcWasm } = require('./compile-src');
const regions = require('../lib/region-map.generated');
const sigs = require('../lib/host-import-sigs.generated.json').sigs;

const testExports = `
  (func (export "test_rewind") (param $need i32)
    (call $heap_sparse_rewind (local.get $need)))
  (func (export "test_set_list") (param $p i32)
    (global.set $free_list (local.get $p)))
`;
const modes = ['descending', 'binned', 'permuted', 'ascending-budget',
  'missing', 'overlap', 'interior', 'cyclic', 'peer-owned', 'live-charge', 'live-block'];

async function exercise(module, memory, mode) {
  const bytes = new Uint8Array(memory.buffer);
  bytes.fill(0); // Also retires the previous case's maps, bins and guard bytes.
  async function instance(id) {
    const host = { memory };
    for (const [name, sig] of Object.entries(sigs)) {
      host[name] = sig.results?.length ? () => 0 : () => {};
    }
    const e = (await WebAssembly.instantiate(module, { host })).exports;
    e.init_thread(id, 0x400000, 0, 0, 0, 0, 0);
    return e;
  }
  const a = await instance(0);
  a.heap_init(regions.END.GUEST_HEAP_BASE - regions.GUEST_BASE + 0x400000);
  const b = await instance(1);
  const view = new DataView(memory.buffer);
  const wa = p => a.guest_to_wasm(p) >>> 0;
  const contents = (p, n) => bytes.subarray(wa(p), wa(p) + n);
  const maps = () => view.getUint32(regions.BASE.VIRTUAL_MAP_STATE, true);
  const guard = b.guest_alloc(700000) >>> 0;
  assert(guard);
  contents(guard, 700000).fill(0x71);

  // Keep the corruption controls below the quadratic fallback budget, so a
  // refusal proves their defect was rejected rather than just running out of
  // visits. Only the two descending cases and ascending budget control need
  // thousands of original allocations.
  const extent = mode === 'binned' ? 256
    : ['descending', 'ascending-budget'].includes(mode) ? 512 : 16384;
  const count = 1048576 / extent;
  const ptrs = [];
  for (let i = 0; i < count; i++) {
    const p = a.guest_alloc(extent - 4) >>> 0;
    assert(p);
    if (i) assert.equal(p - ptrs[i - 1], extent, 'ordinary ascending bump allocations');
    ptrs.push(p);
    contents(p, extent - 4).fill(0xa5);
  }
  const base = ptrs[0] - 4;
  const end = a.get_heap_sparse_end() >>> 0;
  const high = a.get_heap_sparse_ptr() >>> 0;
  assert.equal(high, end, 'carved arena has no unallocated tail');
  assert.equal(maps(), 2, 'one current arena and one independent live peer arena');
  let order = ptrs.slice();
  if (mode === 'ascending-budget') order.reverse();
  if (mode === 'permuted') {
    order = order.filter((_, i) => !(i % 2)).concat(order.filter((_, i) => i % 2));
  }
  for (const p of order) {
    if (['live-charge', 'live-block'].includes(mode) && p === ptrs[10]) continue;
    (mode === 'peer-owned' && p === ptrs[10] ? b : a).guest_free(p);
  }
  // Do not inspect/flush the binned case: ordinary allocation must flush its
  // actual 256-byte bin itself. Other cases deliberately damage only the list.
  if (mode === 'missing') {
    a.guest_write32(ptrs[11], ptrs[9] - 4); // Bypass a free but unowned header.
  } else if (mode === 'overlap') {
    a.guest_write32(ptrs[10] - 4, extent * 2);
  } else if (mode === 'interior') {
    const fake = ptrs[20] + 124;
    a.guest_write32(fake, 16);
    a.guest_write32(fake + 4, a.get_free_list());
    a.test_set_list(fake);
  } else if (mode === 'cyclic') {
    a.guest_write32(ptrs[0], ptrs.at(-1) - 4);
  } else if (mode === 'live-charge') {
    // Forge complete list coverage while retaining the real live charge.
    // This isolates the charge guard from the missing-ownership guard below.
    a.guest_write32(ptrs[11], ptrs[10] - 4);
    a.guest_write32(ptrs[10], ptrs[9] - 4);
  }
  let record = 0;
  const table = regions.BASE.HEAP_ARENAS;
  for (let i = 0; i < view.getUint32(table, true); i++) {
    const r = table + 16 + i * 16;
    if (view.getUint32(r, true) === base) record = r;
  }
  assert(record);
  const liveCharge = view.getUint32(record + 12, true);
  assert.equal(liveCharge, mode.startsWith('live-') ? extent : 0,
    'actual charged bytes after original guest_free calls');
  // Separate charge rejection from missing ownership at an actual live block.
  if (mode === 'live-block') view.setUint32(record + 12, 0, true);
  const mapBefore = Buffer.from(bytes.subarray(regions.BASE.VIRTUAL_MAP_TABLE,
    regions.END.VIRTUAL_MAP_TABLE));
  const assertMaps = () => assert(mapBefore.equals(Buffer.from(bytes.subarray(
    regions.BASE.VIRTUAL_MAP_TABLE, regions.END.VIRTUAL_MAP_TABLE))), 'mapping records preserved');
  const positive = ['descending', 'binned', 'permuted'].includes(mode);
  if (!positive) {
    a.test_rewind(300008);
    assert.equal(a.get_heap_sparse_ptr() >>> 0, high, 'incomplete/costly proof refuses rewind');
    assert.equal(view.getUint32(record + 8, true), high, 'shared high-water mark unchanged');
    assert.equal(maps(), 2);
    assertMaps();
    if (mode.startsWith('live-')) {
      assert(contents(ptrs[10] + 4, extent - 8).every(v => v === 0xa5), 'live payload survives refusal');
    }
    if (mode === 'peer-owned') {
      const peerReuse = b.guest_alloc(extent - 4) >>> 0;
      assert.equal(peerReuse, ptrs[10], 'peer retains its private free link');
      contents(peerReuse, extent - 4).fill(0x83);
    }
  } else {
    // No direct test_rewind call: the ordinary bump-miss path must do the work.
    const next = a.guest_alloc(300000) >>> 0;
    assert(next);
    assert.equal(maps(), 2, 'ordinary allocation reuses the same two mappings');
    assert.equal(a.get_heap_sparse_end() >>> 0, end);
    assert.equal(next, ptrs[0], 'rewound bump starts at the same arena base');
    assertMaps();
    assert(contents(next, 300000).every(v => v === 0), 'all reused payload is zero');
    assert.equal(view.getUint32(record + 12, true), 300008, 'new allocation charged once');
    contents(next, 300000).fill(0x62);
    const small = a.guest_alloc(128) >>> 0;
    assert(small && (small < next || small >= next + 300000), 'purged old bins/list cannot alias reuse');
    assert(contents(small, 128).every(v => v === 0));
    contents(small, 128).fill(0x84);
    assert(contents(next, 300000).every(v => v === 0x62));
    a.guest_free(small);
    a.guest_free(next);
    assert.equal(view.getUint32(record + 12, true), 0);
  }
  assert(contents(guard, 700000).every(v => v === 0x71), 'all independent live peer bytes survive');
  return { mode, blocks: count, extent, liveCharge, maps: maps(), pass: true };
}

(async () => {
  const binary = compileSrcWasm((file, source) => file === '13-exports.wat' ? source + testExports : source);
  const module = await WebAssembly.compile(binary);
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const rows = [];
  try {
    for (const mode of modes) {
      try { rows.push(await exercise(module, memory, mode)); }
      catch (e) { rows.push({ mode, pass: false, error: e.stack }); }
    }
  } finally {
    new Uint8Array(memory.buffer).fill(0); // No retained live fixture state.
  }
  const report = { moduleSha256: crypto.createHash('sha256').update(binary).digest('hex'),
    memoryBytes: memory.buffer.byteLength, serial: true, rows };
  console.log(JSON.stringify(report, null, 2));
  assert(rows.every(row => row.pass), 'descending current-arena rewind regression');
})().catch(e => { console.error(e); process.exitCode = 1; });
