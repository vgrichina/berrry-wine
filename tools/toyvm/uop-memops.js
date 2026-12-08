#!/usr/bin/env node
'use strict';

// Wasm memory operations per µop, and per guest instruction, for the E1 engine
// (uop-wasm.js) as it is built under the current knobs.
//
//   node tools/toyvm/uop-memops.js --static [--ops=add,ld32a,...] [--all]
//        per engine op: memory reads, writes, host calls and the deepest
//        dependent memory chain on its hot path, read off the generated
//        module's WAT (the arm's own text, one `;; key` section per op).
//   node tools/toyvm/uop-memops.js --exe=A.EXE[,B.EXE] --arms=uopc,uopc@tmp
//        [--dispatches=10m] [--top=12] [--json=FILE]
//        the same weighted by a dynamic µop census (TOYVM_E1HIST=1, one child
//        per program and arm): memory ops per guest instruction the engine
//        ran, µops per instruction, and the average and µop-weighted chain
//        depth. The arm names and knobs are arm-bench's.
//
// Hot path: the fall-through path through each op. An `if` whose `then`
// leaves the op (a deopt GOTO, a return to JS) or calls the VGA host is cold
// and only its `else` counts; when neither branch leaves, the costlier one
// counts. The dispatch head's opcode load is one read on every op.
//
// Chain depth: the longest run of memory operations each fed by the one
// before (an operand word, then the vreg it names, then guest memory, then
// the store of the result). $pc and the machine locals are depth 0; a local
// carries the depth of what was last stored into it. A value that crosses
// µops through the vreg file adds a store->load round trip this per-op number
// does not see -- the temps-in-locals arm removes exactly those.

const path = require('path');
const { spawn } = require('child_process');

const argv = process.argv.slice(2);
const arg = (k, d) => {
  const hit = argv.find((a) => a.startsWith(`--${k}=`));
  return hit === undefined ? d : hit.slice(k.length + 3);
};
const flag = (k) => argv.includes(`--${k}`);
const count = (s) => {
  const m = /^(\d+(?:\.\d+)?)([kmb]?)$/i.exec(String(s).trim());
  if (!m) throw new Error(`not a count: ${s}`);
  return Math.round(Number(m[1]) * ({ '': 1, k: 1e3, m: 1e6, b: 1e9 })[m[2].toLowerCase()]);
};

// ---------------------------------------------------------------- WAT reader
function parse(text) {
  const toks = text.match(/\(|\)|[^\s()]+/g) || [];
  let i = 0;
  const one = () => {
    const t = toks[i++];
    if (t !== '(') return t;
    const n = [];
    while (toks[i] !== ')') {
      if (i >= toks.length) throw new Error('unbalanced');
      n.push(one());
    }
    i++;
    return n;
  };
  const out = [];
  while (i < toks.length) out.push(one());
  return out;
}

const has = (n, pred) => (Array.isArray(n) ? pred(n) || n.some((c) => has(c, pred)) : false);
// A branch leaves when its own straight path does: a nested `if` that may
// leave (the code-bitmap test inside a store's else) does not make the
// branch around it cold.
const hasOwn = (n, pred) => (Array.isArray(n) ? pred(n) || (n[0] !== 'if' && n.some((c) => hasOwn(c, pred))) : false);
const leaves = (n) => Array.isArray(n) && n.slice(1).some((c) => hasOwn(c, (x) => (x[0] === 'br' && x[1] === '$L') || x[0] === 'return'
  || (x[0] === 'call' && /^\$vga_/.test(x[1]))));

function fresh() { return { reads: 0, writes: 0, calls: 0, depth: 0 }; }
function cost(a) { return a.reads + a.writes; }

