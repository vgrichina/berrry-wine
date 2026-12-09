#!/usr/bin/env node
'use strict';
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Primary geometry follows the current display, including exclusive restore.
// Exercise public factory and COM slots through guest x86 execution.
(async () => {
  const moduleBytes = process.env.DDRAW_TEST_MODULE && fs.readFileSync(process.env.DDRAW_TEST_MODULE);
  let desktop = [1023, 739], reads = 0;
  const { exports: e, memory } = await bootRenderHarness({ fonts: 'none', width: 8, height: 8,
    extraHostOverrides: { get_screen_size: () => { reads++; return desktop[0] | desktop[1] << 16; },
      move_window: () => {} },
    ...(moduleBytes ? { prebuiltModule: new WebAssembly.Module(moduleBytes) } : {}) });
  if (moduleBytes) console.log('module sha256', crypto.createHash('sha256').update(moduleBytes).digest('hex'));
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.init_dx_com_thunks(); e.set_api_log(0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const str = s => { const p = alloc(s.length + 1);
    Buffer.from(s + '\0').forEach((v, i) => e.guest_write8(p + i, v)); return p; };
  const stackBase = alloc(512), stack = stackBase + 128;
  const wa = p => e.guest_to_wasm(p) >>> 0;
  let code = alloc(262144), calls = 0;
  const calleeSaved = ['get_ebx', 'get_ebp', 'get_esi', 'get_edi'];
  function call(entry, args) {
    [0x13579bdf, 0x2468ace0, 0x3579bdf1, 0x468ace02].forEach((v, i) =>
      e[calleeSaved[i].replace('get_', 'set_')](v));
    for (let off = 0; off < 512; off += 4) w(stackBase + off, 0x5ac1d00d);
    w(stack, 0); args.forEach((v, i) => w(stack + 4 + i * 4, v));
    w(stack + 4 + args.length * 4, 0xdecafbad);
    const frame = Buffer.from(new Uint8Array(memory.buffer, wa(stackBase), 512));
    const regs = calleeSaved.map(k => e[k]());
    e.set_esp(stack); e.clear_yield(); e.set_eip(entry);
    for (let i = 0; i < 16 && e.get_eip(); i++) e.run(32);
    assert.equal(e.get_eip(), 0, 'returned through guest x86 engine');
    assert.equal(e.get_esp() >>> 0, stack + 4 + args.length * 4, 'stdcall ESP');
    assert.deepEqual(calleeSaved.map(k => e[k]()), regs, 'callee-saved registers');
    assert.deepEqual(Buffer.from(new Uint8Array(memory.buffer, wa(stackBase), 512)), frame, 'complete stack frame/guards');
    calls++; return e.get_eax() >>> 0;
  }
  function com(obj, slot, args = [], receiver = obj) {
    // MOV EAX,obj; MOV EDX,[EAX]; JMP [EDX+slot*4]. The stack contains
    // receiver, permitting invalid-this checks through the actual public slot.
    const bytes = Buffer.from([0xb8, 0, 0, 0, 0, 0x8b, 0x10, 0xff, 0xa2, 0, 0, 0, 0]);
    bytes.writeUInt32LE(obj >>> 0, 1); bytes.writeUInt32LE(slot * 4, 9);
    const pc = code; code += 32;
    bytes.forEach((v, i) => e.guest_write8(pc + i, v));
    return call(pc, [receiver, ...args]);
  }
  const dll = call(r(iat('LoadLibraryA')), [str('ddraw.dll')]); assert(dll);
  const proc = name => { const p = call(r(iat('GetProcAddress')), [dll, str(name)]); assert(p); return p; };
  const out = alloc(16), desc = alloc(112), query = alloc(112), rect = alloc(16), caps = alloc(4);
  const factory = proc('DirectDrawCreate');
  const makeDD = () => { assert.equal(call(factory, [0, out, 0]), 0); return r(out); };
  const a = makeDD(), b = makeDD();
  assert.notEqual(a, b, 'two independent DirectDraw objects');
  const user = call(r(iat('LoadLibraryA')), [str('user32.dll')]); assert(user);
  const createWindow = call(r(iat('GetProcAddress')), [user, str('CreateWindowExA')]); assert(createWindow);
  const hwnd = call(createWindow, [0, str('STATIC'), str('display sizing'),
    0x10000000, 0, 0, 800, 600, 0, 0, 0, 0]);
  assert(hwnd);
  const mode = (obj, width, height, depth) => assert.equal(com(obj, 21, [width, height, depth]), 0, 'SetDisplayMode');
  const restore = obj => assert.equal(com(obj, 19), 0, 'RestoreDisplayMode');
  const coop = (obj, flags) => assert.equal(com(obj, 20, [hwnd, flags]), 0, 'SetCooperativeLevel');
  const geometry = () => [r(query + 12), r(query + 8), r(query + 16), r(query + 84)];
  const expected = (width, height, depth) => [width, height, (width * depth / 8 + 3) & ~3, depth];
  let cases = 0;
  function current(obj, size, depth) {
    w(query, 108); w(query + 108, 0xdecafbad);
    const before = reads;
    assert.equal(com(obj, 12, [query]), 0, 'GetDisplayMode');
    assert.deepEqual(geometry(), expected(...size, depth), 'current display descriptor');
    assert.equal(r(query + 108), 0xdecafbad, 'display descriptor guard');
    return reads - before;
  }
  function create(obj, width = 0, height = 0) {
    for (let i = 0; i < 112; i += 4) w(desc + i, 0);
    const primary = !width;
    w(desc, 108); w(desc + 4, primary ? 0x21 : 7);
    w(desc + 8, height); w(desc + 12, width); w(desc + 20, primary ? 1 : 0);
    w(desc + 104, primary ? 0x218 : 0x40); w(desc + 108, 0xdecafbad);
    assert.equal(com(obj, 6, [desc, out, 0]), 0, 'CreateSurface');
    assert.equal(r(desc + 108), 0xdecafbad, 'creation descriptor guard');
    return r(out);
  }
  function surface(obj, size, depth) {
    const wanted = expected(...size, depth);
    w(query, 108); w(query + 108, 0xdecafbad);
    assert.equal(com(obj, 22, [query]), 0, 'GetSurfaceDesc');
    console.log(JSON.stringify({surface: obj, actual: geometry(), expected: wanted}));
    assert.deepEqual(geometry(), wanted, 'allocated surface geometry');
    const offscreen = !!(r(query + 104) & 0x40);
    assert.equal(r(query + 108), 0xdecafbad, 'surface descriptor guard');
    w(query, 108);
    assert.equal(com(obj, 25, [0, query, 0, 0]), 0, 'full Lock');
    assert.deepEqual(geometry(), wanted, 'Lock geometry agrees with allocation');
    const bits = r(query + 36), pitch = r(query + 16), bytes = depth / 8;
    const last = bits + (size[1] - 1) * pitch + (size[0] - 1) * bytes;
    e.guest_write8(bits, 0x35); e.guest_write8(last + bytes - 1, 0x79);
    assert.equal(e.guest_read8(bits), 0x35); assert.equal(e.guest_read8(last + bytes - 1), 0x79);
    assert.equal(com(obj, 32, [0]), 0, 'Unlock');
    [size[0] - 1, size[1] - 1, size[0], size[1]].forEach((v, i) => w(rect + i * 4, v));
    w(query, 108); assert.equal(com(obj, 25, [rect, query, 0, 0]), 0, 'last pixel Lock');
    assert.equal(r(query + 36), last, 'last pixel address uses actual pitch');
    // This legacy interface's Unlock takes Lock's returned pixel pointer.
    assert.equal(com(obj, 32, [last]), 0);
    // Existing primary/texture Lock semantics are permissive. The strict
    // rectangle-rejection contract belongs to offscreen plain surfaces.
    if (offscreen) {
      w(rect + 8, size[0] + 1); w(query, 108);
      assert.equal(com(obj, 25, [rect, query, 0, 0]), 0x80070057, 'offscreen width bound');
      assert.equal(r(query + 36), 0);
      w(rect + 8, size[0]); w(rect + 12, size[1] + 1); w(query, 108);
      assert.equal(com(obj, 25, [rect, query, 0, 0]), 0x80070057, 'offscreen height bound');
      assert.equal(r(query + 36), 0);
    }
    cases++;
    return {bits, last};
  }
  function chain(obj, size, depth) {
    const before = reads;
    const primary = create(obj);
    assert.equal(reads - before, e.get_display_mode_active() ? 0 : 1,
      'allocation reads one current desktop pair only without an explicit mode');
    const frontPixels = surface(primary, size, depth);
    w(caps, 4); assert.equal(com(primary, 12, [caps, out + 4]), 0, 'GetAttachedSurface');
    const back = r(out + 4); assert.notEqual(primary, back);
    const backPixels = surface(back, size, depth);
    assert.notEqual(frontPixels.bits, backPixels.bits, 'backbuffer owns independent storage');
    e.guest_write8(backPixels.bits, 0x18); e.guest_write8(backPixels.last + depth / 8 - 1, 0x27);
    assert.equal(e.guest_read8(frontPixels.bits), 0x35, 'backbuffer first pixel preserves primary');
    assert.equal(e.guest_read8(frontPixels.last + depth / 8 - 1), 0x79,
      'backbuffer final pixel preserves primary bounds');
    assert.equal(com(back, 2), 1, 'release acquired backbuffer reference');
    return primary;
  }
  // The failing transition: exclusive survives RestoreDisplayMode. Its new
  // primary and implicit backbuffer must use the resized desktop, not 800x600.
  coop(a, 0x11); mode(a, 800, 600, 16);
  assert.equal(current(b, [800, 600], 16), 0, 'explicit mode ignores desktop');
  const retained = chain(b, [800, 600], 16);
  desktop = [1023, 739]; restore(a);
  current(b, desktop, 32);
  const restored = chain(b, desktop, 32);
  surface(retained, [800, 600], 16);
  assert.equal(com(restored, 2), 0); assert.equal(com(retained, 2), 0);
  // Further desktop changes and both cooperative levels, through both objects.
  for (const flags of [0x11, 8]) for (const size of [[641, 477], [1283, 719]]) {
    coop(a, flags); desktop = size;
    current(a, size, 32); const p = chain(b, size, 32);
    const offscreen = create(a, 37, 19); surface(offscreen, [37, 19], 32);
    desktop = [901, 701]; current(b, desktop, 32);
    surface(p, size, 32); // allocated surfaces never track later desktop changes
    assert.equal(com(offscreen, 2), 0); assert.equal(com(p, 2), 0);
  }
  for (const depth of [8, 16, 32]) {
    coop(a, 0x11); mode(a, 800, 600, depth); desktop = [997, 731];
    assert.equal(current(b, [800, 600], depth), 0);
    const before = reads, p = chain(b, [800, 600], depth);
    assert.equal(reads, before, 'explicit primary allocation ignores host resizing');
    restore(b); assert.equal(current(a, desktop, 32), 1, 'one coherent desktop read');
    surface(p, [800, 600], depth);
    e.set_post_queue_count(0); mode(a, 800, 600, depth);
    assert.equal(e.get_post_queue_count(), 0, 'retained explicit mode suppresses repeat notifications');
    assert.equal(com(p, 2), 0); restore(a);
  }
  assert.equal(com(b, 2), 0); assert.equal(com(a, 2), 0);
  console.log(JSON.stringify({pass: true, calls, cases, summary: 'current desktop versus retained explicit primary/backbuffer geometry, lock bounds, resize, restore, two objects'}));
})().catch(e => { console.error(e); process.exitCode = 1; });
