'use strict';
// Authored x86, not LF2 bytes or a synthetic event feed. All records below
// come from the complete maintained Wasm execution/counter/export path.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const bytes = fs.readFileSync(process.env.WINE_ASSEMBLY_WASM || 'build/wine-assembly.wasm');
const moduleBytes = new WebAssembly.Module(bytes);
const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
const mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
const pe = new MiniPe({ imports: {} }); pe.label('entry'); pe.ret(); const fixture = pe.build('entry');
const sites = [0x41d690, 0x420327, 0x4208c1, 0x4210a1, 0x4210c4,
  0x421500, 0x423987, 0x42406f, 0x424083, 0x424dfc];
const STACK = 0x510000, CALLER = 0x424de0, STOP = 0x480000, CONTEXT = 0x44e328;
const le = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const jump = (pc, target) => [0xe9, ...le(target - pc - 5)];
const call = (pc, target) => [0xe8, ...le(target - pc - 5)];
const mov = (addr, value) => [0xc7, 0x05, ...le(addr), ...le(value)];
let checks = 0, owner = 0;
const observations = [];
const counterexamples = [];
function make({ uop = 0, block = 0, chain = 1 } = {}) {
  mem.fill(0);
  const host = { memory };
  for (const i of WebAssembly.Module.imports(moduleBytes)) if (i.kind === 'function') host[i.name] = () => 0;
  const e = new WebAssembly.Instance(moduleBytes, { host }).exports;
  mem.set(fixture, e.get_staging()); assert.notEqual(e.load_pe(fixture.length), -1);
  e.set_uop(uop); e.set_block_exec(block); e.set_block_chain(chain);
  if (block) e.set_block_exec_min_uops(1);
  const g = a => e.guest_to_wasm(a) >>> 0;
  const put = (a, v) => dv.setUint32(g(a), v >>> 0, true);
  const write = (a, b) => { mem.set(b, g(a)); e.invalidate_code_range(a, b.length); };
  const status = () => Array.from({ length: 11 }, (_, i) => e.lf2_normal_status(i) >>> 0);
  const records = () => Array.from({ length: status()[5] }, (_, i) =>
    Array.from({ length: 12 }, (_, j) => e.lf2_normal_field(i, j) >>> 0));
  const id = ++owner;
  const arm = (gen = 1) => e.configure_lf2_normal(id, gen, 1);
  const stop = (gen = 1) => e.configure_lf2_normal(id, gen, 0);
  function seed(pc = CALLER) {
    e.set_eip(pc); e.set_esp(STACK + 8); e.set_ebp(0); e.set_ecx(0); e.set_edi(0); e.set_esi(0);
    put(CONTEXT, 2); put(0x448004, 100);
    for (const a of [0x44598c, 0x448038, 0x44803c, 0x448028, 0x445994, 0x448020]) put(a, 0);
  }
  function run(limit = 100) {
    for (let i = 0; i < limit; i++) {
      e.run(1);
      if ((e.get_eip() >>> 0) === STOP) return;
    }
    throw Error('authored x86 did not reach finite STOP');
  }
  return { e, g, put, write, status, records, id, arm, stop, seed, run };
}
function install(c) {
  // An actual direct CALL at the recipe's caller, passing one stack argument.
  const prefix = [0xbf, ...le(CONTEXT), 0xb9, ...le(CONTEXT), 0x6a, 0];
  while (prefix.length < 0x17) prefix.push(0x90);
  c.write(CALLER, [...prefix, ...call(0x424df7, sites[0]), ...jump(sites[9], STOP)]);
  c.write(STOP, [0xeb, 0xfe]);
  // Authored aligned frame has exactly the recipe's S/W arithmetic, without
  // pretending to execute the original game's actor/render/audio functions.
  c.write(sites[0], [0x89, 0xe5, 0x81, 0xec, ...le(0x594), ...jump(sites[0] + 8, sites[1])]);
  c.write(sites[1], jump(sites[1], sites[2]));
  c.write(sites[2], jump(sites[2], sites[3]));
  c.write(sites[3], jump(sites[3], 0x4210bd));
  c.write(0x4210bd, [0x6a, 0, ...call(0x4210bf, 0x41ba68)]);
  c.write(0x41ba68, [0xc2, 4, 0]);
  c.write(sites[4], jump(sites[4], 0x4214fb));
  c.write(0x4214fb, call(0x4214fb, 0x41bb16));
  c.write(0x41bb16, [0xc3]);
  c.write(sites[5], [0xbe, ...le(1), 0x31, 0xff, ...jump(sites[5] + 7, sites[6])]);
  c.write(sites[6], [0xff, 0x05, ...le(0x448004), ...jump(sites[6] + 6, 0x42406a)]);
  c.write(0x42406a, call(0x42406a, 0x41c1b5)); c.write(0x41c1b5, [0xc3]);
  c.write(sites[7], [0x89, 0xec, 0xbf, ...le(CONTEXT), ...jump(sites[7] + 7, sites[8])]);
  c.write(sites[8], [0xc2, 4, 0]);
  c.seed();
}
function test(name, fn) { fn(); checks++; console.log('PASS ' + name); }