// Evaluate a node; returns its value's memory depth, adds to acc.
function ev(n, env, acc) {
  if (!Array.isArray(n)) return 0;
  const op = n[0];
  const kids = n.slice(1).filter((c) => !(typeof c === 'string' && /^(offset|align)=/.test(c)));
  if (/^(i32|i64|f32|f64)\.load/.test(op)) {
    acc.reads++;
    const d = 1 + Math.max(0, ...kids.map((c) => ev(c, env, acc)));
    acc.depth = Math.max(acc.depth, d);
    return d;
  }
  if (/^(i32|i64|f32|f64)\.store/.test(op)) {
    acc.writes++;
    const d = 1 + Math.max(0, ...kids.map((c) => ev(c, env, acc)));
    acc.depth = Math.max(acc.depth, d);
    return d;
  }
  if (op === 'local.get') return env.get(n[1]) || 0;
  if (op === 'local.set' || op === 'local.tee') {
    const d = ev(n[2], env, acc);
    env.set(n[1], d);
    return op === 'local.tee' ? d : 0;
  }
  if (op === 'call') {
    acc.calls++;
    return Math.max(0, ...n.slice(2).map((c) => ev(c, env, acc)));
  }
  if (op === 'if') {
    let k = 1;
    if (Array.isArray(n[k]) && n[k][0] === 'result') k++;
    const cond = n[k];
    const thenN = n.find((c) => Array.isArray(c) && c[0] === 'then');
    const elseN = n.find((c) => Array.isArray(c) && c[0] === 'else');
    ev(cond, env, acc);
    const arm = (b) => {
      const e = new Map(env), a = fresh();
      let d = 0;
      if (b) for (const c of b.slice(1)) d = ev(c, e, a);
      return { e, a, d };
    };
    const t = arm(thenN), f = arm(elseN);
    // TOYVM_RANGE's proof bit: the proved path is the hot one
    const wok = JSON.stringify(cond).includes('"$wok"');
    const negated = Array.isArray(cond) && cond[0] === 'i32.eqz';
    const pick = wok ? (negated ? f : t)
      : leaves(thenN) && !(elseN && leaves(elseN)) ? f
      : elseN && leaves(elseN) && !leaves(thenN) ? t
      : cost(t.a) >= cost(f.a) ? t : f;
    acc.reads += pick.a.reads; acc.writes += pick.a.writes; acc.calls += pick.a.calls;
    acc.depth = Math.max(acc.depth, pick.a.depth);
    for (const [x, d] of pick.e) env.set(x, d);
    return pick.d;
  }
  if (op === 'block' || op === 'loop' || op === 'then' || op === 'else') {
    let d = 0;
    for (const c of n.slice(1)) d = ev(c, env, acc);
    return d;
  }
  let d = 0;
  for (const c of kids) d = Math.max(d, ev(c, env, acc));
  return d;
}

// One op's hot-path cost, dispatch head included.
function analyze(body) {
  const acc = fresh();
  acc.reads = 1;          // the opcode word
  acc.depth = 1;
  const env = new Map();
  const top = parse(body);
  // A link: an `if` whose then jumps on (`br $L`, the chained transfer) and
  // whose remainder returns to JS (the unchained exit). The return is the cold
  // path, so the op costs its condition and the jump.
  const ret = (n) => Array.isArray(n) && n[0] === 'return';
  for (let i = 0; i < top.length; i++) {
    const n = top[i];
    const thenN = Array.isArray(n) && n[0] === 'if' ? n.find((c) => Array.isArray(c) && c[0] === 'then') : null;
    const last = thenN && thenN[thenN.length - 1];
    if (thenN && Array.isArray(last) && last[0] === 'br' && last[1] === '$L' && !n.some((c) => Array.isArray(c) && c[0] === 'else')
      && ret(top[top.length - 1])) {
      ev(n[1], env, acc);
      for (const c of thenN.slice(1)) ev(c, env, acc);
      return acc;
    }
    ev(n, env, acc);
  }
  return acc;
}

// Every op of the E1 module that is built under this process's knobs.
function engineTable() {
  const W = require('./uop-wasm');
  const wat = W.e1Wat();
  const table = new Map();
  const parts = wat.split('\n;; ');
  for (let i = 1; i < parts.length; i++) {
    const nl = parts[i].indexOf('\n');
    const key = parts[i].slice(0, nl);
    let body = parts[i].slice(nl + 1);
    // each section ends where the next `)` closes its block; the last ends the loop
    const cut = body.lastIndexOf('\n)');
    if (i === parts.length - 1 && cut >= 0) body = body.slice(0, cut);
    else if (body.endsWith(')')) body = body.slice(0, -1);
    // named as e1Hist names a census op: the key, an all-memory pattern dropped
    table.set(key.replace(/:m*$/, ''), { key, ...analyze(body) });
  }
  return table;
}

