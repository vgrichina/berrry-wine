'use strict';

// Generated PE/x86, production runtime, two cooperative instances sharing the
// actual histogram. No retained run artifacts, games or performance timers.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const { FixedWindowCounters } = require('../tools/fixed-window-counters.cjs');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const { createHostImports } = require('../lib/host-imports');
const census = require('../tools/perf-census.cjs');
const attribution = require('../tools/uop-window-attribution.cjs');
const snap = require('../lib/snapshot/wasm-state');
const d32 = n => [n, n >>> 8, n >>> 16, n >>> 24].map(x => x & 255);

test('real cooperative threaded/uop/API counters use the same boundaries after logging restore', async () => {
  const wasm = process.env.COUNTER_TEST_WASM ? fs.readFileSync(process.env.COUNTER_TEST_WASM)
    : require('./compile-src').compileSrcWasm();
  console.log('runtime SHA256', createHash('sha256').update(wasm).digest('hex'));
  if (process.env.COUNTER_TEST_WASM_OUTPUT) fs.writeFileSync(process.env.COUNTER_TEST_WASM_OUTPUT, wasm);
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const counts = new Map(), instances = [];
  const bytes = new Uint8Array(memory.buffer), words = new Uint32Array(memory.buffer);
  const twin = snap.prepareModuleBytes(wasm);
  const globals = snap.mutableGlobals(twin);
  const module = await WebAssembly.compile(twin);
  for (let tid = 0; tid < 2; tid++) {
    const ctx = { getMemory: () => memory.buffer };
    const imports = createHostImports(ctx);
    Object.assign(imports.host, { memory, log: (ptr, len) => {
      const name = Buffer.from(bytes.subarray(ptr, ptr + len)).toString().replace(/\0.*$/, '');
      counts.set(name, (counts.get(name) || 0) + 1);
    }, log_i32() {}, log_api_exit() {}, exit() {},
    crash_unimplemented() { throw new Error('unexpected API'); } });
    const e = new WebAssembly.Instance(module, imports).exports;
    ctx.exports = e;
    if (!tid) {
      const pe = makeFixture(); bytes.set(pe, e.get_staging());
      assert(e.load_pe(pe.length) >= 0);
    } else {
      const main = instances[0][1];
      e.init_thread(tid, main.get_image_base(), main.get_code_start(), main.get_code_end(),
        main.get_thunk_base(), main.get_thunk_end(), main.get_num_thunks(), main.get_rsrc_rva());
    }
    instances.push([tid, e]);
  }
  const program = [0xb9, ...d32(1000), 0x31, 0xdb, 0x43, 0x49, 0x75, 0xfc,
    0xff, 0x15, ...d32(iat('GetLastError')), 0xc3];
  const run = ([tid, e]) => {
    const code = 0x600000 + tid * 0x1000, stack = 0x700000 + tid * 0x1000;
    e.guest_write32(stack, 0); e.set_esp(stack); e.set_eip(code);
    for (let i = 0; i < 100 && e.get_eip(); i++) e.run(10000);
    assert.equal(e.get_eip(), 0, 'finite guest return');
    assert.equal(e.get_ebx(), 1000, 'original x86 loop result');
  };
  for (const [tid, e] of instances) {
    bytes.set(program, e.guest_to_wasm(0x600000 + tid * 0x1000));
    e.set_uop(1);
    const pc = e.uop_compile(0x600007 + tid * 0x1000);
    assert(pc, 'production uop program compiles');
    e.uop_install(0x600007 + tid * 0x1000, pc);
    // Model the saved flag restored from a quiet snapshot, including workers.
    e.set_api_log(0);
  }
  counts.set('startup-only', 99);
  const collect = () => new FixedWindowCounters({ start: 10, stop: 12,
    instances: () => instances, apiCounts: counts, inherit() {} });
  const window = collect();
  window.arm(10);
  const e = instances[0][1], base = e.get_handler_hist_base() >>> 2;
  const opTotal = () => [...words.subarray(base, base + e.get_handler_hist_slots())].reduce((n, v) => n + v, 0);
  run(instances[0]);
  const mainOnly = opTotal();
  run(instances[1]); // second cooperative slice of batch 10
  assert(opTotal() > mainOnly, 'T1 contributes to the same shared handler histogram');
  instances.forEach(run); // batch 11
  const result = window.finish(12);
  assert.equal(result.collection.complete, true);
  assert.deepEqual(result.api.rows, [['GetLastError', 4]]);
  assert.equal(result.api.counterTotal, 4);
  assert(result.uop.byInstance.every(r => r.blocks > 0 && r.enters > 0), 'both instances execute original uops');
  assert.equal(result.uop.attribution, 'dispatch-visits-v1');
  assert(result.uop.internal.total > result.uop.blocks);
  for (const row of result.uop.byInstance) {
    attribution.validateUopAttribution(row.internal, row.blocks, row.enters);
    assert.equal(row.internal.rows.reduce((n, r) => n + r[1], 0), row.internal.total);
    assert.equal(row.blocks, 1999); assert.equal(row.enters, 2);
  }
  console.log('generated window counters', JSON.stringify(result));
  const handlers = [...words.subarray(base, base + e.get_handler_hist_slots())]
    .map((n, id) => [id, n]).filter(([, n]) => n);
  const ops = handlers.reduce((n, r) => n + r[1], 0);
  assert(ops > 0, 'both tiers retained');
  const hot = e.get_hot_block_hist_base() >>> 2, blocks = [];
  for (let i = 0; i < e.get_hot_block_hist_count(); i++) {
    const addr = words[hot + 2 * i], hits = words[hot + 2 * i + 1];
    if (addr && hits) blocks.push([addr.toString(16), hits]);
  }
  assert(blocks.length > 0);
  const histogram = { thread: 'all', window: { start: 10, stop: 12 }, ...result,
    ops, handlers, blockHits: blocks.reduce((n, r) => n + r[1], 0), distinct: blocks.length, blocks };
  const loaded = { recipe: { app: 'generated', work: { startBatch: 10, endBatch: 12 } } };
  const decode = h => census.decodeSources({ histogram: h }, loaded);
  assert.equal(decode(histogram).uop.denominator, result.uop.internal.total);
  assert.equal(decode(histogram).uop.unit, 'uop-dispatch-visits');
  const clone = () => JSON.parse(JSON.stringify(histogram));
  let bad = clone(); bad.uop.blocks--;
  assert.throws(() => decode(bad), /incomplete uop total|unmatched/);
  bad = clone(); bad.handlers.pop();
  assert.throws(() => decode(bad), /incomplete handler total/);
  bad = clone(); bad.blocks.pop();
  assert.throws(() => decode(bad), /incomplete block total/);
  bad = clone(); bad.api.total++;
  assert.throws(() => decode(bad), /incomplete API total/);
  bad = clone(); bad.blockDrops = 1;
  assert.throws(() => decode(bad), /dropped/);
  bad = clone(); bad.uop.internal.rows.pop();
  assert.throws(() => decode(bad), /truncated/);
  bad = clone(); bad.uop.byInstance[1].internal.rows[0][1]++;
  assert.throws(() => decode(bad), /truncated/);
  bad = clone(); bad.uop.internal = null;
  assert.throws(() => decode(bad), /missing/);
  bad = clone(); bad.uop.internal.total = Number.MAX_SAFE_INTEGER + 1;
  assert.throws(() => decode(bad), /overflowed/);
  bad = clone(); bad.uop.attribution = 'unknown';
  assert.throws(() => decode(bad), /unattributed/);
  const internalBeforeStop = instances.map(([, e]) => attribution.readUopAttribution(e));
  const before = opTotal(); instances.forEach(run);
  assert.equal(opTotal(), before, 'histogram disabled after stop');
  assert.deepEqual(instances.map(([, e]) => attribution.readUopAttribution(e)), internalBeforeStop);
  // Use the actual snapshot memory/global codec, restoring BOTH instances.
  const exportsList = instances.map(([, e]) => e);
  const savedMemory = snap.saveMemory(memory).data;
  const savedGlobals = snap.saveGlobals(exportsList, globals);
  const restored = collect(); restored.arm(10); instances.forEach(run);
  const expected = restored.finish(12);
  snap.restoreMemory(memory, savedMemory);
  snap.restoreGlobals(exportsList, globals, savedGlobals);
  assert.deepEqual(instances.map(([, e]) => attribution.readUopAttribution(e)), internalBeforeStop);
  const afterRestore = collect(); afterRestore.arm(10); instances.forEach(run);
  assert.deepEqual(afterRestore.finish(12), expected, 'snapshot restore then arm replays same exact window');
  // Restoring an armed diagnostic preserves enable flags and private counters.
  const active = collect(); active.arm(10); instances.forEach(run);
  const activeGlobals = snap.saveGlobals(exportsList, globals);
  const activeMemory = snap.saveMemory(memory).data;
  const activeCounts = new Map(counts);
  instances.forEach(run);
  const activeExpected = instances.map(([, e]) => attribution.readUopAttribution(e));
  snap.restoreMemory(memory, activeMemory);
  snap.restoreGlobals(exportsList, globals, activeGlobals);
  counts.clear(); for (const [k, v] of activeCounts) counts.set(k, v);
  instances.forEach(run);
  assert.deepEqual(instances.map(([, e]) => attribution.readUopAttribution(e)), activeExpected);
  active.errors.add('snapshot restored inside counter window'); // runner's explicit invalidation
  assert.equal(active.finish(12).collection.complete, false);

  const late = collect(); late.arm(11);
  assert.equal(late.finish(12).collection.complete, false, 'missed start never complete');
  const early = collect(); early.arm(10);
  assert.equal(early.finish(11).collection.complete, false, 'early stop never complete');
  const missingNames = collect(); missingNames.arm(10);
  instances[1][1].set_api_log(0); instances.forEach(run);
  assert(missingNames.finish(12).collection.errors.includes('API names/counter total mismatch'));
  const missedInstance = collect(); missedInstance.arm(10);
  instances[1][1].set_uop_hist_enabled(0); instances.forEach(run);
  const missed = missedInstance.finish(12);
  assert.equal(missed.collection.complete, false, 'missing internal instance work fails');
  assert.equal(missed.uop.attribution, 'unknown');
  // Mask zero takes the ordinary entry handler; default compiled programs
  // above take the optimized entry handler. Both reconcile exact charges.
  for (const [tid, member] of instances) {
    member.set_uop_opt(0);
    const head = 0x600007 + tid * 0x1000;
    const program = member.uop_compile(head);
    assert(program > 1, 'ordinary uop entry compiles');
    member.uop_install(head, program);
  }
  const plainEntry = collect(); plainEntry.arm(10); instances.forEach(run);
  const plain = plainEntry.finish(12);
  assert.equal(plain.collection.complete, true);
  assert(plain.uop.byInstance.every(r => r.enters > 0 && r.blocks > 0));
  assert.equal(plain.uop.internal.rows.reduce((n, r) => n + r[1], 0), plain.uop.internal.total);
  // Budget-charge overflow must saturate before i64 wrap is possible.
  const chargeValue = e.uop_hist_stat(1);
  const chargeGlobal = globals.find(g => {
    if (g.type !== 0x7e || e[snap.PREFIX + g.index].value !== chargeValue) return false;
    const global = e[snap.PREFIX + g.index];
    global.value = chargeValue + 1n;
    const matched = e.uop_hist_stat(1) === chargeValue + 1n;
    global.value = chargeValue;
    return matched;
  });
  assert(chargeGlobal, 'identify the private charge counter');
  e[snap.PREFIX + chargeGlobal.index].value = BigInt(Number.MAX_SAFE_INTEGER);
  e.set_uop_hist_enabled(1); run(instances[0]); e.set_uop_hist_enabled(0);
  assert.equal(e.uop_hist_stat(1), 1n << 53n, 'charge counter saturates at unsafe boundary');
  assert.equal(attribution.readUopAttribution(e).complete, false);
  // Hand-encoded programs exercise service and memory fallback paths in the
  // production engine. They count visits, never count a service handoff twice.
  const pc = e.get_staging(), rb = e.uop_reg_base(), win = pc + 1024;
  const write = wordsArray => words.set(wordsArray, pc >>> 2);
  const raw = wordsArray => {
    write(wordsArray); e.reset_uop_hist(); e.set_uop_hist_enabled(1);
    e.uop_run(pc, 100); e.set_uop_hist_enabled(0);
    const a = attribution.readUopAttribution(e);
    attribution.validateUopAttribution(a, 0, 0);
    return a;
  };
  assert.deepEqual(raw([1, rb, 0x5500, 111, 0, 0]).rows, [[0, 1], [1, 1], [111, 1]]);
  assert.equal(e.get_eax(), 0x5500);
  // LD32 base guest 0x600000; poison window forces one reguard and retry.
  words.set([0xfffffff0, 4, 0, 0], win >>> 2);
  const data = e.guest_to_wasm(0x600000); words[data >>> 2] = 0x1234abcd;
  assert.deepEqual(raw([1, rb + 4, 0x600000, 13, rb, rb + 4, 0, win, pc + 36, 0, 0]).rows,
    [[0, 1], [1, 1], [13, 2]]);
  assert.equal(e.get_eax() >>> 0, 0x1234abcd);
  // An unmapped address misses then deoptimizes to EXIT; no retry is invented.
  words.set([0xfffffff0, 4, 0, 0], win >>> 2);
  assert.deepEqual(raw([1, rb + 4, 0xf0000000, 13, rb, rb + 4, 0, win, pc + 36, 0, 0]).rows,
    [[0, 1], [1, 1], [13, 1]]);
  // Invalid dispatcher values use EXIT's runtime default but stay unknown.
  write([999, 0]); e.reset_uop_hist(); e.set_uop_hist_enabled(1); e.uop_run(pc, 1);
  e.set_uop_hist_enabled(0);
  assert.equal(attribution.readUopAttribution(e).complete, false);
  // Real overflow via snapshot-exported global, not an invented JSON row.
  const zero = raw([0, 0]);
  const saved = snap.saveGlobals([e], globals)[0];
  const counterGlobals = globals.filter((g, i) => g.type === 0x7e && saved[i] === '1');
  assert(counterGlobals.length > 0);
  for (const g of counterGlobals) e[snap.PREFIX + g.index].value = 1n << 53n;
  assert.equal(attribution.readUopAttribution(e).complete, false);
  e.reset_uop_hist();
  assert.equal(zero.total, 1);
  const changed = collect(); changed.arm(10);
  instances.push([2, { set_handler_hist_enabled() {}, set_api_log() {} }]);
  const changedResult = changed.finish(12);
  assert.equal(changedResult.collection.complete, false);
  assert.equal(changedResult.uop.blocks, null, 'late baseline is unknown, never zero');
});