if (require.main === module) {
test('default disabled; no debug guard or pacing configuration changes', () => {
  const c = make(); install(c); const guard = c.e.get_dbg_tier_guard();
  assert.deepEqual(c.status(), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]);
  c.run(); assert.equal(c.status()[5], 0); assert.equal(c.e.get_dbg_tier_guard(), guard);
  assert.equal(c.e.get_block_chain(), 1); assert.equal(c.e.get_logical_frame_addr(), 0);
});

for (const chain of [0, 1]) test('actual ten-site CALL/RET candidate, chain=' + chain, () => {
  const c = make({ chain }); install(c); const guard = c.e.get_dbg_tier_guard();
  assert.equal(c.arm(), 1); c.run(); const s = c.status(), rows = c.records();
  assert.equal(s[6], 0, JSON.stringify({ s, rows })); assert.equal(s[7], 0);
  assert.equal(s[8], 1); assert.equal(s[9], 0); assert.equal(s[10], 1);
  assert.deepEqual(rows.map(r => r[0]), sites); assert(rows.every(r => r[1] === 1));
  assert.equal(rows[0][2], STACK); assert.equal(rows[0][3], CONTEXT); assert.equal(rows[0][6], sites[9]);
  assert.equal(rows[0][9], 0x424df7); assert.equal(rows[0][10], 6); assert.equal(rows[0][11], STACK + 4);
  assert.equal(rows[3][7], 100); assert.equal(rows[6][7], 100); assert.equal(rows[9][7], 101);
  assert.equal(rows[4][9], 0x41ba68); assert.equal(rows[5][9], 0x41bb16);
  assert.equal(rows[7][9], 0x41c1b5); assert.equal(rows[9][9], sites[8]);
  assert.equal(rows[9][10], 2); assert.equal(rows[9][11], STACK); assert.equal(rows[9][2], STACK + 8);
  assert.equal(c.e.get_dbg_tier_guard(), guard); assert.equal(c.e.get_block_chain(), chain);
  assert.deepEqual(c.records(), rows, 'reads never drain');
  assert.equal(c.stop(), 1); assert.equal(c.status()[6], 0); assert.equal(c.status()[0], 0);
  c.seed(); c.run(); assert.deepEqual(c.records(), rows, 'disabled cached execution emits no facts');
  observations.push({ chain, status: s, records: rows });
});

for (const [name, addr, bit] of [
  ['load2', 0x44598c, 1], ['pause', 0x448038, 2], ['single-step', 0x44803c, 4],
  ['menu', 0x448028, 8], ['screen', 0x445994, 16], ['ending', 0x448020, 32],
]) test(name + ' excluded from actual synchronous entry sample', () => {
  const c = make(); install(c); c.put(addr, name === 'load2' ? 2 : 1); c.arm(); c.run();
  assert(c.status()[6] & 32); assert(c.records()[0][8] & bit); assert.equal(c.status()[8], 0);
});