function staticMain() {
  const t = engineTable();
  const want = arg('ops', null);
  const names = want ? want.split(',') : flag('all') ? [...t.keys()]
    : ['mov', 'movi', 'add', 'addi', 'andi', 'getr32', 'getr16', 'putr32', 'putr16', 'ld32a', 'ld16a', 'ld8a',
      'st32a', 'st16a', 'st8a', 'ld16g', 'st8g', 'bcc_ne', 'bccx_ne', 'step', 'wflogic', 'wfaddn', 'link', 'exit'];
  console.log('op                 reads writes calls depth');
  for (const n of names) {
    const r = t.get(n);
    if (!r) { console.log(`${n.padEnd(18)} (not in this engine)`); continue; }
    console.log(`${n.padEnd(18)} ${String(r.reads).padStart(5)} ${String(r.writes).padStart(6)} ${String(r.calls).padStart(5)} ${String(r.depth).padStart(5)}`);
  }
}

// ------------------------------------------------------------------ dynamic
async function child(spec) {
  const { exe, budget, arm } = JSON.parse(spec);
  const { runDos } = require('./run-dos');
  const { armOf } = require('./arm-bench');
  const W = require('./uop-wasm');
  const r = await runDos({ exe, variant: 'tailcall', budget, cpu: 386, autoKey: true, log: () => {},
    ...armOf(arm)(budget) });
  const h = W.e1Hist();
  console.log('MEMOPS ' + JSON.stringify({ dispatched: r.dispatched, frame: r.frame, ops: h.ops, steps: h.steps, runs: h.runs, want: h.want }));
}

function runChild(exe, budget, arm, timeoutS, extra = {}) {
  const { knobEnv } = require('./arm-bench');
  return new Promise((resolve) => {
    const env = { ...knobEnv(arm), ...extra };
    env.TOYVM_E1HIST = '1';
    const p = spawn(process.execPath, [__filename, `--child=${JSON.stringify({ exe, budget, arm })}`],
      { stdio: ['ignore', 'pipe', 'pipe'], env });
    let out = '', err = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    const kill = setTimeout(() => p.kill('SIGKILL'), timeoutS * 1000);
    p.on('close', (code) => {
      clearTimeout(kill);
      const m = /^MEMOPS (.*)$/m.exec(out);
      resolve(m ? JSON.parse(m[1]) : { error: `exit ${code}: ${(err || out).trim().split('\n').slice(-3).join(' | ')}` });
    });
  });
}

// The table is the arm's own: knobs change the engine, so it is read in a
// child under that arm's environment.
function tableFor(arm) {
  const { knobEnv } = require('./arm-bench');
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [__filename, '--table'], { stdio: ['ignore', 'pipe', 'inherit'], env: knobEnv(arm) });
    let out = '';
    p.stdout.on('data', (d) => { out += d; });
    p.on('close', (code) => (code ? reject(new Error(`table for ${arm}: exit ${code}`)) : resolve(new Map(JSON.parse(out)))));
  });
}

function weigh(table, ops, steps) {
  let n = 0, rd = 0, wr = 0, calls = 0, dsum = 0, dmax = 0;
  const rows = [];
  for (const [name, c] of ops) {
    const t = table.get(name);
    if (!t) throw new Error(`op ${name} ran but is not in the engine table`);
    n += c; rd += c * t.reads; wr += c * t.writes; calls += c * t.calls; dsum += c * t.depth;
    dmax = Math.max(dmax, t.depth);
    rows.push({ name, count: c, mem: c * (t.reads + t.writes), reads: t.reads, writes: t.writes, depth: t.depth });
  }
  rows.sort((a, b) => b.mem - a.mem);
  return { uops: n, steps, uopsPerInsn: n / steps, readsPerInsn: rd / steps, writesPerInsn: wr / steps,
    memPerInsn: (rd + wr) / steps, memPerUop: (rd + wr) / n, callsPerInsn: calls / steps,
    depthPerUop: dsum / n, rows };
}

function nativeFor(arm, engines) {
  const { knobEnv } = require('./arm-bench');
  const os = require('os');
  const json = path.join(os.tmpdir(), `uop-memops-native-${process.pid}.json`);
  require('child_process').execFileSync(process.execPath, [path.join(__dirname, 'uop-native.js'), `--engine=${engines}`, `--json=${json}`],
    { env: { ...knobEnv(arm), TOYVM_NATMARK: '1' }, stdio: ['ignore', 'ignore', 'inherit'] });
  const r = JSON.parse(require('fs').readFileSync(json, 'utf8'));
  require('fs').unlinkSync(json);
  return r;
}

