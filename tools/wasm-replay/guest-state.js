// guest-state.js -- what the GHASH (guest-state hash) of a WARP log covers.
//
//   tl;dr
//   guestOpts({ facts, regionMap, privateNames, getters, globals })
//     -> { exclude: [[lo, hi)..], names, globals: [idx..], getters: [name..] }
//   for record.js's opts.guest. Hashed: all of linear memory EXCEPT the
//   emulator-private regions below, plus per instance the getters' results
//   and the named globals.
//
// Why: a replay under another setting (`replay --set=set_uop_opt:0`) or
// another build of the same module shape (`--cross-build`) decodes and
// compiles differently, so the thread cache, the uop program store and the
// tiers' counters legitimately differ from the recording; the guest's own
// memory, registers (REGFILE is memory), FPU file and materialized flags may
// not. Every byte left out is named here, by region, and resolved against the
// build's own layout (its watx-facts.json, else lib/region-map.generated.js
// as run.js loaded it) -- never a literal address.
//
// The list holds the decoded and compiled code stores and the tables that
// only count (docs/wasm-replay.md, "Replaying under another setting"). With
// it, every uop/FPU setting and set_uop:0 replays a Heroes II window
// GHASH-exact. A region belongs here only if nothing the guest can observe is
// derived from it; widening it weakens the check.
'use strict';
const fs = require('fs');

const DEFAULT_PRIVATE = [
  // decoded threaded code: directory, page index, the arena itself, spills
  'PAGE_DIR_BASE', 'PAGE_INDEX_ARENA', 'PAGE_OVFL_MEMO', 'THREAD_CACHE_BASE', 'THREAD_SPILL',
  // the uop tier: program stores, compiler scratch
  'UOP_ARENA', 'UOP_THREAD_ARENAS', 'UOP_ARENA_BIG', 'UOP_CSCRATCH', 'UOP_C2SCRATCH',
  // block-executor regions and the op index
  'BX_RG_BASE', 'OP_INDEX_REGION',
  // profiling / census tables (count only)
  'HANDLER_HIST_COUNTS', 'HANDLER_PAIR_HIST_COUNTS', 'HIT_COUNT_BASE', 'HOT_BLOCK_HIST',
  'BRANCH_CMP_JCC_HIST', 'BRANCH_TEST_JCC_HIST', 'BRANCH_ALU_M32_RO_JCC_HIST', 'SIB_CONSUMER_HIST',
];
// i32 getters, called on every instance at the hash point; one that the
// module does not export is skipped (and listed as absent in the report)
const DEFAULT_GETTERS = ['get_eip', 'get_eflags', 'get_fpu_sw', 'get_fpu_top', 'get_fpu_tags'];
// guest-visible state held in globals that no getter returns
const DEFAULT_GLOBALS = ['$fpu_cw'];

function loadFacts(file) {
  if (!file || !fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8')).module || null;
}

function guestOpts({ facts, regionMap, privateNames, getters, globals }) {
  const mod = typeof facts === 'string' ? loadFacts(facts) : facts;
  const names = privateNames || DEFAULT_PRIVATE;
  const byName = new Map();
  if (mod && mod.regions && Array.isArray(mod.regions.regions)) {
    for (const r of mod.regions.regions) byName.set(r.name.replace(/^\$/, ''), [r.base >>> 0, (r.base + r.size) >>> 0]);
  } else if (regionMap && regionMap.REGIONS) {
    for (const r of Object.values(regionMap.REGIONS)) byName.set(r.name, [r.base >>> 0, r.end >>> 0]);
  } else throw new Error('guest-state: no region layout (watx-facts.json or region map)');
  const exclude = [], found = [];
  for (const n of names) {
    const r = byName.get(n);
    if (!r) continue; // a region this build does not declare
    exclude.push(r); found.push(n);
  }
  const gl = [];
  for (const g of globals || DEFAULT_GLOBALS) {
    if (!mod) break;
    const d = mod.globals.find(x => x.name === g);
    if (!d) throw new Error(`guest-state: no global ${g} in this build's facts`);
    if (!d.mutable) throw new Error(`guest-state: ${g} is not mutable`);
    gl.push(d.index);
  }
  return { exclude, names: found, globals: gl, getters: getters || DEFAULT_GETTERS };
}

module.exports = { guestOpts, loadFacts, DEFAULT_PRIVATE, DEFAULT_GETTERS, DEFAULT_GLOBALS };
