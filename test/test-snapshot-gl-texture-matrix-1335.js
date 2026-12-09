#!/usr/bin/env node
'use strict';
// Authored public x86 GL calls; snapshot primitives in RAM, same instance only.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const state = require('../lib/snapshot/wasm-state');

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  const twin = state.prepareModuleBytes(wasm), globals = state.mutableGlobals(twin);
  const h = await bootRenderHarness({ fonts: 'none', width: 4, height: 4,
    prebuiltModule: new WebAssembly.Module(twin) });
  const { exports: e, memory, hostCtx } = h;
  h.renderer.scheduleRepaint = () => {};
  const allocations = [], entries = new Map(), dlls = [];
  let hwnd = 0, dc = 0, context = 0, texture = 0, calls = 0, call, api;
  const rd = p => e.guest_read32(p) >>> 0;
  const wr = (p, v) => e.guest_write32(p, v >>> 0);
  const put = (p, b) => b.forEach((v, i) => e.guest_write8(p + i, v));
  const read = (p, n) => Buffer.from(Array.from({ length: n }, (_, i) => e.guest_read8(p + i)));
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const str = s => { const b = Buffer.from(s + '\0'), p = alloc(b.length); put(p, b); return p; };
  const f = v => { const b = Buffer.alloc(4); b.writeFloatLE(v); return b.readUInt32LE(); };
  try {
    const pe = makeFixture(); new Uint8Array(memory.buffer).set(pe, e.get_staging());
    assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0);
    const stackBase = alloc(4096), stack = stackBase + 2048, pc = alloc(128);
    call = (entry, args = []) => {
      const body = [], word = v => { const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b); };
      for (const v of args.slice().reverse()) { body.push(0x68); word(v); }
      body.push(0xba); word(entry); body.push(0xff, 0xd2, 0xc3);
      assert(body.length <= 128);
      const code = Buffer.alloc(128, 0xcc); code.set(body); put(pc, code);
      const expected = Buffer.alloc(4096, 0x6d); put(stackBase, expected);
      expected.writeUInt32LE(0, 2048); wr(stack, 0);
      args.forEach((v, i) => expected.writeUInt32LE(v >>> 0, 2048 - args.length * 4 + i * 4));
      expected.writeUInt32LE(pc + body.length - 1, 2048 - args.length * 4 - 4);
      const preserved = { ebx: 0x12345678, ebp: 0x456789ab, esi: 0x23456789, edi: 0x3456789a };
      for (const [reg, value] of Object.entries(preserved)) e['set_' + reg](value);
      e.set_esp(stack); e.clear_yield(); e.set_eip(pc);
      for (let n = 0; n < 128 && e.get_eip(); n++) {
        e.run(256);
        if (e.get_yield_reason()) {
          assert.equal(e.get_yield_reason(), 5, 'only DLL unload yield');
          assert(!require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer }).terminal);
        }
      }
      assert.equal(e.get_eip(), 0, 'bounded x86 return');
      assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall cleanup');
      assert.deepEqual(read(stackBase, 4096), expected, 'full caller stack');
      assert.deepEqual(read(pc, 128), code, 'full immutable call code');
      for (const [reg, value] of Object.entries(preserved)) assert.equal(e['get_' + reg]() >>> 0, value, reg);
      assert.equal(e.guest_span_cursor_bytes(), 0); assert.equal(e.guest_span_overflow_count(), 0);
      calls++; return e.get_eax() >>> 0;
    };
    const load = name => { const dll = call(rd(iat('LoadLibraryA')), [str(name)]); assert(dll); dlls.push(dll); return dll; };
    const user = load('user32.dll'), gl = load('opengl32.dll');
    api = (dll, name, ...args) => {
      const key = dll + ':' + name;
      if (!entries.has(key)) { const p = call(rd(iat('GetProcAddress')), [dll, str(name)]); assert(p, name); entries.set(key, p); }
      return call(entries.get(key), args);
    };
    const g = (name, ...args) => api(gl, name, ...args);
    const input = alloc(64), output = alloc(128);
    const query = (pname, values, floating = false) => {
      put(output, Buffer.alloc(128, 0xa6));
      g(floating ? 'glGetFloatv' : 'glGetIntegerv', pname, output + 16);
      const expected = Buffer.alloc(128, 0xa6);
      values.forEach((v, i) => floating ? expected.writeFloatLE(v, 16 + 4 * i) : expected.writeInt32LE(v, 16 + 4 * i));
      assert.deepEqual(read(output, 128), expected, 'full query output and guards');
    };
    hwnd = api(user, 'CreateWindowExA', 0, str('STATIC'), str('Snapshot GL'), 0x90000000, 0, 0, 4, 4, 0, 0, 0, 0); assert(hwnd);
    dc = api(user, 'GetDC', hwnd); assert(dc);
    context = g('wglCreateContext', dc); assert(context);
    assert.equal(g('wglMakeCurrent', dc, context), 1);
    g('glViewport', 0, 0, 4, 4);
    g('glMatrixMode', 0x1701); g('glLoadIdentity');
    g('glMatrixMode', 0x1700); g('glLoadIdentity');
    put(output, Buffer.alloc(128, 0xa6)); g('glGenTextures', 1, output + 16); texture = rd(output + 16); assert(texture);
    const generated = Buffer.alloc(128, 0xa6); generated.writeUInt32LE(texture, 16); assert.deepEqual(read(output, 128), generated);
    g('glBindTexture', 0xde1, texture);
    for (const p of [0x2800, 0x2801]) g('glTexParameteri', 0xde1, p, 0x2600);
    const texels = Buffer.alloc(64, 0x93); texels.set([255,0,0,255,0,0,255,255], 16); put(input, texels);
    g('glTexImage2D', 0xde1, 0, 0x1908, 2, 1, 0, 0x1908, 0x1401, input + 16);
    assert.deepEqual(read(input, 64), texels, 'full immutable upload and guards');
    g('glEnable', 0xde1); g('glTexEnvi', 0x2300, 0x2200, 0x1e01);
    const matrix = t => [1,0,0,0,0,1,0,0,0,0,1,0,t,0,0,1];
    const check = (depth, t) => { query(0xba5, [depth]); query(0xba8, matrix(t), true); query(0xba0, [0x1702]); };
    const draw = (label, rgba) => {
      g('glClearColor', f(0), f(1), f(0), f(1)); g('glClear', 0x4000);
      g('glBegin', 7); g('glTexCoord2f', f(.125), f(.5));
      for (const [x, y] of [[-1,-1],[1,-1],[1,1],[-1,1]]) g('glVertex2f', f(x), f(y));
      g('glEnd'); g('glFinish');
      put(output, Buffer.alloc(128, 0xb7)); g('glReadPixels', 0, 0, 4, 4, 0x1908, 0x1401, output + 16);
      const expected = Buffer.alloc(128, 0xb7);
      for (let i = 0; i < 16; i++) expected.set(rgba, 16 + i * 4);
      assert.deepEqual(read(output, 128), expected, label + ': all 16 literal RGBA pixels and full guards');
      assert.equal(g('glGetError'), 0, label);
    };
    g('glMatrixMode', 0x1702); g('glLoadIdentity'); g('glTranslatef', f(.5), f(0), f(0));
    draw('base before push', [0,0,255,255]);
    g('glPushMatrix'); g('glPopMatrix'); // Resolve PopMatrix before the heap snapshot.
    g('glPushMatrix'); g('glLoadIdentity'); g('glTranslatef', f(.25), f(0), f(0));
    check(2, .25); draw('saved nonidentity top', [255,0,0,255]);
    // Resolve every API before saving: the host-side lookup cache must not
    // retain pointers allocated only after the saved guest heap position.
    const savedGlobals = state.saveGlobals([e], globals), savedMemory = state.saveMemory(memory);
    g('glPopMatrix'); g('glLoadIdentity'); check(1, 0); draw('destructive identity control', [255,0,0,255]);
    state.restoreMemory(memory, savedMemory.data); state.restoreGlobals([e], globals, savedGlobals);
    assert.deepEqual(state.saveGlobals([e], globals), savedGlobals, 'all mutable globals restored');
    check(2, .25); draw('restored nonidentity top', [255,0,0,255]);
    g('glPopMatrix'); check(1, .5); draw('restored nonidentity lower frame after PopMatrix', [0,0,255,255]);
    assert.deepEqual(read(input, 64), texels);
    put(input + 16, Buffer.from(Uint32Array.of(texture).buffer)); g('glDeleteTextures', 1, input + 16); texture = 0;
    assert.equal(g('glGetError'), 0);
    console.log(JSON.stringify({ passed: true, calls, draws: 5, literalPixels: 80, savedPages: savedMemory.pages,
      moduleSHA256: crypto.createHash('sha256').update(wasm).digest('hex'),
      snapshotTwinSHA256: crypto.createHash('sha256').update(twin).digest('hex'),
      scope: 'same-instance memory/globals primitives; synchronous WAT software GL; no container, host-part, fresh-instance, browser, Worker, GPS or game claim' }));
  } finally {
    const errors = [], clean = f => { try { f(); } catch (error) { errors.push(error.message); } };
    if (context) {
      const gl = dlls[1];
      if (texture) clean(() => { const p = alloc(4); wr(p, texture); api(gl, 'glDeleteTextures', 1, p); });
      clean(() => assert.equal(api(gl, 'wglMakeCurrent', 0, 0), 1));
      clean(() => assert.equal(api(gl, 'wglDeleteContext', context), 1));
    }
    if (dc) clean(() => assert.equal(api(dlls[0], 'ReleaseDC', hwnd, dc), 1));
    if (hwnd) clean(() => assert.equal(api(dlls[0], 'DestroyWindow', hwnd), 1));
    for (const dll of dlls.reverse()) clean(() => assert.equal(call(rd(iat('FreeLibrary')), [dll]), 1));
    for (const p of allocations.reverse()) clean(() => e.guest_free(p));
    hostCtx.stopAudio?.();
    assert.deepEqual(errors, [], 'public GL/window/DLL cleanup');
    assert.equal(e.guest_span_cursor_bytes(), 0);
    assert.equal(hostCtx._voices._notifyTimer, null); assert.equal(Object.keys(hostCtx._voices._map).length, 0);
    assert.equal(hostCtx.voiceWorkletRouter.activeSlots(), 0);
    console.log('cleanup PASS context, texture, DC, window, DLLs, guest allocations, spans, audio');
  }
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
