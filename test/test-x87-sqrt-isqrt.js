'use strict';
// FSQRT's exact guards ($phys80_sqrt_exact, $phys80_sqrt_rounded_bounded)
// take the integer square root through $isqrt_u64 (an f64 seed plus integer
// correction) instead of 32/64-digit restoring loops. This drives seeded
// random and edge 80-bit inputs through real guest FSQRT in every bounded
// binade, precision control and rounding mode, and checks the stored 80-bit
// result, PE and C1 against an independent BigInt model. A wrong correction
// step (off-by-one root, lost remainder bit) shows up as a mantissa or C1
// mismatch. Then a cost tripwire: a FLD ST0/FSQRT/FSTP ST0 loop must cost
// under 1.8x the same loop with FADD ST0,ST1 (isqrt 1.25x; the restoring
// loops 2.7x, M1 node 24).
//
//   node test/test-x87-sqrt-isqrt.js [build/wine-assembly.wasm]

const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');

const wasmPath = process.argv[2] || path.join(__dirname, '..', 'build', 'wine-assembly.wasm');
const d32 = v => [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF];

// One-section PE (same shape tools/perf-micro.js uses): no game file needed.
function tinyPe(imageBase = 0x400000) {
  const img = Buffer.alloc(0x400);
  const pe = 0x80, o = pe + 24, sec = o + 0xE0;
  img.writeUInt16LE(0x5A4D, 0); img.writeUInt32LE(pe, 0x3C); img.writeUInt32LE(0x4550, pe);
  img.writeUInt16LE(0x014C, pe + 4); img.writeUInt16LE(1, pe + 6); img.writeUInt16LE(0xE0, pe + 20);
  img.writeUInt16LE(0x0102, pe + 22); img.writeUInt16LE(0x010B, o);
  img.writeUInt32LE(0x200, o + 4); img.writeUInt32LE(0x1000, o + 16); img.writeUInt32LE(0x1000, o + 20);
  img.writeUInt32LE(imageBase, o + 28); img.writeUInt32LE(0x1000, o + 32); img.writeUInt32LE(0x200, o + 36);
  img.writeUInt16LE(4, o + 40); img.writeUInt16LE(4, o + 48); img.writeUInt32LE(0x2000, o + 56);
  img.writeUInt32LE(0x200, o + 60); img.writeUInt16LE(2, o + 68);
  img.writeUInt32LE(0x100000, o + 72); img.writeUInt32LE(0x1000, o + 76);
  img.writeUInt32LE(0x100000, o + 80); img.writeUInt32LE(0x1000, o + 84); img.writeUInt32LE(16, o + 92);
  img.write('.text\0\0\0', sec, 'ascii'); img.writeUInt32LE(0x1000, sec + 8); img.writeUInt32LE(0x1000, sec + 12);
  img.writeUInt32LE(0x200, sec + 16); img.writeUInt32LE(0x200, sec + 20); img.writeUInt32LE(0xE0000060, sec + 36);
  img[0x200] = 0xC3;
  return img;
}

// ---- model: correctly rounded sqrt of a positive normal 80-bit value ----
function isqrt(n) { if (n < 2n) return n; let x = 1n << BigInt((n.toString(2).length + 1) >> 1); for (;;) { const y = (x + n / x) >> 1n; if (y >= x) return x; x = y; } }
const BITS = { 0: 24, 2: 53, 3: 64 };
function model(m, se, pc, rc) {
  const p = BITS[pc];
  let e = Math.floor((se - 16383) / 2);
  const shift = se - 16446 - 2 * e + 2 * (p - 1);
  let n = m, d = 1n;
  if (shift >= 0) n <<= BigInt(shift); else d <<= BigInt(-shift);
  const q = isqrt(n / d);
  const inexact = q * q * d !== n;
  const cmp = 4n * n - (2n * q + 1n) ** 2n * d;
  const up = inexact && (rc === 2 || (rc === 0 && (cmp > 0n || (cmp === 0n && (q & 1n) === 1n))));
  let r = q + (up ? 1n : 0n);
  if (r === 1n << BigInt(p)) { r >>= 1n; e++; }
  return { m: r << BigInt(64 - p), se: e + 16383, PE: inexact ? 1 : 0, C1: up ? 1 : 0 };
}

// Binades $phys80_sqrt_rounded_bounded accepts (inexact roots are exact only there).
const SES = [1, 2, 15358, 15359, 16380, 16381, 16382, 16383, 16384, 16385, 16431, 16432, 17407, 17408, 32765, 32766];

let seed = 0x9E3779B97F4A7C15n;
const rnd64 = () => { seed ^= seed << 13n; seed &= (1n << 64n) - 1n; seed ^= seed >> 7n; seed ^= seed << 17n; seed &= (1n << 64n) - 1n; return seed; };

