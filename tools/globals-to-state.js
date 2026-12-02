#!/usr/bin/env node
// globals-to-state.js -- move cold process-wide wasm globals into an
// allocator-placed STATE region (docs/design/host-snapshot.md S12).
//
//   tl;dr
//   node tools/globals-to-state.js tools/state-moves/NAME.json [--write] [--check]
//   manifest: { region: "$X_STATE", owner: "file.wat:$func",
//               globals: [{ name: "$g", type: "i32|i64|f32", policy: TAG, guard? }] }
//   GATE (always): every global carries a sharing-policy tag
//       local      not read by another thread        -> plain load/store
//       rmw        read-modify-write from 2+ threads -> ONE writer function
//                  $<g>_fetch_add(n) whose body becomes atomic.rmw.add;
//                  every other read becomes atomic.load
//       owner      owner/generation tag, set-once id -> atomic load/store
//       invariant  part of a multi-field invariant   -> plain, needs `guard`
//                  naming the critical section that orders it
//       f32        float bits                        -> f32.load/f32.store
//     refused: no tag, tag per-thread (it stays a global: per-thread state
//     in Win32), `$nuc_*` (Q12 pending), `$gl_*`/`$glg_*` (per GL context),
//     a non-zero initializer (regions start zeroed), an rmw global written
//     outside its fetch_add function.
//   --write  rewrites every (global.get/set $g) in the main.watx include
//            closure, deletes the declarations, adds the region.declare to
//            src/00-regions.wat. Without it: report what would change.
//   --check  after a move (by this tool or by hand): no global.get/set of a
//            moved name remains and the region is declared.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const POLICIES = new Set(['local', 'rmw', 'owner', 'invariant', 'f32']);
const SIZE = { i32: 4, i64: 8, f32: 4 };

