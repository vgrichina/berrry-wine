#!/usr/bin/env node
'use strict';

// One public x86 COM source-key range, with five literal boundary pixels.
// SetColorKey: DDCKEY_SRCBLT | DDCKEY_COLORSPACE; Blt: KEYSRC | WAIT.
// Contract references and coverage comparison are in the matching re-note.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createHostImports } = require('../lib/host-imports');
const apis = require('../src/api_table.json');
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

(async () => {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', sha(wasm));
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const imports = createHostImports({ getMemory: () => memory.buffer, renderer: null, resourceJson: {} });
  Object.assign(imports.host, { memory, create_thread: () => 0, exit_thread: () => 0,
    terminate_thread: () => 0, create_event: () => 0, set_event: () => 0,
    reset_event: () => 0, wait_single: () => 0, wait_multiple: () => 0,
    com_create_instance: () => 0x80004002 });
  const { instance: { exports: e } } = await WebAssembly.instantiate(wasm, imports);
  const pe = fs.readFileSync(path.join(__dirname, 'binaries/calc.exe'));
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));
  e.init_dx_com_thunks();
  const read = p => e.guest_read32(p) >>> 0;
  const write = (p, n) => e.guest_write32(p, n >>> 0);
  const bytes = (p, n) => Array.from({ length: n }, (_, i) => e.guest_read8(p + i));
  const fill = (p, n, v) => { for (let i = 0; i < n; i++) e.guest_write8(p + i, v); };
  const allocations = [], surfaces = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const stack = alloc(8192) + 4096, result = alloc(8), outBase = alloc(20), out = outBase + 8;
  fill(outBase, 20, 0x5a);
  let calls = 0, dd = 0, actual;
  function invoke(args, object, slot, target) {
    const code = [], word = n => code.push(n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24 & 255);
    for (const arg of args.slice().reverse()) { code.push(0x68); word(arg); }
    if (object) {
      const method = read(read(object) + slot * 4);
      assert(method, 'published COM method');
      assert.equal(read(method), 0xcaca0010, 'public dispatch thunk');
      const names = { 2: 'Release', 5: 'Blt', 6: 'CreateSurface', 16: 'GetColorKey',
        20: 'SetCooperativeLevel', 25: 'Lock', 29: 'SetColorKey', 32: 'Unlock' };
      assert.equal(apis[read(method + 4)].name.split('_').pop(), names[slot], 'published slot identity');
      code.push(0xb8); word(object); code.push(0x8b, 0x00, 0xff, 0x90); word(slot * 4);
    } else { code.push(0xb8); word(target); code.push(0xff, 0xd0); }
    code.push(0xa3); word(result); code.push(0x89, 0x25); word(result + 4); code.push(0xc3);
    const pc = alloc(code.length);
    code.forEach((v, i) => e.guest_write8(pc + i, v));
    const registers = { ebx: 0x13572468, ebp: 0x24681357, esi: 0x35792468, edi: 0x46813579 };
    for (const [r, v] of Object.entries(registers)) e['set_' + r](v);
    e.set_esp(stack); e.call_func(pc, 0, 0, 0, 0);
    for (let n = 0; n < 100 && e.get_eip(); n++) e.run(10000);
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(read(result + 4), stack - 20, 'exact stdcall argument cleanup');
    assert.equal(e.get_esp() >>> 0, stack - 16, 'caller RET');
    for (const [r, v] of Object.entries(registers)) assert.equal(e['get_' + r]() >>> 0, v, r + ' preserved');
    assert.equal(e.guest_span_cursor_bytes(), 0, 'public return releases guest spans');
    assert.deepEqual(bytes(outBase, 8), Array(8).fill(0x5a), 'COM output prefix');
    assert.deepEqual(bytes(out + 4, 8), Array(8).fill(0x5a), 'COM output suffix');
    calls++;
    return read(result);
  }
  const com = (obj, slot, ...args) => invoke([obj, ...args], obj, slot);
  const ok = (obj, slot, ...args) => assert.equal(com(obj, slot, ...args), 0, 'DD_OK slot ' + slot);
  const width = 5, height = 1, pitch = 24, guard = 16, size = pitch * height;
  function surface(pixels) {
    const base = alloc(size + guard * 2), storage = base + guard;
    const descBase = alloc(140), desc = descBase + 8;
    fill(base, size + guard * 2, 0xa7); fill(descBase, 140, 0x6d); fill(desc, 124, 0);
    // Caller-backed system-memory RGB32, DDSD_LPSURFACE | PITCH plus dimensions/format/caps.
    for (const [o, v] of [[0,124],[4,0x180f],[8,height],[12,width],[16,pitch],[36,storage],
      [72,32],[76,0x40],[84,32],[88,0xff0000],[92,0xff00],[96,0xff],[104,0x840]]) write(desc + o, v);
    const before = bytes(descBase, 140);
    ok(dd, 6, desc, out, 0);
    const s = { obj: read(out), base, storage, descBase, desc, locked: false };
    assert(s.obj); surfaces.push(s);
    assert.deepEqual(bytes(descBase, 140), before, 'creation descriptor input and guards');
    lock(s);
    pixels.forEach((v, i) => write(s.storage + i * 4, v));
    unlock(s);
    return s;
  }
  function lock(s) {
    fill(s.desc, 124, 0); write(s.desc, 124);
    ok(s.obj, 25, 0, s.desc, 1, 0); s.locked = true; // DDLOCK_WAIT
    assert.equal(read(s.desc + 36), s.storage, 'public Lock pointer');
    assert.equal(read(s.desc + 16), pitch, 'public Lock pitch');
    assert.equal(read(s.desc + 12), width); assert.equal(read(s.desc + 8), height);
    assert.equal(read(s.desc + 84), 32);
    assert.deepEqual(bytes(s.descBase, 8), Array(8).fill(0x6d), 'Lock prefix');
    assert.deepEqual(bytes(s.desc + 124, 8), Array(8).fill(0x6d), 'Lock suffix');
    return read(s.desc + 36);
  }
  function unlock(s) { ok(s.obj, 32, 0); s.locked = false; }
  try {
    const iid = alloc(16);
    [0x15e65ec0, 0x11d23b9c, 0x60002fb9, 0x5bea9797].forEach((v, i) => write(iid + i * 4, v));
    const thunk = e.get_thunk_base() >>> 0, saved = read(thunk + 4);
    try {
      write(thunk + 4, apis.find(a => a.name === 'DirectDrawCreateEx').id);
      assert.equal(invoke([0, out, iid, 0], 0, 0, thunk), 0);
    } finally { write(thunk + 4, saved); }
    dd = read(out); assert(dd); ok(dd, 20, 0, 8); // DDSCL_NORMAL
    // Below, lower, interior, upper, above: deliberately adjacent endpoint probes.
    const src = surface([0x0034565f, 0x00345660, 0x00345670, 0x00345680, 0x00345681]);
    const dst = surface([0x00112233, 0x00223344, 0x00334455, 0x00445566, 0x00556677]);
    const sourceBefore = bytes(src.base, size + guard * 2);
    const keyBase = alloc(24), key = keyBase + 8;
    fill(keyBase, 24, 0xb3); write(key, 0x00345660); write(key + 4, 0x00345680);
    const keyBefore = bytes(keyBase, 24);
    ok(src.obj, 29, 0x9, key); // DDCKEY_SRCBLT | DDCKEY_COLORSPACE, inclusive native range
    assert.deepEqual(bytes(keyBase, 24), keyBefore, 'SetColorKey input and guards');
    const answerBase = alloc(24), answer = answerBase + 8;
    fill(answerBase, 24, 0xc5);
    ok(src.obj, 16, 8, answer);
    assert.deepEqual([read(answer), read(answer + 4)], [0x00345660, 0x00345680], 'owned range endpoints');
    assert.deepEqual(bytes(answerBase, 8), Array(8).fill(0xc5));
    assert.deepEqual(bytes(answer + 8, 8), Array(8).fill(0xc5));
    // NULL rectangles select the entire equal-sized surfaces; no DDBLTFX is needed.
    ok(dst.obj, 5, 0, src.obj, 0, 0x01008000, 0); // DDBLT_WAIT | DDBLT_KEYSRC
    const p = lock(dst);
    actual = Array.from({ length: 5 }, (_, i) => read(p + i * 4));
    assert.deepEqual(actual, [0x0034565f, 0x00223344, 0x00334455, 0x00445566, 0x00345681],
      'literal full destination: both endpoints and interior transparent; outside copied');
    const destinationAfter = bytes(dst.base, size + guard * 2);
    assert.deepEqual(destinationAfter.slice(0, guard), Array(guard).fill(0xa7), 'destination prefix guard');
    assert.deepEqual(destinationAfter.slice(guard + 20), Array(4 + guard).fill(0xa7), 'destination padding and suffix');
    unlock(dst);
    lock(src);
    assert.deepEqual(bytes(src.base, size + guard * 2), sourceBefore, 'all source pixels, padding and guards unchanged');
    unlock(src);
    assert.deepEqual(bytes(keyBase, 24), keyBefore, 'key remains input only after Blt');
  } finally {
    try {
      for (const s of surfaces.slice().reverse()) {
        if (s.locked) unlock(s);
        assert.equal(com(s.obj, 2), 0, 'surface final Release');
      }
      if (dd) assert.equal(com(dd, 2), 0, 'DirectDraw final Release');
    } finally { for (const p of allocations.reverse()) e.guest_free(p); }
  }
  console.log('PASS public COM source-key inclusive range ' + JSON.stringify({ calls, blits: 1,
    size: [width, height], pitch, actual, moduleSHA256: sha(wasm), loaderPESHA256: sha(pe),
    guards: 'PASS', abi: 'PASS', cleanup: 'PASS' }));
})().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
