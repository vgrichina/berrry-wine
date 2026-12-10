#!/usr/bin/env node
'use strict';

// The x87/MMX fold switches, end to end: the CLI flags and the lib/apps.js
// policy go through test/runner-experiments.js onto a real instance of the
// shipped module, and the folds then run -- or do not -- on guest code.
//
//   default                      x87 folds OFF (opt-in), MMX copy64 on, probe on
//   --x87-folds                  x87 folds run
//   app { x87Folds: true }       x87 folds run (per-app opt-in)
//   --x87-folds --no-x87-fusion  no x87 fold runs (the opt-out wins)
//   app { x87Folds: true, x87Fusion: false }   likewise
//   --no-fold=mmx-copy64         the copy loop is not folded
//   app { mmxCopy64: false }     the copy loop is not folded (per-app)
//   --x87-folds --no-fold-probe  folds run, probe off (fallbacks stay 0 on
//                                a run that the probe would refuse)
//
// Guest threads get the same settings (recordInherited), checked here too.

const assert = require('assert');
const { createRunnerExperiments } = require('./runner-experiments');
const { bootFixture, le32 } = require('./x87-fold-fixture');

const COPY64_BODY = [
  0x0f, 0x18, 0x86, 0x38, 0x02, 0x00, 0x00,
  0x0f, 0x6f, 0x06, 0x0f, 0x6f, 0x4e, 0x08, 0x0f, 0x7f, 0x07, 0x0f, 0x7f, 0x4f, 0x08,
  0x0f, 0x6f, 0x56, 0x10, 0x0f, 0x6f, 0x5e, 0x18, 0x0f, 0x7f, 0x57, 0x10, 0x0f, 0x7f, 0x5f, 0x18,
  0x0f, 0x6f, 0x46, 0x20, 0x0f, 0x6f, 0x4e, 0x28, 0x0f, 0x7f, 0x47, 0x20, 0x0f, 0x7f, 0x4f, 0x28,
  0x0f, 0x6f, 0x56, 0x30, 0x0f, 0x6f, 0x5e, 0x38, 0x0f, 0x7f, 0x57, 0x30, 0x0f, 0x7f, 0x5f, 0x38,
  0x83, 0xc6, 0x40, 0x83, 0xc7, 0x40, 0x49, 0x75, 0xb2,
];

function experiments(args, app = null) {
  return createRunnerExperiments({
    hasFlag: name => args.includes(`--${name}`),
    getArg: (name, fallback = null) => {
      const hit = args.find(arg => arg.startsWith(`--${name}=`));
      return hit ? hit.slice(name.length + 3) : fallback;
    },
    env: {}, log: () => {}, appPolicy: () => app,
  });
}

async function measure(args, app) {
  const fx = await bootFixture();
  const { e, mem, dv, g2w, imageBase } = fx;
  const ex = experiments(args, app);
  ex.applyMain(fx.instance || { exports: e }, { copySuperops: false });
  const inherited = {};
  ex.recordInherited((name, ...v) => { inherited[name] = v; }, { copySuperops: false, verbose: false });
  e.set_uop(0);

  const data = (imageBase + 0x50000) >>> 0;
  const stack = (imageBase + 0xD00000) >>> 0;
  dv.setFloat64(g2w(data), 1.5, true);
  dv.setFloat64(g2w(data + 8), 2.25, true);
  // A pipeline4 run whose store sits on a page that holds code: the probe
  // refuses it (a store there must invalidate decoded code), so with the
  // probe on it falls back, and with --no-fold-probe it does not.
  const x87 = (imageBase + 0x30000) >>> 0;
  mem.set([0xDD, 0x06, 0xDC, 0x46, 0x08, 0xDD, 0x1D, ...le32(x87 + 0x80), 0xC3], g2w(x87));
  dv.setUint32(g2w(stack), 0, true);
  e.set_esi(data); e.set_esp(stack); e.set_eip(x87);
  e.run(100000);
  assert.strictEqual(e.get_eip() >>> 0, 0, 'x87 code returns');
  // The same run storing to data memory folds without falling back; a refused
  // run returns before its run counter, so this is what x87Runs counts.
  const clean = (imageBase + 0x31000) >>> 0;
  mem.set([0xDD, 0x06, 0xDC, 0x46, 0x08, 0xDD, 0x5E, 0x10, 0xC3], g2w(clean));
  e.set_esi(data); e.set_esp(stack); e.set_eip(clean);
  e.run(100000);
  assert.strictEqual(e.get_eip() >>> 0, 0, 'clean x87 code returns');
  assert.strictEqual(dv.getFloat64(g2w(data + 16), true), 3.75, 'clean run computes 1.5 + 2.25');
  const x87Runs = (e.get_x87_pipeline4_runs() + e.get_x87_tree4_runs() + e.get_x87_island_runs() +
    e.get_x87_affine_prepare_runs() + e.get_x87_affine_finish_runs()) >>> 0;
  const fallbacks = e.get_fold_probe_fallbacks() >>> 0;
  const stored = dv.getFloat64(g2w(x87 + 0x80), true);

  const copy = (imageBase + 0x2600) >>> 0;
  const dst = (imageBase + 0x60000) >>> 0;
  mem.set([...COPY64_BODY, 0xC3], g2w(copy));
  e.set_esi(data); e.set_edi(dst); e.set_ecx(2); e.set_esp(stack); e.set_eip(copy);
  const execs0 = e.get_mmx_exec_count() >>> 0;
  e.run(100000);
  assert.strictEqual(e.get_eip() >>> 0, 0, 'copy loop returns');
  // The fold counts 16 MMX instructions per line in one step; a folded line
  // shows up as get_mmx_copy64_runs, which only the fold increments.
  const copyRuns = e.get_mmx_copy64_runs ? e.get_mmx_copy64_runs() >>> 0 : null;
  return { x87Runs, fallbacks, stored, copyRuns, mmxExecs: (e.get_mmx_exec_count() >>> 0) - execs0, inherited };
}

