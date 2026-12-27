'use strict';

// Original guest bytes exercise emulator compatibility only. Check both cold
// dispatch and multiple actual resume_ip quanta; retain exact step/history state.
const assert = require('assert/strict');
const fs = require('fs');
const f = require('./test-delphi-fold');

const cases = f.CASES.filter(c => c.name.startsWith('CopyRecord'));
const base = cases[0];
cases.push({ ...base, name: 'CopyRecord same record', regs: { ...base.regs, edx: base.regs.eax } });
cases.push({ ...base, name: 'CopyRecord unaligned slot', regs: { ...base.regs, eax: base.regs.eax + 1 } });
const at = f.DRV + 0x18000;
function seed(inst, c, trips) {
  f.layoutBuf(inst, c.buf);
  inst.mem.fill(0xA7, inst.g2w(f.STACK - 0x100), inst.g2w(f.STACK + 0x40));
  const dv = new DataView(inst.e.memory.buffer);
  dv.setUint32(inst.g2w(f.CNT), trips, true);
  dv.setUint32(inst.g2w(f.STACK), 0, true);
  for (const r of f.REGS) inst.e['set_' + r](r === 'esp' ? f.STACK : 0);
  inst.e.set_eip(at);
  inst.e.set_steps(256);
}
function state(inst) {
  const e = inst.e;
  return {
    eip: e.get_eip(), steps: e.get_steps(), flags: e.uop_flags(),
    attempts: e.delphi_copy_attempts(),
    blocks: e.get_last_run_blocks(), halt: e.get_last_run_halt(), yield: e.get_yield_reason(),
    history: [e.get_dbg_prev_eip(), e.get_dbg_prev2_eip()],
    regs: f.REGS.map(r => e['get_' + r]()),
    fp: [e.get_fpu_top(), e.get_fpu_sw(), e.get_fpu_tags()],
    memory: Buffer.from(inst.mem.subarray(inst.g2w(f.BUF), inst.g2w(f.BUF) + 0x2000)),
    stack: Buffer.from(inst.mem.subarray(inst.g2w(f.STACK - 0x100), inst.g2w(f.STACK + 0x40))),
  };
}
async function pair(image, c) {
  const control = await f.delphiInstance(image, true, true);
  const variant = await f.delphiInstance(image, true, true);
  variant.e.set_uop(1);
  variant.e.set_uop_opt((variant.e.get_uop_opt() | 0x10000000) >>> 0);
  for (const inst of [control, variant]) inst.mem.set(f.driverBytes(at, c), inst.g2w(at));
  const pc = variant.e.uop_compile(at);
  assert.ok(pc, c.name + ': driver compiles');
  variant.e.uop_install(at, pc);
  return [control, variant];
}
async function main() {
  if (!fs.existsSync(f.EXE)) { console.log('SKIP: Spelunky original fixture absent'); process.exitCode = 77; return; }
  const image = f.peImage(f.EXE);
  let cuts = 0;
  for (const c of cases) {
    // Each cut gets genuinely new module instances and cold translation caches.
    for (const budget of [1, 2, 14, 15, 16, 32, 33, 34, 51, 255, 256, 257, 511, 512, 513]) {
      const p = await pair(image, c);
      for (const inst of p) { seed(inst, c, 1000); inst.e.run(budget); }
      assert.deepEqual(state(p[1]), state(p[0]), `${c.name}: fresh budget ${budget}`);
      cuts++;
      if (budget === 15) {
        // Resume the interrupted guest state across host slices, without
        // reseeding registers, stack, counters or translation history.
        for (const next of [1, 2, 7, 256, 1024, 0x7FFFFFFF]) {
          for (const inst of p) inst.e.run(next);
          assert.deepEqual(state(p[1]), state(p[0]),
            `${c.name}: resumed slice ${next}`);
        }
        assert.equal(p[1].e.get_eip(), 0, c.name + ': interrupted calls complete');
      }
    }
    const p = await pair(image, c);
    for (const trips of [100, 1000]) {
      const actual = p.map(inst => {
        seed(inst, c, trips);
        return { call: f.call(inst, at, {}), state: state(inst) };
      });
      assert.ok(actual.every(s => s.call.ok), c.name + ': long calls complete');
      assert.deepEqual(actual[1], actual[0], `${c.name}: ${trips} trips`);
    }
    console.log(`PASS ${c.name}: cold cuts and repeated quantum resumes`);
  }
  console.log(`PASS CopyRecord quantum: ${cuts} fresh cuts, ${cases.length * 2} long calls`);
}
if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
