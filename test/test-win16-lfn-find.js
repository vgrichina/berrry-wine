'use strict';
// Public DOS services in an authored NE: Windows 98 filesystem compatibility.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { bootRenderHarness } = require('./render-helper');
function image(far, row) {
  const { b } = modalImage(); b.fill(0, 0x200); b.writeUInt16LE(0, 0x80 + 0x46);
  const c = [], emit = (...v) => c.push(...v), word = v => emit(v & 255, v >>> 8 & 255);
  const mov = (r, v) => { emit(0x66, 0xb8 + r); word(v); word(v >>> 16); };
  const snap = off => {
    for (let r = 0; r < 8; r++) { emit(0x66, 0x89, 0x06 | r << 3); word(off + r * 4); }
    emit(0x9c, 0x8f, 0x06); word(off + 32);
    for (let r = 0; r < 4; r++) { emit(0x8c, 0x06 | r << 3); word(off + 34 + r * 2); }
  };
  if (row.nullES) emit(0x6a, 0, 0x07); else emit(row.sameSeg ? 0x1e : 0x0e, 0x07);
  for (const [r, v] of [[0, 0xabcd0000 | (row.service ?? 0x714e)], [1, 0x11220000 | (row.attrs ?? 0x10)],
    [2, 0x33440000 | (row.input ?? 0xff8)], [3, 0x55660000 | (row.handle ?? 0x99f)],
    [5, 0x77880100], [6, 0x99aa0000 | (row.format ?? 0)], [7, 0xbbcc0000 | (row.output ?? 0x1ff8)]]) mov(r, v);
  emit(0x68); word(far ? 0xcd6 : 0xcd7); emit(0x9d); snap(0x100);
  let relocation;
  if (far) { emit(0x9a); relocation = c.length; word(0xffff); word(0); }
  else emit(0xcd, 0x21);
  snap(0x140);
  emit(0xb8); word(0x5900); emit(0xcd, 0x21, 0xa3); word(0x1c0);
  emit(0xc7, 0x06); word(0xf0); word(0x600d); emit(0xeb, 0xfe);
  b.set(c, 0x200); b.writeUInt16LE(far ? 1 : 0, 0x1200);
  if (far) { b[0x1202] = 3; b[0x1203] = 1; b.writeUInt16LE(relocation, 0x1204);
    b.writeUInt16LE(2, 0x1206); b.writeUInt16LE(102, 0x1208); }
  return { b, relocation, length: c.length };
}
async function main(wasm = fs.readFileSync(process.env.WINE_TEST_WASM || 'build/wine-assembly.wasm')) {
  const { exports: e, memory, hostCtx: { vfs } } = await bootRenderHarness({prebuiltModule: new WebAssembly.Module(wasm), fonts: 'none'});
  const bytes = (p, n) => Buffer.from(Array.from({length: n}, (_, i) => e.guest_read8(p + i)));
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const stamp = {lo: 0x12345678, hi: 0x01bf53eb};
  vfs.createDirectory('C:\\find'); vfs.createDirectory('C:\\find\\folder');
  vfs.createDirectory('C:\\find\\empty'); assert(vfs.setCurrentDirectory('C:\\find'));
  const files = [['plain.txt', 0x20, 7], ['read.txt', 0x21, 19], ['hidden.txt', 0x22, 23],
    ['system.txt', 0x24, 29], ['Long File Name.txt', 0x20, 31], ['nodot', 0x20, 3], ['x1.bin', 0x20, 11]];
  for (const [name, attrs, size] of files) vfs.files.set('c:\\find\\' + name.toLowerCase(), {
    name, attrs, data: new Uint8Array(size), creationTime: {...stamp}, lastAccessTime: {...stamp}, lastWriteTime: {...stamp}});
  vfs.files.set('c:\\normal.dat', {data: Uint8Array.of(9), creationTime: {...stamp}, lastAccessTime: {...stamp}, lastWriteTime: {...stamp}});
  vfs.createDirectory('C:\\conversion');
  vfs.files.set('c:\\conversion\\snow☃.dat', {name: 'snow☃.dat', data: new Uint8Array(4), attrs: 0x20, creationTime: {...stamp}, lastAccessTime: {...stamp}, lastWriteTime: {...stamp}});
  const filesystem = () => ({dirs: [...vfs.dirs], files: [...vfs.files].map(([p, f]) => [p, f.attrs, Buffer.from(f.data), f.creationTime, f.lastAccessTime, f.lastWriteTime])});
  const beforeFilesystem = filesystem();
  const initial = image(true, {}); new Uint8Array(memory.buffer).set(initial.b, e.get_staging()); assert(e.load_ne(initial.b.length));
  const code = e.win16_seg_base_of(1), data = e.win16_seg_base_of(3), cs = e.win16_sreg(1), ds = e.win16_sreg(3), sp = e.get_esp();
  assert.notEqual(cs, ds); const farCall = bytes(code + initial.relocation, 4); let count = 0;
  const z = b => b.subarray(0, b.indexOf(0) < 0 ? b.length : b.indexOf(0)).toString('ascii');
  for (const far of [false, true]) {
    function call(row = {}) {
      const fixture = image(far, row); if (far) farCall.copy(fixture.b, 0x200 + fixture.relocation);
      put(code, fixture.b.subarray(0x200, 0x200 + fixture.length));
      e.win16_set_sreg(1, cs); e.win16_set_sreg(3, ds); e.win16_set_sreg(0, row.sameSeg ? ds : cs);
      e.set_eip(code); e.set_esp(sp); e.clear_yield(); put(data + 0xf0, Buffer.alloc(2));
      const source = Buffer.from((row.path ?? 'C:\\find\\*.txt') + '\0');
      put(data + (row.input ?? 0xff8), source);
      const output = (row.sameSeg ? data : code) + (row.output ?? 0x1ff8);
      put(output - 1, Buffer.alloc(322, 0xa5));
      const before = [...vfs.findHandles.keys()], stack = bytes(data + 0xfc00, 128);
      let trapped; try { for (let i = 0; i < 10 && bytes(data + 0xf0, 2).readUInt16LE() !== 0x600d; i++) { e.clear_yield(); e.run(1000); } }
      catch (error) { trapped = error; }
      const label = `${far ? 'DOS3Call' : 'INT21'} ${JSON.stringify(row)}`; count++;
      if (row.trap) { assert(trapped instanceof WebAssembly.RuntimeError, label); assert.deepEqual([...vfs.findHandles.keys()], before, label + ' trap before opening/advancing'); return; }
      if (trapped) throw trapped;
      assert.equal(bytes(data + 0xf0, 2).readUInt16LE(), 0x600d, label + ' continuation');
      const pre = bytes(data + 0x100, 42), post = bytes(data + 0x140, 42), ax = post.readUInt16LE();
      assert.equal(post.readUInt16LE(32), (pre.readUInt16LE(32) & ~1) | (row.error ? 1 : 0), label + ' CF/flags');
      if (row.error) { assert.equal(ax, row.error, label + ' AX error'); assert.equal(bytes(data + 0x1c0, 2).readUInt16LE(), row.error, label + ' AH59'); }
      else if ((row.service ?? 0x714e) === 0x714e) assert(ax >= 5 && ax < 0x100, label + ' mapped handle');
      else assert.equal(ax, row.service === 0x71a1 ? 0 : 0x714f, label + ' unspecified success AX preserved');
      assert.deepEqual(post.subarray(2, 4), pre.subarray(2, 4), label + ' high AX');
      assert.deepEqual(post.subarray(6, 32), pre.subarray(6, 32), label + ' full registers/Pascal stack');
      assert.deepEqual(post.subarray(34), pre.subarray(34), label + ' segments');
      assert.equal(post.readUInt16LE(4), row.error || row.service === 0x71a1 ? pre.readUInt16LE(4) : (row.conversion ?? 0), label + ' CX conversion');
      const record = bytes(output, 318);
      if (row.error || row.service === 0x71a1) assert.deepEqual(record, Buffer.alloc(318, 0xa5), label + ' no error/close output');
      else {
        assert.equal(record.readUInt32LE(36), 0); assert.equal(record.readUInt32LE(40), 0);
        assert.deepEqual(record.subarray(304), Buffer.alloc(14), label + ' no invented alias');
        if (row.name) assert.equal(z(record.subarray(44, 304)), row.name, label + ' primary name');
        if (row.size !== undefined) assert.equal(record.readUInt32LE(32), row.size, label + ' real size');
        if (row.expectedAttrs !== undefined) assert.equal(record.readUInt32LE(), row.expectedAttrs, label + ' actual attributes');
        if (row.size) for (const at of [4, 12, 20]) { assert.equal(record.readUInt32LE(at), stamp.lo); assert.equal(record.readUInt32LE(at + 4), stamp.hi); }
      }
      assert.equal(e.guest_read8(output - 1), 0xa5); assert.deepEqual(bytes(output + 318, 3), Buffer.alloc(3, 0xa5));
      assert.deepEqual(bytes(data + 0xfc00, 128), stack, label + ' stack guard');
      assert.deepEqual(bytes(data + (row.input ?? 0xff8), source.length), source, label + ' source');
      return {handle: ax, name: z(record.subarray(44, 304))};
    }
    const close = handle => call({service: 0x71a1, handle});
    const actual = call({input: 0x3b1a, output: 0x6d2, sameSeg: true, attrs: 0x10, path: 'C:\\find\\folder', name: 'folder'}); close(actual.handle);
    const first = call({path: 'C:\\find\\Long File Name.txt', name: 'Long File Name.txt', size: 31, expectedAttrs: 0x20});
    assert.equal(vfs.findHandles.size, 1); close(first.handle); assert.equal(vfs.findHandles.size, 0);
    call({service: 0x71a1, handle: first.handle, error: 6}); call({service: 0x714f, handle: first.handle, error: 6});
    const second = call({path: 'C:\\find\\plain.txt', name: 'plain.txt', size: 7, expectedAttrs: 0x20});
    assert.equal(second.handle, first.handle, 'released DOS slot reused');
    call({service: 0x714f, handle: second.handle, error: 18}); assert.equal(vfs.findHandles.size, 1, 'exhausted search retained until close'); close(second.handle);
    for (const [attrs, names] of [[0, ['Long File Name.txt', 'plain.txt', 'read.txt']], [0x16, ['hidden.txt', 'Long File Name.txt', 'plain.txt', 'read.txt', 'system.txt']], [0x2020, ['Long File Name.txt', 'plain.txt', 'read.txt']], [0x0202, ['hidden.txt']]]) {
      const row = call({attrs}), found = [row.name];
      for (let i = 1; i < names.length; i++) found.push(call({service: 0x714f, handle: row.handle}).name);
      call({service: 0x714f, handle: row.handle, error: 18}); assert.deepEqual(found, names); close(row.handle);
    }
    for (const row of [
      {path: 'C:\\conversion\\*', attrs: 0, name: 'snow_.dat', size: 4, conversion: 1},
      {path: 'C:\\normal.dat', name: 'normal.dat', size: 1, expectedAttrs: 0},
      {path: 'C:\\find\\folder', attrs: 0x1010, name: 'folder', size: 0, expectedAttrs: 0x10},
      {path: 'C:\\find\\*File*', attrs: 0, name: 'Long File Name.txt', size: 31},
      {path: 'C:\\find\\x?.bin', attrs: 0, name: 'x1.bin', size: 11},
      {path: 'C:\\find\\nodot', attrs: 0, name: 'nodot', size: 3},
      {path: 'nodot', input: 65536 - 6, name: 'nodot', size: 3},
      {path: 'plain.txt', attrs: 0, sameSeg: true, name: 'plain.txt', size: 7},
      {path: 'C:\\find\\plain.txt', output: 65536 - 318, name: 'plain.txt', size: 7},
    ]) { const r = call(row); close(r.handle); }
    const all = call({path: 'C:\\find\\*.*', attrs: 0}); const names = [all.name];
    for (let i = 1; i < 5; i++) names.push(call({service: 0x714f, handle: all.handle}).name);
    assert(names.includes('nodot')); call({service: 0x714f, handle: all.handle, error: 18}); close(all.handle);
    for (const row of [
      {path: 'C:\\find\\empty\\*', attrs: 0, error: 2}, {path: 'C:\\find\\missing*', error: 2},
      {path: 'C:\\find\\hidden.txt', attrs: 0, error: 2}, {path: 'C:\\find\\folder', attrs: 0, error: 2},
      {path: 'C:\\absent\\*', error: 3}, {path: 'D:\\*', error: 21}, {path: 'Z:\\*', error: 3},
      {path: 'C:\\fi*\\*', error: 3}, {path: '', error: 3}, {path: 'C:\\bad|name', error: 3},
      {service: 0x714f, handle: 0xffff, error: 6}, {service: 0x71a1, handle: 0, error: 6},
      {format: 1, trap: true}, {format: 2, trap: true}, {attrs: 8, trap: true}, {attrs: 0x40, trap: true},
      {path: '\\\\server\\share\\*', trap: true}, {input: 0xfffe, path: 'abcd', trap: true},
      {nullES: true, trap: true}, {output: 65536 - 317, trap: true}, {service: 0x7138, trap: true},
    ]) { call(row); assert.equal(vfs.findHandles.size, 0, 'no unpublished search leak'); }
    const a = call({path: 'plain.txt'}), b = call({path: 'read.txt'}); assert.equal(vfs.findHandles.size, 2);
    close(a.handle); assert.equal(vfs.findHandles.size, 1); close(b.handle); assert.equal(vfs.findHandles.size, 0);
    const held = [];
    for (let i = 0; i < 251; i++) held.push(call({path: 'plain.txt'}).handle);
    assert.equal(vfs.findHandles.size, 251); call({path: 'plain.txt', error: 4});
    assert.equal(vfs.findHandles.size, 251, 'DOS handle exhaustion closes unpublished provider handle');
    for (const handle of held) close(handle);
    assert.equal(vfs.findHandles.size, 0);
  }
  // A fresh process in the same instance retires any still-live enumerator.
  const leakFixture = image(false, {}); put(code, leakFixture.b.subarray(0x200, 0x200 + leakFixture.length));
  e.win16_set_sreg(1, cs); e.win16_set_sreg(3, ds); e.set_eip(code); e.set_esp(sp);
  put(data + 0xff8, Buffer.from('C:\\find\\plain.txt\0')); put(data + 0xf0, Buffer.alloc(2));
  for (let i = 0; i < 10 && bytes(data + 0xf0, 2).readUInt16LE() !== 0x600d; i++) { e.clear_yield(); e.run(1000); }
  assert.equal(vfs.findHandles.size, 1);
  new Uint8Array(memory.buffer).set(initial.b, e.get_staging()); assert(e.load_ne(initial.b.length));
  assert.equal(vfs.findHandles.size, 0, 'process handle reset closes live VFS searches');
  assert.deepEqual(filesystem(), beforeFilesystem, 'enumeration preserves real namespace, file bytes, attributes and timestamps');
  console.log(`PASS Win16 LFN find: ${count} public calls; real entries/filter/names/sizes/FILETIME, segmented bounds, registers/CF/stack, close/reuse/errors`);
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { main };
