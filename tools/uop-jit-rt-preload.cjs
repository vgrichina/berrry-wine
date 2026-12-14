'use strict';
// tl;dr: arm the runtime µop JIT benchmark (docs/uop-tier-design.md §53) in
// the main instance. Opt-in, off by default; nothing ships it.
//
//   UOP_JITRT='thresh=1000,level=a0' node --require ./tools/uop-jit-rt-preload.cjs test/run.js ...
//
// Options (comma-separated k=v): thresh (enters of a program head before it
// is queued, default 1000), level (a0 | a1 | a3, tools/uop-jit-rt.js), max
// (programs to compile, default unlimited), bin=DIR (keep each module's bytes), log=FILE (one JSON line per
// compile), wat=DIR (keep each body's folded WAT), hash=1 (print a guest
// memory hash at exit: memory minus the translation regions, as the snapshot
// verifier's guestHash), hist=1 (count hand-overs to $uop_fast by reason and op), off=1 (install everything but never arm: the null
// arm).
//
// How it runs: before the main module is instantiated it builds a tiny
// trampoline module on the same memory (a funcref table and `call`, a
// call_indirect) and passes its export as the host import uop_jit_call, so a
// call into generated code is wasm -> wasm with no JS on the path. After each
// outermost run() it drains 07j's queue of hot program heads: translate,
// new WebAssembly.Module, new WebAssembly.Instance, table.set, then fill 07j's
// pc table for every entry pc of the program. Compile work happens only
// between batches, never per block.
const { isMainThread } = require('worker_threads');
const path = require('path');
const fs = require('fs');
const { translate } = require('./uop-jit-rt');
const { OPS } = require('./uop-ops');
const { encodeTrampoline } = require('./uop-jit-wasm');

function parse(spec) {
  const o = {};
  for (const kv of String(spec).split(',')) { const i = kv.indexOf('='); if (i > 0) o[kv.slice(0, i).trim()] = kv.slice(i + 1).trim(); }
  return o;
}

