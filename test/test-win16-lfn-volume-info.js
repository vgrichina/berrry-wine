'use strict';
// Public DOS3Call/INT21 on an authored NE: Windows 98 guest compatibility.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { bootRenderHarness } = require('./render-helper');

function image(far, row) {
  const { b } = modalImage(); b.fill(0, 0x200);
  const c = [], emit = (...v) => c.push(...v), word = v => emit(v & 255, v >>> 8 & 255);
  const mov = (r, v) => { emit(0x66, 0xb8 + r); word(v); word(v >>> 16); };
  const snapshot = off => {
    for (let r = 0; r < 8; r++) { emit(0x66, 0x89, 0x06 | r << 3); word(off + r * 4); }
    emit(0x9c, 0x8f, 0x06); word(off + 32);
    for (let r = 0; r < 4; r++) { emit(0x8c, 0x06 | r << 3); word(off + 34 + r * 2); }
  };
  // ES is deliberately a separate segment from DS, so DS:DI is a decoy.
  emit(0x0e, 0x07); // push CS; pop ES
  if (row.badSelector) { emit(0xb8); word(0); emit(0x8e, 0xc0); }
  for (const [r, v] of [[0, 0xabcd0000 | (row.service || 0x71a0)], [1, 0x11220000 | row.size],
    [2, 0x33440300], [3, 0x55660081], [5, 0x77880100], [6, 0x99aa0333],
    [7, 0xbbcc0000 | (row.output === undefined ? 0x800 : row.output)]]) mov(r, v);
  emit(0x68); word(row.flags === undefined ? 0xcd7 : row.flags); emit(0x9d); snapshot(0x100);
  let relocation;
  if (far) { emit(0x9a); relocation = c.length; word(0xffff); word(0); }
  else emit(0xcd, 0x21);
  snapshot(0x140);
  emit(0xc7, 0x06); word(0xf0); word(0x600d); emit(0xeb, 0xfe);
  b.set(c, 0x200); b.fill(0xa5, 0x200 + 0x7f0, 0x200 + 0x820);
  b.write(row.path + '\0', 0x1b00, 'ascii');
  b.writeUInt16LE(far ? 1 : 0, 0x1200);
  if (far) { b[0x1202] = 3; b[0x1203] = 1; b.writeUInt16LE(relocation, 0x1204);
    b.writeUInt16LE(2, 0x1206); b.writeUInt16LE(102, 0x1208); }
  return b;
}

async function main(wasm = fs.readFileSync(process.env.WINE_TEST_WASM || 'build/wine-assembly.wasm')) {
  const module = new WebAssembly.Module(wasm);
  let count = 0;
  for (const far of [false, true]) for (const row of [
    {path: 'C:\\', size: 16}, {path: 'c:\\', size: 4, flags: 0x246},
    {path: 'Q:\\', size: 16, mount: 3}, {path: 'R:\\', size: 5, mount: 5, cd: true},
    {path: 'D:\\', size: 16, mount: 5, cd: true},
    {path: 'D:\\', size: 16, error: 21},
    {path: 'Z:\\', size: 16, error: 15}, {path: 'A:\\', size: 16, error: 15},
    ...['', 'C:', 'C:\\missing', 'C:\\existing', '\\', '1:\\', 'C:/', '\\\\server\\share\\'].map(path => ({path, size: 16, error: 3})),
    ...[0, 1, 2, 3].map(size => ({path: 'C:\\', size, error: 122})),
    {path: 'R:\\', size: 4, mount: 5, error: 122},
    {path: 'C:\\', size: 16, output: 0xfffc, trap: true},
    {path: 'C:\\', size: 16, badSelector: true, trap: true},
    {path: 'C:\\', size: 16, service: 0x71a1, trap: true},
  ]) {
    const { exports: e, memory, hostCtx: { vfs } } = await bootRenderHarness({prebuiltModule: module, fonts: 'none'});
    if (row.mount) vfs.driveTypes = new Map([[row.path[0].toLowerCase(), row.mount]]);
    vfs.createDirectory('C:\\existing');
    const b = image(far, row); new Uint8Array(memory.buffer).set(b, e.get_staging());
    assert(e.load_ne(b.length)); const data = e.win16_seg_base_of(3), code = e.win16_seg_base_of(1);
    const get = off => e.guest_read8(data + off) | e.guest_read8(data + off + 1) << 8;
    const bytes = (base, off, n) => Buffer.from(Array.from({length: n}, (_, i) => e.guest_read8(base + off + i)));
    const dsGuard = bytes(data, 0x2f0, 0x110), stack = bytes(data, 0xfc00, 0x100);
    const stackTop = bytes(data, 0xff00, 0x100);
    let trapped;
    try { for (let i = 0; i < 10 && get(0xf0) !== 0x600d; i++) { e.clear_yield(); e.run(1000); } }
    catch (error) { trapped = error; }
    const label = JSON.stringify({far, ...row});
    if (row.trap) { assert(trapped instanceof WebAssembly.RuntimeError, label); assert.notEqual(get(0xf0), 0x600d, label); count++; continue; }
    if (trapped) throw trapped;
    assert.equal(get(0xf0), 0x600d, label + ' completes');
    assert.equal(get(0x160) & 1, row.error ? 1 : 0, label + ' carry');
    assert.equal(get(0x160) & ~1, get(0x120) & ~1, label + ' preserved flags');
    for (let r = 0; r < 8; r++) {
      assert.equal(get(0x142 + r * 4), get(0x102 + r * 4), label + ' register high ' + r);
      if (row.error || r >= 4) {
        if (r !== 0) assert.equal(get(0x140 + r * 4), get(0x100 + r * 4), label + ' preserved register ' + r);
      }
    }
    for (let off = 34; off < 42; off += 2) assert.equal(get(0x140 + off), get(0x100 + off), label + ' segment');
    assert.equal(get(0x140), row.error || 0, label + ' AX');
    if (!row.error) {
      assert.equal(get(0x14c), row.cd ? 0x4000 : 0x4006, label + ' capabilities');
      assert.equal(get(0x144), row.cd ? 221 : 255, label + ' component limit excluding NUL');
      assert.equal(get(0x148), 260, label + ' path limit including NUL');
    }
    const expected = Buffer.alloc(48, 0xa5);
    if (!row.error) expected.write((row.cd ? 'CDFS' : 'FAT') + '\0', 16, 'ascii');
    assert.deepEqual(bytes(code, 0x7f0, 48), expected, label + ' exact ES output/guards');
    assert.deepEqual(bytes(data, 0x2f0, 0x110), dsGuard, label + ' DS input and decoy unchanged');
    assert.deepEqual(bytes(data, 0xfc00, 0x100), stack, label + ' stack guard');
    assert.deepEqual(bytes(data, 0xff00, 0x100), stackTop, label + ' caller stack unchanged');
    count++;
  }
  console.log('PASS Win16 LFN volume information: ' + count + ' public DOS calls, VFS media, bounds, ABI and fail-fast');
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { main };
