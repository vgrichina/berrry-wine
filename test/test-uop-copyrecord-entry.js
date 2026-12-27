#!/usr/bin/env node
'use strict';

// Original CopyRecord bytes are used only to exercise emulator CPU/memory
// semantics. Require execution of a compiler-produced op 151, not a threaded
// return seam marker. Keep this fixture independent of retained run artifacts.
const assert = require('assert/strict');
const fs = require('fs');
const f = require('./test-delphi-fold');

async function main() {
  if (!fs.existsSync(f.EXE)) { console.log('SKIP: Spelunky original fixture absent'); process.exitCode = 77; return; }
  const image = f.peImage(f.EXE);
  const control = await f.delphiInstance(image, true, true);
  const variant = await f.delphiInstance(image, true, true);
  variant.e.set_uop(1);
  variant.e.set_uop_opt((variant.e.get_uop_opt() | 0x10000000) >>> 0);
  const cases = f.CASES.filter(c => c.name.startsWith('CopyRecord'));
  const base = cases[0];
  cases.push({ ...base, name: 'CopyRecord same record', regs: { ...base.regs, edx: base.regs.eax } });
  cases.push({ ...base, name: 'CopyRecord unaligned slot', regs: { ...base.regs, eax: base.regs.eax + 1 } });
  const view = inst => new DataView(inst.e.memory.buffer);
  const seed = (inst, c, at, n) => {
    f.layoutBuf(inst, c.buf);
    inst.mem.fill(0xA7, inst.g2w(f.STACK - 0x100), inst.g2w(f.STACK + 0x40));
    view(inst).setUint32(inst.g2w(f.CNT), n, true);
    inst.e.set_steps(256);
    inst.e.set_eip(at);
  };
  const state = inst => ({
    eip: inst.e.get_eip() >>> 0, flags: inst.e.uop_flags(),
    steps: inst.e.get_steps(),
    history: [inst.e.get_dbg_prev_eip(), inst.e.get_dbg_prev2_eip()],
    halt: inst.e.get_last_run_halt(), yield: inst.e.get_yield_reason(),
    regs: f.REGS.map(r => inst.e['get_' + r]() >>> 0),
    memory: Buffer.from(inst.mem.subarray(inst.g2w(f.BUF), inst.g2w(f.BUF) + 0x2000)),
    stack: Buffer.from(inst.mem.subarray(inst.g2w(f.STACK - 0x100), inst.g2w(f.STACK + 0x40))),
  });
  let slot = 0, accepted = 0, declined = 0, cuts = 0;
  for (const c of cases) {
    const at = f.DRV + 0x4000 + slot++ * 0x100;
    const bytes = f.driverBytes(at, c);
    for (const inst of [control, variant]) inst.mem.set(bytes, inst.g2w(at));
    const pc = variant.e.uop_compile(at) >>> 0;
    assert.ok(pc, `${c.name}: driver must compile`);
    variant.e.uop_install(at, pc);
    const before = [4, 5, 6].map(k => variant.e.uop_dfold_stat(k));
    const attempts = variant.e.delphi_copy_attempts();
    const controlAttempts = control.e.delphi_copy_attempts();
    const enters = variant.e.uop_stats(4);
    for (const inst of [control, variant]) seed(inst, c, at, 3);
    const a = f.call(control, at, {}), b = f.call(variant, at, {});
    assert.ok(a.ok && b.ok, `${c.name}: completed`);
    assert.deepEqual(b, a, `${c.name}: registers, flags, FP, memory and blocks`);
    assert.deepEqual(state(variant), state(control), `${c.name}: stack residue too`);
    const deltas = [4, 5, 6].map((k, i) => variant.e.uop_dfold_stat(k) - before[i]);
    assert.ok(variant.e.uop_stats(4) > enters, `${c.name}: actual program entered`);
    // RToken's guest fallback recursively calls CopyRecord for its fields.
    // Compare with actual threaded calls, rather than assuming a flat count.
    const calls = control.e.delphi_copy_attempts() - controlAttempts;
    assert.ok(deltas[0] >= 3, `${c.name}: each outer call entered the service`);
    assert.equal(deltas[1] + deltas[2], deltas[0], `${c.name}: classified completion/decline`);
    assert.equal(variant.e.delphi_copy_attempts() - attempts, calls, `${c.name}: ONE semantic attempt per actual guest call`);
    accepted += deltas[1]; declined += deltas[2];
    // Stop at every branch budget in two trips. Each invocation is fresh
    // guest work, and the same compiled program is reused across all cuts.
    seed(control, c, at, 2);
    const full = f.call(control, at, {}).blocks;
    for (let budget = 1; budget <= full + 1; budget++) {
      const actual = [];
      for (const inst of [control, variant]) {
        seed(inst, c, at, 2);
        for (const r of f.REGS.filter(r => r !== 'esp')) inst.e['set_' + r](0);
        inst.e.set_esp(f.STACK);
        view(inst).setUint32(inst.g2w(f.STACK), 0, true);
        inst.e.run(budget);
        actual.push({ ...state(inst), blocks: inst.e.get_last_run_blocks() });
      }
      assert.deepEqual(actual[1], actual[0], `${c.name}: budget ${budget}`);
      cuts++;
    }
    console.log(`PASS ${c.name}: attempts=${deltas[0]} accepted=${deltas[1]} declines=${deltas[2]}`);
  }
  assert.ok(accepted > 0 && declined > 0, 'both real program paths executed');
  console.log(`PASS CopyRecord in program: accepted=${accepted} declined=${declined} budget cuts=${cuts}`);
}
if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
