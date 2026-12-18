'use strict';
// Original installer compatibility: public compiled-x86 disk queries must
// reflect VFS allocation, including lazy files, independently of host storage.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { MiniPe } = require('./helpers/mini-pe');
const { VirtualFS } = require('../lib/filesystem');
const { createHostImports } = require('../lib/host-imports');
const { checkLoadPeEntry } = require('../lib/process-boot');

(async () => {
  const pe = new MiniPe({ imports: { 'KERNEL32.dll': [
    'GetDiskFreeSpaceA', 'GetDiskFreeSpaceW', 'GetDiskFreeSpaceExA', 'GetDiskFreeSpaceExW',
    'CreateFileA', 'WriteFile', 'SetFilePointer', 'SetEndOfFile', 'CloseHandle', 'DeleteFileA',
  ] } });
  pe.data('rootA', 'C:\\'); pe.data('rootW', Buffer.from('C:\\\0', 'utf16le'));
  pe.data('file', 'C:\\allocation.bin'); pe.data('byte', Buffer.from([0x6a]));
  pe.label('entry'); pe.ret(); const image = pe.build('entry');
  const vfs = new VirtualFS();
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const ctx = { vfs, getMemory: () => memory.buffer };
  const imports = createHostImports(ctx); imports.host.memory = memory;
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  const { instance: { exports: e } } = await WebAssembly.instantiate(wasm, imports); ctx.exports = e;
  new Uint8Array(memory.buffer).set(image, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(image.length))); e.set_api_log(0);
  const area = e.guest_alloc(8192), pc = area, stack = area + 4096, out = area + 4608;
  function call(name, args) {
    const body = [], word = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); body.push(...b); };
    for (const arg of args.slice().reverse()) { body.push(0x68); word(arg); }
    body.push(0xff, 0x15); word(pe.iat.get(name)); body.push(0xc3);
    body.forEach((v, i) => e.guest_write8(pc + i, v)); e.invalidate_code_range(pc, body.length);
    e.guest_write32(stack, 0); e.clear_yield(); e.set_esp(stack); e.set_eip(pc);
    for (let i = 0; i < 128 && e.get_eip(); i++) e.run(128);
    assert.equal(e.get_eip(), 0, name + ' bounded return'); assert.equal(e.get_yield_reason(), 0);
    assert.equal(e.get_esp(), stack + 4, name + ' stdcall');
    assert.equal(e.guest_span_cursor_bytes(), 0); return e.get_eax() >>> 0;
  }
  function query(freeClusters) {
    for (const suffix of ['A', 'W']) {
      const root = pe.addr('root' + suffix);
      assert.equal(call('GetDiskFreeSpace' + suffix, [root, out, out + 4, out + 8, out + 12]), 1);
      assert.deepEqual([0, 4, 8, 12].map(n => e.guest_read32(out + n) >>> 0), [8, 512, freeClusters, 524287]);
      assert.equal(call('GetDiskFreeSpaceEx' + suffix, [root, out, out + 8, out + 16]), 1);
      const qword = p => BigInt(e.guest_read32(p) >>> 0) | BigInt(e.guest_read32(p + 4) >>> 0) << 32n;
      assert.deepEqual([out, out + 8, out + 16].map(qword),
        [BigInt(freeClusters) * 4096n, 2147479552n, BigInt(freeClusters) * 4096n]);
    }
  }
  try {
    query(524287);
    const h = call('CreateFileA', [pe.addr('file'), 0xc0000000, 0, 0, 2, 0, 0]); assert.notEqual(h, 0xffffffff);
    assert.equal(call('WriteFile', [h, pe.addr('byte'), 1, out, 0]), 1); query(524286);
    assert.equal(call('SetFilePointer', [h, 4096, 0, 0]), 4096);
    assert.equal(call('WriteFile', [h, pe.addr('byte'), 1, out, 0]), 1); query(524285);
    assert.equal(call('SetFilePointer', [h, 0, 0, 0]), 0);
    assert.equal(call('SetEndOfFile', [h]), 1); query(524287);
    assert.equal(call('WriteFile', [h, pe.addr('byte'), 1, out, 0]), 1); query(524286);
    assert.equal(call('CloseHandle', [h]), 1); assert.equal(call('DeleteFileA', [pe.addr('file')]), 1); query(524287);
    // Metadata alone accounts for lazy/sparse files. No provider is read.
    const lazy = { _size: 4097, get data() { throw Error('provider must stay lazy'); } };
    vfs.files.set('c:\\lazy.bin', lazy); vfs.files.set('q:\\other-drive.bin', { _size: 3e9 });
    query(524285); lazy._size = 3e9; query(0);
    vfs.files.delete('c:\\lazy.bin'); query(524287);
    console.log('PASS fixed-disk A/W legacy/Ex accounting: writes, cluster rounding, truncation, deletion, lazy lengths, drive isolation, saturation');
  } finally { vfs.closeAllDiskHandles(); ctx.stopAudio?.(); e.guest_free(area); }
})().catch(error => { console.error(error.stack); process.exitCode = 1; });
