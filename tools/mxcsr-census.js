#!/usr/bin/env node
// Census of LDMXCSR / STMXCSR (0F AE /2, /3, memory forms) across a corpus of
// PEs, and which MXCSR values the code near each LDMXCSR loads.
//
//   node tools/mxcsr-census.js [path ...] [--all] [--json] [--detail]
//
// With no paths, walks test/binaries (following symlinks, like mmx-census.js).
//
// Why: neither execution path models MXCSR. The threaded decoder lowers only
// SFENCE (0F AE F8) and traps every other 0F AE form ($th_bad_opcode), the µop
// tier refuses them, and SSE arithmetic always uses the reset MXCSR (round to
// nearest even, no DAZ/FTZ, exceptions masked, flags not kept). So a guest that
// executes LDMXCSR does not run at all today, and the question "which games set
// a non-default MXCSR" is a static one first: which binaries carry the
// instruction, whether it sits in a store/modify/load sequence, and which
// constants feed it (RC = bits 13-14 0x6000, FTZ = bit 15 0x8000, DAZ = bit 6
// 0x40, masks = bits 7-12 0x1F80, flags = bits 0-5).
//
// Detection is a linear byte sweep, so it over-reports: `0F AE` with reg 2/3
// inside a longer instruction or in data. A site counts as `paired` when the
// other form sits within 0x80 bytes (the stmxcsr; modify; ldmxcsr idiom, or the
// save/restore around a block), which is the precision filter; a lone hit is a
// lead only. The CPUID gate column counts `test/bt` of EDX bit 25 (SSE) or 26
// (SSE2) and the IsProcessorFeaturePresent(6/10) pushes, so a binary that only
// touches MXCSR behind a feature check (every MSVC CRT since 7.0) is visible.
'use strict';

const fs = require('fs');
const path = require('path');
const { readPE } = require('../lib/pe');

function walk(dir, out) {
  let ents;
  try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    const p = path.join(dir, e.name);
    let st;
    try { st = fs.statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p, out);
    else if (/\.(exe|dll|scr|ape|ax|ocx|cpl|drv|u|int)$/i.test(e.name) && st.size > 0x400) out.push(p);
  }
  return out;
}

// ModRM length past the ModRM byte (SIB + displacement), 32-bit addressing.
function modrmExtra(buf, i) {
  const m = buf[i], mod = m >> 6, rm = m & 7;
  if (mod === 3) return 0;
  let n = 0;
  if (rm === 4) { n++; if (mod === 0 && (buf[i + 1] & 7) === 5) n += 4; }
  if (mod === 0 && rm === 5) n += 4;
  if (mod === 1) n += 1;
  if (mod === 2) n += 4;
  return n;
}

function scan(buf, start, end) {
  const r = { ld: [], st: [], gate: 0 };
  for (let i = start; i + 2 < end; i++) {
    if (buf[i] === 0x0F && buf[i + 1] === 0xAE) {
      const m = buf[i + 2], mod = m >> 6, reg = (m >> 3) & 7;
      const prev = buf[i - 1];
      // 66/F2/F3 in front makes it another instruction (or a misread)
      if (mod !== 3 && (reg === 2 || reg === 3) && prev !== 0x66 && prev !== 0xF2 && prev !== 0xF3) {
        (reg === 2 ? r.ld : r.st).push({ off: i, len: 3 + modrmExtra(buf, i + 2) });
      }
    }
    // test edx, 0x02000000 / 0x04000000 (F7 C2 imm32), bt edx,25/26 (0F BA E2 19/1A)
    if (buf[i] === 0xF7 && buf[i + 1] === 0xC2) {
      const v = buf.readUInt32LE(i + 2);
      if (v === 0x02000000 || v === 0x04000000 || v === 0x06000000) r.gate++;
    }
    if (buf[i] === 0x0F && buf[i + 1] === 0xBA && buf[i + 2] === 0xE2 && (buf[i + 3] === 0x19 || buf[i + 3] === 0x1A)) r.gate++;
    // push 6 / push 10; call [IsProcessorFeaturePresent] is too loose to
    // match by bytes alone; leave it to --detail readers.
  }
  return r;
}

