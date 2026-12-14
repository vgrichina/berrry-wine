'use strict';
// tl;dr: dump the µop tier's live programs and a per-µop execution count over a
// batch window, for the JIT study (docs/uop-tier-design.md §41).
//
//   UOP_PROG_DUMP='out=/abs/dump.json' \
//     node --require ./tools/uop-prog-dump-preload.cjs test/run.js ... --cpu-window=1600:1700 --max-batches=1702
//
// The window is run.js's first --cpu-window, batch-aligned the way
// tools/perf-window-preload.cjs aligns perf: run.js calls process.cpuUsage()
// with no argument at the top of batch A and with one at the top of batch B,
// and nothing else calls it. At A it arms the op histogram and
// 07j's per-pc counter (uop_pcc_arm) and snapshots every live program's header;
// at B it disarms them and writes one JSON object:
//   layout   arena, reg_base, temps, mmx, ranges
//   hist     window op histogram (uop_hist_count) and stats
//   progs    every live program: addr, head, window enters/blocks (header
//            deltas; a program born in the window counts whole), nwin, the
//            raw words from code start to its window slots (hex), its guest
//            byte ranges with the bytes, and {pc offset: count} for its µops
//   orphan   counted µops whose pc lies in no live program (died in window)
// Only the main instance (thread 0) is wrapped. Needs a build with 07j.
const { isMainThread } = require('worker_threads');
const fs = require('fs');

function parse(spec) {
  const o = {};
  for (const kv of String(spec).split(';')) { const i = kv.indexOf('='); if (i > 0) o[kv.slice(0, i).trim()] = kv.slice(i + 1).trim(); }
  if (!o.out) throw new Error('UOP_PROG_DUMP needs out=FILE (window: --cpu-window=A:B)');
  return { out: o.out, maxBytes: +(o.maxBytes || 4096) };
}

