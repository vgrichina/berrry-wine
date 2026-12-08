#!/usr/bin/env node
'use strict';
// tl;dr: where does a guest's call-heavy / interpreter code spend its work,
// and which generic speedup would take it? One window, two runs of it:
//
//   nou = run.js --no-uop --edge-hist --handler-hist-thread=0 --hist-json=NOU.json
//         --hist-json-blocks=0          (guest-exact block entries + edges)
//   cen = run.js --uop-census --handler-hist-thread=0 --hist-json=CEN.json
//         --hist-json-blocks=0          (blocks the uop tier left threaded),
//         then node tools/uop-census.js CEN.log --hist=CEN.json --json > CEN.census.json
//
//   node tools/interp-census.js --nou=NOU.json [--cen=CEN.json --census=CEN.census.json]
//        --pe-dir=DIR [--exe=FILE] [--exe-base=0x400000] [--top=N] [--json=OUT]
//
// Every hot block is decoded from the PE files (to its first control
// transfer) and weighed by its entries, so all shares are of guest
// instructions in the window. Reported:
//
//   threaded   instructions the uop tier left threaded (cen) against all
//              instructions (nou), split by the uop verdict on the function
//              each block belongs to, with the top refused functions;
//   B1         Delphi/MSVC SEH frame enter/leave (fs:[r] writes), lock'ed
//              RMWs (LStr refcounts), and the calls into the hottest callees
//              (RTL helpers show up here by entry address);
//   B2         per function (static CFG from each call target to its rets,
//              calls not followed): instructions per entry, calls per entry,
//              direct recursion, SEH frames, threaded share;
//   B4         data-dependent dispatch sites from the edge histogram:
//              compare chains (connected blocks of cmp/sub/dec/test + jcc on
//              one selector) and jump tables, and indirect calls/jumps: their
//              exit-target distribution (top-1 = monomorphic inline-cache hit
//              rate), blocks walked per traversal.
// The memory side of B3 (are the selector's data pages written?) needs a
// page-watch run (test/run.js B:page-watch); this tool names the sites.

const fs = require('fs');
const path = require('path');
const { readHist, makeAttributor } = require('./hist-blocks');
const { disasmAt } = require('./disasm');
const { readPE } = require('../lib/pe');