// 32-bit immediates in the 40 bytes before an LDMXCSR that look like MXCSR
// values or masks: anything that touches RC/FTZ/DAZ, or the reset 0x1F80.
function nearConsts(buf, off) {
  const out = new Set();
  for (let i = Math.max(0, off - 40); i < off - 3; i++) {
    const v = buf.readUInt32LE(i);
    if (v === 0x1F80 || v === 0x9FC0 || v === 0x8040 || v === 0x8000 || v === 0x40 ||
        v === 0xFFFF9FFF || v === 0x6000 || v === 0x2000 || v === 0x4000 || v === 0x7F80 ||
        v === 0xFFFF7FBF || v === 0x5F80 || v === 0x3F80 || v === 0x9F80 || v === 0x1FC0 ||
        v === 0xFFFF7FFF || v === 0xFFFFFFBF || v === 0xFFFF1FFF || v === 0xFFC0) out.add('0x' + v.toString(16));
  }
  return [...out];
}

function main() {
  const argv = process.argv.slice(2);
  const flag = n => argv.includes(`--${n}`);
  const paths = argv.filter(a => !a.startsWith('--'));
  const asJson = flag('json'), detail = flag('detail'), showAll = flag('all');
  let files = [];
  for (const p of paths.length ? paths : [path.join(__dirname, '..', 'test', 'binaries')]) {
    let st;
    try { st = fs.statSync(p); } catch { console.error(`mxcsr-census: cannot stat ${p}`); continue; }
    if (st.isDirectory()) walk(p, files); else files.push(p);
  }
  // the same bytes under two names (symlinked corpora) count once
  const seen = new Map();
  files = [...new Set(files.map(f => { try { return fs.realpathSync(f); } catch { return f; } }))].sort();
  const rows = [];
  for (const f of files) {
    let pe;
    try { pe = readPE(f); } catch { continue; }
    const st = fs.statSync(f);
    const key = st.size + ':' + pe.buf.subarray(0, 4096).toString('base64').slice(0, 64);
    if (seen.has(key)) continue;
    seen.set(key, f);
    const ld = [], stx = [];
    let gate = 0;
    for (const s of pe.sections) {
      if (!s.isCode) continue;
      const size = Math.min(s.rawSize, pe.buf.length - s.rawOff);
      if (!(size > 0)) continue;
      const r = scan(pe.buf, s.rawOff, s.rawOff + size);
      ld.push(...r.ld); stx.push(...r.st); gate += r.gate;
    }
    if (!ld.length && !stx.length && !showAll) continue;
    const near = (a, list) => list.some(b => Math.abs(b.off - a.off) <= 0x80);
    const ldSites = ld.map(x => ({ va: pe.off2va(x.off), paired: near(x, stx), consts: nearConsts(pe.buf, x.off),
      bytes: [...pe.buf.subarray(Math.max(0, x.off - 24), x.off + x.len)].map(b => b.toString(16).padStart(2, '0')).join(' ') }));
    const paired = ldSites.filter(x => x.paired).length;
    rows.push({ file: path.relative(path.join(__dirname, '..'), f), ld: ld.length, st: stx.length, paired, gate,
      consts: [...new Set(ldSites.flatMap(x => x.consts))],
      sites: detail ? ldSites : undefined,
      stSites: detail ? stx.map(x => pe.off2va(x.off)) : undefined });
  }
  rows.sort((a, b) => b.paired - a.paired || b.ld - a.ld);
  if (asJson) { console.log(JSON.stringify(rows, null, 1)); return; }
  const hex = v => '0x' + (v >>> 0).toString(16);
  for (const r of rows) {
    console.log(`${String(r.ld).padStart(4)} ld ${String(r.st).padStart(4)} st ${String(r.paired).padStart(3)} paired ` +
      `gate ${String(r.gate).padStart(2)}  ${r.file}${r.consts.length ? '  consts ' + r.consts.join(',') : ''}`);
    if (detail) {
      for (const s of r.sites) console.log(`    ld ${hex(s.va)}${s.paired ? ' paired' : ''}${s.consts.length ? ' ' + s.consts.join(',') : ''}  ${s.bytes}`);
      if (r.stSites.length) console.log(`    st ${r.stSites.map(hex).join(', ')}`);
    }
  }
  console.log(`${rows.length} file(s) with an LDMXCSR/STMXCSR byte pattern; ${rows.filter(r => r.paired).length} with paired sites`);
}

main();
