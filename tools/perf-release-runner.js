#!/usr/bin/env node
'use strict';
// tl;dr: the BOX half of the release perf suite (tools/perf-release-suite.js is
// the laptop half). Reads a plan, runs every (build, workload, rep) job across
// N parallel lanes, one JSON line per job.
//
//   node perf-release-runner.js --plan=plan.json --out=rows.jsonl [--lanes=4]
//
// plan.json: { builds: { <label>: { dir, wasm, args?, microSet? } }, workloads: [...], jobs: [{ build, workload, rep }],
//   (args: extra test/run.js flags for that role's game jobs; microSet: perf-micro --set=)
//              perf: true|false, binDir }
//
// A game job is test/run.js in the build's own checkout, wrapped in
//   perf stat -x, --delay=-1 --control=fifo:CTL,ACK -e instructions:u,cycles:u,branch-misses:u,task-clock
// with tools/perf-window-preload.cjs turning the counters on and off at the
// workload's --cpu-window batches, so boot is never counted. Instructions
// retired are load-proof, which is why the lanes can run side by side; task-clock
// (CPU ms of every thread inside the window) is reported too, as the secondary,
// noisier signal. A startup job counts the WHOLE process (no window).
// The micro job is tools/perf-micro.js (per-shape windows of its own).

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const argv = process.argv.slice(2);
const opt = (n, d) => { const h = argv.find(a => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : d; };
const plan = JSON.parse(fs.readFileSync(opt('plan'), 'utf8'));
const outPath = opt('out');
const lanes = +opt('lanes', String(os.cpus().length));
const BIN = plan.binDir || __dirname;
const EVENTS = 'instructions:u,cycles:u,branch-misses:u,task-clock';
const W = Object.fromEntries(plan.workloads.map(w => [w.id, w]));

function parsePerf(text) {
  const out = {};
  for (const line of text.split('\n')) {
    const f = line.split(',');
    if (f.length >= 3 && /^[\d.]+$/.test(f[0])) out[f[2].replace(/:u$/, '')] = Number(f[0]);
  }
  return out;
}

function run(cmd, args, opts, timeoutMs) {
  return new Promise(resolve => {
    const t0 = Date.now();
    const p = spawn(cmd, args, { ...opts, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    p.stdout.on('data', d => { out += d; if (out.length > 8e6) out = out.slice(-4e6); });
    p.stderr.on('data', d => { err += d; if (err.length > 8e6) err = err.slice(-4e6); });
    const timer = setTimeout(() => p.kill('SIGKILL'), timeoutMs);
    p.on('close', (code, signal) => { clearTimeout(timer); resolve({ code, signal, out, err, wallMs: Date.now() - t0 }); });
  });
}

function perfWrap(tmp, windowed) {
  const ctl = path.join(tmp, 'ctl'), ack = path.join(tmp, 'ack'), csv = path.join(tmp, 'perf.csv');
  const env = {};
  const pre = ['stat', '-x,', '-o', csv, '-e', EVENTS];
  if (windowed) {
    require('child_process').spawnSync('mkfifo', [ctl, ack]);
    pre.push('--delay=-1', `--control=fifo:${ctl},${ack}`);
    env.PERF_SUITE_CTL = ctl; env.PERF_SUITE_ACK = ack;
  }
  pre.push('--');
  return { pre, env, csv };
}

async function gameJob(job) {
  const w = W[job.workload];
  const b = plan.builds[job.build];
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `prs-${job.workload}-`));
  const png = path.join(tmp, 'end.png');
  const windowed = Boolean(w.window);
  const end = windowed ? w.window[1] : w.maxBatches;
  const input = [...w.input, `${end + 1}:png:${png}`].join(',');
  const args = ['--require', path.join(BIN, 'perf-window-preload.cjs'), 'test/run.js', '--no-build', '--quiet-api',
    '--quiet-blocks', '--stuck-after=0', '--no-close', '--max-seconds=600', ...w.args.map(a => a.split('${BIN}').join(BIN)),
    ...(b.args || []), `--input=${input}`,
    `--max-batches=${end + 2}`];
  if (windowed) args.push(`--cpu-window=${w.window[0]}:${w.window[1]}`);
  const usePerf = plan.perf !== false;
  const wrap = usePerf ? perfWrap(tmp, windowed) : null;
  const env = { ...process.env, ...(wrap ? wrap.env : {}) };
  const r = usePerf
    ? await run('perf', [...wrap.pre, process.execPath, ...args], { cwd: b.dir, env }, 900e3)
    : await run(process.execPath, args, { cwd: b.dir, env }, 900e3);
  const text = r.out + '\n' + r.err;
  const row = { build: job.build, workload: job.workload, rep: job.rep, group: w.group, exit: r.code, signal: r.signal, jobWallMs: r.wallMs };
  const m = /\[cpu-window\] batches (\d+)\.\.(\d+): user ([\d.]+)s sys ([\d.]+)s wall ([\d.]+)s(?: d3d9-presents (\d+))?(?: draws (\d+))?(?: blocks (\d+))?/.exec(text);
  if (m) Object.assign(row, { winUserMs: +m[3] * 1000, winSysMs: +m[4] * 1000, winWallMs: +m[5] * 1000,
    presents: m[6] ? +m[6] : null, draws: m[7] ? +m[7] : null, blocks: m[8] ? +m[8] : null });
  const s = /Stats: (\d+) API calls, (\d+) batches/.exec(text);
  if (s) Object.assign(row, { apiCalls: +s[1], batches: +s[2] });
  if (wrap && fs.existsSync(wrap.csv)) row.perf = parsePerf(fs.readFileSync(wrap.csv, 'utf8'));
  if (fs.existsSync(png)) row.frameSha = crypto.createHash('sha256').update(fs.readFileSync(png)).digest('hex').slice(0, 16);
  if (windowed && !m) {
    row.error = /state=exited/.test(text)
      ? `guest exited before the window closed (at batch ${row.batches ?? '?'}, window ${w.window.join('..')}): this build does not run the route`
      : 'no [cpu-window] line (window never closed)';
  }
  if (r.code !== 0 && !row.error) row.error = `exit ${r.code}${r.signal ? ` ${r.signal}` : ''}`;
  if (row.error) row.tail = text.split('\n').filter(Boolean).slice(-8).join('\n');
  fs.rmSync(tmp, { recursive: true, force: true });
  return row;
}

async function microJob(job) {
  const b = plan.builds[job.build];
  const args = [path.join(BIN, 'perf-micro.js'), `--wasm=${b.wasm}`, '--json', ...(plan.perf !== false ? ['--perf'] : []),
    ...(b.microSet ? [`--set=${b.microSet}`] : [])];
  const r = await run(process.execPath, args, { cwd: b.dir }, 600e3);
  const row = { build: job.build, workload: job.workload, rep: job.rep, group: 'micro', exit: r.code, jobWallMs: r.wallMs };
  try { row.shapes = JSON.parse(r.out.trim().split('\n').pop()).rows; } catch (e) { row.error = `perf-micro output: ${e.message}`; row.tail = r.err.slice(-2000); }
  return row;
}

// The checkout's own microbenchmarks (software rasterizer, GDI blitter): they
// price one primitive in ns per pixel and hash their output; run from the
// build's checkout so each build uses its own harness and libraries.
async function toolJob(job) {
  const w = W[job.workload];
  const b = plan.builds[job.build];
  const row = { build: job.build, workload: job.workload, rep: job.rep, group: w.group, jobWallMs: 0 };
  if (!fs.existsSync(path.join(b.dir, w.tool))) { row.error = `${w.tool} not in this build`; return row; }
  const r = await run(process.execPath, [w.tool, ...w.args], { cwd: b.dir }, 600e3);
  row.exit = r.code; row.jobWallMs = r.wallMs;
  try {
    const j = JSON.parse(r.out.slice(r.out.indexOf(w.jsonStart || '{')));
    row.result = j;
  } catch (e) { row.error = `${w.tool} output: ${e.message}`; row.tail = (r.out + r.err).slice(-2000); }
  return row;
}

async function main() {
  require(path.join(BIN, 'perf-micro.js')).writePes(path.join(BIN, 'pe'));
  const queue = plan.jobs.slice();
  fs.writeFileSync(outPath, '');
  const t0 = Date.now();
  let done = 0;
  async function lane(id) {
    while (queue.length) {
      const job = queue.shift();
      const w = W[job.workload];
      const kind = w.kind || 'game';
      const started = Date.now() - t0;
      let row;
      try {
        row = kind === 'micro' ? await microJob(job) : kind === 'tool' ? await toolJob(job) : await gameJob(job);
      } catch (e) { row = { build: job.build, workload: job.workload, rep: job.rep, error: String(e.stack || e) }; }
      row.lane = id; row.startedMs = started; row.load1 = os.loadavg()[0];
      fs.appendFileSync(outPath, JSON.stringify(row) + '\n');
      done++;
      console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s] ${done}/${plan.jobs.length} ${job.build} ${job.workload} r${job.rep} ` +
        `${row.error ? `ERROR ${row.error}` : `ok ${(row.jobWallMs / 1000).toFixed(1)}s`}`);
    }
  }
  await Promise.all(Array.from({ length: lanes }, (_, i) => lane(i)));
  console.log(`[runner] ${plan.jobs.length} jobs in ${((Date.now() - t0) / 1000).toFixed(1)}s on ${lanes} lanes`);
}

main().catch(e => { console.error(e.stack || e); process.exitCode = 1; });