const argv = process.argv.slice(2);
const flag = (n, d) => { const a = argv.find(x => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const TOP = parseInt(flag('top', '20'), 10);
const EXE_BASE = parseInt(flag('exe-base', '0x400000'), 16) >>> 0;
const PE_DIR = flag('pe-dir', null);
const EXE = flag('exe', null);
const hex = v => '0x' + (v >>> 0).toString(16);
const pct = (a, b) => b ? (100 * a / b).toFixed(1) + '%' : '-';

const nou = readHist(flag('nou'));
const cen = flag('cen') ? readHist(flag('cen')) : null;
const census = flag('census') ? JSON.parse(fs.readFileSync(flag('census'), 'utf8')) : null;
const attribute = makeAttributor(nou, EXE_BASE);

// ---- PE access ---------------------------------------------------------------
const peCache = new Map();
function peFor(name) {
  if (peCache.has(name)) return peCache.get(name);
  let pe = null;
  if (name === 'exe' && EXE) pe = readPE(EXE);
  else if (PE_DIR) {
    // --pe-dir=A,B: the app's own directory first, then the system DLLs
    const want = name.toLowerCase();
    for (const dir of PE_DIR.split(',')) {
      const f = fs.readdirSync(dir).find(x => x.toLowerCase() === want);
      if (f) { try { pe = readPE(path.join(dir, f)); break; } catch (_) { pe = null; } }
    }
  }
  peCache.set(name, pe);
  return pe;
}

// ---- decode ------------------------------------------------------------------
// One instruction: { a (runtime addr), len, t (text) }. A "block" runs to its
// first control transfer, as the threaded decoder's blocks do (it also ends
// blocks at a size limit, which only splits a run in two).
const LINE = /^\s*([0-9a-f]+)\s+((?:[0-9a-f]{2} )+)\s*(.*)$/i;
const CT = /^(j[a-z]+|call|ret|retn|retf|loop[a-z]*|int|iret[a-z]*|hlt|ud2)\b/;
const insnCache = new Map();
function decodeAt(addr, n) {
  const at = attribute(addr);
  const pe = peFor(at.name);
  if (!pe) return null;
  const off = pe.va2off(at.va);
  if (off == null || off < 0) return null;
  let lines;
  try { lines = disasmAt(pe.buf, off, at.va, n); } catch (_) { return null; }
  const out = [];
  for (const l of lines) {
    const m = LINE.exec(l);
    if (!m) break;
    const len = m[2].trim().split(' ').length;
    const t = m[3].trim().replace(/\s+/g, ' ');
    if (/decode error|\?\?/.test(t)) break;
    out.push({ a: (addr + (parseInt(m[1], 16) - at.va)) >>> 0, len, t, va: parseInt(m[1], 16) >>> 0 });
  }
  return out;
}
function mnem(t) { return t.replace(/^(fs|gs|es|ds|ss|cs|lock|rep[a-z]*): ?/, '').split(' ')[0]; }
function block(addr) {
  if (insnCache.has(addr)) return insnCache.get(addr);
  const ins = decodeAt(addr, 64) || [];
  const out = [];
  for (const i of ins) { out.push(i); if (CT.test(mnem(i.t))) break; }
  insnCache.set(addr, out);
  return out;
}
const target = t => { const m = /^(?:call|j[a-z]+)(?: short| near)? (0x[0-9a-f]+)$/.exec(t); return m ? parseInt(m[1], 16) >>> 0 : null; };
const isRet = t => /^ret/.test(mnem(t));
const isJcc = t => /^j(?!mp)[a-z]+ /.test(t);
const isJmp = t => /^jmp /.test(t);
const isCall = t => /^call /.test(t);
const toRuntime = (blockAddr, insn, va) => (insn.a + (va - insn.va)) >>> 0;

// ---- the window --------------------------------------------------------------
const hitsN = new Map(nou.blocks.map(([h, n]) => [parseInt(h, 16) >>> 0, n]));
const hitsC = cen ? new Map(cen.blocks.map(([h, n]) => [parseInt(h, 16) >>> 0, n])) : new Map();
let totI = 0, totB = 0, undecoded = 0;
for (const [a, n] of hitsN) {
  const b = block(a);
  if (!b.length) { undecoded += n; continue; }
  totI += n * b.length; totB += n;
}
let thrI = 0, thrB = 0;
for (const [a, n] of hitsC) { const b = block(a); thrI += n * b.length; thrB += n; }

// ---- functions ---------------------------------------------------------------
// Entries: direct call targets inside hot blocks, plus indirect-call targets
// the edge histogram saw. Body: blocks reachable from the entry through
// jcc/jmp/fallthrough (calls step over), up to 4000 instructions.
const edges = (nou.edges || []).map(([f, t, n]) => [parseInt(f, 16) >>> 0, parseInt(t, 16) >>> 0, n]);
const succ = new Map();
for (const [f, t, n] of edges) { if (!succ.has(f)) succ.set(f, []); succ.get(f).push([t, n]); }
const entries = new Map(); // entry -> calls into it (weighted)
for (const [a, n] of hitsN) {
  const b = block(a);
  const last = b[b.length - 1];
  if (!last || !isCall(last.t)) continue;
  const tv = target(last.t);
  if (tv != null) {
    const ta = toRuntime(a, last, tv);
    entries.set(ta, (entries.get(ta) || 0) + n);
  } else {
    for (const [t, m] of succ.get(a) || []) entries.set(t, (entries.get(t) || 0) + m);
  }
}
const funcOf = new Map(); // block addr -> entry (first claim wins, hottest entries first)
const funcs = [];
const sortedEntries = [...entries.entries()].sort((x, y) => y[1] - x[1]);
for (const [e, calls] of sortedEntries) {
  if (!hitsN.has(e)) continue;
  const f = { e, calls, blocks: new Set(), insns: 0, I: 0, B: 0, thrI: 0, callsOut: 0, callsSelf: 0, callees: new Map(),
    seh: 0, rets: 0, truncated: false };
  const q = [e];
  const seen = new Set();
  let budget = 4000;
  while (q.length) {
    const a = q.pop();
    if (seen.has(a)) continue;
    seen.add(a);
    const b = block(a);
    if (!b.length) continue;
    budget -= b.length;
    if (budget < 0) { f.truncated = true; break; }
    f.blocks.add(a);
    const last = b[b.length - 1];
    const next = (last.a + last.len) >>> 0;
    if (isRet(last.t)) continue;
    if (isCall(last.t) || isJcc(last.t)) q.push(next);
    const tv = target(last.t);
    if (tv != null && !isCall(last.t)) q.push(toRuntime(a, last, tv));
    if (!CT.test(mnem(last.t))) q.push(next); // block split by length
  }
  for (const a of f.blocks) {
    const n = hitsN.get(a) || 0;
    const b = block(a);
    if (!funcOf.has(a)) funcOf.set(a, e);
    f.I += n * b.length; f.B += n; f.thrI += (hitsC.get(a) || 0) * b.length;
    const last = b[b.length - 1];
    if (isCall(last.t)) {
      f.callsOut += n;
      const tv = target(last.t);
      const ta = tv != null ? toRuntime(a, last, tv) : null;
      if (ta === e) f.callsSelf += n;
      const key = ta != null ? ta : 'indirect';
      f.callees.set(key, (f.callees.get(key) || 0) + n);
    }
    if (isRet(last.t)) f.rets += n;
    for (const i of b) if (/^fs: mov \[[a-z0-9+x-]+\], esp$/.test(i.t)) f.seh += n;
  }
  funcs.push(f);
}
const fByE = new Map(funcs.map(f => [f.e, f]));
// Mutual recursion: an entry reachable from itself in the hot call graph.
for (const f of funcs) {
  const seen = new Set();
  const st = [...f.callees.keys()].filter(k => k !== 'indirect');
  let rec = false;
  while (st.length && !rec) {
    const c = st.pop();
    if (c === f.e) { rec = true; break; }
    if (seen.has(c) || !fByE.has(c)) continue;
    seen.add(c);
    for (const k of fByE.get(c).callees.keys()) if (k !== 'indirect') st.push(k);
  }
  f.recursive = rec;
}

// ---- uop verdicts per function ------------------------------------------------
const headV = new Map();
const unsupBy = new Map();
if (census) {
  for (const h of census.heads) {
    const v = h.live ? 'live' : (h.poor && h.poor.length) ? 'poor'
      : Object.keys(h.declines || {}).length ? `declined:${h.last}` : h.installs ? 'installed' : (h.last || 'seen');
    headV.set(h.eip >>> 0, v);
    if (h.unsup && h.unsup.length) unsupBy.set(h.eip >>> 0, h.unsup);
  }
}
const thrByVerdict = {};
const thrByFunc = new Map();
for (const [a, n] of hitsC) {
  const b = block(a);
  const w = n * b.length;
  const e = funcOf.get(a);
  const v = headV.get(a) || (e != null && headV.get(e)) || 'no-verdict';
  thrByVerdict[v] = (thrByVerdict[v] || 0) + w;
  const k = e != null ? e : 'unattributed';
  thrByFunc.set(k, (thrByFunc.get(k) || 0) + w);
}

// ---- B1 idioms -----------------------------------------------------------------
const idi = { sehEnter: 0, sehLeave: 0, fsOther: 0, lock: 0, sehEnterI: 0, sehLeaveI: 0, push: 0, pop: 0,
  call: 0, ret: 0, callInd: 0, x87: 0 };
const sehSites = new Map();
for (const [a, n] of hitsN) {
  const b = block(a);
  b.forEach((i, k) => {
    const t = i.t;
    if (/^fs: mov \[[^\]]+\], esp$/.test(t)) {
      idi.sehEnter += n;
      // enter idiom: [xor eax,eax;] push ebp; push imm; fs: push [eax]; fs: mov [eax], esp
      let m = 1;
      if (k >= 1 && /^fs: push /.test(b[k - 1].t)) m++;
      if (k >= 2 && /^push 0x/.test(b[k - 2].t)) m++;
      if (k >= 3 && /^push ebp$/.test(b[k - 3].t)) m++;
      if (k >= 4 && /^xor eax, eax$/.test(b[k - 4].t)) m++;
      idi.sehEnterI += n * m;
      sehSites.set(a, (sehSites.get(a) || 0) + n);
    } else if (/^fs: mov \[[^\]]+\], e[a-z]+$/.test(t) || /^fs: pop /.test(t)) {
      idi.sehLeave += n;
      // leave idiom: xor eax,eax; pop edx; pop ecx; pop ecx; fs: mov [eax], edx
      let m = 1;
      for (let j = k - 1; j >= Math.max(0, k - 4); j--) if (/^(pop e[a-z]x|xor eax, eax)$/.test(b[j].t)) m++; else break;
      idi.sehLeaveI += n * m;
    } else if (/^fs: /.test(t)) idi.fsOther += n;
    if (/^lock/.test(t)) idi.lock += n;
    const mm = mnem(t);
    if (mm === 'push' || mm === 'pushad') idi.push += n;
    if (mm === 'pop' || mm === 'popad') idi.pop += n;
    if (mm === 'call') { idi.call += n; if (target(t) == null) idi.callInd += n; }
    if (/^ret/.test(mm)) idi.ret += n;
    if (/^f[a-z]+/.test(mm) && mm !== 'fs:') idi.x87 += n;
  });
}

