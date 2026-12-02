#!/usr/bin/env node
'use strict';
// tl;dr: tier-stack sweep (opt/tier-stack) on fast-near-3tb-1, ODD E-cores
// 17..31 only (P-cores and even E-cores belong to another agent). Derived
// from bench-generic's gsweep.js (scratch/runs/20261127-generic-opts).
//
//   node gsweep.js --out=DIR --reps=N --apps=a,b --arms=D,D2,O,F,G[,S]
//        [--cpus=16,18,20,22,24,26,28,30] [--calib=SECONDS] [--extra-args=...] [--dry]
//
// Every run: /usr/bin/time -v taskset -c CPU node test/run.js --no-build
//   --branch-clock <app args> <arm flags> --max-batches=B --cpu-window=...
// at most one run per CPU in --cpus (default 8 E-cores, never a P-core).
// Jobs are queued round by round; inside a round every app's arms run once,
// arm order rotated by round and reversed on odd rounds, so arms interleave
// in time. One JSON line per run in DIR/results.jsonl (finished tags skip on
// restart): user/sys CPU, max RSS, Stats (API calls, batches), end-PNG sha,
// cpu-window user, and the uop / uop opt / uop sse / Delphi / GM lines.
// --calib=S runs arm D once per app with --max-seconds=S and records the
// batches reached (DIR/calib.jsonl), to set the fixed work.
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');

if (os.hostname() !== 'fast-near-3tb-1') { console.error('not fast-near-3tb-1: ' + os.hostname()); process.exit(3); }
const arg = (n, d) => { const h = process.argv.find(a => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : d; };
const ROOT = path.resolve(arg('root', path.join(os.homedir(), 'wa-bench/tier/s')));
const out = path.resolve(arg('out', path.join(os.homedir(), 'wa-bench/tier/out/sweep')));
fs.mkdirSync(out, { recursive: true });
const CPUS = arg('cpus', '17,19,21,23,25,27,29,31').split(',').map(Number);
for (const c of CPUS) if (!(c >= 17 && c <= 31 && c % 2 === 1)) { console.error('odd E-cores 17-31 only'); process.exit(2); }

// T = bench-generic's trimmed best 0x7fdb7 (0x7ffff minus S1 0x200, F1 0x40,
// V1 0x008); X = T + X87N 0x80000; XB = X + X87CB 0x100000; XC = X + the
// call pair 0x200000|0x400000 (renumbered from opt/call-chain's
// 0x80000|0x100000); XBC = XB + the pair; XCS = XC + native SSE (ladder
// default 7).
const SSE = ['--uop-sse', '--uop-sse-native'];
const ARMS = {
  D: [], D2: [],
  T: ['--uop-opt=0x7fdb7'],
  X: ['--uop-opt=0xffdb7'],
  XB: ['--uop-opt=0x1ffdb7'],
  XC: ['--uop-opt=0x6ffdb7'],
  XBC: ['--uop-opt=0x7ffdb7'],
  XCS: ['--uop-opt=0x6ffdb7', ...SSE],
  XBCS: ['--uop-opt=0x7ffdb7', ...SSE],
  // slowdowns follow-up: 0x004 R3 seam elision off; fpu-direct off
  XC4: ['--uop-opt=0x6ffdb3'],
  DN: ['--no-fpu-direct'],
  XCN: ['--uop-opt=0x6ffdb7', '--no-fpu-direct'],
  XC4N: ['--uop-opt=0x6ffdb3', '--no-fpu-direct'],
};
const COMMON = ['--quiet-api', '--stuck-after=0', '--no-close'];
const APPS = JSON.parse(fs.readFileSync(path.join(__dirname, 'apps.json'), 'utf8'));
const genClassic = path.join(__dirname, 'gen-input-classic.js');
const SC_INPUT = ['100:focus-main-window', '120:keydown:27', '125:keyup:27', '300:keydown:27', '305:keyup:27',
  '600:keydown:27', '605:keyup:27', '900:keydown:13', '905:keyup:13', '1200:keydown:27', '1205:keyup:27',
  '4400:mousemove:545:393', '4410:mousedown:545:393', '4420:mouseup:545:393',
  '4800:mousemove:198:261', '4810:mousedown:198:261', '4820:mouseup:198:261'].join(',');
const inputFor = a => a.input === 'classic' ? execFileSync(process.execPath, [genClassic, String(a.cycles || 6)], { encoding: 'utf8' }).trim()
  : a.input === 'spelhd' ? fs.readFileSync(path.join(__dirname, 'spelhd-input.txt'), 'utf8').trim()
  : a.input === 'sc' ? SC_INPUT : a.input || null;

const appList = arg('apps', Object.keys(APPS).join(',')).split(',').filter(Boolean);
const armList = arg('arms', 'D,D2,T,X,XB,XC,XBC,XCS').split(',').filter(Boolean);
const reps = +arg('reps', '6');
const calib = arg('calib', null);
const EXTRA = (arg('extra-args', '') || '').split(' ').filter(Boolean);
const resFile = path.join(out, calib ? 'calib.jsonl' : 'results.jsonl');
const done = new Set(fs.existsSync(resFile) ? fs.readFileSync(resFile, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l).tag) : []);

const jobs = [];
if (calib) for (const app of appList) jobs.push([app, 'D', 0]);
else for (let r = 0; r < reps; r++) for (const app of appList) {
  const arms = (!process.argv.includes('--ignore-app-arms') && APPS[app].arms) || armList;
  const order = arms.map((_, i) => arms[(i + r) % arms.length]);
  if (r % 2) order.reverse();
  for (const a of order) jobs.push([app, a, r]);
}

