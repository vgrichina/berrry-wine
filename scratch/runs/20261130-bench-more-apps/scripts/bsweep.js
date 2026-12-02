#!/usr/bin/env node
'use strict';
// tl;dr: gameplay-window paired sweep for bench/more-apps on fast-near-3tb-1,
// ODD E-cores 17..31 only. Derived from tier-stack's tsweep.js.
//
//   node bsweep.js --out=DIR --reps=N --apps=a,b --arms=D,D2,X,...
//        [--routes=FILE] [--cpus=17,19,..] [--timeout=S] [--dry]
//
// Every run: /usr/bin/time -v taskset -c CPU node test/run.js --no-build
//   <route args> --branch-clock --quiet-api --stuck-after=0 --no-close
//   <arm flags> --max-batches=B --cpu-window=W0:W1 --input=... --png=END
// Jobs queue round by round; in each round every app's arms run once, arm
// order rotated by round and reversed on odd rounds (arms interleave in
// time; pairing is per round). One JSON line per run in DIR/results.jsonl
// (tags already there are skipped on restart): user/sys CPU, RSS, API calls,
// batches, end-PNG sha, cpu-window user, uop/opt/call stat lines.
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');

const arg = (n, d) => { const h = process.argv.find(a => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : d; };
const ROOT = path.resolve(arg('root', path.join(os.homedir(), 'wa-bench/more/s')));
const out = path.resolve(arg('out', path.join(os.homedir(), 'wa-bench/more/out/sweep')));
fs.mkdirSync(out, { recursive: true });
const CPUS = arg('cpus', '17,19,21,23,25,27,29,31').split(',').map(Number);
if (os.hostname() === 'fast-near-3tb-1')
  for (const c of CPUS) if (!(c >= 17 && c <= 31 && c % 2 === 1)) { console.error('odd E-cores 17-31 only'); process.exit(2); }

// X = 0xffdb7 (trimmed uop opts + X87N); XC = X + call pair 0x200000|0x400000;
// XC4 = XC minus R3 seam elision 0x004; N suffix / DN = --no-fpu-direct.
const ARMS = {
  D: [], D2: [],
  X: ['--uop-opt=0xffdb7'],
  XC: ['--uop-opt=0x6ffdb7'],
  XC4: ['--uop-opt=0x6ffdb3'],
  DN: ['--no-fpu-direct'],
  XN: ['--uop-opt=0xffdb7', '--no-fpu-direct'],
  XCN: ['--uop-opt=0x6ffdb7', '--no-fpu-direct'],
};
const COMMON = ['--quiet-api', '--stuck-after=0', '--no-close'];
const APPS = JSON.parse(fs.readFileSync(arg('routes', path.join(__dirname, 'routes.json')), 'utf8'));
const inputFor = a => {
  if (a.input === 'classic') return execFileSync(process.execPath, [path.join(__dirname, 'gen-input-classic.js'), String(a.cycles || 6)], { encoding: 'utf8' }).trim();
  if (typeof a.input === 'string' && a.input.endsWith('.txt')) return fs.readFileSync(path.join(__dirname, a.input), 'utf8').trim();
  if (Array.isArray(a.input)) return a.input.join(',');
  return a.input || null;
};

const appList = arg('apps', Object.keys(APPS).join(',')).split(',').filter(Boolean);
const armList = arg('arms', 'D,D2,X,XC,XC4,DN,XN,XCN').split(',').filter(Boolean);
const reps = +arg('reps', '6');
const resFile = path.join(out, 'results.jsonl');
const done = new Set(fs.existsSync(resFile) ? fs.readFileSync(resFile, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l).tag) : []);

const jobs = [];
for (let r = +arg('rep0', '0'); r < reps; r++) for (const app of appList) {
  const order = armList.map((_, i) => armList[(i + r) % armList.length]);
  if (r % 2) order.reverse();
  for (const a of order) jobs.push([app, a, r]);
}

function runOne(app, armName, rep, cpu) {
  return new Promise(resolve => {
    const tag = `${app}-${armName}-r${rep}`;
    const a = APPS[app]; const extra = ARMS[armName];
    const d = path.join(out, app); fs.mkdirSync(d, { recursive: true });
    const log = path.join(d, `${armName}-r${rep}.log`), png = path.join(d, `${armName}-r${rep}.png`);
    const input = inputFor(a);
    const runArgs = ['test/run.js', '--no-build', ...a.args, ...COMMON, `--max-batches=${a.b}`, `--cpu-window=${a.win}`,
      ...(a.noBranchClock ? [] : ['--branch-clock']), ...extra, ...(input ? [`--input=${input}`] : []), `--png=${png}`];
    const argv = ['-v', 'taskset', '-c', String(cpu), process.execPath, ...runArgs];
    if (process.argv.includes('--dry')) { console.log(cpu, runArgs.join(' ').slice(0, 300)); return resolve(); }
    const load0 = os.loadavg()[0], t0 = Date.now();
    const p = spawn('/usr/bin/time', argv, { cwd: ROOT });
    const chunks = [];
    p.stdout.on('data', c => chunks.push(c)); p.stderr.on('data', c => chunks.push(c));
    const killer = setTimeout(() => p.kill('SIGKILL'), (+arg('timeout', '900')) * 1000);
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
        uop: pick(/^uop: .*$/m), opt: pick(/^uop opt: .*$/m), call: pick(/^uop call: .*$/m),
        crash: pick(/^(UNIMPLEMENTED|.*unreachable|RuntimeError.*|.*\bTRAP\b.*|\[crash\].*)$/m),
      };
      fs.appendFileSync(resFile, JSON.stringify(rec) + '\n');
      try { execFileSync('gzip', ['-f', log]); } catch (_) {}
      console.log(`${tag.padEnd(36)} cpu=${cpu} rc=${code} user=${rec.user} api=${rec.api} b=${rec.batches} sha=${rec.sha} wall=${rec.wall.toFixed(0)}`);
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
