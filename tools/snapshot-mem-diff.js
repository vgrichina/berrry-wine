#!/usr/bin/env node
'use strict';
// Which memory differs between two snapshots, by region -- for "two arms end
// with different memory hashes: is it guest state or emulator-private?".
//
//   node tools/snapshot-mem-diff.js A.wasnap B.wasnap [--regions=lib/region-map.generated.js]
//        [--pages=N]   list up to N differing pages per region (default 4)
//        [--globals]   also diff the mutable globals (GLOB chunk)
//
// Pages are 4 KB, decoded from each snapshot's MEMM chunk (u32 bytes, u32
// nSet, bitmap, set pages: lib/snapshot/wasm-state.js). A page is named by
// the innermost region containing it, from the region mirror of the build
// that wrote the snapshots (pass --regions= for another build's mirror).
// Bytes differing per page are counted, with the first differing offset.
const fs = require('fs');
const path = require('path');
const { readSnapshot } = require('../lib/snapshot/format');
const arg = (n, d) => { const h = process.argv.find(a => a.startsWith(`--${n}=`)); return h ? h.slice(n.length + 3) : d; };
const files = process.argv.slice(2).filter(a => !a.startsWith('--'));
if (files.length !== 2) { console.error('usage: snapshot-mem-diff.js A.wasnap B.wasnap [--pages=N] [--globals]'); process.exit(2); }
const PAGE = 4096;
const ZERO = Buffer.alloc(PAGE);

function memory(file) {
  const ch = readSnapshot(file).find(c => c.tag === 'MEMM');
  const d = ch.data;
  const pages = d.readUInt32LE(0);
  const nSet = d.readUInt32LE(4);
  const bm = d.subarray(8, 8 + Math.ceil(pages / 8));
  const body = 8 + bm.length;
  const map = new Map();
  let k = 0;
  for (let pg = 0; pg < pages; pg++) if (bm[pg >> 3] & (1 << (pg & 7))) map.set(pg, d.subarray(body + k * PAGE, body + ++k * PAGE));
  if (k !== nSet) throw Error(`${file}: ${k} pages in the bitmap, ${nSet} in the header`);
  return { pages, map };
}

const regionsFile = path.resolve(arg('regions', path.join(__dirname, '..', 'lib', 'region-map.generated.js')));
const RM = require(regionsFile);
const regions = Object.values(RM.REGIONS || RM).filter(r => r && typeof r.base === 'number');
const regionOf = (a) => {
  let best = null;
  for (const r of regions) if (a >= r.base && a < r.end && (!best || r.size < best.size)) best = r;
  return best ? best.name : '(none)';
};

const A = memory(files[0]), B = memory(files[1]);
const byRegion = new Map();
for (let pg = 0; pg < Math.max(A.pages, B.pages); pg++) {
  const a = A.map.get(pg) || ZERO, b = B.map.get(pg) || ZERO;
  if (a.equals(b)) continue;
  let n = 0, first = -1;
  for (let i = 0; i < PAGE; i++) if (a[i] !== b[i]) { n++; if (first < 0) first = i; }
  const name = regionOf(pg * PAGE);
  if (!byRegion.has(name)) byRegion.set(name, []);
  byRegion.get(name).push({ addr: pg * PAGE + first, bytes: n });
}
const show = +arg('pages', 4);
let total = 0;
for (const [name, list] of [...byRegion].sort((x, y) => y[1].length - x[1].length)) {
  total += list.length;
  console.log(`${name.padEnd(28)} ${String(list.length).padStart(6)} pages, ${list.reduce((s, x) => s + x.bytes, 0)} bytes` +
    (show ? `  e.g. ${list.slice(0, show).map(x => `0x${x.addr.toString(16)}(${x.bytes})`).join(' ')}` : ''));
}
console.log(total ? `${total} differing pages` : 'memory identical');
if (process.argv.includes('--globals')) {
  const g = (f) => JSON.parse(readSnapshot(f).find(c => c.tag === 'GLOB').data.toString('utf8'));
  const ga = JSON.stringify(g(files[0])), gb = JSON.stringify(g(files[1]));
  if (ga === gb) console.log('globals identical');
  else console.log('globals differ:', require('../lib/snapshot/session').firstDiff(JSON.parse(ga), JSON.parse(gb), '$'));
}