async function dynamicMain() {
  const exes = arg('exe').split(',');
  const arms = arg('arms', 'uopc').split(',');
  const budget = count(arg('dispatches', '10m'));
  const top = Number(arg('top', 12));
  const out = { budget, programs: [] };
  const tables = new Map();
  for (const a of arms) tables.set(a, await tableFor(a));
  const agg = new Map(arms.map((a) => [a, { ops: new Map(), steps: 0 }]));
  for (const exe of exes) {
    const row = { exe: path.basename(exe), arms: {} };
    let ref = null;
    for (const a of arms) {
      const r = await runChild(exe, budget, a, Number(arg('timeout', 600)));
      if (r.error) { row.arms[a] = { error: r.error }; console.log(`${row.exe} ${a}: ${r.error}`); continue; }
      const exact = ref ? r.dispatched === ref.dispatched && r.frame === ref.frame : true;
      if (!ref) ref = r;
      const w = weigh(tables.get(a), r.ops, r.steps);
      row.arms[a] = { ...w, rows: w.rows.slice(0, top), dispatched: r.dispatched, frame: r.frame, exact };
      const g = agg.get(a);
      g.steps += r.steps;
      for (const [nm, c] of r.ops) g.ops.set(nm, (g.ops.get(nm) || 0) + c);
      console.log(`${row.exe.padEnd(14)} ${a.padEnd(18)} steps ${(r.steps / 1e6).toFixed(2)}M  µop/insn ${w.uopsPerInsn.toFixed(2)}`
        + `  mem/insn ${w.memPerInsn.toFixed(2)} (r ${w.readsPerInsn.toFixed(2)} w ${w.writesPerInsn.toFixed(2)})`
        + `  mem/µop ${w.memPerUop.toFixed(2)}  depth/µop ${w.depthPerUop.toFixed(2)}${exact ? '' : '  NOT SAME RUN as first arm'}`);
    }
    out.programs.push(row);
  }
  out.total = {};
  for (const a of arms) {
    const g = agg.get(a);
    if (!g.steps) continue;
    const w = weigh(tables.get(a), [...g.ops], g.steps);
    out.total[a] = { ...w, rows: w.rows.slice(0, top), ops: Object.fromEntries(g.ops), steps: g.steps };
    // --native=sm,v8: the same census over each engine's native arms (THIS
    // host's architecture): instructions, memory and stack accesses per µop,
    // the dispatch head included
    if (arg('native')) {
      const nat = nativeFor(a, arg('native'));
      out.total[a].native = {};
      for (const e of nat.engines) {
        let ins = 0, mem = 0, stk = 0, miss = 0;
        for (const [nm, c] of g.ops) {
          const t = e.arms.byKey[nm];
          if (!t) { miss += c; continue; }
          ins += c * t.insns; mem += c * t.mem; stk += c * t.stack;
        }
        const n = w.uops - miss, h = e.arms.head;
        const r = { version: e.version, tier: e.tier, arch: nat.arch, wasmSha256: nat.wasmSha256,
          insnsPerUop: h.insns + ins / n, memPerUop: h.mem + mem / n, stackPerUop: h.stack + stk / n,
          head: h.insns, unattributed: miss / w.uops, hotStack: e.hotStack };
        out.total[a].native[e.engine] = r;
        console.log(`    native ${e.engine} ${nat.arch}: ${r.insnsPerUop.toFixed(2)} insns/µop (head ${h.insns}),`
          + ` mem ${r.memPerUop.toFixed(2)}/µop, stack ${r.stackPerUop.toFixed(3)}/µop, hot spills ${e.hotStack}`
          + `${miss ? `, ${(100 * miss / w.uops).toFixed(1)}% unattributed` : ''}`);
      }
    }
    console.log(`ALL            ${a.padEnd(18)} µop/insn ${w.uopsPerInsn.toFixed(2)}  mem/insn ${w.memPerInsn.toFixed(2)}`
      + ` (r ${w.readsPerInsn.toFixed(2)} w ${w.writesPerInsn.toFixed(2)})  mem/µop ${w.memPerUop.toFixed(2)}  depth/µop ${w.depthPerUop.toFixed(2)}`);
    for (const r of w.rows.slice(0, top)) {
      console.log(`    ${r.name.padEnd(16)} ${(100 * r.count / w.uops).toFixed(1).padStart(5)}% of µops  ${r.reads}r ${r.writes}w d${r.depth}`
        + `  ${(r.mem / g.steps).toFixed(2)} mem/insn`);
    }
  }
  if (arg('json')) require('fs').writeFileSync(arg('json'), JSON.stringify(out, null, 1));
}

