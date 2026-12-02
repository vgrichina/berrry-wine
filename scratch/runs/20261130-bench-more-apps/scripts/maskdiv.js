#!/usr/bin/env node
'use strict';
// tl;dr: find which --uop-opt bits make a route diverge from mask 0 under
// --branch-clock. Runs one route entry (routes JSON, same args as bsweep)
// to --max=N batches once per mask (taskset, one run per core), keeps the
// per-batch "[N] EIP=... regs" lines, and prints for each mask the first
// batch whose registers differ from the mask-0 run (or "same"), plus Stats.
//   node maskdiv.js --routes=R.json --app=aoe1 --max=1100 --cpus=21,23 \
//     --masks=0,0x1,0x2,... --out=DIR [--extra=--no-fpu-direct]
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const arg = (n, d) => { const h = process.argv.find(a => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : d; };
const ROOT = arg('root', '/home/vg/wa-bench/more/s');
const NODE = arg('node', '/home/vg/wa-bench/node/bin/node');
const routes = JSON.parse(fs.readFileSync(arg('routes'), 'utf8'));
const app = arg('app');
const r = routes[app];
const max = +arg('max', String(r.b));
const out = arg('out');
fs.mkdirSync(out, { recursive: true });
const cpus = arg('cpus', '21,23').split(',');
const masks = arg('masks', '0').split(',');
const extra = arg('extra', '') ? arg('extra').split(' ') : [];
let input = r.input;
if (typeof input === 'string' && input.endsWith('.txt')) input = fs.readFileSync(path.join(path.dirname(arg('routes')), input), 'utf8').trim();
if (Array.isArray(input)) input = input.join(',');
const runOne = (mask, cpu) => new Promise(res => {
  const tag = `m${mask}`;
  const log = fs.openSync(path.join(out, `${tag}.log`), 'w');
  const argv = ['-c', cpu, NODE, 'test/run.js', '--no-build', ...r.args, '--quiet-api', '--stuck-after=0', '--no-close',
    '--branch-clock', `--max-batches=${max}`, `--uop-opt=${mask}`, ...extra, ...(input ? [`--input=${input}`] : [])];
  const p = spawn('taskset', argv, { cwd: ROOT, stdio: ['ignore', log, log] });
  p.on('exit', () => { fs.closeSync(log); res(tag); });
});
const regs = tag => fs.readFileSync(path.join(out, `${tag}.log`), 'utf8').split('\n').filter(l => /^\[\d+\] EIP=/.test(l));
const stats = tag => (fs.readFileSync(path.join(out, `${tag}.log`), 'utf8').match(/Stats: \d+ API calls, \d+ batches/) || ['no-stats'])[0];
(async () => {
  const queue = masks.slice();
  await Promise.all(cpus.map(async cpu => { while (queue.length) await runOne(queue.shift(), cpu); }));
  const base = regs('m0');
  for (const m of masks) {
    const g = regs(`m${m}`);
    let first = 'same';
    for (let i = 0; i < Math.max(base.length, g.length); i++) if (base[i] !== g[i]) { first = (g[i] || base[i] || '').slice(0, 120); break; }
    console.log(`${m.padEnd(10)} ${stats(`m${m}`).padEnd(36)} first-diff: ${first}`);
  }
})();
