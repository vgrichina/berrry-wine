'use strict';
// Authored public DOS/Win16 calls for guest filesystem compatibility.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { bootRenderHarness } = require('./render-helper');

function image(far, row = {}) {
  const { b } = modalImage(); b.fill(0, 0x200);
  const c = [], emit = (...v) => c.push(...v), word = v => emit(v & 255, v >>> 8 & 255);
  const mov = (r, v) => { emit(0x66, 0xb8 + r); word(v); word(v >>> 16); };
  const snap = off => {
    for (let r = 0; r < 8; r++) { emit(0x66, 0x89, 0x06 | r << 3); word(off + r * 4); }
    emit(0x9c, 0x8f, 0x06); word(off + 32);
    for (let r = 0; r < 4; r++) { emit(0x8c, 0x06 | r << 3); word(off + 34 + r * 2); }
  };
  for (const [r, v] of [[0, 0xabcd7160], [1, 0x11220000 | (row.cx ?? 1)],
    [2, 0x3344070a], [3, 0x55660000], [5, 0x77883ed4],
    [6, 0x99aa0000 | (row.input ?? 0x498)], [7, 0xbbcc0000 | (row.output ?? 0x3dd0)]]) mov(r, v);
  emit(0x68); word(far ? 0xcd7 : 0xcd6); emit(0x9d); snap(0x100);
  let relocation;
  if (far) { emit(0x9a); relocation = c.length; word(0xffff); word(0); } else emit(0xcd, 0x21);
  snap(0x140); emit(0xc7, 0x06); word(0xf0); word(0x600d); emit(0xeb, 0xfe);
  b.set(c, 0x200); b.writeUInt16LE(far ? 1 : 0, 0x1200);
  if (far) { b[0x1202] = 3; b[0x1203] = 1; b.writeUInt16LE(relocation, 0x1204); b.writeUInt16LE(2, 0x1206); b.writeUInt16LE(102, 0x1208); }
  return { b, relocation, length: c.length };
}