// ---- B4 dispatch sites ---------------------------------------------------------
// Selector block: everything but the final jcc is a compare-like op on one
// operand (cmp/sub/add/dec/inc/test/and with an immediate or itself), plus at
// most one load of that operand from memory.
function selectorOf(b) {
  if (!b.length) return null;
  const last = b[b.length - 1];
  if (/^jmp (dword )?\[.*\*4/.test(last.t) || /^jmp (dword )?\[e[a-z]+\*4/.test(last.t)) return 'table';
  if (!isJcc(last.t)) return null;
  let sel = null;
  for (let k = 0; k < b.length - 1; k++) {
    const t = b[k].t;
    let m = /^(cmp|sub|add|and|test)(?: dword| byte| word)? ([a-z]+|\[[^\]]+\]), (0x[0-9a-f]+|-0x[0-9a-f]+|\d+|[a-z]+)$/.exec(t);
    if (m && (m[1] !== 'test' || /^0x|^\d/.test(m[3]) || m[3] === m[2])) { if (sel && sel !== m[2]) return null; sel = m[2]; continue; }
    m = /^(dec|inc)(?: dword)? ([a-z]+)$/.exec(t);
    if (m) { if (sel && sel !== m[2]) return null; sel = m[2]; continue; }
    m = /^mov(?:zx|sx)? ([a-z]+), (?:byte |word |dword )?(\[[^\]]+\])$/.exec(t);
    if (m && k === 0) { sel = m[1]; continue; }
    return null;
  }
  return sel;
}
const selBlocks = new Map();
for (const [a] of hitsN) { const s = selectorOf(block(a)); if (s) selBlocks.set(a, s); }
const parent = new Map();
const find = x => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
for (const a of selBlocks.keys()) parent.set(a, a);
for (const [f, t] of edges) if (selBlocks.has(f) && selBlocks.has(t)) {
  // a chain is one selector; a jump table joins the chain that range-checks it
  const sf = selBlocks.get(f), st = selBlocks.get(t);
  if (sf === st || sf === 'table' || st === 'table') parent.set(find(f), find(t));
}
const sites = new Map();
for (const a of selBlocks.keys()) {
  const r = find(a);
  if (!sites.has(r)) sites.set(r, { blocks: new Set(), entries: 0, exits: new Map(), walked: 0, sel: selBlocks.get(a) });
  sites.get(r).blocks.add(a);
}
for (const s of sites.values()) for (const a of s.blocks) s.walked += hitsN.get(a) || 0;
for (const [f, t, n] of edges) {
  const fi = selBlocks.has(f) ? sites.get(find(f)) : null;
  const ti = selBlocks.has(t) ? sites.get(find(t)) : null;
  if (ti && fi !== ti) ti.entries += n;
  if (fi && fi !== ti) fi.exits.set(t, (fi.exits.get(t) || 0) + n);
}
// Indirect transfers: call/jmp through a register or memory.
const indir = [];
for (const [a] of hitsN) {
  const b = block(a);
  const last = b[b.length - 1];
  if (!last || selBlocks.get(a) === 'table') continue;
  if (!/^(call|jmp) /.test(last.t) || target(last.t) != null) continue;
  // A call's return address shows up as an edge too when the callee ran as
  // a native op (API thunk, fold) and returned without a guest block: that
  // is not a target of the site.
  const ret = isCall(last.t) ? (last.a + last.len) >>> 0 : null;
  const ex = new Map();
  for (const [t, n] of succ.get(a) || []) if (t !== ret) ex.set(t, (ex.get(t) || 0) + n);
  indir.push({ a, t: last.t, exits: ex, entries: [...ex.values()].reduce((x, y) => x + y, 0) });
}
function dist(m) {
  const v = [...m.values()].sort((x, y) => y - x);
  const tot = v.reduce((x, y) => x + y, 0) || 1;
  const H = -v.reduce((h, c) => h + (c / tot) * Math.log2(c / tot), 0);
  return { n: v.length, top1: v[0] / tot || 0, top2: (v[0] + (v[1] || 0)) / tot || 0,
    top4: v.slice(0, 4).reduce((x, y) => x + y, 0) / tot || 0, H };
}
const siteRows = [...sites.entries()].map(([r, s]) => ({ r, ...s, d: dist(s.exits) }))
  .filter(s => s.entries > 0 && (s.blocks.size > 1 || s.sel === 'table' || s.exits.size > 2))
  .sort((x, y) => y.walked - x.walked);
