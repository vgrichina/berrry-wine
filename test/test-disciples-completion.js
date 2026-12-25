'use strict';
// Independently authored x86 executed by the complete maintained Wasm. No game
// bytes, host-fed event records, guest binary patches or synthetic collector.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { MiniPe } = require('./helpers/mini-pe');
const { readDisciplesCompletionSnapshot: snapshot } = require('../lib/disciples-completion');
const bytes = fs.readFileSync(process.env.WINE_ASSEMBLY_WASM || 'build/wine-assembly.wasm');
const moduleBytes = new WebAssembly.Module(bytes);
const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
const mem = new Uint8Array(memory.buffer), dv = new DataView(memory.buffer);
const pe = new MiniPe({ imports: { 'KERNEL32.dll': ['RaiseException', 'RtlUnwind', 'ExitProcess', 'ExitThread'] } }); pe.label('entry'); pe.ret(); const fixture = pe.build('entry');
const M = 0x680000, R = 0x681000, SURF = 0x682000, VT = 0x683000;
const STACK = 0x710000, STOP = 0x690000, START = 0x4fccda;
const le = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255];
const jump = (pc, target) => [0xe9, ...le(target - pc - 5)];
const call = (pc, target) => [0xe8, ...le(target - pc - 5)];
const mov = (a, v) => [0xc7, 5, ...le(a), ...le(v)];
let owner = 0, checks = 0; const observations = [];
function make({ mode = 1, dirty = 0, unlock = 0, result = 0, nullFlush = false,
  reporter = false, chain = 1, uop = 1, block = 1 } = {}) {
  mem.fill(0);
  const host = { memory };
  for (const i of WebAssembly.Module.imports(moduleBytes)) if (i.kind === 'function') host[i.name] = () => 0;
  const e = new WebAssembly.Instance(moduleBytes, { host }).exports;
  mem.set(fixture, e.get_staging()); assert.notEqual(e.load_pe(fixture.length), -1);
  e.set_uop(uop); e.set_block_exec(block); e.set_block_chain(chain);
  const g = a => e.guest_to_wasm(a) >>> 0;
  const put = (a, v) => dv.setUint32(g(a), v >>> 0, true);
  const write = (a, b) => { mem.set(b, g(a)); e.invalidate_code_range(a, b.length); };
  put(M, 0x6af3f4); put(M + 0x10, R); put(R, 0x6c1ad4); put(0x6c1af8, 0x647da0);
  put(R + 8, SURF); put(R + 12, SURF + 16); put(R + 0x164, mode);
  put(R + 0x9c, dirty & 1); put(R + 0x120, dirty & 2);
  put(R + 0x1c, nullFlush ? 0 : SURF); put(R + 0xa0, nullFlush ? 0 : SURF);
  put(SURF, VT); put(VT + 0x2c, 0x650000); put(VT + 0x14, 0x650000); put(VT + 0x80, 0x650010);
  write(START, [0x8b, 0x4e, 0x10, 0x8b, 0x11, 0xff, 0x52, 0x24, ...jump(0x4fcce2, STOP)]);
  write(STOP, [0xeb, 0xfe]);
  // 24-byte renderer frame, callee-saved manager receiver restored on RET.
  const prologue = [0x55, 0x53, 0x56, 0x57, 0x83, 0xec, 8, 0x89, 0xce, 0x31, 0xdb];
  write(0x647da0, [...prologue, ...jump(0x647dab, dirty & 1 ? 0x647db0 : 0x647db9)]);
  write(0x647db0, [0x8d, 0x4e, 0x1c, 0x90, ...call(0x647db4, 0x649180)]);
  write(0x647db9, jump(0x647db9, dirty & 2 ? 0x647dc9 : 0x647dd2));
  write(0x647dc6, [0x8d, 0x8e, ...le(0xa0), 0x90, ...call(0x647dcd, 0x649180)]);
  if (dirty & 2) write(0x647db9, jump(0x647db9, 0x647dc6));
  write(0x647dd2, jump(0x647dd2, mode ? 0x647def : 0x647e65));
  // Actual indirect stdcall API result, in EAX at the exact selected site.
  write(0x647def, [0xff, 0x50, 0x2c]); write(0x647e65, [0xff, 0x50, 0x14]);
  write(0x650000, [0xb8, ...le(result), 0xc2, mode ? 12 : 24, 0]);
  // EAX is the vtable for CALL, then is overwritten by the actual callee.
  const args = mode ? [0x6a, 1, 0x6a, 0, 0xff, 0x76, 8]
    : [0x6a, 0, 0x68, ...le(0x01000000), 0x6a, 0, 0xff, 0x76, 12, 0x6a, 0, 0xff, 0x76, 8];
  const setup = [0xb8, ...le(VT), ...args];
  write(0x647dd2, [...setup, ...jump(0x647dd2 + setup.length, mode ? 0x647def : 0x647e65)]);
  const output = mode ? 0x647df2 : 0x647e68;
  write(output, jump(output, reporter ? 0x647f00 : 0x647e84));
  write(0x647f00, [...call(0x647f00, 0x646890), ...jump(0x647f05, mode && result < 0 ? 0x647e12 : 0x647e84)]);
  write(0x646890, [0xb8, ...le(0x12345678), 0xc3]); // reporter returns and erases EAX
  const epilogue = [0x83, 0xc4, 8, 0x5f, 0x5e, 0x5b, 0x5d, 0x90, 0x90, 0x90, 0x90, 0xc3];
  write(0x647e84, epilogue); write(0x647e12, epilogue);
  // Helper preserves renderer ESI; optional actual Unlock then discards EAX.
  write(0x649180, [0x56, 0x89, 0xce, 0x8b, 0x06, 0x85, 0xc0, 0x74, 0x0e,
    0x8b, 0x00, 0x6a, 0, 0xff, 0x36, 0xff, 0x90, ...le(0x80)]);
  // CALL begins at 64918f and returns at 649195.
  write(0x649195, [0x31, 0xc0, 0x5e, 0xc3]);
  write(0x650010, [0xb8, ...le(unlock), 0xc2, 8, 0]);
  function seed(pc = START) { e.set_eip(pc); e.set_esp(STACK); e.set_esi(M); e.set_ecx(0); e.set_eax(0); }
  seed(); const id = ++owner;
  function run(limit = 100) { for (let i = 0; i < limit; i++) { e.run(1); if ((e.get_eip() >>> 0) === STOP) return; }
    throw Error('authored x86 failed finite STOP at ' + (e.get_eip() >>> 0).toString(16)); }
  return { e, g, put, write, seed, run, id, arm: (gen = 1) => e.configure_disciples_completion(id, gen, 1),
    stop: (gen = 1) => e.configure_disciples_completion(id, gen, 0), snap: () => snapshot(e) };
}
function test(name, fn) { fn(); checks++; console.log('PASS ' + name); }
test('disabled defaults preserve ordinary tiers and produce no records', () => {
  const c = make(); c.run(); assert.equal(c.snap().attempts, 0); assert.equal(c.snap().enabled, 0);
  assert.equal(c.e.get_dbg_tier_guard(), 0); assert.equal(c.e.get_block_chain(), 1);
  assert.equal(c.e.get_block_exec(), 1);
});
for (const mode of [0, 1]) for (const chain of [0, 1]) test('actual paired output mode=' + mode + ' chain=' + chain, () => {
  const c = make({ mode, chain, result: 1 }); assert.equal(c.arm(), 1); c.run(); const s = c.snap();
  assert.equal(s.invalid, 0, JSON.stringify(s)); assert.equal(s.completedOutput, 1); assert.equal(s.completedCleanOutput, 1);
  const r = s.records[0]; assert.equal(r.M, M); assert.equal(r.R, R); assert.equal(r.S, STACK - 4);
  assert.equal(r.signedHRESULT, 1); assert.equal(r.outputSite, mode ? 0x647df2 : 0x647e68);
  assert.equal(r.normalReturn, 1); assert.equal(r.committedReturnSource, 0x647e8f);
  assert.equal(c.e.get_dbg_tier_guard(), 0); assert.equal(c.stop(), 1); observations.push(s);
});
for (const mode of [0, 1]) test('negative result persists through returning reporter, mode=' + mode, () => {
  const c = make({ mode, result: -200, reporter: true }); c.arm(); c.run(); const s = c.snap();
  assert.equal(s.records[0].signedHRESULT, -200); assert.equal(c.e.get_eax(), 0x12345678);
  assert.equal(s.completedOutput, 0); assert.equal(s.reported, 1);
  assert.equal(mode ? s.flipErrors : s.bltErrors, 1); assert(s.records[0].reason & 256); observations.push(s);
});
for (const dirty of [1, 2, 3]) for (const nullFlush of [false, true]) test('actual dirty optional Unlock dirty=' + dirty + ' null=' + nullFlush, () => {
  const c = make({ dirty, nullFlush }); c.arm(); c.run(); const s = c.snap();
  assert.equal(s.invalid, 0, JSON.stringify(s)); assert.equal(s.completedCleanOutput, 1);
  assert.equal(s.records[0].flushSeen, dirty); assert.equal(s.records[0].unlockSeen, nullFlush ? 0 : dirty);
});
test('wrong dirty-helper receiver and missing required Unlock result reject explicitly', () => {
  for (const kind of ['receiver', 'gap']) {
    const c = make({ dirty: 1 });
    if (kind === 'receiver') c.write(0x647db0, [0x8d, 0x4e, 0x20, 0x90, ...call(0x647db4, 0x649180)]);
    else c.write(0x649180, [0x56, 0x89, 0xce, ...jump(0x649183, 0x649197)]);
    c.arm(); c.run(); const s = c.snap(); assert(s.invalid & 16, kind); assert.equal(s.completedOutput, 0);
  }
});
test('negative discarded Unlock is retained and cannot become clean output', () => {
  const c = make({ dirty: 3, unlock: -17 }); c.arm(); c.run(); const s = c.snap();
  assert.equal(s.records[0].unlockHRESULT1, -17); assert.equal(s.records[0].unlockHRESULT2, -17);
  assert.equal(s.unlockErrors, 2); assert.equal(s.completedOutput, 1); assert.equal(s.completedCleanOutput, 0); assert.equal(s.records[0].signedHRESULT, 0);
  observations.push(s);
});
test('wrong receiver, wrong owner, missing CALL, reentry and stream gaps explicitly fail', () => {
  for (const mode of ['receiver', 'owner', 'call', 'reentry', 'gap', 'jump-return']) {
    const c = make();
    if (mode === 'receiver') c.put(M + 0x10, R + 4);
    if (mode === 'owner') c.put(M, 0x6af3f8);
    if (mode === 'call') { c.e.set_eip(0x647da0); c.e.set_ecx(R); c.put(STACK, 0x4fcce2); }
    if (mode === 'reentry') c.write(0x647dd2, call(0x647dd2, 0x647da0));
    if (mode === 'gap') c.write(0x647dd2, jump(0x647dd2, 0x647e84));
    if (mode === 'jump-return') c.write(0x647e8f, jump(0x647e8f, 0x4fcce2));
    c.arm();
    if (mode === 'receiver' || mode === 'reentry') c.e.run(6); else c.run();
    const s = c.snap(); assert(s.invalid & 16, mode + JSON.stringify(s)); assert.equal(s.completedOutput, 0);
  }
});
test('actual output receiver mismatch preserves raw arguments and rejects pairing', () => {
  const c = make();
  const args = [0xb8, ...le(VT), 0x6a, 1, 0x6a, 0, 0x68, ...le(SURF + 4)];
  c.write(0x647dd2, [...args, ...jump(0x647dd2 + args.length, 0x647def)]);
  c.arm(); c.run(); const s = c.snap(); assert(s.invalid & 16);
  assert.equal(s.records[0].surface, SURF + 4); assert.equal(s.completedOutput, 0);
});
test('duplicate output cannot erase a previous negative signed HRESULT', () => {
  const c = make({ mode: 0, result: -11 });
  c.write(0x647e68, [0xb8, ...le(123), ...jump(0x647e6d, 0x647df2)]);
  c.write(0x647df2, jump(0x647df2, 0x647e84));
  c.arm(); c.run(); const s = c.snap(); assert(s.invalid & 16);
  assert.equal(s.records[0].signedHRESULT, -11); assert(s.dropped); assert.equal(s.completedOutput, 0);
});
test('alternate epilogue return is not the required normal renderer RET', () => {
  const c = make(); c.write(0x647e8f, jump(0x647e8f, 0x647f50)); c.write(0x647f50, [0xc3]);
  c.arm(); c.run(); const s = c.snap(); assert(s.invalid & 16); assert.equal(s.completedOutput, 0);
});
test('nonresident observations reject without materializing observer guest pages', () => {
  const c = make(); const sparse = 0x90000000; assert(c.e.test_virtual_map_commit(sparse - 0x1000, 0x2000));
  c.e.set_esp(sparse + 8); c.arm(); c.run(); assert(c.snap().invalid & 2); assert.equal(c.snap().completedOutput, 0);
});
for (const tier of ['uop', 'block', 'chain']) test('hot ordinary ' + tier + ' remains enabled and coverage is explicit', () => {
  const c = make({ uop: tier === 'uop' ? 1 : 0, block: tier === 'block' ? 1 : 0 });
  if (tier === 'block') c.e.set_block_exec_min_uops(1);
  const pc = 0x691000; c.write(pc, [0x40, 0x49, 0x75, 0xfc, ...jump(pc + 4, STOP)]);
  c.e.set_eip(pc); c.e.set_ecx(20000); c.arm(); c.e.run(100000);
  assert.equal(c.e.get_dbg_tier_guard(), 0); assert.equal(c.e.get_block_chain(), 1);
  if (tier === 'uop') { assert(c.e.uop_stats(4) > 0); assert(c.snap().invalid & 1); }
  if (tier === 'block') assert(c.e.get_block_exec_runs() > 0);
  if (tier === 'chain') assert(c.e.get_chain_hits() > 0n);
  assert.equal(c.snap().completedOutput, 0);
});
test('actual reporter exception, process exit and thread exit retain lifetime rejection', () => {
  for (const name of ['RaiseException', 'RtlUnwind', 'ExitProcess', 'ExitThread']) {
    const c = make({ mode: 0, result: -3, reporter: true });
    const args = name === 'RaiseException' ? [0x6a, 0, 0x6a, 0, 0x6a, 0, 0x68, ...le(0xe06d7363)] : name === 'RtlUnwind' ? [0x6a, 0, 0x6a, 0, 0x68, ...le(STOP), 0x6a, 0] : [0x6a, 0];
    c.write(0x646890, [...args, 0xff, 0x15, ...le(pe.iat.get(name)), 0xc3]);
    c.arm(); let thrown = null;
    try { c.e.run(80); } catch (error) { thrown = String(error); }
    const s = c.snap(); assert.equal(s.records[0].signedHRESULT, -3);
    assert(s.invalid & (['RaiseException', 'RtlUnwind'].includes(name) ? 32 : 8), name + JSON.stringify({s,thrown}));
    assert.equal(s.completedOutput, 0); assert.equal(s.reported, 1);
    observations.push({ name, thrown, snapshot: s });
  }
});
test('stale generation and foreign control do not alter active stream', () => {
  const c = make(); c.arm(); c.run(); const s = c.snap();
  for (const args of [[c.id + 1, 1, 0], [c.id, 0, 0], [c.id, 2, 1]]) {
    assert.equal(c.e.configure_disciples_completion(...args), 0); assert.deepEqual(c.snap(), s);
  }
  c.stop(); assert.equal(c.arm(), 0); assert.equal(c.arm(2), 1); assert.equal(c.snap().recordCount, 0);
});
test('minimal epoch control is opt-in and instance records survive another instance', () => {
  const a = make(); assert.equal(a.e.set_disciples_completion(99, 1), 1); a.run(); const saved = a.snap();
  const b = make(); assert.equal(b.snap().enabled, 0); assert.equal(b.snap().recordCount, 0);
  b.arm(); b.run(); assert.deepEqual(a.snap(), saved);
  assert.equal(a.e.set_disciples_completion(99, 0), 1); assert.equal(a.e.set_disciples_completion(99, 1), 0);
  assert.equal(a.e.set_disciples_completion(100, 1), 1); assert.equal(a.snap().recordCount, 0);
});
test('bounded first64 records overflow invalidates epoch and retains raw rows', () => {
  const c = make(); c.arm(); for (let i = 0; i < 64; i++) { c.seed(); c.run(); }
  const first = c.snap().records; assert.equal(c.snap().completedOutput, 64);
  c.seed(); c.run(); const s = c.snap(); assert(s.invalid & 4); assert.equal(s.overflow, 1);
  assert.equal(s.completedOutput, 0); assert.deepEqual(s.records, first); assert(s.dropped);
});
test('incomplete disable, actual reload and thread init exclude stale lifetimes', () => {
  for (const mode of ['disable', 'load', 'thread']) {
    const c = make(); c.arm(); c.e.run(2);
    if (mode === 'disable') c.stop();
    if (mode === 'load') { mem.set(fixture, c.e.get_staging()); c.e.load_pe(fixture.length); }
    if (mode === 'thread') c.e.init_thread(0, c.e.get_image_base(), c.e.get_code_start(), c.e.get_code_end(),
      c.e.get_thunk_base(), c.e.get_thunk_end(), c.e.get_num_thunks(), 0);
    assert(c.snap().invalid & (mode === 'disable' ? 64 : 8)); assert.equal(c.snap().completedOutput, 0);
  }
});
console.log(JSON.stringify({ pass: true, checks, authoredExecution: true,
  moduleSha256: crypto.createHash('sha256').update(bytes).digest('hex'), observations,
  gameOrSpeedAcceptance: false }));