async function main() {
  const e = (await WebAssembly.instantiate(fs.readFileSync(wasmPath), {
    host: new Proxy({ memory: new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true }) },
      { get: (t, k) => (k in t ? t[k] : (k === 'math_log2' ? Math.log2 : k === 'math_pow2' ? x => 2 ** x : () => 0)) }),
  })).instance.exports;
  const pe = tinyPe();
  new Uint8Array(e.memory.buffer).set(pe, e.get_staging());
  assert.ok(e.load_pe(pe.length) >= 0, 'load_pe');
  if (e.set_uop) e.set_uop(0);
  const g2w = ga => e.guest_to_wasm(ga >>> 0) >>> 0;
  const ib = e.get_image_base();
  const CODE = ib + 0x200000, CODE2 = ib + 0x201000, CODE3 = ib + 0x202000;
  const IN = ib + 0x1000000, OUT = IN + 0x20, CW = IN + 0x40, SW = IN + 0x44;
  const STACK = ib + 0xF00000;
  const dv = () => new DataView(e.memory.buffer);
  const put = (at, bytes) => new Uint8Array(e.memory.buffer).set(bytes, g2w(at));
  // fninit; fldcw [CW]; fld tbyte [IN]; fsqrt; fstp tbyte [OUT]; fnstsw [SW]; ret
  put(CODE, [0xDB, 0xE3, 0xD9, 0x2D, ...d32(CW), 0xDB, 0x2D, ...d32(IN), 0xD9, 0xFA,
    0xDB, 0x3D, ...d32(OUT), 0xDD, 0x3D, ...d32(SW), 0xC3]);
  const run = at => {
    e.set_esp(STACK); dv().setUint32(g2w(STACK), 0, true); e.set_eip(at);
    for (let i = 0; i < 1000; i++) { e.run(0x7FFFFFFF); if (e.get_eip() === 0) return; }
    throw new Error('guest did not return');
  };
  const sqrt80 = (m, se, pc, rc) => {
    const v = dv();
    v.setBigUint64(g2w(IN), m, true); v.setUint16(g2w(IN) + 8, se, true);
    v.setUint16(g2w(CW), 0x7F | (pc << 8) | (rc << 10), true);
    run(CODE);
    const sw = dv().getUint16(g2w(SW), true);
    return { m: dv().getBigUint64(g2w(OUT), true), se: dv().getUint16(g2w(OUT) + 8, true), PE: (sw >> 5) & 1, C1: (sw >> 9) & 1 };
  };

  const inputs = [];
  const TOP = 1n << 63n, ALL = (1n << 64n) - 1n;
  for (const se of SES) {
    for (const m of [TOP, ALL, TOP + 1n, ALL - 1n, 0xC000000000000000n, 0xB504F333F9DE6484n, 0xB504F333F9DE6485n]) inputs.push([m, se]);
    for (let i = 0; i < 24; i++) inputs.push([rnd64() | TOP, se]);
    // Near-squares: root r (any width), r^2 normalized, +-1 ulp.
    for (let i = 0; i < 12; i++) {
      const w = 12n + (rnd64() % 21n);              // 12..32-bit roots: exact guard territory
      const r = (rnd64() >> (64n - w)) | (1n << (w - 1n)) | 1n;
      const sq = r * r, norm = sq << BigInt(64 - sq.toString(2).length);
      for (const dlt of [-1n, 0n, 1n]) { const m = norm + dlt; if (m >= TOP && m <= ALL) inputs.push([m, se]); }
    }
    // Ties at each precision: (2q+1)^2/4 style midpoints shifted into place.
    for (const p of [24n, 53n]) {
      const q = (rnd64() >> (64n - p)) | (1n << (p - 1n));
      const mid = (2n * q + 1n) ** 2n, norm = mid << BigInt(64 - mid.toString(2).length);
      if (mid.toString(2).length <= 64) inputs.push([norm, se]);
    }
  }
  let cases = 0;
  for (const [m, se] of inputs) for (const pc of [0, 2, 3]) for (let rc = 0; rc < 4; rc++) {
    const want = model(m, se, pc, rc), got = sqrt80(m, se, pc, rc);
    cases++;
    if (got.m !== want.m || got.se !== want.se || got.PE !== want.PE || got.C1 !== want.C1) {
      throw new Error(`FSQRT m=${m.toString(16)} se=${se} pc=${pc} rc=${rc}: got ${got.m.toString(16)}/${got.se} PE${got.PE} C1${got.C1}, want ${want.m.toString(16)}/${want.se} PE${want.PE} C1${want.C1}`);
    }
  }

  // Cost: N x (fld st0; fsqrt; fstp st0) against N x (fld st0; fadd st0,st1;
  // fstp st0) on 1.5 loaded once as m80. One process, interleaved, min of 7.
  const N = 20000;
  const loop = body => [0xB9, ...d32(N), 0xDB, 0xE3, 0xDB, 0x2D, ...d32(IN), ...body, 0x49, 0x75, 0x100 - (body.length + 3), 0xDD, 0xD8, 0xC3];
  put(CODE2, loop([0xD9, 0xC0, 0xD9, 0xFA, 0xDD, 0xD8]));
  put(CODE3, loop([0xD9, 0xC0, 0xD8, 0xC1, 0xDD, 0xD8]));
  dv().setBigUint64(g2w(IN), 0xC000000000000000n, true); dv().setUint16(g2w(IN) + 8, 16383, true);
  const time = at => { const t0 = process.hrtime.bigint(); run(at); return Number(process.hrtime.bigint() - t0); };
  for (let i = 0; i < 3; i++) { time(CODE2); time(CODE3); }
  let s = Infinity, a = Infinity;
  for (let i = 0; i < 7; i++) { s = Math.min(s, time(CODE2)); a = Math.min(a, time(CODE3)); }
  const ratio = s / a;
  console.log(JSON.stringify({ cases, inputs: inputs.length, fsqrtVsFaddLoop: +ratio.toFixed(2) }));
  assert.ok(ratio < 1.8, `FSQRT loop costs ${ratio.toFixed(2)}x the FADD loop (isqrt 1.25x, restoring loops 2.7x)`);
  console.log('PASS test-x87-sqrt-isqrt');
}
main().catch(err => { console.error(err.stack || err); process.exit(1); });
