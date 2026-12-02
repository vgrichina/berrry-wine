#!/usr/bin/env node
'use strict';
// bench.js -- run a matrix of WARP replays, interleaved, and summarise.
//
//   tl;dr
//   node tools/wasm-replay/bench.js --logs=a.warp,b.warp --arms=ARM,ARM.. \
//        --reps=5 --out=DIR [--taskset=29] [--timeout=200]
//   ARM = name=engine[@wasm[@logwasm]]   e.g.
//     v8=d8@build/wine-assembly.gexp.wasm
//     v8-unsh=d8@build/wine-assembly.gexp.unshared.wasm@build/wine-assembly.gexp.wasm
//     w2c=wasm2c:build/wr-c-unshared-O2
//   Order is rep-major with the arm order rotated each rep, so drift on a
//   loaded machine spreads over every arm. Each replay is one
//   `wasm-replay.js replay` (fresh process for shells and wasm2c; node runs
//   in a child too). A replay whose hash does not match is an error row and
//   is not timed. Writes DIR/rows.jsonl (one per replay) and DIR/summary.json
//   (median/min/max of windowMs, pureMs, runImportMs, procUserMs per
//   log x arm). --taskset=N pins every child (Linux box only).
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const args = Object.fromEntries(process.argv.slice(2).map(a => { const m = /^--([^=]+)(?:=(.*))?$/.exec(a); return m ? [m[1], m[2] ?? true] : [a, true]; }));
const logs = String(args.logs || '').split(',').filter(Boolean);
const arms = String(args.arms || '').split(',').filter(Boolean).map(s => {
  const [name, spec] = s.split('=');
  const [engine, wasm, logWasm] = spec.split('@');
  return { name, engine, wasm, logWasm };
});
const reps = +(args.reps || 3);
const out = args.out || '.';
const tool = path.join(__dirname, '..', 'wasm-replay.js');
if (!logs.length || !arms.length) { console.error('bench.js: --logs= and --arms= required'); process.exit(2); }
fs.mkdirSync(out, { recursive: true });
const rowsFile = path.join(out, 'rows.jsonl');
const rows = [];
for (let rep = 0; rep < reps; rep++) {
  for (const log of logs) {
    for (let k = 0; k < arms.length; k++) {
      const arm = arms[(k + rep) % arms.length];
      const a = ['replay', `--log=${log}`, `--engine=${arm.engine}`];
      if (arm.wasm) a.push(`--wasm=${arm.wasm}`);
      if (arm.logWasm) a.push(`--log-wasm=${arm.logWasm}`);
      let cmd = process.execPath, argv = [tool, ...a];
      if (args.taskset) { argv = ['-c', String(args.taskset), cmd, ...argv]; cmd = 'taskset'; }
      const r = spawnSync(cmd, argv, { encoding: 'utf8', maxBuffer: 1 << 26, timeout: (+args.timeout || 200) * 1000, killSignal: 'SIGKILL' });
      const line = (r.stdout || '').split('\n').find(l => l.startsWith('{'));
      let row;
      try { row = { log: path.basename(log), arm: arm.name, rep, ...JSON.parse(line) }; }
      catch (_) { row = { log: path.basename(log), arm: arm.name, rep, ok: false, error: ((r.stdout || '') + (r.stderr || '')).slice(-1500), status: r.status, signal: r.signal }; }
      delete row.hash; row.hashOk = row.ok;
      rows.push(row);
      fs.appendFileSync(rowsFile, JSON.stringify(row) + '\n');
      console.log(`${row.log} ${arm.name} rep${rep} ok=${row.ok} window=${row.windowMs && row.windowMs.toFixed(0)} pure=${row.pureMs && row.pureMs.toFixed(0)} cpu=${row.procUserMs}`);
    }
  }
}
const med = v => { const s = v.slice().sort((x, y) => x - y); return s.length ? s[s.length >> 1] : null; };
const summary = {};
for (const log of logs.map(l => path.basename(l))) {
  summary[log] = {};
  for (const arm of arms) {
    const rs = rows.filter(r => r.log === log && r.arm === arm.name && r.ok);
    const stat = key => { const v = rs.map(r => r[key]).filter(x => typeof x === 'number'); return v.length ? { med: med(v), min: Math.min(...v), max: Math.max(...v) } : null; };
    summary[log][arm.name] = { n: rs.length, failed: rows.filter(r => r.log === log && r.arm === arm.name && !r.ok).length,
      windowMs: stat('windowMs'), pureMs: stat('pureMs'), runImportMs: stat('runImportMs'), procUserMs: stat('procUserMs'), windowCpuMs: stat('windowCpuMs') };
  }
}
fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify(summary, null, 1));
console.log(JSON.stringify(summary));