test('load2 decision cannot be hidden by clearing at the later shared join', () => {
  const c = make(); install(c);
  c.write(sites[2], [...mov(0x44598c, 2), ...jump(sites[2] + 10, sites[3])]);
  c.write(sites[3], [...mov(0x44598c, 0), ...jump(sites[3] + 10, sites[4])]);
  c.arm(); c.run(); assert(c.records()[3][8] & 1); assert(c.status()[6] & 32);
  assert(c.status()[6] & 16, 'missing actual bookkeeping RET is independently excluded');
  assert.equal(c.status()[8], 0);
});

test('wrong receiver, wrong stack return, missing owning CALL and reentry fail closed', () => {
  for (const mode of ['receiver', 'stack', 'call', 'reentry']) {
    const c = make(); install(c);
    if (mode === 'receiver') c.write(CALLER + 5, [0xb9, ...le(CONTEXT + 4)]);
    if (mode === 'stack') c.write(sites[7], [0x89, 0xec, ...mov(STACK, STOP), ...jump(sites[7] + 12, sites[8])]);
    if (mode === 'call') { c.e.set_eip(sites[0]); c.e.set_esp(STACK); c.e.set_ecx(CONTEXT); c.put(STACK, sites[9]); }
    if (mode === 'reentry') c.write(sites[3], call(sites[3], sites[0]));
    c.arm(); if (mode === 'reentry') c.e.run(40); else c.run();
    assert(c.status()[6] & 16, mode); assert.equal(c.status()[8], 0);
  }
});

test('alternate return/JMP never impersonates 424083 RET4 to 424dfc', () => {
  for (const mode of ['jump', 'plain-ret', 'paused-return']) {
    const c = make(); install(c);
    c.write(sites[8], mode === 'jump' ? jump(sites[8], sites[9])
      : mode === 'paused-return' ? jump(sites[8], 0x4203d9) : [0xc3]);
    if (mode === 'paused-return') c.write(0x4203d9, [0xc2, 4, 0]);
    c.arm(); c.run(); assert(c.status()[6] & 16); assert.equal(c.status()[8], 0);
  }
});

test('timer wrap/reset and late register mismatch are excluded', () => {
  for (const mode of ['wrap', 'reset', 'register']) {
    const c = make(); install(c);
    if (mode === 'wrap') c.put(0x448004, 59939);
    if (mode === 'reset') c.write(sites[6], [...mov(0x448004, 0), ...jump(sites[6] + 10, 0x42406a)]);
    if (mode === 'register') c.write(sites[5], [0xbe, ...le(2), 0x31, 0xff, ...jump(sites[5] + 7, sites[6])]);
    c.arm(); c.run(); assert(c.status()[6]); assert.equal(c.status()[8], 0);
  }
});

test('bounded record overflow invalidates whole window without draining or trimming', () => {
  const c = make(); install(c); c.arm(); c.run(); const first = c.records();
  c.seed(); c.run(); assert(c.status()[6] & 4); assert.equal(c.status()[5], 10);
  assert.deepEqual(c.records(), first); assert.equal(c.status()[9], 0);
});

test('wrong owner/stale generation cannot arm, disable or erase an active owner', () => {
  const c = make(); install(c); c.arm(); c.run(); const s = c.status(), rows = c.records();
  for (const args of [[c.id + 1, 1, 0], [c.id, 0, 0], [c.id, 2, 1], [c.id + 1, 2, 1]]) {
    assert.equal(c.e.configure_lf2_normal(...args), 0); assert.deepEqual(c.status(), s);
  }
  assert.equal(c.stop(), 1); assert.equal(c.arm(), 0); assert.deepEqual(c.records(), rows);
  assert.equal(c.arm(2), 1); assert.equal(c.status()[5], 0); assert.equal(c.stop(2), 1);
});

test('incomplete disable, thread reuse and PE replacement retain explicit exclusions', () => {
  for (const mode of ['disable', 'before-entry', 'thread', 'load']) {
    const c = make(); install(c); c.arm(); c.e.run(mode === 'before-entry' ? 1 : 2);
    if (mode === 'disable' || mode === 'before-entry') { c.stop(); assert(c.status()[6] & 64); }
    if (mode === 'thread') {
      c.e.init_thread(0, c.e.get_image_base(), c.e.get_code_start(), c.e.get_code_end(),
        c.e.get_thunk_base(), c.e.get_thunk_end(), c.e.get_num_thunks(), 0);
      assert(c.status()[6] & 8);
    }
    if (mode === 'load') { mem.set(fixture, c.e.get_staging()); c.e.load_pe(fixture.length); assert(c.status()[6] & 8); }
    assert.equal(c.status()[8], 0);
  }
});