async function main() {
  const wasm = fs.readFileSync(process.env.WINE_TEST_WASM || 'build/wine-assembly.wasm');
  const { exports: e, memory, hostCtx: { vfs } } = await bootRenderHarness({ fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm) });
  const first = image(true), put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  new Uint8Array(memory.buffer).set(first.b, e.get_staging()); assert(e.load_ne(first.b.length));
  const code = e.win16_seg_base_of(1), data = e.win16_seg_base_of(3), cs = e.win16_sreg(1), ds = e.win16_sreg(3), sp = e.get_esp();
  const farCall = bytes(code + first.relocation, 4), hostCwd = process.cwd();
  for (const p of ['C:\\WINDOWS\\TEMP\\WZSE1.tmp', 'C:\\SHORT83', 'C:\\Long Directory', 'R:\\MEDIA']) vfs.createDirectory(p);
  vfs.driveTypes = new Map([['r', 5]]); vfs.dirs.add('r:\\'); vfs.setDriveReadOnly('r');
  vfs.files.set('c:\\short83\\one.dat', { data: Buffer.from('KEEP'), name: 'One.dat', attrs: 32 });
  vfs.files.set('c:\\short83\\litera~1.txt', { data: Buffer.from('ALIAS'), attrs: 32 });
  for (const name of ['abcdefgh.xyz', 'abcdefghi.xyz', 'a.xyzz', 'a+b.txt', "a!#$_-'.txt", 'a.b.c', 'nodot']) {
    vfs.files.set('c:\\short83\\' + name, { data: Buffer.from('KEEP'), attrs: 32 });
  }
  assert(vfs.setCurrentDirectory('C:\\WINDOWS\\TEMP\\WZSE1.tmp'));
  const maxPrefix = 'C:\\' + '12345678\\'.repeat(28);
  for (let n = 1; n <= 4; n++) vfs.ensureParentDirs(maxPrefix + 'a'.repeat(n) + '\\one');
  const rows = [
    // Same service/register offsets as the retained caller. The old log did
    // not retain DS:0498 bytes; the path below is an authored parent control.
    { path: 'C:\\WINDOWS\\TEMP\\WZSE1.tmp\\..', want: 'C:\\WINDOWS\\TEMP' },
    { path: '..', want: 'C:\\WINDOWS\\TEMP' },
    { path: '.', want: 'C:\\WINDOWS\\TEMP\\WZSE1.TMP' },
    { path: 'c:/short83/one.dat', want: 'C:\\SHORT83\\ONE.DAT', input: 0xff8, output: 0x1ff8 },
    { path: 'C:..', want: 'C:\\WINDOWS\\TEMP', cx: 0x8001 },
    { path: '\\short83\\litera~1.txt', want: 'C:\\SHORT83\\LITERA~1.TXT' },
    { path: '\\short83\\abcdefgh.xyz', want: 'C:\\SHORT83\\ABCDEFGH.XYZ' },
    { path: "\\short83\\a!#$_-'.txt", want: "C:\\SHORT83\\A!#$_-'.TXT" },
    { path: '\\short83\\nodot', want: 'C:\\SHORT83\\NODOT' },
    { path: 'C:\\..\\..', want: 'C:\\' },
    ...[1, 2, 3, 4].map(n => ({ path: maxPrefix + 'a'.repeat(n), want: maxPrefix + 'A'.repeat(n) })),
    { path: 'R:\\MEDIA', want: 'R:\\MEDIA' },
    { path: 'R:\\', want: 'R:\\' },
    { path: 'D:\\', error: 21 },
    { path: 'D:\\NOFILE', error: 21 },
    { path: 'c:\\short83\\one.dat', want: 'C:\\SHORT83\\ONE.DAT', output: 0x498 },
    { path: 'C:', error: 2 },
    { path: 'C:\\missing\\one.dat', error: 2 },
    { path: 'C:\\short83\\missing.dat', error: 2 },
    { path: 'C:\\short83\\one.dat\\leaf', error: 2 },
    ...['', '1:\\one.dat', 'Q:\\one.dat', 'C:\\bad*', 'C:\\bad?', 'C:\\' + 'x'.repeat(257)].map(path => ({ path, error: 3 })),
    { path: 'C:\\Long Directory', trap: true },
    ...['abcdefghi.xyz', 'a.xyzz', 'a+b.txt', 'a.b.c'].map(name => ({ path: 'C:\\short83\\' + name, trap: true })),
    { path: 'R:MEDIA', trap: true },
    { path: 'C:\\LONGDI~1', error: 2 },
    { path: '\\\\server\\share', trap: true },
    { path: 'C:\\SHORT83', cx: 0x1001, trap: true },
    { path: 'C:\\SHORT83', cx: 0, trap: true },
    { path: 'C:\\SHORT83', output: 0xffff, trap: true },
    { path: 'C:\\SHORT83', input: 0xffff, trap: true },
  ];
  let count = 0;
  for (const far of [true, false]) for (const row of rows) {
    const f = image(far, row); if (far) farCall.copy(f.b, 0x200 + f.relocation);
    put(code, f.b.subarray(0x200, 0x200 + f.length)); e.win16_set_sreg(1, cs); e.win16_set_sreg(3, ds); e.win16_set_sreg(0, ds); e.set_eip(code); e.set_esp(sp); e.clear_yield();
    const input = row.input ?? 0x498, output = row.output ?? 0x3dd0;
    put(data + 0xf0, Buffer.alloc(2)); put(data + output - 8, Buffer.alloc(280, 0xa5)); put(data + input, Buffer.from(row.path + '\0'));
    const before = bytes(data + output - 8, 280), source = bytes(data + input, row.path.length + 1);
    const state = () => ({ cwd: vfs.cwd, dirs: [...vfs.dirs], files: [...vfs.files].map(([p, f]) => [p, f.name, f.attrs, Buffer.from(f.data)]), finds: vfs.findHandles.size });
    const old = state(); let trapped;
    try { for (let i = 0; i < 10 && bytes(data + 0xf0, 2).readUInt16LE() !== 0x600d; i++) { e.clear_yield(); e.run(1000); } } catch (error) { trapped = error; }
    const label = (far ? 'DOS3Call ' : 'INT21 ') + JSON.stringify(row); count++;
    if (row.trap) assert(trapped instanceof WebAssembly.RuntimeError, label);
    else {
      if (trapped) { console.error(label); throw trapped; }
      assert.equal(bytes(data + 0xf0, 2).readUInt16LE(), 0x600d, label);
      const pre = bytes(data + 0x100, 42), post = bytes(data + 0x140, 42);
      assert.equal(post.readUInt16LE(), row.error || 0, label + ' AX');
      assert.equal(post.readUInt16LE(32), (pre.readUInt16LE(32) & ~1) | (row.error ? 1 : 0), label + ' flags');
      assert.deepEqual(post.subarray(2, 32), pre.subarray(2, 32), label + ' registers/stack');
      assert.deepEqual(post.subarray(34), pre.subarray(34), label + ' segments');
    }
    const expected = Buffer.from(before); if (row.want && !row.trap) Buffer.from(row.want + '\0').copy(expected, 8);
    assert.deepEqual(bytes(data + output - 8, 280), expected, label + ' output/guards');
    if (input !== output) assert.deepEqual(bytes(data + input, source.length), source, label + ' source');
    assert.deepEqual(state(), old, label + ' filesystem/cwd/handles'); assert.equal(process.cwd(), hostCwd);
  }
  console.log('PASS ' + count + ' public Win16 short-path calls: real VFS existence, DOS8.3/case/cwd, bounds, overlap, errors and ABI');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
