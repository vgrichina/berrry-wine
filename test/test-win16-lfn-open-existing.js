'use strict';
// Authored NE calls the public Win98 DOS long-filename service, then reads
// and closes the returned DOS handle. No original media is needed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { modalImage } = require('./helpers/ne-modal-destroy-image');
const { bootRenderHarness } = require('./render-helper');

function image(far, pathname, mode = 0x40, action = 1) {
  const { b } = modalImage(); b.fill(0, 0x200);
  const c = [], emit = (...v) => c.push(...v), word = v => emit(v & 255, v >>> 8 & 255);
  const mov = (r, v) => { emit(0x66, 0xb8 + r); word(v); word(v >>> 16); };
  const snapshot = off => {
    for (let r = 0; r < 8; r++) { emit(0x66, 0x89, 0x06 | r << 3); word(off + r * 4); }
    emit(0x9c, 0x8f, 0x06); word(off + 32);
    for (let r = 0; r < 4; r++) { emit(0x8c, 0x06 | r << 3); word(off + 34 + r * 2); }
  };
  for (const [r, v] of [[0, 0xabcd716c], [1, 0x11220026], [2, 0x33440000 | action],
    [3, 0x55660000 | mode], [5, 0x77880100], [6, 0x99aa0300], [7, 0xbbcc0111]]) mov(r, v);
  emit(0x68); word(0xcd7); emit(0x9d); snapshot(0x100);
  let relocation;
  if (far) { emit(0x9a); relocation = c.length; word(0xffff); word(0); }
  else emit(0xcd, 0x21);
  snapshot(0x140);
  emit(0x72); const branch = c.length; emit(0); // errors skip handle consumers
  emit(0x89, 0xc3); // MOV BX,AX
  emit(0xb8); word(0x3f00); emit(0xb9); word(4); emit(0xba); word(0x400); emit(0xcd, 0x21);
  emit(0xa3); word(0x180); emit(0x9c, 0x8f, 0x06); word(0x182);
  emit(0xb8); word(0x3e00); emit(0xcd, 0x21);
  c[branch] = c.length - branch - 1;
  emit(0xc7, 0x06); word(0xf0); word(0x600d); emit(0xeb, 0xfe);
  b.set(c, 0x200); b.write(pathname + '\0', 0x1b00, 'ascii');
  // DS:DX is a decoy: the new service must use DS:SI.
  b.write('C:\\decoy.dat\0', 0x1800 + action, 'ascii');
  b.writeUInt16LE(far ? 1 : 0, 0x1200);
  if (far) { b[0x1202] = 3; b[0x1203] = 1; b.writeUInt16LE(relocation, 0x1204);
    b.writeUInt16LE(2, 0x1206); b.writeUInt16LE(102, 0x1208); }
  return b;
}

