'use strict';
// Production threaded/uop differential, not a Windows or hardware oracle.
// Run with --no-liftoff as well: optimizing Wasm compilers can commute NaN
// arithmetic and choose a different payload at otherwise equivalent sites.
// Generated PE and instructions only; no installed game or retained run.
const assert = require('node:assert/strict');
const { bootFixture, le32, fpuState } = require('./fold-fixture');

const pairs = [
  ['7ff8000000000000', '7ff82468a0000000'],
  ['7ff82468a0000000', '7ff8000000000000'],
  ['fff8000000000000', '7ff8000000000000'],
  ['7ff82468a0000000', 'fff8abcdef012345'],
  ['7ff0000000000123', '3ff0000000000000'],
  ['0000000000000000', '7ff0000000000000'],
  ['7ff0000000000000', '7ff0000000000000'],
  ['8000000000000000', '0000000000000000'],
  ['0000000000000001', '3ff0000000000001'],
];
const regs = ['eax', 'ebx', 'ecx', 'edx', 'esi', 'edi', 'ebp', 'esp'];
const cws = [0, 0x200, 0x300].flatMap(pc => [0, 0x400, 0x800, 0xc00].map(rc => 0x7f | pc | rc));

async function main() {
  const fx = await bootFixture(), { e, mem, dv, g2w: g } = fx;
  const init = 0x600000, data = 0x2000000, env = data + 128;
  const stack = 0x1800000, out = data + 256;
  // Fill all physical slots before FLDENV supplies TOP/tags/CW/SW. This
  // prevents empty-slot values from leaking from one comparison to another.
  const pre = [0xdb, 0xe3];
  for (let i = 7; i >= 0; i--) pre.push(0xdd, 5, ...le32(data + i * 8));
  pre.push(0xd9, 0x25, ...le32(env), 0x68, ...le32(0xed7), 0x9d, 0xc3);
  mem.set(pre, g(init));
  const sites = [];
  for (const group of [0xd8, 0xdc, 0xde]) for (const reg of [0, 1, 4, 5, 6, 7]) {
    for (const rm of [0, 1, 2, 7]) {
      const pc = 0x700000 + sites.length * 256;
      const op = [group, 0xc0 | reg << 3 | rm];
      // Branches expose every relevant branch-budget stop before/after the
      // arithmetic and its store. The NaN service must neither pop twice nor
      // consume the caller's budget, flags, resume pointer or registers.
      mem.set([...op, 0xeb, 0, 0xdd, 0x17, 0xeb, 0, 0xc3], g(pc));
      sites.push({ pc, op, rm });
    }
  }
  let comparisons = 0, entries = 0, services = 0, faultTierEntries = 0;
  const bytes = (at, n) => Buffer.from(mem.subarray(at, at + n)).toString('hex');
  function arm(site, a, b, cw, top, tags, budget, tier) {
    e.set_fault_unmapped(0);
    e.set_uop(0);
    for (let i = 0; i < 8; i++) dv.setBigUint64(g(data + i * 8), 0x4030000000000000n + BigInt(i) * 0x1000000000000n, true);
    dv.setBigUint64(g(data + top * 8), BigInt('0x' + a), true);
    dv.setBigUint64(g(data + ((top + site.rm) & 7) * 8), BigInt('0x' + b), true);
    mem.fill(0, g(env), g(env) + 32);
    dv.setUint16(g(env), cw, true);
    dv.setUint16(g(env + 4), 0x4700 | top << 11, true);
    dv.setUint16(g(env + 8), tags, true);
    dv.setUint32(g(stack), 0, true);
    e.set_esp(stack); e.set_eip(init); e.clear_yield(); e.run(100);
    mem.fill(0xa5, g(stack - 64), g(stack + 128));
    dv.setUint32(g(stack), 0, true);
    mem.fill(0x69, g(out), g(out + 64));
    for (let i = 0; i < regs.length; i++) e['set_' + regs[i]](0x12340000 + i * 0x101);
    e.set_esp(stack); e.set_edi(site.out || out);
    if (site.out && !site.fault) for (let i = 0; i < 8; i++) e.guest_write8(site.out + i, 0x69);
    e.set_branch_clock(1); e.set_uop(tier); e.set_eip(site.pc); e.clear_yield();
    if (tier) {
      const program = e.uop_compile(site.pc) >>> 0;
      assert(program, 'generated register instruction must compile');
      e.uop_install(site.pc, program);
    }
    if (site.fault) e.set_fault_unmapped(2);
    const entered = e.uop_stats(4), svc = e.uop_x87_ops();
    let fault = null;
    try { e.run(budget); } catch (err) {
      assert(err instanceof WebAssembly.RuntimeError, 'only a guest fault trap is expected');
      fault = err.message;
      e.fpu_sync_images();
    }
    assert.equal(fault !== null, !!site.fault, 'faulting store must trap exactly once');
    e.set_fault_unmapped(0);
    entries += ((e.uop_stats(4) - entered) >>> 0);
    if (site.fault && tier) faultTierEntries += ((e.uop_stats(4) - entered) >>> 0);
    services += ((e.uop_x87_ops() - svc) >>> 0);
    return {
      eip: e.get_eip() >>> 0, regs: regs.map(r => e['get_' + r]() >>> 0),
      flags: [e.get_eflags(), e.get_flag_op(), e.get_flag_a(), e.get_flag_b(), e.get_flag_res(), e.get_flag_sign_shift()],
      fp: fpuState(fx), blocks: e.get_last_run_blocks(), yield: e.get_yield_reason(),
      data: bytes(g(data), 512), stack: bytes(g(stack - 64), 192),
      output: site.fault ? null : Array.from({ length: 8 }, (_, i) => mem[g((site.out || out) + i)]), fault,
    };
  }
  for (const site of sites) for (const [a, b] of pairs) for (const cw of cws) {
    for (const top of [0, 3, 7]) for (const budget of [0, 1, 2, 3, 4]) {
      const label = `${site.op.map(n => n.toString(16)).join(' ')} ${a}/${b} CW${cw.toString(16)} TOP${top} budget${budget}`;
      assert.deepEqual(arm(site, a, b, cw, top, 0, budget, 1), arm(site, a, b, cw, top, 0, budget, 0), label);
      comparisons++;
    }
  }
  // Empty/partially empty tags force the register service's underflow path.
  for (const site of sites) for (const tags of [0xffff, 0x3333]) {
    assert.deepEqual(arm(site, ...pairs[0], 0x0b7f, 3, tags, 4, 1), arm(site, ...pairs[0], 0x0b7f, 3, tags, 4, 0));
    comparisons++;
  }
  // Invalidate a compiled register instruction with a real guest code write.
  const site = sites[1];
  arm(site, ...pairs[0], 0x0b7f, 0, 0, 4, 1);
  e.guest_write8(site.pc + 1, 0xc9); // FADD ST0,ST1 -> FMUL ST0,ST1
  assert.deepEqual(arm(site, ...pairs[0], 0x0b7f, 0, 0, 4, 1), arm(site, ...pairs[0], 0x0b7f, 0, 0, 4, 0), 'SMC arithmetic opcode');
  comparisons++;
  // The changed arm has no guest memory access. Its next instruction still
  // must respect a sparse page seam or a fault, with the NaN operation
  // committed once and the caller's state available at that boundary.
  const sparse = 0x62000000;
  assert.equal(e.test_virtual_map_commit(sparse, 8192) >>> 0, sparse);
  for (const output of [out + 1, data + 4, sparse + 4093]) {
    const mapped = { ...sites[1], out: output };
    for (const budget of [0, 1, 2, 3, 4]) {
      assert.deepEqual(arm(mapped, ...pairs[0], 0x0b7f, 0, 0, budget, 1), arm(mapped, ...pairs[0], 0x0b7f, 0, 0, budget, 0), 'store alias/sparse seam');
      comparisons++;
    }
  }
  const faultSite = { ...sites[1], out: 0xbad00004, fault: true };
  assert.deepEqual(arm(faultSite, ...pairs[0], 0x0b7f, 0, 0, 4, 1), arm(faultSite, ...pairs[0], 0x0b7f, 0, 0, 4, 0), 'fault after NaN register arithmetic');
  comparisons++;
  assert(entries > 0, 'must enter production uop programs');
  assert(services > 0, 'NaN/underflow cases must exercise production x87 service');
  assert(faultTierEntries > 0, 'fault control must enter uop before the trailing store faults');
  console.log(JSON.stringify({ pass: true, comparisons, entries, services, faultTierEntries }));
}
// Ensure the normal unit-test command exercises the optimizing Wasm tier
// where the original payload regression is deterministic.
if (!process.execArgv.includes('--no-liftoff') && !process.execArgv.includes('--liftoff-only')) {
  const r = require('node:child_process').spawnSync(process.execPath, [...process.execArgv, '--no-liftoff', __filename], { stdio: 'inherit', timeout: 60000 });
  if (r.error) console.error(r.error);
  process.exitCode = r.status ?? 1;
} else main().catch(err => { console.error(err); process.exitCode = 1; });
