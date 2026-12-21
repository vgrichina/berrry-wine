#!/usr/bin/env node
'use strict';

// Authored PE imports, production CRT allocator. Microsoft CRT typeinfo and
// ti_inst.cpp define the VC8/VC9 sentinel {memPtr,next}, not an SLIST_HEADER.
// Cleanup is module-lifetime teardown: it does not clear the sentinel link or
// the type_info object's cached pointer. A new lifetime explicitly resets them.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { pe, BASE } = require('./test-dll-lifecycle-real-pe');
const API = ['__clean_type_info_names_internal', 'malloc', 'free'];
const raw = r => r - 0x1000 + 0x200;
const le = n => [n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24];
function fixture() {
  const b = pe([]), o = 0x80 + 24;
  b.fill(0, raw(0x1800), raw(0x1e00));
  b.writeUInt32LE(0x1900, raw(0x1800));
  b.writeUInt32LE(0x1880, raw(0x180c));
  b.writeUInt32LE(0x1900, raw(0x1810));
  b.write('MSVCR80.dll\0', raw(0x1880));
  for (const [i, name] of API.entries()) {
    b.writeUInt32LE(0x1a00 + i * 64, raw(0x1900 + i * 4));
    b.write(name + '\0', raw(0x1a02 + i * 64));
  }
  b.writeUInt32LE(40, o + 108);
  return b;
}
(async () => {
  const bytes = fs.readFileSync(process.argv[2] || 'build/wine-assembly.wasm');
  console.log('Module SHA-256: ' + crypto.createHash('sha256').update(bytes).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({ prebuiltModule: new WebAssembly.Module(bytes), fonts: 'none' });
  const image = fixture(); new Uint8Array(memory.buffer).set(image, e.get_staging());
  assert.equal(e.load_pe(image.length) >>> 0, BASE + 0x2000);
  const stack = e.guest_alloc(0x10000) + 0xff00;
  const guards = { ebx: 0x13572468, ebp: 0x24681357, esi: 0x31415926, edi: 0x27182818 };
  let pc = BASE + 0x2000, calls = 0;
  function call(name, value) {
    const code = [0x68, ...le(value), 0xff, 0x15, ...le(BASE + 0x1900 + API.indexOf(name) * 4),
      0x89, 0x25, ...le(BASE + 0x1710), 0x83, 0xc4, 4, 0xc3];
    assert(pc + code.length < BASE + 0x3000);
    code.forEach((v, j) => e.guest_write8(pc + j, v));
    for (const [r, v] of Object.entries(guards)) e['set_' + r](v);
    e.guest_write32(stack - 128, 0xa1b2c3d4); e.guest_write32(stack, 0); e.guest_write32(stack + 4, 0x5a6b7c8d);
    e.set_eax(0x11223344); e.set_esp(stack); e.set_eip(pc); e.clear_yield();
    for (let n = 0; n < 100 && (e.get_eip() >>> 0) > 2; n++) e.run(1000);
    assert((e.get_eip() >>> 0) <= 2, name + ' returns');
    assert.equal(e.guest_read32(BASE + 0x1710) >>> 0, stack - 4, name + ' cdecl leaves argument');
    assert.equal(e.guest_read32(stack - 4) >>> 0, value);
    assert.equal(e.get_esp() >>> 0, stack + 4);
    for (const [r, v] of Object.entries(guards)) assert.equal(e['get_' + r]() >>> 0, v, name + ' preserves ' + r);
    assert.equal(e.guest_read32(stack - 128) >>> 0, 0xa1b2c3d4);
    assert.equal(e.guest_read32(stack + 4) >>> 0, 0x5a6b7c8d);
    pc += 32; calls++;
    // Void cleanup/free have no asserted C return value.
    return e.get_eax() >>> 0;
  }
  const read = p => e.guest_read32(p) >>> 0;
  const write = (p, v) => e.guest_write32(p, v);
  const frees = () => Number(e.heap_stat(1));
  const unrelated = call('malloc', 120); write(unrelated, 0x89abcdef);
  const heapRoot = call('malloc', 24);
  for (const root of [BASE + 0x1740, heapRoot + 8]) {
    write(root - 4, 0xaabbccdd); write(root, unrelated); write(root + 4, 0); write(root + 8, 0x55667788);
    for (let repeat = 0; repeat < 2; repeat++) {
      const before = frees(); call(API[0], root);
      assert.equal(frees(), before, 'empty sentinel frees nothing');
      assert.equal(read(root), unrelated); assert.equal(read(root + 4), 0);
    }
    // Two explicit module-cache lifetimes, resetting the root between them.
    for (let lifetime = 0; lifetime < 2; lifetime++) {
      const names = [call('malloc', 40), call('malloc', 72)];
      const nodes = [call('malloc', 8), call('malloc', 8)];
      names.forEach((p, i) => {
        Buffer.from('cached type ' + i + '\0').forEach((v, j) => e.guest_write8(p + j, v));
        write(nodes[i], p); write(nodes[i] + 4, nodes[i + 1] || 0);
        write(BASE + 0x1780 + i * 16, 0x12345678); // descriptor vtable stand-in
        write(BASE + 0x1784 + i * 16, p); // actual _m_data field
        write(BASE + 0x1788 + i * 16, 0x41423f2e); // raw name remains image-owned
      });
      write(root + 4, nodes[0]);
      const before = frees(); call(API[0], root);
      assert.equal(frees() - before, 4, 'each separate name and node freed exactly once');
      assert.equal(read(root + 4), nodes[0], 'Microsoft teardown leaves sentinel next unchanged');
      assert.equal(read(root), unrelated, 'sentinel memPtr is not an owned name');
      assert.equal(read(root - 4), 0xaabbccdd); assert.equal(read(root + 8), 0x55667788);
      assert.equal(read(unrelated), 0x89abcdef, 'unrelated allocation survives');
      names.forEach((p, i) => {
        assert.equal(read(BASE + 0x1784 + i * 16), p, 'teardown does not reset type_info cache field');
        assert.equal(read(BASE + 0x1780 + i * 16), 0x12345678);
        assert.equal(read(BASE + 0x1788 + i * 16), 0x41423f2e);
      });
      const reusedNodes = [call('malloc', 8), call('malloc', 8)];
      assert.deepEqual([...reusedNodes].sort(), [...nodes].sort(), 'both nodes really reusable through CRT malloc');
      const reusedNames = [call('malloc', 40), call('malloc', 72)];
      assert.deepEqual(reusedNames, names, 'both cached names really reusable through CRT malloc');
      [...reusedNodes, ...reusedNames].forEach(p => call('free', p));
      // Repeat on the old dangling link is outside the module-unload contract.
      write(root + 4, 0);
      names.forEach((p, i) => write(BASE + 0x1784 + i * 16, 0));
      const after = frees(); call(API[0], root); assert.equal(frees(), after, 'explicitly reset lifetime is empty');
    }
  }
  call('free', unrelated); call('free', heapRoot);
  console.log(`PASS CRT typeinfo cleanup: ${calls} public PE calls; empty/nonempty image+heap sentinels, separate names/nodes, exact free ownership and reuse, module-lifetime reset, cdecl ESP/nonvolatile/stack guards`);
})().catch(error => { console.error(error); process.exitCode = 1; });
