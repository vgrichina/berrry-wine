'use strict';
// tl;dr: watch the µop tier's hotness gate for chosen heads, once per batch.
//
//   UOP_HOT_WATCH='eips=0x7b160a5f,0x458e50;from=4801;to=5101;out=/abs/watch.jsonl' \
//     node --require ./tools/uop-hot-watch-preload.cjs test/run.js ...
//
// After every outermost `run` of the main instance (one batch) whose ordinal
// is in [from, to], it appends one JSON line: the batch ordinal, the gate's
// epoch (halvings) and sticky-decay count, installs, compile attempts, scans
// and scanned instructions, and for every watched EIP
// the ways its counter competes in -- each way's resident EIP and aged count.
// docs/uop-tier-design.md section 37 is what this was built to show.
//
// Two table shapes are read. A build that exports uop_hot_way_eip/_count
// (07c, 2048 sets x 4 ways) is asked through them. An older build (512
// direct-mapped slots at word 4096 of $BX_RG_BASE, slot (eip >> 2) & 511) is
// read from memory at the base lib/region-map.generated.js gives, which is
// why this must run against the checkout whose wasm it watches.
const { isMainThread } = require('worker_threads');
const fs = require('fs');
const path = require('path');

function parse(spec) {
  const o = {};
  for (const kv of String(spec).split(';')) {
    const i = kv.indexOf('=');
    if (i > 0) o[kv.slice(0, i).trim()] = kv.slice(i + 1).trim();
  }
  const eips = (o.eips || '').split(',').filter(Boolean).map(s => Number(s) >>> 0);
  if (!eips.length || !o.out) throw new Error('UOP_HOT_WATCH needs eips=0x..,0x..;out=FILE');
  return { eips, from: Number(o.from || 0), to: Number(o.to || Infinity), out: o.out,
    regionMap: o.regionMap || path.join(process.cwd(), 'lib', 'region-map.generated.js') };
}

function install(w) {
  let memory = null, main = null;
  const legacyBase = () => {
    const r = require(w.regionMap).REGIONS.BX_RG_BASE;
    return r.base + 4096 * 4;
  };
  const sample = ex => {
    const row = { batch: main.runs, halvings: ex.uop_hot_halvings ? ex.uop_hot_halvings() >>> 0 : null,
      decays: ex.uop_hot_decays ? ex.uop_hot_decays() >>> 0 : null,
      installs: ex.uop_stats ? ex.uop_stats(2) >>> 0 : null,
      // uop_cstat 39/40/41: compile attempts, loop scans, instructions scanned
      // (the "uop form:" line), so a window's compile volume can be diffed.
      compiles: ex.uop_cstat ? ex.uop_cstat(39) >>> 0 : null,
      scans: ex.uop_cstat ? ex.uop_cstat(40) >>> 0 : null,
      scanInsns: ex.uop_cstat ? ex.uop_cstat(41) >>> 0 : null, heads: {} };
    const dv = memory ? new DataView(memory.buffer) : null;
    for (const eip of w.eips) {
      const ways = [];
      if (ex.uop_hot_way_eip) {
        for (let k = 0; k < 4; k++) ways.push([ex.uop_hot_way_eip(eip, k) >>> 0, ex.uop_hot_way_count(eip, k) >>> 0]);
      } else if (dv) {
        const a = legacyBase() + ((eip >>> 2) & 511) * 8;
        ways.push([dv.getUint32(a, true), dv.getUint32(a + 4, true)]);
      }
      row.heads['0x' + eip.toString(16)] = ways.map(([e, c]) => ['0x' + e.toString(16), c]);
    }
    fs.appendFileSync(w.out, JSON.stringify(row) + '\n');
  };
  const wrap = instance => {
    const native = instance.exports;
    if (main || typeof native.run !== 'function' || !native.uop_hot_decays) return instance;
    main = { runs: 0, depth: 0 };
    const exports = {};
    for (const [name, value] of Object.entries(native)) exports[name] = value;
    exports.run = (...args) => {
      main.depth++;
      try { return native.run(...args); } finally {
        if (--main.depth === 0) {
          main.runs++;
          if (main.runs >= w.from && main.runs <= w.to) sample(native);
        }
      }
    };
    return { exports };
  };
  const origInstantiate = WebAssembly.instantiate;
  WebAssembly.instantiate = async function instantiate(source, imports) {
    const r = await origInstantiate.call(WebAssembly, source, imports);
    if (!memory && imports && imports.host && imports.host.memory) memory = imports.host.memory;
    if (r && r.instance) return { module: r.module, instance: wrap(r.instance) };
    return wrap(r);
  };
}

if (isMainThread && process.env.UOP_HOT_WATCH) install(parse(process.env.UOP_HOT_WATCH));
