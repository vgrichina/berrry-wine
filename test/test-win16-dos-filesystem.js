'use strict';
// Authored NE instructions call KERNEL.102 and INT21 with the real VFS.
// Windows 98 guest filesystem compatibility; no original game is attributed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { compileSrcWasm } = require('./compile-src');
const { bootRenderHarness } = require('./render-helper');

const seam = `
  (func (export "dosfs_selector") (param $index i32) (param $base i32) (param $size i32) (param $reg i32)
    (call $win16_seg_set (local.get $index) (local.get $base) (local.get $size) (i32.const 1) (i32.const 0))
    (call $win16_set_sreg (local.get $reg) (call $win16_index_to_sel (local.get $index))))
`;

function fixture(row, far) {
  const { b } = modalImage(); b.fill(0, 0x200);
  const c = [], emit = (...v) => c.push(...v);
  const w = v => emit(v & 255, v >>> 8 & 255);
  const d = v => { w(v); w(v >>> 16); };
  const mov = (r, v) => { emit(0x66, 0xb8 + r); d(v); };
  const snapshot = off => {
    for (let r = 0; r < 8; r++) { emit(0x66, 0x89, 0x06 | r << 3); w(off + r * 4); }
    for (const [r, at] of [[0, 32], [1, 34], [2, 36], [3, 38]]) {
      emit(0x8c, 0x06 | r << 3); w(off + at);
    }
    emit(0x9c, 0x8f, 0x06); w(off + 40); // PUSHF; POP [mem], no register clobber
  };
  const input = row.input ?? 0xff8, output = row.output ?? 0x1ff8;
  const service = row.service ?? 0x7160;
  for (const [r, v] of [[0, 0xbabe0000 | service], [1, 0xa5a50000 | (row.cx ?? 2)],
    [2, 0x98760000 | input], [3, 0x12345a5a], [5, 0x456789ab],
    [6, 0x87650000 | input], [7, 0x43210000 | output]]) mov(r, v);
  emit(0x68); w(row.flags ?? 0xcd7); emit(0x9d); // independent CF/non-CF flag seed
  snapshot(0x100);
  let relocation;
  if (far) { emit(0x9a); relocation = c.length; w(0xffff); w(0); }
  else emit(0xcd, 0x21);
  snapshot(0x140);
  emit(0xc7, 0x06); w(0xf0); w(0x600d); emit(0xeb, 0xfe);
  b.set(c, 0x200); b.writeUInt16LE(far ? 1 : 0, 0x1200);
  if (far) {
    b[0x1202] = 3; b[0x1203] = 1; b.writeUInt16LE(relocation, 0x1204);
    b.writeUInt16LE(2, 0x1206); b.writeUInt16LE(102, 0x1208);
  }
  return { b, input, output, relocation, codeLength: c.length };
}

