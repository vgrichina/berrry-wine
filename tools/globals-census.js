#!/usr/bin/env node
// globals-census.js -- S12 sharing-policy census of mutable wasm globals
// (docs/design/host-snapshot.md S12, "sharing policy").
//
//   tl;dr
//   in : build/watx-facts.json (the global list), build/combined.wat (bodies)
//   per mutable global, from function bodies:
//     writers     functions with a global.set of it
//     rmw         a write whose value reads the global: direct
//                 (global.set $g (op (global.get $g) ..)) or LOCAL-MEDIATED
//                 (local.set/tee $l (global.get $g)) .. (global.set $g (.. $l ..))
//     threads     'guest-threads' if some writer is reachable in the call
//                 graph from an export a guest-thread instance runs (run,
//                 init_thread and the exports lib/thread-manager.js,
//                 guest-worker.js, worker-imports.js call on an instance;
//                 call_indirect reaches every table function), else
//                 'main-only' (host accessors, main boot)
//   suggested policy tag (what tools/globals-to-state.js wants):
//     per-thread  registers/core-written/init_thread/spawn-copied, $gl_/$glg_
//     f32         f32 globals
//     owner       i64, or a name that reads as an owner/generation/tag
//     rmw         rmw && guest-threads
//     local       no writer reachable from a guest thread
//     review      a plain shared write: owner, invariant or local by hand
//   usage: node tools/globals-census.js [--json OUT] [--only=PREFIX]
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const argv = process.argv.slice(2);
const jsonOut = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : null;
const only = (argv.find(a => a.startsWith('--only=')) || '').slice(7) || null;

const facts = JSON.parse(fs.readFileSync(path.join(ROOT, 'build/watx-facts.json'), 'utf8'));
const wat = fs.readFileSync(path.join(ROOT, 'build/combined.wat'), 'utf8').replace(/;;[^\n]*/g, '');
const mut = facts.module.globals.filter(g => g.mutable && !g.imported);
const G = new Map(mut.map(g => [g.name, { name: g.name, type: g.type, writers: new Set(), readers: new Set(), rmw: null }]));