// --variants: which bound variants (op:pattern) the corpus wants, weighed by
// how often each op instance ran. Arms run with every locals knob on and
// TOYVM_VCENSUS=1, so localize records the variant each op would take while
// the op runs in its memory form (the run is L1-exact as always). The keys
// that cover --cover of the weight, at most --max of them, become
// uop-variants.generated.js.
async function variantsMain() {
  const exes = arg('exe').split(',');
  const arms = arg('arms', 'uopc,only,only-naive').split(',');
  const budget = count(arg('dispatches', '10m'));
  const cover = Number(arg('cover', 0.999));
  const max = Number(arg('max', 600));
  const env = { TOYVM_VCENSUS: '1', TOYVM_TEMPLOC: '1', TOYVM_WINSLOT: '1', TOYVM_PROMOTE: '1',
    TOYVM_TEMPS: '3', TOYVM_WINS: String(arg('wins', 2)), TOYVM_PROMOS: String(arg('promos', 4)) };
  const want = new Map();
  const fs = require('fs');
  const cacheFile = arg('cache', null);
  for (const exe of exes) {
    for (const a of arms) {
      // --cache=FILE: one JSON line per finished run, so a census that is
      // interrupted resumes where it stopped
      const tag = `${exe}|${a}|${budget}`;
      const cached = cacheFile && fs.existsSync(cacheFile)
        ? fs.readFileSync(cacheFile, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).find((x) => x.tag === tag) : null;
      const r = cached || await runChild(exe, budget, a, Number(arg('timeout', 900)), env);
      if (r.error) { console.log(`${path.basename(exe)} ${a}: ${r.error}`); continue; }
      if (cacheFile && !cached) fs.appendFileSync(cacheFile, JSON.stringify({ tag, want: r.want }) + '\n');
      let tot = 0;
      // each program/arm weighs the same: shares, not raw counts
      for (const [, c] of r.want) tot += c;
      for (const [k, c] of r.want) want.set(k, (want.get(k) || 0) + c / (tot || 1));
      console.log(`${path.basename(exe).padEnd(14)} ${a.padEnd(12)} ${r.want.length} wanted variants`);
    }
  }
  const all = [...want].sort((x, y) => y[1] - x[1]);
  const sum = all.reduce((t, [, c]) => t + c, 0);
  const keys = [];
  let acc = 0;
  for (const [k, c] of all) {
    if (keys.length >= max || acc >= cover * sum) break;
    keys.push(k); acc += c;
  }
  console.log(`${all.length} distinct variants wanted; ${keys.length} cover ${(100 * acc / sum).toFixed(2)}%`);
  const out = arg('out', path.join(__dirname, 'uop-variants.generated.js'));
  require('fs').writeFileSync(out, `'use strict';
// GENERATED by tools/toyvm/uop-memops.js --variants: E1 variant keys
// (\`op:pattern\`, uop-wasm.js localize) the corpus census wanted, hottest first.
// Data, not code: the E1 module is the same for every program.
// ${exes.length} program(s) x arms ${arms.join(',')} at ${budget} dispatches;
// ${keys.length} of ${all.length} wanted keys, ${(100 * acc / sum).toFixed(2)}% of the weight.
module.exports = { keys: [
${keys.map((k) => `  '${k}',`).join('\n')}
] };
`);
  console.log(`wrote ${out}`);
}

async function main() {
  if (arg('child')) return child(arg('child'));
  if (flag('variants')) return variantsMain();
  if (flag('table')) { process.stdout.write(JSON.stringify([...engineTable()])); return; }
  if (flag('static')) return staticMain();
  if (!arg('exe')) { console.log('usage: uop-memops.js --static | --exe=A.EXE[,B] --arms=uopc[,uopc@tmp] [--dispatches=10m]'); process.exit(2); }
  return dynamicMain();
}

if (require.main === module) main().catch((e) => { console.error(e.stack || String(e)); process.exit(1); });
module.exports = { parse, analyze, engineTable, weigh };