const indRows = indir.map(x => ({ ...x, d: dist(x.exits) })).filter(x => x.entries > 0).sort((x, y) => y.entries - x.entries);

// ---- report --------------------------------------------------------------------
const where = a => { const t = attribute(a); return t.name === '?' ? hex(a) : `${t.name}+${hex(t.va)}`; };
const out = [];
const say = s => out.push(s);
say(`window ${nou.window ? `${nou.window.start}..${nou.window.stop}` : '?'}: ${totB} block entries, ${totI} guest insns ` +
  `(${pct(undecoded, totB + undecoded)} entries undecoded), edges ${edges.length} (drops ${nou.edgeDrops || 0})`);
if (cen) {
  say(`threaded (uop on): ${thrB} block entries, ${thrI} insns = ${pct(thrI, totI)} of the window's insns ` +
    `(uop blocks ${cen.uop ? cen.uop.blocks : '?'}, enters ${cen.uop ? cen.uop.enters : '?'})`);
  say('threaded insns by uop verdict on the block, else on its function entry:');
  for (const [v, w] of Object.entries(thrByVerdict).sort((a, b) => b[1] - a[1])) say(`  ${v.padEnd(28)} ${pct(w, thrI).padStart(6)} of threaded, ${pct(w, totI).padStart(6)} of all`);
}
say(`\nB1 idioms (per 1M guest insns / share of insns):`);
const per = n => (1e6 * n / totI).toFixed(1);
say(`  SEH enter (fs:[r] <- esp)   ${idi.sehEnter} = ${per(idi.sehEnter)}/M, idiom insns ${pct(idi.sehEnterI, totI)}`);
say(`  SEH leave (fs:[r] <- r)     ${idi.sehLeave} = ${per(idi.sehLeave)}/M, idiom insns ${pct(idi.sehLeaveI, totI)}`);
say(`  other fs: accesses          ${idi.fsOther}`);
say(`  lock'ed RMW                 ${idi.lock} = ${per(idi.lock)}/M`);
say(`  calls ${idi.call} (${per(idi.call)}/M, indirect ${idi.callInd}), rets ${idi.ret}, push ${pct(idi.push, totI)}, pop ${pct(idi.pop, totI)}, x87 ${pct(idi.x87, totI)}`);
say(`\nhottest callees (calls into them; insns/entry over their static body):`);
for (const f of funcs.slice().sort((a, b) => b.calls - a.calls).slice(0, TOP)) {
  say(`  ${String(f.calls).padStart(9)}  ${where(f.e).padEnd(22)} ${(f.I / Math.max(1, f.calls)).toFixed(1).padStart(7)} insn/call  ` +
    `${pct(f.I, totI).padStart(6)} of insns  calls-out/entry ${(f.callsOut / Math.max(1, f.calls)).toFixed(2)}  seh ${f.seh}` +
    `${f.recursive ? '  RECURSIVE' : ''}  ${headV.get(f.e) || ''}`);
}
say(`\nB2 functions by threaded insns (cen) — what a function trace from the entry would cover:`);
const fr = funcs.slice().sort((a, b) => b.thrI - a.thrI || b.I - a.I).slice(0, TOP);
for (const f of fr) {
  const u = unsupBy.get(f.e);
  say(`  ${where(f.e).padEnd(22)} thr ${pct(f.thrI, thrI || 1).padStart(6)} of threaded, all ${pct(f.I, totI).padStart(6)}; ` +
    `${(f.I / Math.max(1, f.calls)).toFixed(0)} insn/entry, ${(f.callsOut / Math.max(1, f.calls)).toFixed(2)} calls/entry` +
    `${f.callsSelf ? `, self-calls ${f.callsSelf}` : ''}${f.recursive ? ', RECURSIVE' : ''}${f.seh ? `, seh ${f.seh}` : ''}` +
    `${f.truncated ? ', body>4000' : ''}  [${headV.get(f.e) || 'no-verdict'}]` +
    (u ? `  unsup: ${u.slice(0, 3).map(([a, x]) => `${where(a)} why=${x.why}`).join(' ')}` : ''));
}
const unattrib = thrByFunc.get('unattributed') || 0;
say(`  threaded insns outside any hot callee body: ${pct(unattrib, thrI || 1)}`);
say(`\nB4 compare-chain / jump-table sites (walked = block entries spent in the site):`);
let wSum = 0, wMono = 0, wTop2 = 0, walkedAll = 0, entAll = 0;
for (const s of siteRows) { walkedAll += s.walked; entAll += s.entries; wSum += s.entries; wMono += s.entries * s.d.top1; wTop2 += s.entries * s.d.top2; }
say(`  ${siteRows.length} sites, ${pct(walkedAll, totB)} of block entries, ${(walkedAll / Math.max(1, entAll)).toFixed(2)} blocks per traversal; ` +
  `entry-weighted top-1 ${pct(wMono, wSum)}, top-2 ${pct(wTop2, wSum)}`);
