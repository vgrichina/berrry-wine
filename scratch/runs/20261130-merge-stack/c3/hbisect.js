#!/usr/bin/env node
'use strict';
// tl;dr: bisect which uop program head makes a route leave the --no-uop
// trajectory. Repeatedly splits [LO,HI) in --ways parts, runs mrun.js with
// --uop-opt=MASK --uop-heads=part (one run at a time), keeps the first part
// whose per-batch regs differ from the --no-uop reference, until the range
// is <= --min bytes. Prints each step.
//   node hbisect.js --app=c3 --max=1500 --lo=0x400000 --hi=0x410000 --out=DIR
//        [--mask=0] [--ways=4] [--min=16] [--ref=nouop]
const path = require('path');
const { execFileSync } = require('child_process');
const arg = (n, d) => { const h = process.argv.find(a => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : d; };
const out = path.resolve(arg('out'));
let lo = Number(arg('lo')) >>> 0, hi = Number(arg('hi')) >>> 0;
const ways = +arg('ways', '4'), min = +arg('min', '16'), mask = arg('mask', '0'), ref = arg('ref', 'nouop');
const hex = v => '0x' + (v >>> 0).toString(16);
let step = 0;
while (hi - lo > min) {
  const w = Math.ceil((hi - lo) / ways);
  const parts = [];
  for (let a = lo; a < hi; a += w) parts.push([a, Math.min(hi, a + w)]);
  const arms = parts.map(([a, b]) => `${mask}+--uop-heads=${hex(a)}:${hex(b)}`);
  const res = execFileSync(process.execPath, [path.join(__dirname, 'mrun.js'), `--app=${arg('app')}`, `--max=${arg('max')}`,
    `--masks=${[ref, ...arms].join(',')}`, '--jobs=1', `--out=${path.join(out, 's' + step)}`], { encoding: 'utf8' });
  console.log(`step ${step} [${hex(lo)},${hex(hi)})\n` + res);
  const lines = res.trim().split('\n').slice(1);
  const bad = lines.findIndex(l => !/first-diff: same/.test(l));
  if (bad < 0) { console.log('no single part diverges alone (interaction); stop'); break; }
  [lo, hi] = parts[bad];
  step++;
}
console.log(`RESULT [${hex(lo)},${hex(hi)})`);
