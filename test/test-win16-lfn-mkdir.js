'use strict';
// Authored public NE DOS3Call/INT21; real Win98 guest VFS side effects.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { bootRenderHarness } = require('./render-helper');

function image(far, row) {
  const { b } = modalImage(); b.fill(0, 0x200);
  const c = [], emit = (...v) => c.push(...v), word = v => emit(v & 255, v >>> 8 & 255);
  const mov = (r, v) => { emit(0x66, 0xb8 + r); word(v); word(v >>> 16); };
  const snap = off => {
    for (let r = 0; r < 8; r++) { emit(0x66, 0x89, 0x06 | r << 3); word(off + r * 4); }
    emit(0x9c, 0x8f, 0x06); word(off + 32);
    for (let r = 0; r < 4; r++) { emit(0x8c, 0x06 | r << 3); word(off + 34 + r * 2); }
  };
  emit(0x0e, 0x07); // ES=CS, distinct from DS. Only DS:DX is the input.
  for (const [r, v] of [[0, 0xabcd0000 | (row.service ?? 0x7139)], [1, 0x11225aa5],
    [2, 0x33440000 | (row.input ?? 0xff8)], [3, 0x55660081], [5, 0x77880100],
    [6, 0x99aa0333], [7, 0xbbcc0111]]) mov(r, v);
  emit(0x68); word(row.flags); emit(0x9d); snap(0x100);
  let relocation;
  if (far) { emit(0x9a); relocation = c.length; word(0xffff); word(0); }
  else emit(0xcd, 0x21);
  snap(0x140);
  // Query extended error before any other service, then use existing public
  // attributes and find APIs to observe the actual created directory.
  emit(0xb8); word(0x5900); emit(0xcd, 0x21, 0xa3); word(0x1c0);
  emit(0xb8); word(0x4300); emit(0xba); word(row.input ?? 0xff8); emit(0xcd, 0x21);
  snap(0x180);
  emit(0xb8); word(0x1a00); emit(0xba); word(0x240); emit(0xcd, 0x21);
  emit(0xb8); word(0x4e00); emit(0xb9); word(0x10);
  emit(0xba); word(row.input ?? 0xff8); emit(0xcd, 0x21);
  emit(0x9c, 0x8f, 0x06); word(0x1c2);
  emit(0xc7, 0x06); word(0xf0); word(0x600d); emit(0xeb, 0xfe);
  assert(c.length < 0x7f0); b.set(c, 0x200);
  b.writeUInt16LE(far ? 1 : 0, 0x1200);
  if (far) { b[0x1202] = 3; b[0x1203] = 1; b.writeUInt16LE(relocation, 0x1204);
    b.writeUInt16LE(2, 0x1206); b.writeUInt16LE(102, 0x1208); }
  return { b, relocation, length: c.length };
}

