#!/usr/bin/env node
'use strict';
// tl;dr: laptop exactness driver (no taskset, no timing). Runs one route
// from routes-all.json once per mask, at most --jobs at a time, logs to
// OUT/<tag>.log, then prints per mask: Stats, end-PNG sha, and the first
// per-batch "[N] EIP=..." line that differs from the first mask's run.
//   node mrun.js --app=c3 --max=1500 --masks=0,0x8000 --out=DIR
//        [--extra="--flag --flag2"] [--jobs=2] [--input-extra=B:act:..]
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const arg = (n, d) => { const h = process.argv.find(a => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : d; };
const ROOT = path.resolve(__dirname, '../../../..');
const routes = JSON.parse(fs.readFileSync(path.join(ROOT, 'scratch/runs/20261130-bench-more-apps/routes-all.json'), 'utf8'));
const app = arg('app'); const r = routes[app];
const max = +arg('max', String(r.b));
const out = path.resolve(arg('out')); fs.mkdirSync(out, { recursive: true });
const masks = arg('masks', '0').split(',');
const extra = arg('extra', '') ? arg('extra').split(' ') : [];
const jobs = +arg('jobs', '2');
let input = r.input;
// --scale=K: K times more, K times smaller batches (--batch-size / K, input
// batch numbers and --max x K, --tick-ms-per-batch 200 / K), so the same
// guest work is cut finer and a divergence lands in a K-times smaller window.
const scale = +arg('scale', '1');
if (scale !== 1) {
  r.args = r.args.map(a => a.startsWith('--batch-size=') ? `--batch-size=${Math.round(+a.slice(13) / scale)}` : a);
  r.args.push(`--tick-ms-per-batch=${200 / scale}`);
  input = input.map(s => s.replace(/^(\d+)/, (_, b) => String(+b * scale)));
}
if (Array.isArray(input)) input = input.join(',');
if (arg('input-extra')) input = (input ? input + ',' : '') + arg('input-extra');
// An arm is MASK[+--flag[+--flag]]: MASK 'none' = no --uop-opt, 'nouop' = --no-uop.
const armFlags = spec => {
  const [m, ...flags] = spec.split('+');
  return [...(m === 'none' ? [] : m === 'nouop' ? ['--no-uop'] : [`--uop-opt=${m}`]), ...flags];
};
const tagOf = m => 'm' + m.replace(/[^A-Za-z0-9x]+/g, '_');
const runOne = mask => new Promise(res => {
  const tag = tagOf(mask);
  const png = path.join(out, tag + '.png');
  const log = fs.openSync(path.join(out, `${tag}.log`), 'w');
  const argv = ['test/run.js', '--no-build', ...r.args, '--quiet-api', '--stuck-after=0', '--no-close',
    '--branch-clock', `--max-batches=${max}`, ...armFlags(mask),
    ...extra, ...(input ? [`--input=${input}`] : []), `--png=${png}`];
  const p = spawn(process.execPath, argv, { cwd: ROOT, stdio: ['ignore', log, log] });
  const k = setTimeout(() => p.kill('SIGKILL'), +arg('timeout', '900') * 1000);
  p.on('exit', () => { clearTimeout(k); fs.closeSync(log); res(tag); });
});
const text = tag => fs.readFileSync(path.join(out, `${tag}.log`), 'utf8');
const regs = tag => text(tag).split('\n').filter(l => /^\[\d+\] EIP=/.test(l));
const stats = tag => (text(tag).match(/Stats: \d+ API calls, \d+ batches/) || ['no-stats'])[0];
const sha = tag => { const f = path.join(out, tag + '.png'); return fs.existsSync(f) ? crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex').slice(0, 12) : 'nopng'; };
(async () => {
  const q = masks.slice();
  await Promise.all(Array.from({ length: jobs }, async () => { while (q.length) await runOne(q.shift()); }));
  const base = regs(tagOf(masks[0]));
  for (const m of masks) {
    const g = regs(tagOf(m));
    let first = 'same';
    for (let i = 0; i < Math.max(base.length, g.length); i++) if (base[i] !== g[i]) { first = (g[i] || base[i] || '').slice(0, 130); break; }
    console.log(`${m.padEnd(10)} ${stats(tagOf(m)).padEnd(36)} png=${sha(tagOf(m))} first-diff: ${first}`);
  }
})();