test('nonresident stack observation fails closed without a host read/fault callback', () => {
  const c = make(); install(c); const sparse = 0x90000000;
  assert(c.e.test_virtual_map_commit(sparse - 0x1000, 0x2000));
  c.e.set_esp(sparse + 8); c.arm(); c.run();
  assert(c.status()[6] & 2); assert.equal(c.status()[8], 0);
});

test('disabled/rearmed generation uses fresh immutable identity and never wraps', () => {
  const c = make(); install(c);
  assert.equal(c.e.configure_lf2_normal(0, 1, 1), 0);
  assert.equal(c.arm(0xffffffff), 1); c.run(); assert.equal(c.stop(0xffffffff), 1);
  const s = c.status(), rows = c.records();
  assert.equal(c.arm(0), 0); assert.equal(c.arm(1), 0);
  assert.deepEqual(c.status(), s); assert.deepEqual(c.records(), rows);
});

test('records are actual instance globals, not a shared-memory or caller-fed event model', () => {
  const a = make(); install(a); a.arm(); a.run(); const saved = a.records();
  const b = make(); install(b); assert.equal(b.status()[5], 0); b.arm(); b.run();
  assert.notEqual(a.id, b.id); assert.deepEqual(a.records(), saved); assert.equal(a.status()[1], a.id);
});

test('transient guard writes expose the missing seam and NEVER qualify updates', () => {
  const c = make(); install(c);
  // The guest itself reads back the transient one into a separate witness.
  // That witness is test input/output, never represented as a collector row.
  c.write(sites[1], [...mov(0x448038, 1), 0xa1, ...le(0x448038), 0xa3, ...le(0x450000),
    ...mov(0x448038, 0), ...jump(sites[1] + 30, sites[2])]);
  c.arm(); c.run(); assert.equal(c.status()[6], 0); assert.equal(c.status()[8], 1);
  assert.equal(c.status()[9], 0); assert.equal(c.status()[10], 1);
  const witness = dv.getUint32(c.g(0x450000), true), pauseAfter = dv.getUint32(c.g(0x448038), true);
  assert.equal(witness, 1); assert.equal(pauseAfter, 0);
  counterexamples.push({ kind: 'transient-pause-write', status: c.status(), records: c.records(), witness, pauseAfter });
});

for (const tier of ['uop', 'block', 'chain']) test('actual hot ' + tier + ' runs without global tier suppression', () => {
  const c = make({ uop: tier === 'uop' ? 1 : 0, block: tier === 'block' ? 1 : 0 });
  const loop = 0x490000;
  c.write(loop, [0x40, 0x49, 0x75, 0xfc, ...jump(loop + 4, STOP)]); c.write(STOP, [0xeb, 0xfe]);
  c.seed(loop); c.e.set_ecx(20000); c.arm(); c.e.run(100000);
  assert.equal(c.e.get_dbg_tier_guard(), 0); assert.equal(c.e.get_block_chain(), 1);
  if (tier === 'uop') { assert(c.e.uop_stats(4) > 0, 'must execute installed uop code'); assert(c.status()[6] & 1); }
  if (tier === 'block') { assert.equal(c.e.get_block_exec(), 1); assert(c.e.get_block_exec_runs() > 0); }
  if (tier === 'chain') assert(c.e.get_chain_hits() > 0n);
  assert.equal(c.status()[9], 0);
});
console.log(JSON.stringify({ pass: true, checks, authoredExecution: true,
  moduleSha256: crypto.createHash('sha256').update(bytes).digest('hex'), observations, counterexamples,
  qualifiedUpdates: 0, continuousGuardWriteCoverage: false, speedOrOverheadAcceptance: false }));

}
module.exports = { make, install, le, jump, call, mov, sites, STACK, STOP, CONTEXT };
