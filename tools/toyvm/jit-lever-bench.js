#!/usr/bin/env node
'use strict';

// The µop JIT's levers, one at a time, on REAL game loops.
//
//   node tools/toyvm/jit-lever-bench.js --snap=A.snap.gz[,B.snap.gz]
//        [--engines=l1,e1,straight] [--configs=all,-promote,-flagfwd,...]
//        [--steps=400k] [--reps=5] [--json=OUT]
//
// A snapshot is the machine standing at a hot loop head, as
// hot-loop-review.js --review-snap=KEY writes it during a real game run
// (DOOM, Duke3D, ...). From it, each arm runs the same fixed work: --steps
// guest instructions, or up to the first host service (INT), whichever comes
// first -- no DOS host is attached, so every arm stops at the same place.
//
// Each arm is ENGINE/CONFIG: the engine is where vregs live (e1: the
// universal br_table loop, vregs in memory; straight: one wasm function per
// program, every vreg a wasm LOCAL -- lever 1; loopfn: one small function
// per loop, the fast half only, vregs in locals, E1 behind its side exits),
// the config the uop-opt
// passes (ablationConfigs: 'all', and '-PASS' for all but one, so each
// lever's number is all minus that pass). Per arm:
//   exact   guest state (registers, flags live at the stop, segment bases,
//           guest RAM hash) equal to L1's after the same budget
//   ns      best ns per guest instruction over --reps, arms interleaved
//   build   ms to build the program (uop-opt) and to compile its module
//   size    lowered µops and, for straight, WAT bytes
// Timing is wall-clock min-of-reps on a quiet box (uop-speed.js method);
// laptop numbers are smoke only.

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { makeVm } = require('./vm');
const H = require('./uop-harness');
const IR = require('./uop-ir');
const OPT = require('./uop-opt');
const W = require('./uop-wasm');
const { STUB_SEG } = require('./dos');
const { setCpuLevel } = require('./decode');

const argv = process.argv.slice(2);
const arg = (k, d) => { const h = argv.find((a) => a.startsWith(`--${k}=`)); return h ? h.slice(k.length + 3) : d; };
const num = (s) => { const m = /^([\d.]+)([km]?)$/i.exec(String(s)); return m ? Number(m[1]) * ({ k: 1e3, m: 1e6 }[m[2].toLowerCase()] || 1) : Number(s); };

function loadSnap(file) {
  const buf = zlib.gunzipSync(fs.readFileSync(file));
  const n = buf.readUInt32LE(0);
  const head = JSON.parse(buf.subarray(4, 4 + n).toString());
  const mem = new Uint8Array(buf.buffer, buf.byteOffset + 4 + n, buf.length - 4 - n);
  return { ...head, mem };
}