const manifestPath = process.argv[2];
if (!manifestPath || manifestPath.startsWith('--')) {
  console.error('usage: globals-to-state.js MANIFEST.json [--write] [--check]'); process.exit(2);
}
const WRITE = process.argv.includes('--write');
const CHECK = process.argv.includes('--check');
const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const files = [...fs.readFileSync(path.join(SRC, 'main.watx'), 'utf8').matchAll(/\(include "([^"]+)"\)/g)].map(x => x[1]);
const text = Object.fromEntries(files.filter(f => fs.existsSync(path.join(SRC, f)))
  .map(f => [f, fs.readFileSync(path.join(SRC, f), 'utf8')]));
const errors = [];
const esc = s => s.replace(/[$.*+?^(){}|[\]\\]/g, '\\$&');

// ---- gate ------------------------------------------------------------------
if (!/^\$[A-Z0-9_]+$/.test(m.region || '')) errors.push(`region must be an upper-case $NAME (got ${m.region})`);
if (!/^[\w.-]+\.wat:\$[\w.]+$/.test(m.owner || '')) errors.push('owner must be "file.wat:$function"');
let offset = 0;
const layout = [];
for (const g of m.globals || []) {
  const where = `${g.name}`;
  if (!g.policy) { errors.push(`${where}: no sharing-policy tag (local|rmw|owner|invariant|f32)`); continue; }
  if (g.policy === 'per-thread') { errors.push(`${where}: per-thread state stays a wasm global (S12 keep list)`); continue; }
  if (!POLICIES.has(g.policy)) { errors.push(`${where}: unknown policy ${g.policy}`); continue; }
  if (/^\$nuc_/.test(g.name)) errors.push(`${where}: $nuc_* moves wait on Q12`);
  if (/^\$glg?_/.test(g.name)) errors.push(`${where}: GL state is per context (policy per-thread)`);
  if (!SIZE[g.type]) errors.push(`${where}: type ${g.type} not movable`);
  if (g.policy === 'f32' && g.type !== 'f32') errors.push(`${where}: policy f32 on a ${g.type}`);
  if (g.type === 'f32' && g.policy !== 'f32' && g.policy !== 'local') errors.push(`${where}: an f32 can be local or f32, not ${g.policy}`);
  if (g.policy === 'invariant' && !g.guard) errors.push(`${where}: invariant needs \`guard\` (the critical section ordering it)`);
  const size = SIZE[g.type] || 4;
  offset = Math.ceil(offset / size) * size;
  layout.push(Object.assign({ offset }, g));
  offset += size;
}
const regionSize = Math.max(16, Math.ceil(offset / 16) * 16);

const declRe = g => new RegExp(`^[ \\t]*\\(global ${esc(g.name)}[ \\t]+\\(mut ${g.type}\\)[ \\t]+\\(${g.type}\\.const ([^)]+)\\)\\)[^\\n]*\\n`, 'm');
// Function spans (for the rmw writer rule).
const funcAt = (src, idx) => {
  const starts = [...src.matchAll(/\(func (\$[\w.]+|\(export "[^"]+"\))/g)];
  let name = null;
  for (const s of starts) { if (s.index > idx) break; name = s[1]; }
  return name;
};

if (CHECK) {
  for (const g of layout) for (const [f, s] of Object.entries(text)) {
    const re = new RegExp(`global\\.(get|set) ${esc(g.name)}\\b`, 'g');
    for (const x of s.matchAll(re)) errors.push(`${f}: ${x[0]} remains after the move`);
    if (declRe(g).test(s)) errors.push(`${f}: declaration of ${g.name} remains`);
  }
  if (!(text['01-header.wat'] || '').includes(`(global ${m.region} i32 (region.addr ${m.region} 0))`))
    errors.push(`${m.region} has no base global in 01-header.wat`);
  if (!new RegExp(`region\\.declare ${esc(m.region)} `).test(text['00-regions.wat'] || ''))
    errors.push(`${m.region} is not declared in 00-regions.wat`);
} else {
  for (const g of layout) {
    let declared = 0;
    for (const s of Object.values(text)) {
      const d = s.match(declRe(g));
      if (d) { declared++; if (!/^0+$|^0x0+$/.test(d[1].trim())) errors.push(`${g.name}: initializer ${d[1]} is not zero`); }
    }
    if (declared !== 1) errors.push(`${g.name}: ${declared} declarations found (want 1, of type ${g.type})`);
    if (g.policy === 'rmw') {
      const writer = `${g.name}_fetch_add`;
      for (const [f, s] of Object.entries(text)) for (const x of s.matchAll(new RegExp(`global\\.set ${esc(g.name)}\\b`, 'g'))) {
        const fn = funcAt(s, x.index);
        if (fn !== writer) errors.push(`${f}: ${g.name} written in ${fn}; an rmw global's one writer is ${writer} (restructure first)`);
      }
      if (!Object.values(text).some(s => s.includes(`(func ${writer} (param $n ${g.type}) (result ${g.type})`)))
        errors.push(`${g.name}: missing (func ${writer} (param $n ${g.type}) (result ${g.type}))`);
    }
  }
}

if (errors.length) { for (const e of errors) console.error('REFUSE ' + e); process.exit(1); }
if (CHECK) { console.log(`globals-to-state: ${m.region} move checked (${layout.length} globals)`); process.exit(0); }

// ---- rewrite ---------------------------------------------------------------
// Find the end of the s-expression that starts at `open` (an index of '(').
const close = (s, open) => {
  let d = 0;
  for (let i = open; i < s.length; i++) {
    const c = s[i];
    if (c === ';' && s[i + 1] === ';') { i = s.indexOf('\n', i); if (i < 0) return -1; continue; }
    if (c === '"') { i = s.indexOf('"', i + 1); continue; }
    if (c === '(') d++;
    else if (c === ')' && --d === 0) return i;
  }
  return -1;
};
const base = `(global.get ${m.region})`;
const loadOp = g => g.policy === 'owner' || g.policy === 'rmw' ? `${g.type}.atomic.load` : `${g.type}.load`;
const storeOp = g => g.policy === 'owner' || g.policy === 'rmw' ? `${g.type}.atomic.store` : `${g.type}.store`;
const off = g => (g.offset ? ` offset=${g.offset}` : '');
const counts = {};
for (const f of Object.keys(text)) {
  let s = text[f];
  for (const g of layout) {
    if (g.policy === 'rmw') {
      // The writer body becomes one atomic add.
      const head = `(func ${g.name}_fetch_add (param $n ${g.type}) (result ${g.type})`;
      const at = s.indexOf(head);
      if (at >= 0) {
        const end = close(s, at);
        s = s.slice(0, at) + `${head}\n    (${g.type}.atomic.rmw.add${off(g)} ${base} (local.get $n)))` + s.slice(end + 1);
        s = s.replace(/(\(func \$[\w.]+_fetch_add \(param \$n \w+\) \(result \w+\))\n\s+\(local \$old \w+\)/, '$1');
        counts[g.name] = (counts[g.name] || 0) + 1;
      }
    }
    // set sites: (global.set $g EXPR) -> (store base EXPR)
    for (;;) {
      const at = s.search(new RegExp(`\\(global\\.set ${esc(g.name)}\\b`));
      if (at < 0) break;
      const end = close(s, at);
      const expr = s.slice(at + `(global.set ${g.name}`.length, end);
      s = s.slice(0, at) + `(${storeOp(g)}${off(g)} ${base}${expr})` + s.slice(end + 1);
      counts[g.name] = (counts[g.name] || 0) + 1;
    }
    s = s.replace(new RegExp(`\\(global\\.get ${esc(g.name)}\\)`, 'g'), () => {
      counts[g.name] = (counts[g.name] || 0) + 1;
      return `(${loadOp(g)}${off(g)} ${base})`;
    });
    s = s.replace(declRe(g), '');
  }
  if (s !== text[f]) { text[f] = s; if (WRITE) fs.writeFileSync(path.join(SRC, f), s); }
}
const decl = `\n  ;; S12 STATE region (tools/globals-to-state.js ${path.relative(ROOT, manifestPath)}):\n` +
  layout.map(g => `  ;;   +${g.offset} ${g.name.slice(1)} ${g.type} (${g.policy}${g.guard ? ': ' + g.guard : ''})\n`).join('') +
  `  (region.declare ${m.region} (size ${regionSize}) (align 16)\n    (owner "${m.owner}"))\n`;
const regions = path.join(SRC, '00-regions.wat');
let r = fs.readFileSync(regions, 'utf8');
if (!r.includes(`(region.declare ${m.region} `)) {
  // Append after the last declaration: an appended region moves no base.
  const last = r.lastIndexOf('(region.declare ');
  const end = close(r, last);
  r = r.slice(0, end + 1) + '\n' + decl + r.slice(end + 1);
  if (WRITE) fs.writeFileSync(regions, r);
}
// The base/size globals the region gates read, after the last region global.
const header = path.join(SRC, '01-header.wat');
let hs = fs.readFileSync(header, 'utf8');
if (!hs.includes(`(global ${m.region} i32 (region.addr ${m.region} 0))`)) {
  const sizes = [...hs.matchAll(/^[ \t]*\(global \$[A-Z0-9_]+_SIZE i32 [^\n]*\n/gm)];
  const at = sizes.length ? sizes[sizes.length - 1].index + sizes[sizes.length - 1][0].length : hs.length;
  hs = hs.slice(0, at) + `  (global ${m.region} i32 (region.addr ${m.region} 0))  ;; S12 STATE, ${path.relative(ROOT, manifestPath)}\n` +
    `  (global ${m.region}_SIZE i32 (i32.const ${regionSize}))\n` + hs.slice(at);
  if (WRITE) fs.writeFileSync(header, hs);
}
for (const g of layout) console.log(`${g.name.padEnd(34)} ${g.policy.padEnd(9)} +${g.offset}  ${counts[g.name] || 0} sites`);
console.log(`${m.region}: ${regionSize} bytes${WRITE ? ' (written)' : ' (dry run: --write to apply)'}`);