function install(w) {
  let memory = null, main = null, before = null;
  const progs = (ex, dv) => {
    const arena = ex.uop_jit_layout(0) >>> 0, bytes = ex.uop_jit_layout(1) >>> 0;
    const list = [];
    for (let pc = arena; pc < arena + bytes; pc += 16) if (ex.uop_jit_live(pc)) list.push(pc);
    return list;
  };
  const hdr = (dv, pc) => ({ head: dv.getUint32(pc + 4, true), enters: dv.getUint32(pc + 16, true), blocks: dv.getUint32(pc + 20, true) });
  const sample = ex => {
    const dv = new DataView(memory.buffer);
    if (main.phase === 0) {
      main.phase = 1; main.fromRun = main.runs;
      before = new Map();
      for (const pc of progs(ex, dv)) before.set(pc, hdr(dv, pc));
      if (ex.reset_uop_hist) ex.reset_uop_hist();
      ex.set_uop_hist_enabled(1);
      main.armed = ex.uop_pcc_arm(1);
      main.spec = ex.uop_spec_arm ? ex.uop_spec_arm(1) : 0;
      return;
    }
    if (main.phase !== 1) return;
    main.phase = 2;
    ex.set_uop_hist_enabled(0); ex.uop_pcc_arm(0); if (ex.uop_spec_arm) ex.uop_spec_arm(0);
    const L = { arena: ex.uop_jit_layout(0) >>> 0, codeBytes: ex.uop_jit_layout(1) >>> 0, ranges: ex.uop_jit_layout(2) >>> 0,
      rangesMax: ex.uop_jit_layout(3) >>> 0, gen: ex.uop_jit_layout(4) >>> 0, temps: ex.uop_jit_layout(5) >>> 0,
      regBase: ex.uop_jit_layout(6) >>> 0, mmx: ex.uop_jit_layout(7) >>> 0 };
    // guard-hold census (07j $uop_spec_note): 12 u64 counters after the pc table
    const SPEC = ['loadN', 'loadSame', 'otherBaseN', 'otherBaseInFrame', 'indN', 'indSame', 'exitN', 'exitEspSame', 'jtblN', 'jtblSame', 'fpuFlips', 'fpuOps'];
    const spec = {};
    if (main.spec) SPEC.forEach((k, i) => { spec[k] = Number(dv.getBigUint64((ex.uop_pcc_base() >>> 0) + 0x80000 + 8 * i, true)); });
    // per-pc counts
    const pcc = new Map(); const base = ex.uop_pcc_base() >>> 0; let pccTotal = 0;
    for (let i = 0; i < 65536; i++) { const k = dv.getUint32(base + 8 * i, true); if (k) { const n = dv.getUint32(base + 8 * i + 4, true); pcc.set(k, n); pccTotal += n; } }
    const live = progs(ex, dv);
    // guest ranges per program
    const ranges = new Map();
    for (let i = 0; i < L.rangesMax; i++) {
      const e = L.ranges + 12 * i, lo = dv.getUint32(e, true), hi = dv.getUint32(e + 4, true), p = dv.getUint32(e + 8, true);
      if (!p || hi <= lo) continue;
      if (!ranges.has(p)) ranges.set(p, []);
      ranges.get(p).push([lo, hi]);
    }
    const out = [];
    let claimed = 0;
    for (const pc of live) {
      const h = hdr(dv, pc), b = before.get(pc);
      const sameProg = b && b.head === h.head && b.enters <= h.enters;
      const wins = dv.getUint32(pc + 12, true), nwin = dv.getUint32(pc + 8, true) & 0x7fffffff;
      const code = pc + 64, end = Math.min(wins, code + 0x40000);
      const words = [];
      for (let a = code; a < end; a += 4) words.push(dv.getUint32(a, true));
      const counts = {}; let n = 0;
      for (let a = code; a < end; a += 4) { const c = pcc.get(a); if (c) { counts[a - code] = c; n += c; } }
      claimed += n;
      const rs = (ranges.get(pc) || []).map(([lo, hi]) => {
        const len = Math.min(hi - lo, w.maxBytes); const bytes = [];
        for (let k = 0; k < len; k++) bytes.push(ex.guest_read8(lo + k) & 255);
        return { lo, hi, bytes: Buffer.from(bytes).toString('hex') };
      });
      const wslots = [];
      for (let k = 0; k < nwin; k++) wslots.push([0, 4, 8, 12].map(o => dv.getUint32(wins + 16 * k + o, true)));
      out.push({ addr: pc, head: h.head, enters: sameProg ? h.enters - b.enters : h.enters, blocks: sameProg ? h.blocks - b.blocks : h.blocks,
        born: !sameProg, uops: n, nwin, wins, wslots, words: Buffer.from(Uint32Array.from(words).buffer).toString('hex'), counts, ranges: rs });
    }
    out.sort((x, y) => y.uops - x.uops);
    const hist = { total: Number(ex.uop_hist_stat(0)), blocks: Number(ex.uop_hist_stat(1)), enters: Number(ex.uop_hist_stat(2)), ops: {} };
    for (let i = 0; i < 162; i++) { const c = Number(ex.uop_hist_count(i)); if (c) hist.ops[i] = c; }
    fs.writeFileSync(w.out, JSON.stringify({ fromRun: main.fromRun, toRun: main.runs, armed: main.armed, layout: L, hist, pccTotal, pccDrops: ex.uop_pcc_drops(), spec,
      claimed, orphan: pccTotal - claimed, progs: out }));
    process.stderr.write(`[uop-prog-dump] ${out.length} programs, ${pccTotal} counted uops, ${claimed} in live programs -> ${w.out}\n`);
  };
  const wrap = instance => {
    const native = instance.exports;
    if (main || typeof native.run !== 'function' || !native.uop_pcc_arm) return instance;
    process.stderr.write('[uop-prog-dump] wrapped main instance\n');
    process.on('exit', () => process.stderr.write(`[uop-prog-dump] run() calls: ${main.runs}\n`));
    main = { runs: 0, depth: 0, phase: 0, ex: native };
    const exports = {};
    for (const [name, value] of Object.entries(native)) exports[name] = value;
    exports.run = (...args) => {
      main.depth++;
      try { return native.run(...args); } finally {
        if (--main.depth === 0) main.runs++;
      }
    };
    return { exports };
  };
  const origUsage = process.cpuUsage;
  process.cpuUsage = function cpuUsage(prev) {
    if (main && main.phase < 2 && (prev === undefined ? main.phase === 0 : main.phase === 1)) {
      try { sample(main.ex); } catch (e) { process.stderr.write('[uop-prog-dump] ' + e.stack + '\n'); }
    }
    return origUsage.call(process, prev);
  };
  const origInstantiate = WebAssembly.instantiate;
  WebAssembly.instantiate = async function instantiate(source, imports) {
    const r = await origInstantiate.call(WebAssembly, source, imports);
    if (!memory && imports && imports.host && imports.host.memory) memory = imports.host.memory;
    if (r && r.instance) return { module: r.module, instance: wrap(r.instance) };
    return wrap(r);
  };
}

if (isMainThread && process.env.UOP_PROG_DUMP) install(parse(process.env.UOP_PROG_DUMP));