function install(spec) {
  const O = parse(spec);
  const thresh = +(O.thresh || 1000), level = O.level || 'a0', max = O.max ? +O.max : Infinity;
  let main = null, memory = null, tramp = null;
  const S = { compiled: 0, refused: 0, dead: 0, entries: 0, genMs: 0, compileMs: 0, instMs: 0, bytes: 0, uops: 0, native: 0, deopt: 0, reasons: {}, dops: {},
    winCompiled: 0, winBuildMs: 0 };
  // run.js's --cpu-window: process.cpuUsage() with no argument opens it, with one closes it (perf-window-preload's rule)
  let inWin = false;
  { const cu = process.cpuUsage; process.cpuUsage = function (prev) { inWin = prev === undefined ? true : false; return cu.apply(process, arguments); }; }
  const logf = O.log ? fs.openSync(O.log, 'w') : null;
  const hr = () => Number(process.hrtime.bigint()) / 1e6;
  function lookup(u32, base, pc, insert) {
    let h = (Math.imul(pc, 0x9E3779B1) >>> 18);
    for (let n = 0; n < 32; n++) {
      const e = base + (h << 5), k = u32[e >> 2];
      if (k === pc) return e;
      if (k === 0) { if (!insert) return 0; u32[e >> 2] = pc; u32[(e + 4) >> 2] = 0; return e; }
      h = (h + 1) & 0x3FFF;
    }
    return 0;
  }
  function drain() {
    const native = main.native, base = main.base;
    const u32 = new Uint32Array(memory.buffer), i32 = new Int32Array(memory.buffer);
    const dv = new DataView(memory.buffer);
    const q = base + 0x80000, n = u32[q >> 2];
    if (!n) return;
    const gen = native.uop_jitrt_stat(4) >>> 0;
    const L = { regBase: native.uop_jit_layout(6) >>> 0, temps: native.uop_jit_layout(5) >>> 0, mb: base + 0x81000, memMax: 65536, keepWat: !!O.wat, hist: O.hist ? base + 0x82000 : 0 };
    for (let k = 0; k < n; k++) {
      const pc = u32[(q + 4 + 4 * k) >> 2], hdr = pc - 64;
      const head = lookup(u32, base, pc, false);
      if (!head) continue;
      if (u32[hdr >> 2] !== gen) { S.dead++; i32[(head + 4) >> 2] = 0; continue; }
      if (S.compiled >= max) { i32[(head + 8) >> 2] = -1; continue; }
      let g = null, err = null;
      const t0 = hr();
      try { g = translate(dv, hdr, L, level); } catch (e) {
        err = e.message;
        if (O.wat && e.wat) fs.writeFileSync(path.join(O.wat, `refused-${pc.toString(16)}.wat`), e.wat);
      }
      const t1 = hr();
      S.genMs += t1 - t0;
      if (!g) {
        S.refused++; S.reasons[err] = (S.reasons[err] || 0) + 1;
        i32[(head + 8) >> 2] = -1;
        if (logf) fs.writeSync(logf, JSON.stringify({ pc, head: u32[(hdr + 4) >> 2], refused: err }) + '\n');
        continue;
      }
      const mod = new WebAssembly.Module(g.bytes);
      const t2 = hr();
      const inst = new WebAssembly.Instance(mod, { e: { m: memory } });
      const t3 = hr();
      S.compileMs += t2 - t1; S.instMs += t3 - t2;
      if (inWin) { S.winCompiled++; S.winBuildMs += t3 - t0; }
      const slot = tramp.table.length;
      tramp.table.grow(1);
      tramp.table.set(slot, inst.exports.f);
      const heip = u32[(hdr + 4) >> 2], wslot = u32[(hdr + 12) >> 2];
      const code = hdr + 64, mid = (code + (((wslot - code) >> 3) << 2)) & ~3;
      for (const epc of g.entries) {
        const e = lookup(u32, base, epc, true);
        if (!e) continue;
        u32[(e + 8) >> 2] = slot; u32[(e + 12) >> 2] = hdr; u32[(e + 16) >> 2] = heip;
        u32[(e + 20) >> 2] = mid; u32[(e + 24) >> 2] = u32[mid >> 2]; u32[(e + 28) >> 2] = wslot;
        S.entries++;
      }
      S.compiled++; S.bytes += g.bytes.length; S.uops += g.uops; S.native += g.stats.native; S.deopt += g.stats.deopt; for (const [k, v] of Object.entries(g.stats.dops)) S.dops[k] = (S.dops[k] || 0) + v;
      if (O.wat) fs.writeFileSync(path.join(O.wat, `p${slot}-${heip.toString(16)}.wat`), g.wat);
      if (O.bin) fs.writeFileSync(path.join(O.bin, `p${slot}-${heip.toString(16)}.wasm`), g.bytes);
      if (logf) fs.writeSync(logf, JSON.stringify({ slot, pc, head: heip, uops: g.uops, native: g.stats.native, deopt: g.stats.deopt, blocks: g.nblocks,
        loops: g.nloops, disp: g.ndisp, entries: g.entries.length, locals: g.nlocals, bytes: g.bytes.length,
        genMs: +(t1 - t0).toFixed(3), compileMs: +(t2 - t1).toFixed(3), instMs: +(t3 - t2).toFixed(3) }) + '\n');
    }
    u32[q >> 2] = 0;
  }
  const wrap = instance => {
    const native = instance.exports;
    if (main || typeof native.run !== 'function' || !native.uop_jitrt_arm) return instance;
    // armed after the first outermost run(): 07d picks the main arena on its
    // first compile, and the pc table lives in the region arena it leaves free
    main = { native, base: 0, runs: 0, depth: 0 };
    process.on('exit', () => {
      const st = k => native.uop_jitrt_stat(k) >>> 0;
      if (!main.base && !O.off) process.stderr.write('[uop-jitrt] never armed: the instance stayed on $UOP_ARENA (needs --uop-opt bit 0x8000)\n');
      const r = { level, thresh, armedAt: main.armedAt, runs: main.runs, ...S, genMs: +S.genMs.toFixed(1), compileMs: +S.compileMs.toFixed(1), instMs: +S.instMs.toFixed(1), winBuildMs: +S.winBuildMs.toFixed(1),
        calls: st(0), stale: st(1), full: st(2), handovers: st(3) };
      process.stderr.write(`[uop-jitrt] ${JSON.stringify(r)}\n`);
      if (O.hist) {
        const u32 = new Uint32Array(memory.buffer), R = ['op', 'window', 'icg', 'seam', 'pending'], h = [];
        for (let r = 0; r < 5; r++) for (let op = 0; op < 256; op++) { const n = u32[(main.base + 0x82000 + 4 * (256 * r + op)) >> 2]; if (n) h.push([`${R[r]}:${OPS[op] ? OPS[op].name : op}`, n]); }
        h.sort((a, b) => b[1] - a[1]);
        process.stderr.write(`[uop-jitrt] handovers ${JSON.stringify(Object.fromEntries(h.slice(0, 30)))}\n`);
        process.stderr.write(`[uop-jitrt] native-uops ${new BigUint64Array(memory.buffer, main.base + 0x82000 + 5120, 1)[0]}\n`);
      }
      if (O.hash) process.stderr.write(`[uop-jitrt] guestHash ${guestHash(memory)}\n`);
    });
    const exports = {};
    for (const [name, value] of Object.entries(native)) exports[name] = value;
    exports.run = (...args) => {
      if (!main.depth) main.runs++;
      main.depth++;
      try { return native.run(...args); } finally {
        if (--main.depth === 0 && !O.off) {
          if (!main.base) { main.base = native.uop_jitrt_arm(thresh) >>> 0; if (main.base) { main.armedAt = main.runs; if (O.hist) new Uint8Array(memory.buffer, main.base + 0x82000, 5 * 1024 + 8).fill(0); } }
          else drain();
        }
      }
    };
    return { exports };
  };
  const origInstantiate = WebAssembly.instantiate;
  WebAssembly.instantiate = async function instantiate(source, imports) {
    if (imports && imports.host && imports.host.memory && 'uop_jit_call' in imports.host) {
      if (!memory) memory = imports.host.memory;
      if (!tramp && imports.host.memory === memory) {
        const ti = new WebAssembly.Instance(new WebAssembly.Module(encodeTrampoline(65536, 1)), { e: { m: memory } });
        tramp = { table: ti.exports.t, call: ti.exports.call };
      }
      if (imports.host.memory === memory) imports = { ...imports, host: { ...imports.host, uop_jit_call: tramp.call } };
    }
    const r = await origInstantiate.call(WebAssembly, source, imports);
    if (r && r.instance) return { module: r.module, instance: wrap(r.instance) };
    return wrap(r);
  };
}

function guestHash(memory) {
  const crypto = require('crypto');
  const { REGIONS } = require('../lib/region-map.generated');
  const { TRANSLATION_REGIONS } = require('../lib/snapshot/session');
  const cut = TRANSLATION_REGIONS.map(n => [REGIONS[n].base, REGIONS[n].end]).sort((a, b) => a[0] - b[0]);
  const all = new Uint8Array(memory.buffer), h = crypto.createHash('sha256');
  let at = 0;
  for (const [lo, hi] of cut) { if (lo > at) h.update(all.subarray(at, Math.min(lo, all.length))); at = Math.max(at, hi); }
  if (at < all.length) h.update(all.subarray(at));
  return h.digest('hex').slice(0, 16);
}

if (isMainThread && process.env.UOP_JITRT) install(process.env.UOP_JITRT);