async function main(wasm = fs.readFileSync(process.env.WINE_TEST_WASM || 'build/wine-assembly.wasm')) {
  const module = new WebAssembly.Module(wasm);
  const { exports: e, memory, hostCtx: { vfs } } = await bootRenderHarness({prebuiltModule: module, fonts: 'none'});
  const bytes = (p, n) => Buffer.from(Array.from({length: n}, (_, i) => e.guest_read8(p + i)));
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  vfs.createDirectory('C:\\work'); assert(vfs.setCurrentDirectory('C:\\work'));
  vfs.files.set('c:\\collision.dat', {data: Uint8Array.of(7, 8, 9), attrs: 0x21});
  vfs.driveTypes = new Map([['q', 3], ['r', 5]]);
  vfs.dirs.add('q:\\'); vfs.dirs.add('r:\\');
  vfs.setDriveReadOnly('r');
  // The actual original-installer pathname leads the regression. A success
  // must be a new directory, followed by repeat/case-repeat error controls.
  const cases = [
    {path: 'C:\\WINDOWS\\TEMP\\WZSE1.tmp', created: 'c:\\windows\\temp\\wzse1.tmp'},
    {path: 'C:\\WINDOWS\\TEMP\\WZSE1.tmp', error: 5},
    {path: 'c:\\windows\\temp\\wzse1.TMP', error: 5},
    {path: 'Long Directory', created: 'c:\\work\\long directory'},
    {path: 'c:Long Directory', error: 5},
    {path: '\\Root Directory', created: 'c:\\root directory'},
    {path: 'C:/work/Long Directory/child', created: 'c:\\work\\long directory\\child'},
    {path: 'Q:\\Mounted Directory', created: 'q:\\mounted directory'},
    {path: 'R:\\Read Only', error: 5},
    {path: 'D:\\No Media', error: 21},
    {path: 'Z:\\Invalid Drive', error: 3},
    {path: 'C:\\absent\\child', error: 3},
    {path: 'C:\\absent\\deeper\\child', error: 3},
    {path: 'C:\\collision.dat', error: 5},
    {path: 'C:\\collision.dat\\child', error: 3},
    {path: 'C:\\' + 'x'.repeat(255), created: 'c:\\' + 'x'.repeat(255)},
    {path: 'C:\\' + 'x'.repeat(256), error: 3},
    ...['', '1:\\invalid', 'C:\\bad*', 'C:\\bad?', 'C:\\bad|', 'C:\\bad:colon', 'x'.repeat(260)].map(path => ({path, error: 3})),
    ...['C:\\', '.', '..', 'C:\\work\\.'].map(path => ({path, error: 5})),
    {path: '\\\\server\\share\\dir', trap: true},
    {path: 'C:\\never-created', service: 0x713a, trap: true},
    {path: 'C:\\never-created', service: 0x713b, trap: true},
    {path: 'C:\\never-created', service: 0x7138, trap: true},
    {path: 'abcd', input: 0xfffe, trap: true},
  ];
  const first = image(true, {...cases[0], flags: 0xcd7});
  new Uint8Array(memory.buffer).set(first.b, e.get_staging()); assert(e.load_ne(first.b.length));
  const code = e.win16_seg_base_of(1), data = e.win16_seg_base_of(3);
  const cs = e.win16_sreg(1), ds = e.win16_sreg(3), sp = e.get_esp();
  assert.notEqual(cs, ds); const farCall = bytes(code + first.relocation, 4);
  let count = 0;
  for (const far of [false, true]) {
    // Both routes must independently create the original temporary directory.
    vfs.dirs.delete('c:\\windows\\temp\\wzse1.tmp');
    for (const row of cases) if (row.created) vfs.dirs.delete(row.created);
    for (const row of cases) {
      const fixture = image(far, {...row, flags: far ? 0xcd6 : 0xcd7});
      if (far) farCall.copy(fixture.b, 0x200 + fixture.relocation);
      put(code, fixture.b.subarray(0x200, 0x200 + fixture.length));
      e.win16_set_sreg(1, cs); e.win16_set_sreg(3, ds); e.win16_set_sreg(0, cs);
      e.set_eip(code); e.set_esp(sp); e.clear_yield();
      put(data + 0xf0, Buffer.alloc(2));
      const input = row.input ?? 0xff8, source = Buffer.from(row.path + '\0', 'ascii');
      put(data + input, source); put(code + input, Buffer.from('C:\\DECOY\0'));
      const beforeDirs = new Set(vfs.dirs), beforeFiles = [...vfs.files].map(([p, f]) => [p, f.attrs, Buffer.from(f.data)]);
      const cwd = vfs.getCurrentDirectory(), stackGuard = bytes(data + 0xff00, 256);
      const get = off => bytes(data + off, 2).readUInt16LE();
      let trapped;
      try { for (let i = 0; i < 10 && get(0xf0) !== 0x600d; i++) { e.clear_yield(); e.run(1000); } }
      catch (error) { trapped = error; }
      const label = `${far ? 'DOS3Call' : 'INT21'} ${row.service ?? 0x7139} ${row.path}`;
      if (row.trap) { assert(trapped instanceof WebAssembly.RuntimeError, label); assert.notEqual(get(0xf0), 0x600d, label); }
      else {
        if (trapped) throw trapped;
        assert.equal(get(0xf0), 0x600d, label + ' continuation');
        const pre = bytes(data + 0x100, 42), post = bytes(data + 0x140, 42);
        assert.equal(post.readUInt16LE(32), (pre.readUInt16LE(32) & ~1) | (row.error ? 1 : 0), label + ' CF/flags');
        assert.equal(post.readUInt16LE(), row.error ?? 0, label + ' AX');
        assert.deepEqual(post.subarray(2, 32), pre.subarray(2, 32), label + ' full registers and Pascal SP');
        assert.deepEqual(post.subarray(34), pre.subarray(34), label + ' segments');
        if (row.error) assert.equal(get(0x1c0), row.error, label + ' AH59 remembers failure');
        if (row.created) {
          beforeDirs.add(row.created);
          assert.equal(get(0x1a0) & 1, 0, label + ' attributes query succeeds');
          assert.equal(get(0x184), 0x10, label + ' real directory attributes');
          assert.equal(get(0x1c2) & 1, 0, label + ' find succeeds');
          assert.equal(e.guest_read8(data + 0x240 + 21), 0x10, label + ' find directory attributes');
        }
      }
      assert.deepEqual(vfs.dirs, beforeDirs, label + ' exact single-directory mutation; no implicit parents');
      assert.deepEqual([...vfs.files].map(([p, f]) => [p, f.attrs, Buffer.from(f.data)]), beforeFiles, label + ' files unchanged');
      assert.deepEqual(bytes(data + input, source.length), source, label + ' source unchanged');
      assert.deepEqual(bytes(data + 0xff00, 256), stackGuard, label + ' caller stack guard');
      assert.equal(vfs.getCurrentDirectory(), cwd, label + ' cwd unchanged');
      count++;
    }
  }
  console.log(`PASS Win16 LFN mkdir: ${count} public calls, actual attributes/find, repeat/error controls, registers/CF/segments/Pascal stack`);
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { main };