(async () => {
  const base = await measure([]);
  assert.strictEqual(base.x87Runs, 0, 'default: the x87 folds are opt-in');
  assert.strictEqual(base.fallbacks, 0, 'default: nothing folded, nothing refused');
  assert.strictEqual(base.stored, 3.75, 'default: 1.5 + 2.25');
  assert(base.copyRuns > 0, 'default: the copy64 fold runs');
  assert.strictEqual(base.mmxExecs, 32, 'two lines of 16 MMX instructions');
  assert.strictEqual(base.inherited.set_x87_folds, undefined, 'default: threads stay unfolded');
  assert.strictEqual(base.inherited.set_fold_probe, undefined, 'probe on is the module default');

  for (const [label, args, app] of [['--x87-folds', ['--x87-folds'], null],
    ['app x87Folds:true', [], { x87Folds: true }]]) {
    const r = await measure(args, app);
    assert(r.x87Runs > 0, `${label}: the x87 folds run`);
    assert(r.fallbacks > 0, `${label}: the probe refuses a store onto a code page`);
    assert.strictEqual(r.stored, 3.75, `${label}: the refused run still computes 1.5 + 2.25`);
    assert(r.copyRuns > 0, `${label}: the MMX fold is a separate switch`);
    assert.deepStrictEqual(r.inherited.set_x87_folds, [1], `${label}: threads inherit the opt-in`);
  }
  for (const [label, args, app] of [['--x87-folds --no-x87-fusion', ['--x87-folds', '--no-x87-fusion'], null],
    ['app x87Folds:true x87Fusion:false', [], { x87Folds: true, x87Fusion: false }]]) {
    const r = await measure(args, app);
    assert.strictEqual(r.x87Runs, 0, `${label}: the opt-out wins`);
    assert.strictEqual(r.stored, 3.75, `${label}: same result`);
    assert.strictEqual(r.inherited.set_x87_folds, undefined, `${label}: threads stay unfolded`);
  }
  for (const [label, args, app] of [['--no-fold=mmx-copy64', ['--x87-folds', '--no-fold=mmx-copy64'], null],
    ['app mmxCopy64:false', [], { x87Folds: true, mmxCopy64: false }]]) {
    const r = await measure(args, app);
    assert.strictEqual(r.copyRuns, 0, `${label}: the copy loop is not folded`);
    assert.strictEqual(r.mmxExecs, 32, `${label}: same instruction count`);
    assert(r.x87Runs > 0, `${label}: the x87 folds are a separate switch`);
    assert.deepStrictEqual(r.inherited.set_mmx_copy64, [0], `${label}: threads inherit the opt-out`);
  }
  {
    const r = await measure(['--x87-folds', '--no-fold-probe']);
    assert(r.x87Runs > 0, '--no-fold-probe: the folds still run');
    assert.strictEqual(r.fallbacks, 0, '--no-fold-probe: nothing falls back');
    assert.deepStrictEqual(r.inherited.set_fold_probe, [0], '--no-fold-probe: threads inherit it');
  }
  console.log('PASS fold switches: default (x87 off, copy64 on), --x87-folds, x87Folds:true, ' +
    'opt-out precedence, --no-fold=mmx-copy64, mmxCopy64:false, --no-fold-probe (main and inherited)');
})().catch(err => { console.error(err && err.stack || err); process.exit(1); });
