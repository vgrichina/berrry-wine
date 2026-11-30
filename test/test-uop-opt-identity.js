#!/usr/bin/env node
'use strict';

// --uop-opt=0 is the tier as it was: the same programs, byte for byte.
//
// Runs test-uop-compiler.js's cases (both clocks) with UOP_DIGEST=1, which
// hashes the program arena's code area -- every program those cases
// compiled, in compile order -- and compares it, and every case's result
// line, between:
//   * this build with set_uop_opt never called, and with
//     set_uop_opt(DEFAULT): the default mask is not 0 (07d $uop_opt's
//     initializer, read from the source), so an instance that never calls
//     set_uop_opt must equal one set to that default;
//   * this build at mask 0 and a CONTROL build without the passes, when
//     UOP_OPT_CONTROL_WASM names one (a build of the commit uop-opt was cut
//     from). The ledger counters (opt*=N) exist only in this build and are
//     dropped from the result lines before comparing.
// Without UOP_OPT_CONTROL_WASM the control comparison is reported SKIP.

const path = require('path');
const fs = require('fs');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');

function digestRun(env) {
  const r = spawnSync(process.execPath, [path.join(__dirname, 'test-uop-compiler.js')],
    { env: { ...process.env, UOP_DIGEST: '1', ...env }, encoding: 'utf8', timeout: 300000 });
  const lines = (r.stdout || '').split('\n');
  const dig = (lines.find((l) => l.startsWith('arena-digest ')) || '').slice(13);
  const gen = Number((lines.find((l) => l.startsWith('uop-gen-start ')) || 'x 0').split(' ')[1]);
  const cases = lines.filter((l) => / (hot|pre|fold vs unfolded): /.test(l) || l.startsWith('--'))
    .map((l) => l.replace(/ opt[A-Za-z]+=\d+/g, ''));
  return { ok: r.status === 0 && lines.includes('PASS'), dig, gen, cases, err: r.stderr };
}

function compare(name, x, y) {
  const bad = [];
  if (!x.ok || !y.ok) bad.push(`suite failed (${x.ok}, ${y.ok})${(x.err || y.err || '').split('\n').slice(0, 3).join(' ')}`);
  if (!x.dig || x.dig !== y.dig) bad.push(`arena digest ${x.dig.slice(0, 16)} vs ${y.dig.slice(0, 16)}`);
  if (x.cases.length !== y.cases.length) bad.push(`${x.cases.length} vs ${y.cases.length} case lines`);
  const k = x.cases.findIndex((l, i) => l !== y.cases[i]);
  if (k >= 0) bad.push(`first differing case line:\n    ${x.cases[k]}\n    ${y.cases[k]}`);
  console.log(`${name}: ${bad.length ? 'FAIL ' + bad.join('; ') : `ok (arena ${x.dig.slice(0, 16)}, ${x.cases.length} lines)`}`);
  return bad.length;
}

function main() {
  require(path.join(ROOT, 'tools', 'bench-loops.js')).ensureBuilt();
  let fails = 0;
  const src = fs.readFileSync(path.join(ROOT, 'src', '07d-uop-engine.wat'), 'utf8');
  const m = /\(global \$uop_opt \(mut i32\) \(i32\.const (0x[0-9a-fA-F]+|\d+)\)\)/.exec(src);
  if (!m) { console.log('FAIL: 07d $uop_opt initializer not found'); process.exit(1); }
  const DEFAULT = Number(m[1]) >>> 0;
  const unset = digestRun({ UOP_OPT: '' });
  const dflt = digestRun({ UOP_OPT: '0x' + DEFAULT.toString(16) });
  fails += compare(`mask unset vs set_uop_opt(0x${DEFAULT.toString(16)}) (the default)`, unset, dflt);
  const zero = digestRun({ UOP_OPT: '0' });
  const control = process.env.UOP_OPT_CONTROL_WASM;
  if (control && fs.existsSync(control)) {
    // A default with A1 makes set_uop_opt(0) switch arenas (one more flush,
    // so one more generation stamped into every program): start the control
    // at the generation this build's mask-0 run started at.
    const ctl = digestRun({ UOP_OPT: '', STACK_BENCH_WASM: path.resolve(control), UOP_GEN_START: String(zero.gen) });
    fails += compare(`control ${path.basename(control)} vs mask 0`, ctl, zero);
  } else {
    console.log('control vs mask 0: SKIP (set UOP_OPT_CONTROL_WASM to a build without --uop-opt)');
  }
  if (fails) { console.log(`FAIL: ${fails}`); process.exit(1); }
  console.log('PASS');
}

main();
