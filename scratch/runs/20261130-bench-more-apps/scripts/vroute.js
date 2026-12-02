#!/usr/bin/env node
'use strict';
// tl;dr: gameplay-window check for routes.json entries. For each app, one run
// of the exact sweep route (same args, clock, input, --max-batches) under arm
// D (or --arm=NAME) with extra BATCH:png captures at the window start+5,
// middle and 90% point (or --shots=b1,b2,..) plus the end --png. The frames
// show whether the timed window is gameplay. One run per CPU, in parallel.
//   node vroute.js --apps=a,b [--out=DIR] [--cpus=17,19] [--arm=D] [--routes=FILE]
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const arg = (n, d) => { const h = process.argv.find(a => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : d; };
const ROOT = path.resolve(arg('root', path.join(os.homedir(), 'wa-bench/more/s')));
const out = path.resolve(arg('out', path.join(os.homedir(), 'wa-bench/more/out/verify')));
fs.mkdirSync(out, { recursive: true });
const CPUS = arg('cpus', '17,19,21,23,25,27,29,31').split(',').map(Number);
const APPS = JSON.parse(fs.readFileSync(arg('routes', path.join(__dirname, 'routes.json')), 'utf8'));
const ARMS = { D: [], X: ['--uop-opt=0xffdb7'], XC: ['--uop-opt=0x6ffdb7'], DN: ['--no-fpu-direct'] };
const arm = arg('arm', 'D');
const inputFor = a => {
  if (a.input === 'classic') return execFileSync(process.execPath, [path.join(__dirname, 'gen-input-classic.js'), String(a.cycles || 6)], { encoding: 'utf8' }).trim();
  if (typeof a.input === 'string' && a.input.endsWith('.txt')) return fs.readFileSync(path.join(__dirname, a.input), 'utf8').trim();
  if (Array.isArray(a.input)) return a.input.join(',');
  return a.input || '';
};
const apps = arg('apps').split(',');
let i = 0;
const one = (app, cpu) => new Promise(res => {
  const a = APPS[app];
  const [w0, w1] = a.win.split(':').map(Number);
  const marks = arg('shots') ? arg('shots').split(',').map(Number)
    : [w0 + 5, Math.floor((w0 + w1) / 2), Math.floor(w0 + 0.9 * (w1 - w0))];
  const tag = `${app}-${arm}`;
  const shots = marks.map(b => `${b}:png:${path.join(out, `${tag}-b${b}.png`)}`);
  const input = [...inputFor(a).split(',').filter(Boolean), ...shots]
    .map((s, k) => [parseInt(s, 10), k, s]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(x => x[2]).join(',');
  const runArgs = ['test/run.js', '--no-build', ...a.args, '--quiet-api', '--stuck-after=0', '--no-close',
    `--max-batches=${a.b}`, `--cpu-window=${a.win}`, ...(a.noBranchClock ? [] : ['--branch-clock']),
    ...ARMS[arm], `--input=${input}`, `--png=${path.join(out, `${tag}-end.png`)}`];
  const p = cpu >= 0 ? spawn('taskset', ['-c', String(cpu), process.execPath, ...runArgs], { cwd: ROOT })
    : spawn(process.execPath, runArgs, { cwd: ROOT });
  const ch = []; p.stdout.on('data', c => ch.push(c)); p.stderr.on('data', c => ch.push(c));
  const t0 = Date.now();
  p.on('close', code => {
    const text = Buffer.concat(ch).toString('utf8');
    fs.writeFileSync(path.join(out, `${tag}.log`), text);
    const st = (text.match(/^Stats: .*$/m) || [''])[0];
    const win = (text.match(/^\[cpu-window\].*$/m) || [''])[0];
    console.log(`${tag} rc=${code} wall=${((Date.now() - t0) / 1000).toFixed(0)}s shots ${marks.join(',')} end ${a.b} | ${st} | ${win}`); res();
  });
});
Promise.all(CPUS.map(async cpu => { while (i < apps.length) await one(apps[i++], cpu); })).then(() => console.log('VERIFYDONE'));
