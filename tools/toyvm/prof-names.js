#!/usr/bin/env node
'use strict';
// Name the toyvm's wasm frames in a V8 .cpuprofile.
// tl;dr: TOYVM_WAT_DUMP=dir run --cpu-prof  ->  WAT dump(s) + profile
//        prof-names.js PROFILE WAT  ->  PROFILE.named.cpuprofile (wasm-function[N] -> $name)
// The toyvm module carries no name section, so a profile shows
// wasm-function[N]; N counts imported functions first, then every (func ...)
// in text order, which is what this maps. Read the result with
// tools/cpuprof-top.js.
const fs = require('fs');
const [profile, watFile] = process.argv.slice(2);
if (!profile || !watFile) { console.error('usage: prof-names.js PROFILE WAT'); process.exit(2); }
const wat = fs.readFileSync(watFile, 'utf8').replace(/;;[^\n]*/g, '');
// Top-level forms only: a (type (func ...)) is not a function.
const names = [];
let depth = 0;
for (let i = 0; i < wat.length; i++) {
  const c = wat[i];
  if (c === '"') { i = wat.indexOf('"', i + 1); continue; }
  if (c === ')') { depth--; continue; }
  if (c !== '(') continue;
  depth++;
  if (depth !== 2) continue;
  const head = /^\((func|import)\b\s*(\$[\w.$]+)?\s*(?:"[^"]*"\s*"([^"]*)"\s*\((func)\b\s*(\$[\w.$]+)?)?/.exec(wat.slice(i, i + 300));
  if (!head) continue;
  if (head[1] === 'func') names.push(head[2] || `$anon${names.length}`);
  else if (head[4]) names.push('import:' + (head[5] || head[3]));
}
const p = JSON.parse(fs.readFileSync(profile, 'utf8'));
let hit = 0;
for (const n of p.nodes) {
  const m = /^wasm-function\[(\d+)\]$/.exec(n.callFrame.functionName);
  if (m && names[+m[1]]) { n.callFrame.functionName = names[+m[1]]; hit++; }
}
const out = profile.replace(/\.cpuprofile$/, '') + '.named.cpuprofile';
fs.writeFileSync(out, JSON.stringify(p));
console.log(`${names.length} functions, ${hit} nodes named -> ${out}`);
