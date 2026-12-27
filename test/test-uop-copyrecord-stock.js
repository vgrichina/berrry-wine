'use strict';
// Original guest bytes test emulator compatibility. Both arms execute compiled
// programs: shipped stock policy vs repaired executing-program DFOLD enabled.
// This is semantic regression coverage, never an original-game CPU gain claim.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const f = require('./test-delphi-fold');
const fp = require('../lib/region-map.generated').REGIONS.FPU_FILE;

const cases = f.CASES.filter(c => c.name.startsWith('CopyRecord'));
const base = cases[0];
cases.push({ ...base, name: 'same record', regs: { ...base.regs, edx: base.regs.eax } },
  { ...base, name: 'unaligned', regs: { ...base.regs, eax: base.regs.eax + 1 } });
const at = f.DRV + 0x28000;
function seed(inst, c, trips) {
  f.layoutBuf(inst, c.buf);
  inst.mem.fill(0xA7, inst.g2w(f.STACK - 0x100), inst.g2w(f.STACK + 0x40));
  const dv = new DataView(inst.e.memory.buffer);
  dv.setUint32(inst.g2w(f.CNT), trips, true);
  dv.setUint32(inst.g2w(f.STACK), 0, true);
  for (const r of f.REGS) inst.e['set_' + r](r === 'esp' ? f.STACK : 0);
  inst.e.set_eip(at); inst.e.set_steps(256);
}
function state(inst) {
  const e = inst.e;
  return { eip: e.get_eip(), flags: e.uop_flags(), steps: e.get_steps(),
    history: [e.get_dbg_prev_eip(), e.get_dbg_prev2_eip()],
    regs: f.REGS.map(r => e['get_' + r]()), blocks: e.get_last_run_blocks(),
    halt: e.get_last_run_halt(), yield: e.get_yield_reason(),
    fp: [e.get_fpu_top(), e.get_fpu_sw(), e.get_fpu_tags()],
    rawFp: Buffer.from(inst.mem.subarray(fp.base, fp.end)),
    memory: Buffer.from(inst.mem.subarray(inst.g2w(f.BUF), inst.g2w(f.BUF) + 0x2000)),
    stack: Buffer.from(inst.mem.subarray(inst.g2w(f.STACK - 0x100), inst.g2w(f.STACK + 0x40))) };
}
async function pair(image, c) {
  const p = [await f.delphiInstance(image, true, true), await f.delphiInstance(image, true, true)];
  for (const [i, inst] of p.entries()) {
    assert.equal(inst.e.get_uop_opt() >>> 0, 0x666ffdb7, 'shipped policy remains unchanged');
    inst.e.set_uop(1); inst.e.set_uop_opt(i ? 0x766ffdb7 : 0x666ffdb7);
    inst.mem.set(f.driverBytes(at, c), inst.g2w(at));
    const pc = inst.e.uop_compile(at); assert(pc, 'both drivers compile'); inst.e.uop_install(at, pc);
  }
  return p;
}
async function main() {
  if (!fs.existsSync(f.EXE)) { console.log('SKIP: original Spelunky fixture absent'); process.exitCode = 77; return; }
  const image = f.peImage(f.EXE); let cuts = 0, accepted = 0, declined = 0;
  for (const c of cases) {
    for (const budget of [1, 2, 14, 15, 16, 32, 33, 34, 51, 255, 256, 257, 511, 512, 513]) {
      const p = await pair(image, c);
      for (const inst of p) { seed(inst, c, 1000); inst.e.run(budget); }
      assert.deepEqual(state(p[1]), state(p[0]), c.name + ': stock/feature fresh cut ' + budget);
      cuts++;
    }
    const p = await pair(image, c);
    const before = p.map(v => [4, 5, 6].map(k => v.e.uop_dfold_stat(k)));
    const results = p.map(inst => { seed(inst, c, 3); return { call: f.call(inst, at, {}), state: state(inst) }; });
    assert(results.every(r => r.call.ok));
    assert.deepEqual(results[1], results[0], c.name + ': complete stock/feature call');
    const d = p.map((v, i) => [4, 5, 6].map((k, j) => v.e.uop_dfold_stat(k) - before[i][j]));
    assert.deepEqual(d[0], [0, 0, 0], 'stock has no executing-program DFOLD service');
    assert(d[1][0] >= 3); assert.equal(d[1][1] + d[1][2], d[1][0]);
    accepted += d[1][1]; declined += d[1][2];
  }
  assert(accepted > 0 && declined > 0);
  console.log(`PASS compiled stock666/feature766: ${cases.length} calls, ${cuts} fresh cuts, accepted=${accepted} declined=${declined}, exact raw FP/steps/history/stack`);
}
if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
