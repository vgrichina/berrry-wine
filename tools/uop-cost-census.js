#!/usr/bin/env node
'use strict';
// Wasm memory operations and dependent-load chain depth per micro-op arm of
// the uop engine's dispatch loop (07d $uop_fast and its copies), read from the
// COMPILED module, optionally weighted by a dynamic op mix.
//
//   node tools/uop-cost-census.js [--wasm=build/wine-assembly.wasm] [--func=$uop_fast_nh]
//        [--combined=build/combined.wat] [--mix=census.json] [--hist=hist.json] [--ops=13,17] [--json=OUT] [--top=N]
//
// How an arm is found: the dispatch is `block`*N, `br_table`, and the code
// after the k-th innermost block's `end` up to the next block's `end` is the
// arm of every op whose br_table entry is k. Entries that name an enclosing
// non-arm label ($svc, $miss) are reported as that label.
//
// Per arm (straight-line, `if`/`else` folded to the costlier side, a `loop`
// body counted once):
//   mem    every load/store, memory.copy/fill counted as one
//   field  loads whose address is `local.get` of the loop's pc param (the
//          micro-op's operand words, docs/uop-tier-design.md 3)
//   gget   global.get (not memory in wasm, but Ion/TurboFan keep a few in the
//          instance and most behind one load, so it is shown apart)
//   --with-head charges the dispatch head (op load; any local it sets) to
//          every arm, so the op word and anything the head preloads count.
//   depth  the longest chain of memory ops each feeding the next one's
//          address or value, through locals, from the arm's start (pc's
//          loads are depth 1)
//
// --mix takes the JSON of scratch/runs/20261208-uop-engine-profile's census
// (opMix: [id, name, count, pct]); --hist a run.js --hist-json file
// (uop_hist counts: {uop: {id: count}} or [count...]). With either, the
// report adds the dynamic mean per executed op.
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const arg = (n, d) => { const h = process.argv.find(a => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : d; };
const WASM = arg('wasm', path.join(ROOT, 'build', 'wine-assembly.wasm'));
const FUNC = arg('func', '$uop_fast');
const TOP = +arg('top', 25);

const MEMOPS = /^(?:[if](?:32|64)\.(?:load|store)\w*|v128\.(?:load|store)\w*|memory\.(?:copy|fill))\b/;
const LOADS = /^(?:[if](?:32|64)\.load\w*|v128\.load\w*)\b/;

async function disasm(file, name) {
  const wabt = await require('wabt')();
  const m = wabt.readWasm(fs.readFileSync(file), { readDebugNames: true, mutable_globals: true, sat_float_to_int: true,
    sign_extension: true, simd: true, threads: true, multi_value: true, tail_call: true, bulk_memory: true, reference_types: true });
  m.generateNames();
  m.applyNames();
  const text = m.toText({ foldExprs: false, inlineExport: false });
  m.destroy();
  let at = text.indexOf(`(func ${name} `);
  if (at < 0) {
    // no name section: the index from combined.wat (tools/func-index.js)
    const r = require('child_process').spawnSync(process.execPath, [path.join(ROOT, 'tools', 'func-index.js'), `--name=${name}`,
      ...(arg('combined') ? [`--combined=${arg('combined')}`] : [])], { encoding: 'utf8' });
    const n = (r.stdout.match(/function #(\d+)/) || [])[1];
    if (n) at = text.indexOf(`(func $f${n} `);
  }
  if (at < 0) throw Error(`no function ${name} in ${file}`);
  const end = text.indexOf('\n  (func ', at + 1);
  return text.slice(at, end < 0 ? undefined : end).split('\n').map(l => l.trim()).filter(Boolean);
}

// The function's lines -> {arms: Map(label -> lines), table: [label per op]}.
function split(lines) {
  const bt = lines.findIndex(l => l.startsWith('br_table'));
  if (bt < 0) throw Error('no br_table');
  // The blocks opened before the br_table, innermost last.
  const opened = [];
  for (let i = 0; i < bt; i++) {
    const l = lines[i];
    if (/^(block|loop|if)\b/.test(l)) opened.push({ i, kind: l.split(/\s/)[0], label: (l.match(/^(?:block|loop|if)\s+(\$\S+)/) || [])[1] });
    else if (l === 'end' || l.startsWith('end ')) opened.pop();
  }
  const targets = lines[bt].replace(/^br_table\s+/, '').split(/\s+/).filter(t => t && !t.startsWith('(;'));
  // Arm k: after the end of the block at depth k (opened[len-1-k]) until the
  // end of the block at depth k+1. Walk forward tracking depth.
  const arms = new Map();
  let depth = 0, k = 0, cur = [];
  const bodyStart = bt + 1;
  for (let i = bodyStart; i < lines.length && k < opened.length; i++) {
    const l = lines[i];
    if (/^(block|loop|if)\b/.test(l)) { depth++; cur.push(l); continue; }
    if (l === 'end' || l.startsWith('end ')) {
      if (depth === 0) {
        const blk = opened[opened.length - 1 - k];
        if (k > 0) arms.set(k - 1, { lines: cur, label: opened[opened.length - k].label });
        cur = [];
        k++;
        if (blk.kind === 'loop') break;
        continue;
      }
      depth--; cur.push(l); continue;
    }
    cur.push(l);
  }
  const names = opened.slice().reverse().map(o => o.label || `@${o.kind}`);
  const table = targets.map(t => {
    const n = /^\d+$/.test(t) ? +t : names.indexOf(t);
    return n;
  });
  // The dispatch head: what runs after the innermost arm block opens and
  // before the br_table: the op load (docs/uop-tier-design.md §29's variants
  // tee an i64 there that the arms then read word 1 from).
  let h0 = bt; while (h0 > 0 && !/^(block|loop|if)\b/.test(lines[h0 - 1])) h0--;
  const head = lines.slice(h0, bt);
  return { arms, table, names, head };
}

// Cost of a straight-line arm: counts and the longest memory chain.
function cost(lines, pcName) {
  const stack = []; // depth of each value
  const loc = new Map();
  const frames = [];
  let c = { mem: 0, field: 0, gget: 0, depth: 0, calls: 0 };
  const pop = (n) => { let d = 0; for (let i = 0; i < n; i++) d = Math.max(d, stack.pop() || 0); return d; };
  for (const l of lines) {
    const op = l.split(/\s/)[0];
    if (op === 'if') { pop(1); frames.push({ kind: 'if', at: { ...c }, saved: null, sp: stack.length }); c = { ...c }; continue; }
    if (op === 'block' || op === 'loop') { frames.push({ kind: op }); continue; }
    if (op === 'else') { const f = frames[frames.length - 1]; f.saved = c; c = { ...f.at }; stack.length = f.sp; continue; }
    if (op === 'end') {
      const f = frames.pop();
      if (f && f.kind === 'if' && f.saved) for (const k of Object.keys(c)) c[k] = Math.max(c[k], f.saved[k]);
      continue;
    }
    if (op === 'local.get') { const n = l.split(/\s+/)[1]; stack.push(n === pcName ? -1 : (loc.get(n) || 0)); continue; }
    if (op === 'local.set' || op === 'local.tee') { const n = l.split(/\s+/)[1]; const d = stack.pop() || 0; loc.set(n, Math.max(0, d)); if (op === 'local.tee') stack.push(d); continue; }
    if (op === 'global.get') { c.gget++; stack.push(0); continue; }
    if (op === 'global.set') { pop(1); continue; }
    if (/^[if](32|64)\.const$/.test(op) || op === 'v128.const') { stack.push(0); continue; }
    if (MEMOPS.test(op)) {
      c.mem++;
      if (LOADS.test(op)) {
        const a = stack.pop();
        if (a === -1) c.field++;
        const d = Math.max(0, a === undefined ? 0 : a) + 1;
        c.depth = Math.max(c.depth, d);
        stack.push(d);
      } else if (op.startsWith('memory.')) { const d = pop(3) + 1; c.depth = Math.max(c.depth, d); }
      else { const d = Math.max(0, pop(2)) + 1; c.depth = Math.max(c.depth, d); }
      continue;
    }
    if (op.startsWith('call')) { c.calls++; stack.length = 0; stack.push(0); continue; }
    if (op === 'br_if') { pop(1); continue; }
    if (op === 'br' || op === 'return' || op === 'unreachable' || op === 'br_table') { continue; }
    if (op === 'drop') { stack.pop(); continue; }
    if (op === 'select') { const d = Math.max(0, pop(3)); stack.push(d); continue; }
    // Arithmetic: unary or binary by name; result depth = max of inputs.
    const unary = /\.(eqz|clz|ctz|popcnt|neg|abs|sqrt|ceil|floor|trunc|nearest|extend\w*|wrap\w*|convert\w*|demote\w*|promote\w*|reinterpret\w*|trunc_sat\w*|splat|extract_lane\w*)$/.test(op);
    const d = Math.max(0, pop(unary ? 1 : 2));
    stack.push(d);
  }
  return c;
}

function loadMix() {
  const mix = new Map();
  const m = arg('mix');
  if (m) for (const [id, name, n] of JSON.parse(fs.readFileSync(m, 'utf8')).opMix) mix.set(id, { name, n });
  const h = arg('hist');
  if (h) {
    const j = JSON.parse(fs.readFileSync(h, 'utf8'));
    const u = j.uop || j.uopHist || j;
    for (const [id, n] of Object.entries(u)) if (+n) mix.set(+id, { name: (mix.get(+id) || {}).name || '', n: (mix.get(+id) ? mix.get(+id).n : 0) + +n });
  }
  return mix;
}

module.exports = { disasm, split, cost };
if (require.main === module) (async () => {
  const lines = await disasm(WASM, FUNC);
  const pcName = (lines[0].match(/\(param (\$\S+) i32\)/) || [])[1] || '$p0';
  const { arms, table, names, head } = split(lines);
  const withHead = process.argv.includes('--with-head');
  const per = table.map((k, op) => {
    const a = arms.get(k);
    return a ? { op, ...cost(withHead ? head.concat(a.lines) : a.lines, pcName), insns: a.lines.length } : { op, via: names[k] || `#${k}` };
  });
  const mix = loadMix();
  const want = arg('ops') ? arg('ops').split(',').map(Number) : null;
  const rows = per.filter(r => !want || want.includes(r.op)).map(r => ({ ...r, name: (mix.get(r.op) || {}).name || '', n: (mix.get(r.op) || {}).n || 0 }));
  let tot = 0, mem = 0, field = 0, depth = 0, gget = 0, unknown = 0;
  for (const r of rows) {
    if (!r.n) continue;
    tot += r.n;
    if (r.via) { unknown += r.n; continue; }
    mem += r.n * r.mem; field += r.n * r.field; depth += r.n * r.depth; gget += r.n * r.gget;
  }
  const known = tot - unknown;
  const summary = mix.size ? {
    dynOps: tot, viaLabelOps: unknown,
    memPerOp: +(mem / known).toFixed(3), fieldPerOp: +(field / known).toFixed(3),
    nonFieldMemPerOp: +((mem - field) / known).toFixed(3), chainDepthPerOp: +(depth / known).toFixed(3),
    globalGetPerOp: +(gget / known).toFixed(3),
  } : null;
  const out = { wasm: path.resolve(WASM), sha256: require('crypto').createHash('sha256').update(fs.readFileSync(WASM)).digest('hex'), func: FUNC, withHead, summary, ops: rows };
  if (arg('json')) fs.writeFileSync(arg('json'), JSON.stringify(out, null, 1) + '\n');
  console.log(`${FUNC} in ${path.basename(WASM)} sha256 ${out.sha256.slice(0, 16)}`);
  if (summary) console.log(JSON.stringify(summary));
  const show = rows.filter(r => !r.via).sort((a, b) => (b.n * (b.mem || 0)) - (a.n * (a.mem || 0)) || a.op - b.op).slice(0, mix.size ? TOP : rows.length);
  console.log('op   name      dyn%   mem field gget depth insns calls');
  for (const r of show) console.log(`${String(r.op).padEnd(4)} ${r.name.padEnd(9)} ${(tot ? 100 * r.n / tot : 0).toFixed(1).padStart(5)} ${String(r.mem).padStart(5)} ${String(r.field).padStart(5)} ${String(r.gget).padStart(4)} ${String(r.depth).padStart(5)} ${String(r.insns).padStart(5)} ${String(r.calls).padStart(5)}`);
})().catch(e => { console.error(e.stack || e); process.exit(1); });
