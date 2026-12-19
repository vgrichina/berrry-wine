'use strict';

// A missing bitmap file must expose its actual open error. In particular,
// an earlier resource lookup or successful image cannot supply that error.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHostImports } = require('../lib/host-imports');

(async () => {
  const compiled = await WebAssembly.compile(fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm'));
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const ctx = { getMemory: () => memory.buffer, onExit() {} };
  const imports = createHostImports(ctx);
  imports.host.memory = memory;
  const e = new WebAssembly.Instance(compiled, imports).exports;
  ctx.exports = e;
  const vfs = ctx.vfs;
  vfs.createDirectory('C:\\images');
  vfs.createDirectory('C:\\images\\directory.bmp');
  const path = e.guest_alloc(256) >>> 0, out = e.guest_alloc(84) >>> 0;
  const put = text => {
    for (let i = 0; i <= text.length; i++) e.guest_write8(path + i, text.charCodeAt(i) || 0);
    return path;
  };
  const bmp = Buffer.alloc(62);
  bmp.write('BM'); bmp.writeUInt32LE(bmp.length, 2); bmp.writeUInt32LE(54, 10);
  bmp.writeUInt32LE(40, 14); bmp.writeInt32LE(2, 18); bmp.writeInt32LE(1, 22);
  bmp.writeUInt16LE(1, 26); bmp.writeUInt16LE(32, 28); bmp.writeUInt32LE(8, 34);
  bmp.writeUInt32LE(0xff123456, 54); bmp.writeUInt32LE(0xffabcdef, 58);
  vfs.files.set('c:\\images\\present.dat', { data: new Uint8Array(bmp), attrs: 0x20 });
  const load = (name, flags) => e.test_call_LoadImageA(0, put(name), 0, 0, 0, flags) >>> 0;
  const handlesBefore = () => [...vfs.handles.values()].filter(h => !h.closed).length;
  let cases = 0;
  for (const flags of [0x10, 0x2010]) {
    for (const seed of [1814, 87]) {
      for (const [name, error] of [
        ['C:\\images\\absent.dat', 2],
        ['C:\\absent-parent\\absent.dat', 3],
        ['C:\\images\\directory.bmp', 5],
      ]) {
        const before = handlesBefore();
        e.test_call_SetLastError(seed);
        assert.equal(load(name, flags), 0, name + ' fails');
        assert.equal(e.test_call_GetLastError(), error, name + ' exposes its own open error');
        assert.equal(handlesBefore(), before, 'failed open leaks no handle');
        cases++;
      }
    }
    // Following an open failure, a valid mixed-case .dat bitmap still has
    // its actual pixels and the requested DDB/DIB-section storage contract.
    const before = handlesBefore(), bitmap = load('c:\\IMAGES\\PRESENT.DAT', flags);
    assert(bitmap, 'valid image after failure');
    assert.equal(handlesBefore(), before, 'successful image closes its file');
    assert.equal(e.test_call_GetObjectA(bitmap, 84, out), flags & 0x2000 ? 84 : 24);
    assert.equal(e.guest_read32(out + 4), 2);
    assert.equal(e.guest_read32(out + 8), 1);
    const bits = e.guest_read32(out + 20) >>> 0;
    if (flags & 0x2000) {
      assert(bits, 'DIB section owns pixels');
      assert.equal(e.guest_read32(bits) >>> 0, 0xff123456);
    } else assert.equal(bits, 0, 'DDB does not expose pixel memory');
    assert(e.test_call_DeleteObject(bitmap), 'ordinary bitmap release');
    // Loading an image must not change which error a subsequent miss exposes.
    e.test_call_SetLastError(1814);
    assert.equal(load('C:\\images\\still-absent.dat', flags), 0);
    assert.equal(e.test_call_GetLastError(), 2);
    cases += 2;
  }
  console.log('PASS LoadImageA bitmap-file open errors and load/release controls: ' + cases + ' cases');
})().catch(error => { console.error(error); process.exitCode = 1; });