// --handler-hist output: total dispatches and the SSE / MMX handler hits
function histOf(text) {
  const t = text.match(/^\[handler-hist\] T\d+ batches=(\S+) total=(\d+)/m);
  if (!t) return null;
  const h = { window: t[1], total: +t[2], sse: 0, mmx: 0, x87: 0, top: [] };
  for (const m of text.matchAll(/^ {2}H(\d+) (\$[^\s:]+).*? (\d+) \([\d.]+%\)$/gm)) {
    const n = +m[3];
    if (/^\$th_sse_/.test(m[2])) h.sse += n;
    else if (/^\$th_mmx_/.test(m[2])) h.mmx += n;
    else if (/^\$th_(fpu|x87|f[a-z]+_st)/.test(m[2])) h.x87 += n;
    if (h.top.length < 8) h.top.push(`${m[2]}=${n}`);
  }
  return h;
}

function runOne(app, armName, rep, cpu) {
  return new Promise(resolve => {
    const tag = `${app}-${armName}-r${rep}`;
    const a = APPS[app]; const extra = ARMS[armName];
    const d = path.join(out, app); fs.mkdirSync(d, { recursive: true });
    const log = path.join(d, `${armName}-r${rep}.log`), png = path.join(d, `${armName}-r${rep}.png`);
    const input = inputFor(a);
    const work = calib ? [`--max-seconds=${calib}`, '--max-batches=1000000000']
      : [`--max-batches=${a.b}`, `--cpu-window=${a.win || '0:' + Math.max(1, Math.floor(a.b / 5))}`];
    const runArgs = ['test/run.js', '--no-build', ...a.args, ...COMMON, ...work, ...(a.noBranchClock ? [] : ['--branch-clock']),
      ...extra, ...EXTRA, ...(armName === 'C' ? [`--handler-hist-start=${(a.win || '0').split(':')[0]}`, `--max-seconds=${arg('census-seconds', '120')}`] : []),...(input ? [`--input=${input}`] : []), `--png=${png}`];
    const argv = ['-v', 'taskset', '-c', String(cpu), process.execPath, ...runArgs];
    if (process.argv.includes('--dry')) { console.log(cpu, runArgs.join(' ').slice(0, 400)); return resolve(); }
    const load0 = os.loadavg()[0], t0 = Date.now();
    const p = spawn('/usr/bin/time', argv, { cwd: ROOT });
    const chunks = [];
    p.stdout.on('data', c => chunks.push(c)); p.stderr.on('data', c => chunks.push(c));
    const killer = setTimeout(() => p.kill('SIGKILL'), (+arg('timeout', '1500')) * 1000);
    p.on('close', (code, signal) => {
      clearTimeout(killer);
      const text = Buffer.concat(chunks).toString('utf8');
      fs.writeFileSync(log, `argv: ${runArgs.join(' ')}\ncpu: ${cpu}\nexit: ${code} ${signal}\n` + text);
      const num = re => { const m = text.match(re); return m ? +m[1] : null; };
      const stats = (text.match(/^Stats: (\d+) API calls, (\d+) batches/m) || []);
      const wins = [...text.matchAll(/\[cpu-window\] batches (\d+)\.\.(\d+|run end[^:]*): user ([\d.]+)s sys ([\d.]+)s/g)]
        .map(m => ({ start: +m[1], end: m[2], user: +m[3], sys: +m[4] }));
      const pick = re => (text.match(re) || [''])[0];
      const rec = {
        tag, app, arm: armName, rep, cpu, extra, host: os.hostname(), code, signal,
        wall: (Date.now() - t0) / 1000, load0, load1: os.loadavg()[0],
        user: num(/User time \(seconds\): ([\d.]+)/), sys: num(/System time \(seconds\): ([\d.]+)/),
        rssKB: num(/Maximum resident set size \(kbytes\): (\d+)/),
        api: stats[1] ? +stats[1] : null, batches: stats[2] ? +stats[2] : null, wins,
        sha: fs.existsSync(png) ? crypto.createHash('sha256').update(fs.readFileSync(png)).digest('hex').slice(0, 16) : null,
        uop: pick(/^uop: .*$/m), declines: pick(/^ {2}declines: .*$/m), opt: pick(/^uop opt: .*$/m),
        ladder: pick(/^uop ladder: .*$/m), call: pick(/^uop call: .*$/m), sse: pick(/^uop sse: .*$/m), delphi: pick(/^Delphi fold[^\n]*$/m),
        gm: pick(/^GM fold[^\n]*$/m), hist: histOf(text), crash: pick(/^(UNIMPLEMENTED|.*unreachable|RuntimeError.*|.*\bTRAP\b.*|\[crash\].*)$/m),
      };
      fs.appendFileSync(resFile, JSON.stringify(rec) + '\n');
      try { execFileSync('gzip', ['-f', log]); } catch (_) {}
      console.log(`${tag.padEnd(36)} cpu=${cpu} rc=${code} user=${rec.user} api=${rec.api} b=${rec.batches} sha=${rec.sha} load=${load0.toFixed(2)} wall=${rec.wall.toFixed(0)}`);
      resolve();
    });
  });
}

(async () => {
  const pending = jobs.filter(([app, arm, r]) => !done.has(`${app}-${arm}-r${r}`));
  console.log(`jobs ${pending.length} on cpus ${CPUS.join(',')}`);
  let i = 0;
  await Promise.all(CPUS.map(async cpu => {
    while (i < pending.length) { const [app, arm, r] = pending[i++]; await runOne(app, arm, r, cpu); }
  }));
  console.log('ALLDONE');
})();