for (const s of siteRows.slice(0, TOP)) {
  say(`  ${where(s.r).padEnd(22)} sel=${String(s.sel).padEnd(14)} blocks ${String(s.blocks.size).padStart(3)} ` +
    `entries ${String(s.entries).padStart(9)} walked ${pct(s.walked, totB).padStart(6)} (${(s.walked / s.entries).toFixed(2)}/trav) ` +
    `targets ${s.d.n} top1 ${pct(s.d.top1, 1)} top2 ${pct(s.d.top2, 1)} top4 ${pct(s.d.top4, 1)} H=${s.d.H.toFixed(2)}`);
}
let iSum = 0, iMono = 0;
for (const x of indRows) { iSum += x.entries; iMono += x.entries * x.d.top1; }
say(`\nB4 indirect call/jmp sites: ${indRows.length}, ${iSum} transfers (${per(iSum)}/M insns), entry-weighted top-1 ${pct(iMono, iSum)}`);
for (const x of indRows.slice(0, Math.min(TOP, 12))) {
  say(`  ${where(x.a).padEnd(22)} ${x.t.padEnd(28)} ${String(x.entries).padStart(9)}  targets ${x.d.n} top1 ${pct(x.d.top1, 1)} top4 ${pct(x.d.top4, 1)}`);
}
const summary = {
  window: nou.window, blocks: totB, insns: totI, thrBlocks: thrB, thrInsns: thrI, thrShare: thrI / totI,
  thrByVerdict, idioms: idi, perM: Object.fromEntries(Object.entries(idi).map(([k, v]) => [k, 1e6 * v / totI])),
  sehInsnShare: (idi.sehEnterI + idi.sehLeaveI) / totI,
  b4: { sites: siteRows.length, walkedShare: walkedAll / totB, blocksPerTraversal: walkedAll / Math.max(1, entAll),
    top1: wMono / Math.max(1, wSum), top2: wTop2 / Math.max(1, wSum),
    top: siteRows.slice(0, TOP).map(s => ({ site: where(s.r), sel: s.sel, blocks: s.blocks.size, entries: s.entries,
      walked: s.walked, ...s.d })) },
  indirect: { sites: indRows.length, transfers: iSum, top1: iMono / Math.max(1, iSum),
    top: indRows.slice(0, TOP).map(x => ({ site: where(x.a), t: x.t, entries: x.entries, ...x.d })) },
  funcs: fr.map(f => ({ entry: where(f.e), calls: f.calls, insns: f.I, thrInsns: f.thrI, insnPerEntry: f.I / Math.max(1, f.calls),
    callsPerEntry: f.callsOut / Math.max(1, f.calls), selfCalls: f.callsSelf, recursive: f.recursive, seh: f.seh,
    verdict: headV.get(f.e) || 'no-verdict', unsup: (unsupBy.get(f.e) || []).map(([a, x]) => ({ at: where(a), ...x })) })),
  callees: funcs.slice().sort((a, b) => b.calls - a.calls).slice(0, TOP).map(f => ({ entry: where(f.e), calls: f.calls,
    insnPerCall: f.I / Math.max(1, f.calls), share: f.I / totI, recursive: f.recursive })),
};
console.log(out.join('\n'));
if (flag('json')) fs.writeFileSync(flag('json'), JSON.stringify(summary, null, 1));
