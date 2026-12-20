'use strict';
// Real NE GDI.25 calls against the canonical module: public handles, pixels,
// Pascal frames and signed coordinates. No game files or added WAT exports.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { neLifecycleImage } = require('./helpers/ne-lifecycle-image');
const { bootRenderHarness } = require('./render-helper');

function image() {
  const b = Buffer.alloc(0x3000), n = 0x80;
  const w = (p, v) => b.writeUInt16LE(v & 65535, p);
  neLifecycleImage().copy(b, 0, 0, 0x200);
  for (const [o, v] of [[12, 1], [18, 0x100], [24, 0xff00], [26, 2],
    [30, 1], [0x42, 0x1000], [0x44, 0x100], [0x46, 0x1000],
    [0x48, 0x200], [0x4a, 0x800], [0x4e, 0], [0x90, 0]]) w(n + o, v);
  b[n + 0xb0] = 3; b.write('GDI', n + 0xb1);
  b.fill(0, 0x200);
  const code = [], rel = [];
  const emit = (...a) => code.push(...a);
  const word = v => emit(v & 255, v >>> 8 & 255);
  const push = v => { emit(0x68); word(v); };
  const load = o => { emit(0xff, 0x36); word(o); };
  const save = o => { emit(0xa3); word(o); };
  const api = o => { emit(0x9a); rel.push({ at: code.length, o }); word(65535); word(0); };
  const color = c => { push(c >>> 16); push(c); };
  const sp = o => { emit(0x8b, 0xc4); save(o); };
  const pixels = out => {
    for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
      load(0x10); push(x); push(y); api(83); save(out);
      emit(0x89, 0x16); word(out + 2); out += 4;
    }
  };
  sp(0x20);
  emit(0x8c, 0xd8); save(0x22); emit(0x8c, 0xc0); save(0x24);
  push(0); api(52); save(0x10); // CreateCompatibleDC
  push(5); push(5); push(1); push(32); push(0); push(0); api(48); save(0x12);
  load(0x10); load(0x12); api(45); save(0x14);
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
    load(0x10); push(x); push(y);
    color(x === 0 || x === 4 || y === 0 || y === 4 ? 0x00b06428 :
      ((x + y) % 2 ? 0x00593715 : 0x0046c28a)); api(31);
  }
  color(0x00912bd7); api(66); save(0x16);
  load(0x10); load(0x16); api(45); save(0x18);
  const flood = (hdc, x, y, out) => {
    emit(0xbb, 0x5a, 0x5a, 0xbd, 0x6d, 0x6d, 0xbe, 0x7b, 0x7b, 0xbf, 0x7c, 0x7c);
    if (hdc === null) load(0x10); else push(hdc);
    push(x); push(y); color(0x00b06428); api(25); save(out); sp(out + 2);
    emit(0x89, 0x1e); word(out + 4); emit(0x89, 0x2e); word(out + 6);
    emit(0x89, 0x36); word(out + 8); emit(0x89, 0x3e); word(out + 10);
    emit(0x8c, 0xd8); save(out + 12); emit(0x8c, 0xc0); save(out + 14);
  };
  flood(null, 2, 2, 0x40); pixels(0x100);
  flood(null, 0, 2, 0x50); // boundary seed
  flood(null, -1, 2, 0x60); // outside surface, signed WORD
  flood(0, 2, 2, 0x70); // invalid DC
  pixels(0x180);
  // A negative logical seed maps to the same positive device point.
  color(0x003c71a9); api(66); save(0x1a);
  load(0x10); load(0x1a); api(45);
  load(0x10); push(-3); push(-7); api(11); // SetWindowOrg
  flood(null, -1, -5, 0x80);
  load(0x10); push(0); push(0); api(11); pixels(0x200);
  load(0x10); push(1); push(1); push(2); push(2); api(22); // IntersectClipRect
  flood(null, 3, 3, 0x90); // seed excluded by clip
  load(0x10); load(0x18); api(45);
  load(0x16); api(69); load(0x1a); api(69);
  load(0x10); load(0x14); api(45); load(0x12); api(69); load(0x10); api(68);
  sp(0x26); emit(0xc7, 0x06, 0x7e, 0x03, 0x0d, 0x60, 0xeb, 0xfe);
  assert(code.length < 0x1000);
  b.set(code, 0x200); w(0x1200, rel.length);
  assert(0x1202 + rel.length * 8 < 0x2000);
  rel.forEach((r, i) => { const p = 0x1202 + i * 8;
    b[p] = 3; b[p + 1] = 1; w(p + 2, r.at); w(p + 4, 1); w(p + 6, r.o);
  });
  return b;
}

async function main() {
  const file = process.env.WINE_ASSEMBLY_WASM || path.join(__dirname, '../build/wine-assembly.wasm');
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none',
    prebuiltModule: new WebAssembly.Module(fs.readFileSync(file)) });
  const bytes = image(); new Uint8Array(memory.buffer).set(bytes, e.get_staging());
  assert(e.load_ne(bytes.length) > 0);
  const base = e.win16_seg_base_of(2), r = o => e.guest_read8(base + o) |
    e.guest_read8(base + o + 1) << 8;
  for (let i = 0; i < 200 && r(0x37e) !== 0x600d; i++) { e.clear_yield(); e.run(500); }
  assert.equal(r(0x37e), 0x600d, 'bounded NE completion');
  assert(r(0x10)); assert(r(0x12)); assert(r(0x16)); assert(r(0x1a));
  for (const [out, ok] of [[0x40, true], [0x50, false], [0x60, false],
    [0x70, false], [0x80, true], [0x90, false]]) {
    assert.equal(r(out) !== 0, ok, 'FloodFill result at ' + out.toString(16));
    assert.equal(r(out + 2), r(0x20), 'Pascal far-return cleanup');
    assert.deepEqual([4, 6, 8, 10].map(o => r(out + o)), [0x5a5a, 0x6d6d, 0x7b7b, 0x7c7c]);
    assert.equal(r(out + 12), r(0x22), 'DS preserved');
    assert.equal(r(out + 14), r(0x24), 'ES preserved');
  }
  const expected = fill => Array.from({ length: 25 }, (_, i) =>
    i % 5 === 0 || i % 5 === 4 || i < 5 || i >= 20 ? 0x00b06428 : fill);
  const pixels = out => Array.from({ length: 25 }, (_, i) => (r(out + i * 4) |
    r(out + i * 4 + 2) << 16) >>> 0);
  assert.deepEqual(pixels(0x100), expected(0x00912bd7), 'multicolor enclosed region, exact public COLORREF pixels');
  assert.deepEqual(pixels(0x180), expected(0x00912bd7), 'failed fills preserve every pixel');
  assert.deepEqual(pixels(0x200), expected(0x003c71a9), 'signed logical seed and DC origin');
  assert.equal(r(0x26), r(0x20), 'all public API Pascal frames balanced');
  console.log('PASS Win16 GDI.25 FloodFill: real NE calls, border pixels, brush, signed origin, clip/boundary/outside/invalid failures, Pascal ABI');
}
if (require.main === module) main().catch(error => { console.error(error.stack); process.exitCode = 1; });
module.exports = { image, main };
