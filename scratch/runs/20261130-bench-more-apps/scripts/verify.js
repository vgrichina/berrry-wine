#!/usr/bin/env node
'use strict';
// tl;dr: gameplay-window check. For each app in apps.json, one mask-0 run of
// the exact sweep route (same args, clock and input) with extra
// BATCH:png:PATH captures at the cpu-window's start, middle and 90% point,
// plus the end --png. The frames show whether the timed window is gameplay.
// One run per odd E-core, in parallel.
//   node verify.js --apps=a,b [--out=DIR] [--cpus=17,19,..] [--extra-args='--headless-gl']
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn, execFileSync } = require('child_process');
const arg = (n, d) => { const h = process.argv.find(a => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : d; };
const ROOT = path.resolve(arg('root', path.join(os.homedir(), 'wa-bench/tier/s')));
const out = path.resolve(arg('out', path.join(os.homedir(), 'wa-bench/tier/out/verify')));
fs.mkdirSync(out, { recursive: true });
const CPUS = arg('cpus', '17,19,21,23,25,27,29,31').split(',').map(Number);
const APPS = JSON.parse(fs.readFileSync(arg('apps-file', path.join(__dirname, 'apps.json')), 'utf8'));
const EXTRA = (arg('extra-args', '') || '').split(' ').filter(Boolean);
const genClassic = path.join(__dirname, 'gen-input-classic.js');
const SC_INPUT = ['100:focus-main-window', '120:keydown:27', '125:keyup:27', '300:keydown:27', '305:keyup:27',
  '600:keydown:27', '605:keyup:27', '900:keydown:13', '905:keyup:13', '1200:keydown:27', '1205:keyup:27',
  '4400:mousemove:545:393', '4410:mousedown:545:393', '4420:mouseup:545:393',
  '4800:mousemove:198:261', '4810:mousedown:198:261', '4820:mouseup:198:261'].join(',');
const inputFor = a => a.input === 'classic' ? execFileSync(process.execPath, [genClassic, String(a.cycles || 6)], { encoding: 'utf8' }).trim()
  : a.input === 'spelhd' ? fs.readFileSync(path.join(__dirname, 'spelhd-input.txt'), 'utf8').trim()
  : a.input === 'sc' ? SC_INPUT : a.input || null;
const apps = arg('apps').split(',');
let i = 0;
const one = (app, cpu) => new Promise(res => {
  const a = APPS[app];
  const [w0, w1] = (a.win || `0:${a.b}`).split(':').map(Number);
  const marks = [w0 + 5, Math.floor((w0 + w1) / 2), Math.floor(w0 + 0.9 * (w1 - w0))];
  const shots = marks.map(b => `${b}:png:${path.join(out, `${app}-b${b}.png`)}`);
  const input = [...(inputFor(a) || '').split(',').filter(Boolean), ...shots]
    .sort((x, y) => parseInt(x, 10) - parseInt(y, 10)).join(',');
  const argv = ['-c', String(cpu), process.execPath, 'test/run.js', '--no-build', ...a.args, '--quiet-api', '--stuck-after=0',
    '--no-close', `--max-batches=${a.b}`, `--cpu-window=${a.win || '0:' + a.b}`, ...(a.noBranchClock ? [] : ['--branch-clock']),
    ...EXTRA, `--input=${input}`, `--png=${path.join(out, `${app}-end.png`)}`];
  const p = spawn(cpu >= 0 ? 'taskset' : argv[2], cpu >= 0 ? argv : argv.slice(3), { cwd: ROOT });
  const ch = []; p.stdout.on('data', c => ch.push(c)); p.stderr.on('data', c => ch.push(c));
  p.on('close', code => {
    fs.writeFileSync(path.join(out, `${app}.log`), Buffer.concat(ch));
    console.log(`${app} rc=${code} shots at ${marks.join(',')} end ${a.b}`); res();
  });
});
Promise.all(CPUS.map(async cpu => { while (i < apps.length) await one(apps[i++], cpu); })).then(() => console.log('VERIFYDONE'));
