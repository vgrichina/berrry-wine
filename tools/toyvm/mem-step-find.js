#!/usr/bin/env node
'use strict';

// Find the guest variable that one repeated input moves by a fixed step: a
// view angle under equal mouse motions, a counter under equal key presses.
//
//   node tools/toyvm/mem-step-find.js STILL.bin D0.bin D1.bin D2.bin ... [--mod=2048,360] [--tol=1] [--top=40]
//
// The dumps are dos-app-run.js `mem:FILE` actions. STILL is taken before D0
// with no input between them (a value that moved there is noise); D0..Dn are
// taken with the same input between each consecutive pair (rmove:M:0 ...).
// For every aligned 16- and 32-bit little-endian word, and for each modulus
// (the word's own range, and --mod values when the word stays below them),
// the step between consecutive dumps must be nonzero, of one sign and within
// --tol of the median. Candidates print with that median step, most uniform
// first; a view angle of a 2048-unit circle stepping s per dump turns 360*s/2048
// degrees per input.

const fs = require('fs');

const argv = process.argv.slice(2);
const opt = (name, d) => { const a = argv.find(s => s.startsWith(`--${name}=`)); return a ? a.slice(name.length + 3) : d; };
const files = argv.filter(a => !a.startsWith('--'));
if (files.length < 4) {
  console.error('usage: node tools/toyvm/mem-step-find.js STILL.bin D0.bin D1.bin D2.bin ... [--mod=2048,360] [--tol=1] [--top=40]');
  process.exit(2);
}
const tol = Number(opt('tol', 1)), top = Number(opt('top', 40)), rel = Number(opt('rel', 0.02));
const mods = String(opt('mod', '2048,360,65536')).split(',').map(Number).filter(n => n > 0);
const dumps = files.map(f => fs.readFileSync(f));
const len = Math.min(...dumps.map(d => d.length)) & ~3;
const [still, ...seq] = dumps;
const out = [];

const signedMod = (d, m) => { let v = ((d % m) + m) % m; if (v > m / 2) v -= m; return v; };
for (const width of [2, 4]) {
  const rd = width === 2 ? (b, o) => b.readUInt16LE(o) : (b, o) => b.readUInt32LE(o);
  const own = width === 2 ? 65536 : 2 ** 32;
  for (let o = 0; o < len; o += width) {
    const v0 = rd(seq[0], o);
    if (rd(still, o) !== v0) continue;
    const vals = seq.map(b => rd(b, o));
    if (vals[1] === v0) continue;
    const top_ = Math.max(...vals);
    for (const m of [own, ...mods.filter(x => x < own)]) {
      if (m < own && top_ >= m) continue;
      const steps = [];
      for (let i = 1; i < vals.length; i++) steps.push(signedMod(vals[i] - vals[i - 1], m));
      if (steps.some(s => s === 0)) break;
      const sign = Math.sign(steps[0]);
      if (steps.some(s => Math.sign(s) !== sign)) break;
      const sorted = [...steps].sort((a, b) => a - b), med = sorted[sorted.length >> 1];
      const spread = Math.max(...steps.map(s => Math.abs(s - med)));
      if (spread > Math.max(tol, Math.abs(med) * rel)) continue;
      out.push({ o, width, m, med, spread, vals });
      break;
    }
  }
}
out.sort((a, b) => a.spread / Math.abs(a.med) - b.spread / Math.abs(b.med));
console.log(`${out.length} candidates over ${seq.length - 1} steps`);
for (const c of out.slice(0, top)) {
  console.log(`0x${c.o.toString(16)} u${c.width * 8} mod ${c.m}: step ${c.med} (spread ${c.spread})  ${c.vals.join(' ')}`);
}