async function main() {
  const wasm = process.env.WINE_TEST_WASM ? fs.readFileSync(process.env.WINE_TEST_WASM) :
    compileSrcWasm((f, s) => f === '13-exports.wat' ? s + seam : s);
  const logs = [];
  const { exports: e, memory, hostCtx: { vfs } } = await bootRenderHarness({
    fonts: 'none', prebuiltModule: new WebAssembly.Module(wasm),
    extraHostOverrides: { log_i32: n => logs.push(n >>> 0) },
  });
  const put = (p, bytes) => bytes.forEach((v, i) => e.guest_write8(p + i, v));
  const bytes = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const directory = p => { vfs.createDirectory(p); };
  const file = (p, name) => {
    vfs.ensureParentDirs(p.toLowerCase());
    vfs.files.set(p.toLowerCase(), { data: Uint8Array.of(7, 8, 9), name, attrs: 32 });
  };
  const cases = [
    { path: 'c:/empty', service: 0x3a8f, error: 0, setup: () => directory('C:\\Empty'), removed: 'c:\\empty' },
    { path: 'Relative', service: 0x3a00, error: 0, setup: () => directory('C:\\work\\Relative'), removed: 'c:\\work\\relative' },
    { path: 'C:drive', service: 0x3aff, error: 0, setup: () => directory('C:\\work\\drive'), removed: 'c:\\work\\drive' },
    { path: '\\EMPTY83', service: 0x3a00, error: 0, setup: () => directory('C:\\EMPTY83'), removed: 'c:\\empty83' },
    { path: 'C:\\Long Directory', service: 0x3a00, error: 0, setup: () => directory('C:\\Long Directory'), removed: 'c:\\long directory' },
    { path: 'C:\\missing', service: 0x3a00, error: 3 },
    { path: 'C:\\full', service: 0x3a00, error: 5, setup: () => file('C:\\full\\hidden.dat', 'Hidden.dat') },
    { path: 'C:\\tree', service: 0x3a00, error: 5, setup: () => { directory('C:\\tree'); directory('C:\\tree\\child'); } },
    { path: 'C:\\', service: 0x3a00, error: 5 },
    { path: 'C:\\WORK\\.', service: 0x3a00, error: 16 },
    { path: '.', service: 0x3a00, error: 16 },
    { path: '..', service: 0x3a00, error: 5 },
    { path: 'C:\\one.dat', service: 0x3a00, error: 3 },
    { path: '', service: 0x3a00, error: 3 },
    { path: 'Q:\\absent', service: 0x3a00, error: 3 },
    { path: 'C:\\bad*', service: 0x3a00, error: 3 },
    { path: 'c:/mixed directory/one.txt', want: 'C:\\mixed directory\\MiXeD.txt',
      setup: () => file('C:\\Mixed Directory\\one.txt', 'MiXeD.txt'), unsupported: true },
    { path: 'c:/mixed directory/mixed.txt', want: 'C:\\mixed directory\\MiXeD.txt' },
    { path: '.\\..\\SHORT83\\ONE.DAT', want: 'C:\\short83\\One.dat' },
    { path: 'C:..\\SHORT83\\ONE.DAT', want: 'C:\\short83\\One.dat', cx: 0x8002 },
    { path: '\\SHORT83\\ONE.DAT', want: 'C:\\short83\\One.dat' },
    { path: 'D:\\', want: 'D:\\' },
    { path: 'C:\\', want: 'C:\\' },
    { path: '.', want: 'C:\\work' },
    { path: 'C:', error: 2 },
    { path: 'Q:\\one.dat', error: 3 },
    { path: '1:\\one.dat', error: 3 },
    { path: 'C:\\missing\\one.dat', error: 2 },
    { path: 'C:\\one.dat\\leaf', error: 2 },
    { path: 'C:\\bad?name', error: 3 },
    { path: '', error: 3 },
    { path: 'x'.repeat(260), error: 3 },
    { path: 'C:\\' + 'a'.repeat(253), error: 3 },
    { path: 'C:\\missing-final.dat', unsupported: true },
    { path: 'C:\\MIXEDD~1\\mixed.txt', unsupported: true },
    { path: '\\\\server\\share\\one.dat', unsupported: true },
    { path: 'C:\\SHORT83\\ONE.DAT', cx: 0, unsupported: true },
    { path: 'C:\\SHORT83\\ONE.DAT', cx: 1, want: 'C:\\SHORT83\\ONE.DAT' },
    { path: 'C:\\SHORT83\\ONE.DAT', cx: 3, unsupported: true },
    { path: 'C:\\SHORT83\\ONE.DAT', cx: 0x1002, unsupported: true },
    { path: 'C:\\SHORT83\\ONE.DAT', service: 0x7161, unsupported: true },
    { path: 'C:\\SHORT83\\ONE.DAT', service: 0x7f00, unsupported: true },
  ];
  // Metadata spelling differs only in case, independently of the query.
  file('C:\\Mixed Directory\\mixed.txt', 'MiXeD.txt');
  file('C:\\SHORT83\\one.dat', 'One.dat'); file('C:\\one.dat', 'one.dat');
  directory('C:\\work'); directory('D:\\'); assert(vfs.setCurrentDirectory('C:\\work'));
  // One genuine process. Install each small authored instruction sequence via
  // guest writes, which also invalidate code; do not replace a live NE task.
  const initial = fixture(cases[0], true);
  new Uint8Array(memory.buffer).set(initial.b, e.get_staging()); assert(e.load_ne(initial.b.length) > 0);
  const normalData = e.win16_seg_base_of(3), normalDS = e.win16_sreg(3), normalCS = e.win16_sreg(1);
  const codeBase = e.win16_seg_base_of(1), stack = e.get_esp();
  const farCall = bytes(codeBase + initial.relocation, 4);
  let count = 0;
  const run = (row, far) => {
    row.setup?.();
    const { b, input, output, relocation, codeLength } = fixture(row, far);
    if (far) farCall.copy(b, 0x200 + relocation);
    put(codeBase, b.subarray(0x200, 0x200 + codeLength));
    e.win16_set_sreg(1, normalCS); e.set_eip(codeBase); e.set_esp(stack); e.clear_yield();
    e.win16_set_sreg(3, normalDS); e.win16_set_sreg(0, normalDS);
    let data = normalData, dest = data;
    if (row.sparse) {
      // Test-only descriptor setup; the service is still called by NE x86.
      // Allocate pages interleaved so a bulk linear copy cannot pass.
      for (let i = 0; i < 3; i++) {
        assert(e.test_virtual_map_commit(0x60000000 + i * 4096, 4096));
        assert(e.test_virtual_map_commit(0x61000000 + i * 4096, 4096));
        assert(e.test_virtual_map_commit(0x62000000 + i * 4096, 4096));
      }
      assert.notEqual(e.guest_to_wasm(0x60001000), e.guest_to_wasm(0x60000000) + 4096);
      assert.notEqual(e.guest_to_wasm(0x61002000), e.guest_to_wasm(0x61001000) + 4096);
      e.dosfs_selector(300, 0x60000000, 0x3000, 3);
      e.dosfs_selector(301, 0x61000000, row.limit ?? 0x3000, 0);
      data = 0x60000000; dest = 0x61000000;
    }
    const get16 = off => bytes(data + off, 2).readUInt16LE();
    put(data + 0xf0, Buffer.alloc(2));
    put(data + input, Buffer.from(row.path + '\0', 'ascii'));
    const sentinel = Buffer.alloc(293, 0x6d); put(dest + output - 16, sentinel);
    const source = bytes(data + input, row.path.length + 1);
    const fileState = () => [...vfs.files].map(([key, entry]) => [key, entry.name, entry.attrs, Buffer.from(entry.data)]);
    const beforeFiles = fileState(), beforeDirs = new Set(vfs.dirs);
    const beforeFind = vfs.findHandles.size, beforeCwd = vfs.getCurrentDirectory();
    e.set_win16_trace(1); logs.length = 0;
    let trapped;
    try { for (let n = 0; n < 20 && get16(0xf0) !== 0x600d; n++) { e.clear_yield(); e.run(1000); } }
    catch (error) { trapped = error; }
    const label = `${far ? 'DOS3Call' : 'INT21'} ${row.service?.toString(16) || '7160'} ${row.path}`;
    if (row.unsupported || row.pointerTrap) {
      if (!trapped) console.error({ label, ax: get16(0x140), marker: get16(0xf0), logs: logs.slice(-20) });
      assert(trapped instanceof WebAssembly.RuntimeError, label + ' explicit unsupported/pointer trap');
      assert.notEqual(get16(0xf0), 0x600d, label + ' no fabricated success');
    } else {
      if (trapped) { console.error(label, logs.slice(-20)); throw trapped; }
      assert.equal(get16(0xf0), 0x600d, label + ' returned to authored continuation');
      const pre = bytes(data + 0x100, 42), post = bytes(data + 0x140, 42);
      const cf = row.error ? 1 : 0;
      assert.equal(pre.readUInt16LE(), row.service ?? 0x7160, label + ' fixture service');
      if ((post.readUInt16LE(40) & 1) !== cf) console.error({ label, ax: post.readUInt16LE(), logs });
      assert.equal(post.readUInt16LE(40), (pre.readUInt16LE(40) & ~1) | cf, label + ' flags except CF');
      assert.equal(post.readUInt16LE(), row.error ?? 0, label + ' AX');
      assert.deepEqual(post.subarray(2, 40), pre.subarray(2, 40), label + ' high AX, all other registers, SP, segments');
      assert(logs.includes(0xca16d021), label + ' actual service trace');
    }
    const expected = Buffer.from(sentinel);
    if (!row.unsupported && !row.pointerTrap && row.want) Buffer.from(row.want + '\0', 'ascii').copy(expected, 16);
    assert.deepEqual(bytes(dest + output - 16, sentinel.length), expected, label + ' entire destination and guards');
    assert.deepEqual(bytes(data + input, source.length), source, label + ' input unchanged');
    assert.deepEqual(fileState(), beforeFiles, label + ' all file names/attributes/complete contents unchanged');
    if (row.removed) beforeDirs.delete(row.removed);
    assert.deepEqual(vfs.dirs, beforeDirs, label + ' exact directory mutation/nonmutation');
    assert.equal(vfs.findHandles.size, beforeFind, label + ' no find handle leak');
    assert.equal(vfs.getCurrentDirectory(), beforeCwd, label + ' cwd unchanged');
    count++;
  };
  for (const far of [false, true]) for (const row of cases) {
    if (process.env.WINE_DOSFS_ROUTE && process.env.WINE_DOSFS_ROUTE !== (far ? 'DOS3Call' : 'INT21')) continue;
    if (!process.env.WINE_DOSFS_SERVICE || ((row.service ?? 0x7160) >>> 8 === 0x3a ? 'rmdir' : 'long') === process.env.WINE_DOSFS_SERVICE) run({ ...row, flags: far ? 0xcd6 : 0xcd7 }, far);
  }
  if (e.dosfs_selector) for (const far of [false, true]) {
    run({ path: 'C:\\SHORT83\\ONE.DAT', want: 'C:\\short83\\One.dat', sparse: true }, far);
    run({ path: 'C:\\missing\\one.dat', error: 2, sparse: true }, far);
    run({ path: 'C:\\SHORT83\\ONE.DAT', sparse: true, limit: 0x2000, pointerTrap: true }, far);
    run({ path: 'C:\\SHORT83\\ONE.DAT', output: 0xfff8, pointerTrap: true }, far);
  }
  console.log(`PASS ${count} authored NE filesystem calls: real VFS, complete bytes, AX/CF/flags/registers/segments/stack, unsupported controls`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