async function one(file, o) {
  const sn = loadSnap(file);
  const vm = await makeVm('tailcall');
  // The decoder's CPU level and the module's FLAGS shape, as run-dos.js sets
  // them: at the default level a 386 game's code decodes as unimplemented.
  setCpuLevel(sn.cpu || 386);
  vm.exports.set_cpu(sn.cpu || 386);
  if (vm.exports.set_rep_fast) vm.exports.set_rep_fast(sn.repFast === false ? 0 : 1);
  if (vm.mem.length !== sn.mem.length) throw new Error(`${file}: snapshot is ${sn.mem.length} bytes, this vm ${vm.mem.length}`);
  const ip = sn.regs.gip >>> 0;
  const snap = { mem: sn.mem, regs: sn.regs, machine: sn.machine, env: sn.env, key: sn.key, head: ip };
  H.seed(vm, snap);
  const env = H.envOf(vm);
  const reg = IR.discover((lin) => vm.mem[lin], env, ip);
  const configs = OPT.ablationConfigs();
  const arms = [];
  const info = new Map();
  for (const e of o.engines) {
    if (e === 'l1') { arms.push({ name: 'l1', engine: 'l1' }); continue; }
    for (const cn of o.configs) {
      const hit = configs.find(([n]) => n === cn);
      if (!hit) throw new Error(`no config ${cn}`);
      H.seed(vm, snap);
      const t0 = process.hrtime.bigint();
      let prog;
      try { prog = OPT.build(reg, { passes: hit[1], env, vm }); } catch (err) {
        info.set(`${e}/${cn}`, { error: `build: ${err.message}` }); continue;
      }
      const buildMs = Number(process.hrtime.bigint() - t0) / 1e6;
      const low = W.lowerProgram(prog);
      let wat = null;
      if (e === 'straight') wat = W.straightWat(low).wat;
      if (e === 'loopfn') { try { wat = W.loopfnWat(low, prog).wat; } catch (err) { wat = null; } }
      // --dump=DIR: the straight program's module, for tools/wasm-native.js
      // --wasm=FILE (Ion / TurboFan native code of lever 1's function).
      if (wat && o.dump) {
        const { compileWat } = require('../../lib/compile-wat');
        const nm = `${path.basename(file).replace(/\.snap\.gz$/, '')}-${e}-${cn}`;
        fs.mkdirSync(o.dump, { recursive: true });
        fs.writeFileSync(path.join(o.dump, `${nm}.wasm`), await compileWat(() => wat, { files: [`${nm}.wat`],
          cacheKey: `jit-lever:${require('crypto').createHash('sha256').update(wat).digest('hex').slice(0, 16)}` }));
      }
      info.set(`${e}/${cn}`, { firstBuildMs: buildMs, uops: low.ops ? low.ops.length : undefined,
        watBytes: wat ? wat.length : undefined, blocks: prog.blocks.length });
      arms.push({ name: `${e}/${cn}`, engine: e, prog, passes: hit[1] });
    }
  }
  // Every arm, --reps times, interleaved (the order flips each rep), each rep
  // from the snapshot with a fresh L1 cache: fixed work, L1's compiles in
  // every arm alike. Each head named (the snapshot's own and --with) is a
  // handback point (CodeCache.uopHeads, as uop-live.js installs one) where
  // the arm's program for it runs; a program is built at its first arrival
  // and REBUILT when the guest has rewritten its bytes (uop-live.js). Build
  // time is taken off the clock and reported on its own (buildMs per rep).
  // Exactness is rep 0's end state against L1's.
  const heads = [sn.key, ...o.with.filter((k) => k !== sn.key)];
  const best = new Map(), states = new Map();
  for (let r = 0; r < o.reps; r++) {
    const order = r % 2 ? [...arms].reverse() : arms;
    for (const a of order) {
      const cache = H.seed(vm, snap);
      a.progs = new Map();
      if (a.engine !== 'l1') for (const k of heads) cache.uopHeads.add(cacheKey(k, vm));
      const c0 = process.cpuUsage(), t0 = process.hrtime.bigint();
      const res = await runFixed(vm, cache, o.steps, a, heads, o);
      const ns = Number(process.hrtime.bigint() - t0) - res.buildNs, cu = process.cpuUsage(c0);
      const steps = o.steps - res.left;
      const row = { ns: ns / steps, cpuNs: (1000 * (cu.user + cu.system) - res.buildNs) / steps, steps, ...res,
        buildMs: res.buildNs / 1e6 };
      delete row.buildNs;
      const prev = best.get(a.name);
      if (!prev || row.ns < prev.ns) best.set(a.name, row);
      if (r === 0) states.set(a.name, H.guestState(vm, res));
    }
  }
  const ref = states.get('l1');
  const base = best.get('l1');
  const rows = arms.map((a) => {
    const b = best.get(a.name);
    const diff = H.diffStates(ref, states.get(a.name));
    return { arm: a.name, ...(info.get(a.name) || {}), ...b, x: base.ns / b.ns, xCpu: base.cpuNs / b.cpuNs,
      exact: diff.length === 0, diff: diff.slice(0, 4) };
  });
  for (const [name, i] of info) if (i.error) rows.push({ arm: name, ...i });
  return { snap: path.basename(file), key: sn.key, heads, body: reg.body.size, rows };
}

// A review key (`170:173df8d`: selector, hex ip, `d` for a 32-bit segment) as
// the CodeCache keys a head (`${codeBase}d:${ip}`, uop-live.js / compile.js).
function cacheKey(k, vm) {
  const m = /^([0-9a-f]+):([0-9a-f]+)(d?)$/i.exec(k);
  const sel = parseInt(m[1], 16), ip = parseInt(m[2], 16);
  const env = H.envOf(vm);
  if (env.cs !== sel) throw new Error(`head ${k}: cs is ${env.cs.toString(16)} in this snapshot; name heads of the same segment`);
  return `${m[3] ? `${env.codeBase}d` : env.ip32 ? `${env.codeBase}w` : env.codeBase}:${ip}`;
}
const keyOf = (env, ip) => `${env.cs.toString(16)}:${ip.toString(16)}${env.d32 ? 'd' : ''}`;

// The bytes a program was built from (uop-live.js current()).
function coveredBytes(vm, reg, env) {
  const out = [];
  for (const k of reg.body) {
    const n = reg.nodes.get(k);
    const lin = (env.codeBase + n.ip) & env.mask;
    out.push([lin, vm.mem.slice(lin, lin + n.d.len)]);
  }
  return out;
}
const current = (vm, built) => built.every(([lin, b]) => b.every((x, i) => vm.mem[lin + i] === x));

async function buildAt(vm, a, env, ip) {
  const reg = IR.discover((lin) => vm.mem[lin], env, ip);
  const prog = OPT.build(reg, { passes: a.passes, env, vm });
  const st = {};
  const enter = await W.makeEnter(vm, prog, a.engine, st);
  return { prog, st, enter, built: coveredBytes(vm, reg, env) };
}

