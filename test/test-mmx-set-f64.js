'use strict';
// An MMX write leaves SE=0xFFFF in the aliased x87 register, and $mmx_set
// spells out the f64 approximation $phys80_decode gives for that SE instead
// of calling it (see src/06c-mmx.wat). This checks, for edge and random
// mantissas, that MOVQ MM0,[m] leaves the same ST0 as FLD TBYTE of the same
// 80-bit image (FST m64 of each, bit for bit), and the same image (FSTP
// m80). (No timing tripwire: the saving is ~2% of an MMX loop, below
// what a wall-clock ratio resolves; tools/perf-micro.js --shapes=mmx
// measures it.)
//
//   node test/test-mmx-set-f64.js [build/wine-assembly.wasm]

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

let seed = 0x2545F4914F6CDD1Dn;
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
  const MMX = ib + 0x200000, X87 = ib + 0x201000;
  const IN = ib + 0x1000000, F64 = IN + 0x20, M80 = IN + 0x40;
  const STACK = ib + 0xF00000;
  const dv = () => new DataView(e.memory.buffer);
  const put = (at, bytes) => new Uint8Array(e.memory.buffer).set(bytes, g2w(at));
  // fninit; movq mm0,[IN]; fst qword [F64]; fstp tbyte [M80]; emms; ret
  put(MMX, [0xDB, 0xE3, 0x0F, 0x6F, 0x05, ...d32(IN), 0xDD, 0x15, ...d32(F64),
    0xDB, 0x3D, ...d32(M80), 0x0F, 0x77, 0xC3]);
  // fninit; fld tbyte [IN]; fst qword [F64]; fstp tbyte [M80]; ret
  put(X87, [0xDB, 0xE3, 0xDB, 0x2D, ...d32(IN), 0xDD, 0x15, ...d32(F64),
    0xDB, 0x3D, ...d32(M80), 0xC3]);
  const run = at => {
    e.set_esp(STACK); dv().setUint32(g2w(STACK), 0, true); e.set_eip(at);
    for (let i = 0; i < 1000; i++) { e.run(0x7FFFFFFF); if (e.get_eip() === 0) return; }
    throw new Error('guest did not return');
  };
  const probe = (at, m) => {
    const v = dv();
    v.setBigUint64(g2w(IN), m, true); v.setUint16(g2w(IN) + 8, 0xFFFF, true);
    v.setBigUint64(g2w(F64), 0x1234n, true);
    run(at);
    const w = dv();
    return { f64: w.getBigUint64(g2w(F64), true).toString(16), m: w.getBigUint64(g2w(M80), true).toString(16), se: w.getUint16(g2w(M80) + 8, true) };
  };
  const TOP = 1n << 63n, ALL = (1n << 64n) - 1n;
  const values = [0n, 1n, TOP, TOP + 1n, ALL, ALL >> 1n, 0xC000000000000000n, 0x4000000000000000n];
  for (let i = 0; i < 64; i++) values.push(rnd64());
  for (const m of values) {
    const got = probe(MMX, m), want = probe(X87, m);
    assert.deepEqual(got, want, `MOVQ MM0 image ${m.toString(16)}`);
    assert.equal(got.m, m.toString(16), `image mantissa ${m.toString(16)}`);
    assert.equal(got.se, 0xFFFF, `image SE ${m.toString(16)}`);
  }

  console.log(JSON.stringify({ values: values.length }));
  console.log('PASS test-mmx-set-f64');
}

main().catch(err => { console.error(err); process.exit(1); });