async function main(wasm = fs.readFileSync(process.env.WINE_TEST_WASM || 'build/wine-assembly.wasm')) {
  // DOS file opens must neither rewrite RTF bytes nor start an asynchronous
  // Win32 stylesheet-materialization operation at open time.
  {
    const { VirtualFS, createFilesystemImports, expandRtfStylesheet } = require('../lib/filesystem');
    const text = '{\\rtf1\\ansi{\\stylesheet{\\s0\\ql Normal;}{\\s1\\sbasedon0\\qc\\b Heading;}}\\pard\\s1 Styled\\par}';
    assert.notEqual(expandRtfStylesheet(text), text, 'RTF control would transform');
    const bytes = Buffer.from(text), memory = new ArrayBuffer(4096), raw = new Uint8Array(memory), dv = new DataView(memory);
    const vfs = new VirtualFS(), host = createFilesystemImports({vfs, getMemory: () => memory});
    raw.set(Buffer.from('c:\\original.rtf\0'), 0x100);
    vfs.files.set('c:\\original.rtf', {data: bytes, attrs: 0x20});
    dv.setUint32(0x2fc, 0xdeadbeef, true); dv.setUint32(0x304, 0x76543210, true);
    assert.equal(host.fs_dos_open_read_result(0x100, 0x300), 0);
    const handle = dv.getUint32(0x300, true), out = new Uint8Array(bytes.length + 4);
    assert.equal(vfs.getFileSize(handle), bytes.length);
    assert.equal(vfs.readFile(handle, out, out.length).bytesRead, bytes.length);
    assert.deepEqual(Buffer.from(out.subarray(0, bytes.length)), bytes);
    assert(vfs.closeHandle(handle));
    let reads = 0;
    const provider = require('../lib/byte-provider').cached({size: bytes.length,
      readRange: async (off, length) => { reads++; return bytes.subarray(off, off + length); }}, {chunkSize: 16, maxChunks: 1});
    vfs.setProviderFile('c:\\original.rtf', {provider});
    assert.equal(host.fs_dos_open_read_result(0x100, 0x300), 0, 'lazy open publishes a real handle');
    assert.equal(reads, 0); assert.equal(vfs.getPendingRead(), null);
    assert(vfs.getOpenFile(dv.getUint32(0x300, true)));
    assert(vfs.closeHandle(dv.getUint32(0x300, true)));
    raw.set(Buffer.from('c:\\absent.rtf\0'), 0x100);
    assert.equal(host.fs_dos_open_read_result(0x100, 0x300), 2);
    assert.equal(dv.getUint32(0x300, true), 0xffffffff);
    assert.equal(dv.getUint32(0x2fc, true), 0xdeadbeef); assert.equal(dv.getUint32(0x304, true), 0x76543210);
  }
  const module = new WebAssembly.Module(wasm);
  let count = 0;
  for (const far of [false, true]) for (const row of [
    { path: 'C:\\Long Directory\\payload.bin', error: 0 },
    { path: 'C:\\Long Directory\\absent.bin', error: 2 },
    { path: 'C:\\absent\\payload.bin', error: 3 },
    { path: 'C:\\Long Directory', error: 5 },
    { path: 'C:\\bad*', error: 3 },
    ...[0, 0x41, 0x42, 0x440].map(mode => ({path: 'C:\\Long Directory\\payload.bin', mode, unsupported: true})),
    ...[0, 2, 0x10, 0x11, 0x12].map(action => ({path: 'C:\\Long Directory\\payload.bin', action, unsupported: true})),
  ]) {
    const { exports: e, memory, hostCtx: { vfs } } = await bootRenderHarness({prebuiltModule: module, fonts: 'none'});
    vfs.createDirectory('C:\\Long Directory');
    vfs.files.set('c:\\long directory\\payload.bin', { data: Uint8Array.of(0x31, 0x42, 0x53, 0x64), attrs: 0x21 });
    vfs.files.set('c:\\decoy.dat', { data: Uint8Array.of(0xff), attrs: 0x20 });
    const activeHandles = () => [...vfs.handles.values()].filter(x => !x.closed).length;
    const handles = activeHandles();
    const b = image(far, row.path, row.mode, row.action); new Uint8Array(memory.buffer).set(b, e.get_staging());
    assert(e.load_ne(b.length)); const data = e.win16_seg_base_of(3);
    const get = off => e.guest_read8(data + off) | e.guest_read8(data + off + 1) << 8;
    let trapped;
    try { for (let i = 0; i < 10 && get(0xf0) !== 0x600d; i++) { e.clear_yield(); e.run(1000); } }
    catch (error) { trapped = error; }
    const label = `${far ? 'DOS3Call' : 'INT21'} ${row.path}`;
    if (row.unsupported) {
      assert(trapped instanceof WebAssembly.RuntimeError, label + ' unsupported mode stays explicit');
      assert.notEqual(get(0xf0), 0x600d, label + ' no fabricated success');
      assert.deepEqual(Array.from(vfs.files.get('c:\\long directory\\payload.bin').data), [0x31, 0x42, 0x53, 0x64]);
      assert.equal(activeHandles(), handles, label + ' no active handle leak');
      count++; continue;
    }
    if (trapped) throw trapped;
    assert.equal(get(0xf0), 0x600d, label + ' completes');
    assert.equal(get(0x160) & 1, row.error ? 1 : 0, label + ' carry');
    assert.equal(get(0x160) & ~1, get(0x120) & ~1, label + ' other flags');
    assert.equal(get(0x142), 0xabcd, label + ' EAX high');
    for (const r of [2, 3, 4, 5, 6, 7]) for (const half of [0, 2])
      assert.equal(get(0x140 + r * 4 + half), get(0x100 + r * 4 + half), label + ' register ' + r);
    assert.equal(get(0x146), 0x1122, label + ' ECX high');
    for (let off = 34; off < 42; off += 2) assert.equal(get(0x140 + off), get(0x100 + off), label + ' segment');
    if (row.error) { assert.equal(get(0x140), row.error, label + ' error'); assert.equal(get(0x144), 0x26); }
    else { assert(get(0x140) >= 5 && get(0x140) < 0x100); assert.equal(get(0x144), 1);
      assert.equal(get(0x180), 4); assert.equal(get(0x182) & 1, 0);
      assert.deepEqual(Array.from({length: 4}, (_, i) => e.guest_read8(data + 0x400 + i)), [0x31, 0x42, 0x53, 0x64]); }
    assert.deepEqual(Array.from(vfs.files.get('c:\\long directory\\payload.bin').data), [0x31, 0x42, 0x53, 0x64]);
    assert.equal(vfs.files.get('c:\\long directory\\payload.bin').attrs, 0x21);
    assert.equal(activeHandles(), handles, label + ' no active handle leak');
    count++;
  }
  console.log(`PASS Win16 LFN open-existing ${count} public calls: real read/close, errors, registers and flags`);
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { main };