// L1 with what a DosSession does at a self-modify break (dos-loop.js step):
// a rewritten operand repaired in place, else the range invalidated. Standing
// at a head, the arm's program runs (built or rebuilt first when needed,
// o.policy 'rebuild'), or with o.policy 'l1' a stale head is left to L1.
async function runFixed(vm, cache, budget, a, heads, o) {
  let left = budget, why = 'budget', entries = 0, builds = 0, rebuilds = 0, handbacks = 0, smcs = 0, stale = 0, buildNs = 0;
  const want = new Set(heads);
  for (;;) {
    if (left < 0) break;
    if (vm.get('cs') === STUB_SEG) { why = 'int'; break; }
    const env = H.envOf(vm);
    const ip = vm.raw('gip') >>> 0;
    if (a.engine !== 'l1' && want.has(keyOf(env, ip))) {
      const k = keyOf(env, ip);
      let p = a.progs.get(k), go = true;
      if (p && !current(vm, p.built)) {
        stale++;
        if (o.policy !== 'rebuild' || rebuilds >= o.maxRebuilds) go = false; else p = null;
        if (go) rebuilds++;
      }
      if (go && !p) {
        const t0 = process.hrtime.bigint();
        try { p = await buildAt(vm, a, env, ip); } catch (err) { p = { error: err.message }; }
        buildNs += Number(process.hrtime.bigint() - t0);
        builds++;
        a.progs.set(k, p);
      }
      if (go && p.enter) {
        if (p.st.install) p.st.install();
        left = p.enter(vm, left);
        entries++;
        if (repair(vm, cache)) smcs++;
        const env2 = H.envOf(vm);
        // Back at the head with nothing run: the program declined; L1 runs it.
        if (!(env2.codeBase === env.codeBase && (vm.raw('gip') >>> 0) === ip)) continue;
      }
    }
    const entry = cache.entryFor(vm.get('cs'), ip, env.codeBase, env.mask, env.d32, env.ip32);
    vm.exports.run(entry, left);
    left = vm.raw('left') | 0;
    vm.set('exitwhy', 0);
    if (repair(vm, cache)) smcs++;
    if (++handbacks > 2000000) { why = 'handbacks'; break; }
  }
  const bails = [...a.progs.values()].reduce((s, p) => s + ((p.st && p.st.bails) || 0), 0);
  return { left, why, entries, builds, rebuilds, stale, handbacks, smcs, bails, buildNs };
}

function repair(vm, cache) {
  const kind = vm.raw('smc');
  if (!kind) return false;
  vm.set('smc', 0);
  if (kind === 2) {
    const lo = vm.exports.get_smclo() >>> 0, hi = vm.exports.get_smchi() >>> 0;
    if (cache.repairOperands(lo, hi)) { if (cache.volList.length) vm.set('rtop', 0); } else {
      if (cache.noteSmc(lo, hi)) vm.set('rtop', 0);
      cache.invalidateRange(lo, hi);
    }
    cache.siteRange.set(((vm.exports.get_csb() + vm.get('gip')) & 0xFFFFF) >>> 0, [lo, hi]);
  }
  return true;
}

async function main() {
  const files = String(arg('snap', '')).split(',').filter(Boolean);
  if (!files.length) throw new Error('--snap=FILE.snap.gz[,...]');
  const o = {
    engines: String(arg('engines', 'l1,e1,straight')).split(','),
    configs: String(arg('configs', 'all')).split(','),
    steps: num(arg('steps', '400k')), reps: num(arg('reps', 5)),
    with: String(arg('with', '')).split(',').filter(Boolean), dump: arg('dump', null),
    policy: arg('policy', 'rebuild'), maxRebuilds: num(arg('max-rebuilds', 1e9)),
  };
  const out = [];
  for (const f of files) {
    let r;
    try { r = await one(f, o); } catch (err) { r = { snap: path.basename(f), error: err.stack.split('\n').slice(0, 3).join(' | ') }; }
    out.push(r);
    console.log(`== ${r.snap} ${r.key || ''} body=${r.body || '?'} ${r.error || ''}`);
    for (const x of r.rows || []) {
      console.log(`  ${x.arm.padEnd(22)} ${x.error ? x.error
        : `${x.ns.toFixed(2)} ns/insn x${x.x.toFixed(2)} cpu x${x.xCpu.toFixed(2)} steps=${x.steps} ${x.why}`
        + ` ent=${x.entries} builds=${x.builds} reb=${x.rebuilds} stale=${x.stale} hb=${x.handbacks} smc=${x.smcs} bails=${x.bails}`
        + ` exact=${x.exact}${x.exact ? '' : ` [${x.diff.join('; ')}]`} buildMs/rep=${x.buildMs.toFixed(1)}`
        + ` first=${x.firstBuildMs !== undefined ? x.firstBuildMs.toFixed(1) : '-'}ms${x.watBytes ? ` wat=${x.watBytes}` : ''}`}`);
    }
  }
  if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify({ o, out }, null, 1));
}

main().catch((e) => { console.error(e.stack); process.exit(1); });