// ---- functions: name, body, exports, calls -------------------------------
const close = (s, open) => {
  let d = 0;
  for (let i = open; i < s.length; i++) {
    const c = s[i];
    if (c === '"') { i = s.indexOf('"', i + 1); continue; }
    if (c === '(') d++; else if (c === ')' && --d === 0) return i;
  }
  return s.length - 1;
};
const funcs = new Map();       // name -> { body, exports[] }
let anon = 0;
for (const m of wat.matchAll(/\(func\b/g)) {
  const end = close(wat, m.index);
  const body = wat.slice(m.index, end + 1);
  const head = body.slice(0, 300);
  const name = (head.match(/^\(func (\$[\w.$]+)/) || [])[1] || `$anon${anon++}`;
  const exports = [...head.matchAll(/\(export "([^"]+)"\)/g)].map(x => x[1]);
  funcs.set(name, { body, exports, calls: new Set([...body.matchAll(/\b(?:return_)?call (\$[\w.$]+)/g)].map(x => x[1])),
    indirect: /call_indirect/.test(body) });
}
const tableFuncs = new Set();
for (const m of wat.matchAll(/\(elem\b[^]*?\)\s*\)/g)) for (const f of m[0].matchAll(/\$[\w.$]+/g)) if (funcs.has(f[0])) tableFuncs.add(f[0]);

// ---- roots a guest-thread instance runs ------------------------------------
const rootNames = new Set(['run', 'init_thread']);
for (const f of ['lib/thread-manager.js', 'lib/guest-worker.js', 'lib/worker-imports.js', 'lib/guest-thread-host.js']) {
  const p = path.join(ROOT, f);
  if (!fs.existsSync(p)) continue;
  for (const m of fs.readFileSync(p, 'utf8').matchAll(/\bexports\.([a-z_0-9]+)\(/g)) rootNames.add(m[1]);
}
const reach = new Set();
const stack = [...funcs].filter(([, f]) => f.exports.some(e => rootNames.has(e))).map(([n]) => n);
let indirectSeen = false;
while (stack.length) {
  const n = stack.pop();
  if (reach.has(n)) continue;
  reach.add(n);
  const f = funcs.get(n);
  if (!f) continue;
  for (const c of f.calls) if (!reach.has(c)) stack.push(c);
  if (f.indirect && !indirectSeen) { indirectSeen = true; for (const t of tableFuncs) stack.push(t); }
}

// ---- per-function global uses ----------------------------------------------
for (const [fname, f] of funcs) {
  const b = f.body;
  const viaLocal = new Map();   // local -> global it was loaded from
  for (const m of b.matchAll(/\(local\.(?:set|tee) (\$[\w.$]+)\s*\(global\.get (\$[\w.$]+)\)\s*\)/g)) viaLocal.set(m[1], m[2]);
  for (const m of b.matchAll(/global\.get (\$[\w.$]+)/g)) { const g = G.get(m[1]); if (g) g.readers.add(fname); }
  for (const m of b.matchAll(/\(global\.set (\$[\w.$]+)/g)) {
    const g = G.get(m[1]);
    if (!g) continue;
    g.writers.add(fname);
    const expr = b.slice(m.index, close(b, m.index) + 1);
    if (expr.includes(`global.get ${g.name})`) || expr.includes(`global.get ${g.name} `)) g.rmw = g.rmw || 'direct';
    else for (const l of expr.matchAll(/local\.get (\$[\w.$]+)/g)) if (viaLocal.get(l[1]) === g.name) g.rmw = g.rmw || 'local-mediated';
  }
}

// ---- per-thread evidence (same rules as the S12 census) ---------------------
const exportSets = name => {
  for (const f of funcs.values()) if (f.exports.includes(name))
    return new Set([...f.body.matchAll(/global\.set (\$[\w.$]+)/g)].map(x => x[1]));
  return new Set();
};
const perThread = new Set([...exportSets('init_thread')]);
for (const s of ['set_esp', 'set_eip', 'set_eax', 'set_fs_base', 'set_hwnd_base', 'set_yield_state'])
  for (const g of exportSets(s)) perThread.add(g);
const wi = fs.readFileSync(path.join(ROOT, 'lib/worker-imports.js'), 'utf8');
const inh = wi.slice(wi.indexOf('const INHERITED_WASM_GLOBALS'), wi.indexOf(']);', wi.indexOf('const INHERITED_WASM_GLOBALS')));
for (const m of inh.matchAll(/setter: '([a-z0-9_]+)'/g)) for (const g of exportSets(m[1])) perThread.add(g);

const rows = [];
for (const g of G.values()) {
  if (only && !g.name.startsWith(only)) continue;
  const threads = [...g.writers].some(w => reach.has(w)) ? 'guest-threads' : 'main-only';
  let policy;
  if (perThread.has(g.name) || /^\$glg?_/.test(g.name)) policy = 'per-thread';
  else if (g.type === 'f32') policy = 'f32';
  else if (g.type === 'i64' || /(?:^|_)(?:owner|gen|generation|tag|epoch)(?:_|$)/.test(g.name.slice(1))) policy = 'owner';
  else if (!g.writers.size) policy = 'local';
  else if (g.rmw && threads === 'guest-threads') policy = 'rmw';
  else if (threads === 'main-only') policy = 'local';
  else policy = 'review';
  rows.push({ name: g.name, type: g.type, writers: g.writers.size, readers: g.readers.size,
    rmw: g.rmw, threads, policy });
}
const count = k => rows.reduce((m, r) => (m[r[k] || 'none'] = (m[r[k] || 'none'] || 0) + 1, m), {});
console.log(`globals-census: ${rows.length} mutable globals; thread roots ${rootNames.size} exports, ` +
  `${reach.size}/${funcs.size} functions reachable from a guest thread`);
console.log('  rmw     ', JSON.stringify(count('rmw')));
console.log('  threads ', JSON.stringify(count('threads')));
console.log('  policy  ', JSON.stringify(count('policy')));
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify({ roots: [...rootNames].sort(), globals: rows }, null, 1) + '\n');
