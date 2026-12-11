#!/usr/bin/env node
'use strict';
// The D3D9 GPU-stream front end's resource caches (src/09akg-d3d9-gps.wat
// "Resource caches") hold a streaming game's working set, and a freed guest
// object leaves its cache with it.
//
// GTA III on Callahan Bridge draws with more vertex buffers, textures and
// fixed-function T&L states per frame than the old caches held (64 buffers
// round robin, 256 textures, 16 T&L programs), so every frame re-CREATEd and
// re-uploaded ~250 buffers and ~100 texture levels and re-emitted 15-84
// shaders, each relinked by the WebGL executor (scratch/runs/
// 20261211T0250Z-gta3-perf). Here, two identical frames:
//
//   1. 300 vertex buffers, one DrawPrimitive each: the second frame is all
//      cache hits (stat 73), no buffer is created again (stat 90).
//   2. 600 textures, one draw each: the second frame decodes and uploads no
//      texture again (stat 91 / 8).
//   3. 40 fixed-function T&L states (untransformed XYZ draws, distinct
//      stage-0 ops): the second frame compiles no T&L program (stat 92).
//   4. A vertex buffer released and a new one created at the same guest
//      address and size: the freed buffer's executor copy was RELEASEd with
//      it, so the new one is a fresh CREATE (stat 90), not an upload into
//      the dead object's resource -- the executor holds what the guest
//      holds -- and the draw shows the new buffer's colour.
//
// Self-contained: a synthetic PE (tools/kernel32-native-fixture.js) in the
// render harness, real x86 CALLs into d3d9.dll's exports and the published
// COM thunks, the software executor. No game or system binary is read.
// Usage: node test/test-d3d9-gps-resource-cache.js [module.wasm]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const apis = require('../src/api_table.json');

const bits = n => new Uint32Array(new Float32Array([n]).buffer)[0];
const RED = 0xffff0000, BLUE = 0xff0000ff, GREEN = 0xff00ff00;

async function main() {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const errors = [];
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', width: 8, height: 8, prebuiltModule: new WebAssembly.Module(wasm),
    beforeInstantiate(ctx) {
      ctx.d3d9GpsBackend = 'software';
      ctx.createCanvas = (w, h) => require('../lib/canvas-compat').createCanvas(w, h);
    },
  });
  // The bridge reports an executor failure on console.error ('[D3D9-GPS] ...').
  const consoleError = console.error;
  console.error = (...args) => { errors.push(args.join(' ')); consoleError(...args); };
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0); e.init_dx_com_thunks();

  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
  const r = p => e.guest_read32(p) >>> 0, w = (p, v) => e.guest_write32(p, v >>> 0);
  const string = s => { const p = alloc(s.length + 1); [...Buffer.from(s + '\0', 'latin1')].forEach((v, i) => e.guest_write8(p + i, v)); return p; };
  const stack = alloc(8192) + 4096, code = alloc(256);
  // One stdcall from x86: push args, call entry, ret to EIP 0.
  function call(entry, args) {
    const body = [], word = v => body.push(v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24 & 255);
    for (const arg of args.slice().reverse()) { body.push(0x68); word(arg >>> 0); }
    body.push(0xb8); word(entry); body.push(0xff, 0xd0, 0xc3);
    body.forEach((v, i) => e.guest_write8(code + i, v));
    w(stack, 0); e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 256 && e.get_eip(); i++) {
      e.run(64);
      assert.equal(e.get_yield_reason(), 0, 'no yield inside a D3D9 call');
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall cleanup');
    return e.get_eax() >>> 0;
  }
  // COM methods by name, through the object's own vtable; the slot is
  // checked against the thunk's API id, so a wrong slot cannot pass.
  const SLOT = { IDirect3D9_CreateDevice: 16, IDirect3DDevice9_Present: 17,
    IDirect3DDevice9_GetBackBuffer: 18, IDirect3DDevice9_CreateVertexBuffer: 26,
    IDirect3DDevice9_CreateIndexBuffer: 27, IDirect3DDevice9_Clear: 43,
    IDirect3DDevice9_SetRenderState: 57, IDirect3DDevice9_SetTextureStageState: 67,
    IDirect3DDevice9_DrawPrimitive: 81, IDirect3DDevice9_DrawIndexedPrimitive: 82,
    IDirect3DDevice9_SetFVF: 89, IDirect3DDevice9_SetStreamSource: 100,
    IDirect3DDevice9_SetIndices: 104, IDirect3DBuffer9_Lock: 11, IDirect3DBuffer9_Unlock: 12,
    IDirect3DSurface9_LockRect: 13, IDirect3DSurface9_UnlockRect: 14,
    IDirect3DDevice9_CreateTexture: 23, IDirect3DDevice9_SetTexture: 65,
    IDirect3DTexture9_LockRect: 19, IDirect3DTexture9_UnlockRect: 20,
    IDirect3DBuffer9_Release: 2, IDirect3DTexture9_Release: 2 };
  const com = (name, object, ...args) => {
    const api = apis.find(a => a.name === name); assert(api, name);
    const entry = r(r(object) + SLOT[name] * 4);
    assert.equal(r(entry), 0xcaca0010, 'published COM thunk ' + name);
    assert.equal(r(entry + 4), api.id, 'vtable slot ' + name);
    return call(entry, [object, ...args]);
  };
  const ok = (name, ...args) => assert.equal(com(name, ...args), 0, name);
  const proc = (module, name) => { const p = call(r(iat('GetProcAddress')), [module, string(name)]); assert(p, name); return p; };

  const d3d9 = call(r(iat('LoadLibraryA')), [string('d3d9.dll')]); assert(d3d9);
  const user = call(r(iat('LoadLibraryA')), [string('user32.dll')]); assert(user);
  const hwnd = call(proc(user, 'CreateWindowExA'), [0, string('STATIC'), string('d3d9 resource caches'),
    0x10000000, 0, 0, 8, 8, 0, 0, 0, 0]);
  assert(hwnd, 'window');
  const d3d = call(proc(d3d9, 'Direct3DCreate9'), [32]); assert(d3d, 'Direct3DCreate9');
  const out = alloc(16), pp = alloc(64);
  for (let i = 0; i < 64; i += 4) w(pp + i, 0);
  // D3DPRESENT_PARAMETERS: 8x8 A8R8G8B8, one buffer, DISCARD, windowed,
  // Flags LOCKABLE_BACKBUFFER.
  [8, 8, 21, 1, 0, 0, 1, hwnd, 1, 0, 0, 1].forEach((n, i) => w(pp + i * 4, n));
  ok('IDirect3D9_CreateDevice', d3d, 0, 1, hwnd, 0x20, pp, out);
  const device = r(out); assert(device, 'device');

  const stat = i => e.d3d9_gps_stat(i) >>> 0;
  const snap = () => ({ bufMiss: stat(90), bufHit: stat(73), texMiss: stat(91), texLevels: stat(8),
    tlMiss: stat(92), draws: stat(74), dead: stat(15), declines: stat(12) });
  const delta = (a, b) => Object.fromEntries(Object.keys(a).map(k => [k, b[k] - a[k]]));
  const present = () => assert.equal(com('IDirect3DDevice9_Present', device, 0, 0, 0, 0), 0, 'Present');
  const failed = () => errors.filter(m => /D3D9-GPS|never created or was released/.test(m));

  // POSITIONT | DIFFUSE (stride 20) triangle over the upper-left half.
  const vbuf = colour => {
    ok('IDirect3DDevice9_CreateVertexBuffer', device, 60, 0, 0x44, 1, out, 0);
    const b = r(out); assert(b);
    ok('IDirect3DBuffer9_Lock', b, 0, 0, out, 0);
    const data = r(out); assert(data);
    [[0, 0], [8, 0], [0, 8]].forEach(([x, y], i) => {
      [x, y, .5, 1].forEach((n, j) => w(data + i * 20 + j * 4, bits(n)));
      w(data + i * 20 + 16, colour);
    });
    ok('IDirect3DBuffer9_Unlock', b);
    return b;
  };
  const pixel = () => {
    ok('IDirect3DDevice9_GetBackBuffer', device, 0, 0, 0, out);
    const bb = r(out); assert(bb);
    const lr = alloc(8);
    ok('IDirect3DSurface9_LockRect', bb, lr, 0, 1 << 4);
    const v = r(r(lr + 4) + r(lr) + 4);
    ok('IDirect3DSurface9_UnlockRect', bb);
    return v;
  };
  ok('IDirect3DDevice9_SetRenderState', device, 137, 0);
  ok('IDirect3DDevice9_SetRenderState', device, 22, 1);

  // 1. Vertex buffers.
  ok('IDirect3DDevice9_SetFVF', device, 0x44);
  ok('IDirect3DDevice9_SetTextureStageState', device, 0, 1, 3);
  ok('IDirect3DDevice9_SetTextureStageState', device, 0, 4, 3);
  const vbs = Array.from({ length: 300 }, () => vbuf(RED));
  const bufferFrame = () => {
    const before = snap();
    ok('IDirect3DDevice9_Clear', device, 0, 0, 1, BLUE, bits(1), 0);
    for (const b of vbs) {
      ok('IDirect3DDevice9_SetStreamSource', device, 0, b, 0, 20);
      ok('IDirect3DDevice9_DrawPrimitive', device, 4, 0, 1);
    }
    present();
    return delta(before, snap());
  };
  const b1 = bufferFrame(), b2 = bufferFrame();
  assert.deepEqual(failed(), []);
  assert.equal(b1.draws, 300, `frame 1 draws from buffers ${JSON.stringify(b1)}`);
  assert.equal(b1.bufMiss, 300, `frame 1 creates each buffer once ${JSON.stringify(b1)}`);
  assert.equal(b2.bufMiss, 0, `frame 2 creates no buffer ${JSON.stringify(b2)}`);
  assert.equal(b2.bufHit, 300, `frame 2 hits every buffer ${JSON.stringify(b2)}`);
  console.log(`PASS 300 vertex buffers stay cached across frames: ${JSON.stringify({ b1, b2 })}`);

  // 4. A freed buffer's executor copy goes with it.
  // The last buffer created goes first, so the heap hands its block back.
  ok('IDirect3DDevice9_SetStreamSource', device, 0, 0, 0, 0);
  const old = vbs.pop();
  assert.equal(com('IDirect3DBuffer9_Release', old), 0, 'buffer released');
  const fresh = vbuf(GREEN);
  assert.equal(fresh, old, 'the new buffer reuses the freed one\'s address (the case under test)');
  for (const b of vbs) assert.equal(com('IDirect3DBuffer9_Release', b), 0, 'buffer released');
  const f0 = snap();
  ok('IDirect3DDevice9_Clear', device, 0, 0, 1, BLUE, bits(1), 0);
  ok('IDirect3DDevice9_SetStreamSource', device, 0, fresh, 0, 20);
  ok('IDirect3DDevice9_DrawPrimitive', device, 4, 0, 1);
  present();
  const f1 = delta(f0, snap());
  assert.deepEqual(failed(), []);
  assert.equal(f1.bufMiss, 1, `the freed buffer's slot is gone: the new one is created afresh ${JSON.stringify(f1)}`);
  assert.equal(pixel(), GREEN, 'a new buffer at the freed one\'s address draws its own contents');
  console.log('PASS a released buffer leaves the cache: a new buffer at its address draws its own contents');

  // 2. Textures: XYZRHW | DIFFUSE | TEX1, stage 0 SELECTARG1 TEXTURE.
  ok('IDirect3DDevice9_CreateVertexBuffer', device, 84, 0, 0x144, 1, out, 0);
  const tvb = r(out);
  ok('IDirect3DBuffer9_Lock', tvb, 0, 0, out, 0);
  const tdata = r(out);
  [[0, 0], [8, 0], [0, 8]].forEach(([x, y], i) => {
    [x, y, .5, 1].forEach((n, j) => w(tdata + i * 28 + j * 4, bits(n)));
    w(tdata + i * 28 + 16, 0xffffffff);
    w(tdata + i * 28 + 20, bits(.5)); w(tdata + i * 28 + 24, bits(.5));
  });
  ok('IDirect3DBuffer9_Unlock', tvb);
  const textures = Array.from({ length: 600 }, () => {
    ok('IDirect3DDevice9_CreateTexture', device, 1, 1, 1, 0, 21, 1, out, 0);
    const t = r(out); assert(t);
    const lr = alloc(8);
    ok('IDirect3DTexture9_LockRect', t, 0, lr, 0, 0);
    w(r(lr + 4), GREEN);
    ok('IDirect3DTexture9_UnlockRect', t, 0);
    return t;
  });
  ok('IDirect3DDevice9_SetFVF', device, 0x144);
  ok('IDirect3DDevice9_SetStreamSource', device, 0, tvb, 0, 28);
  ok('IDirect3DDevice9_SetTextureStageState', device, 0, 1, 2);
  ok('IDirect3DDevice9_SetTextureStageState', device, 0, 4, 2);
  const textureFrame = () => {
    const before = snap();
    ok('IDirect3DDevice9_Clear', device, 0, 0, 1, BLUE, bits(1), 0);
    for (const t of textures) {
      ok('IDirect3DDevice9_SetTexture', device, 0, t);
      ok('IDirect3DDevice9_DrawPrimitive', device, 4, 0, 1);
    }
    present();
    return delta(before, snap());
  };
  const t1 = textureFrame(), t2 = textureFrame();
  assert.deepEqual(failed(), []);
  assert.equal(t1.texMiss, 600, `frame 1 creates each texture once ${JSON.stringify(t1)}`);
  assert.equal(t2.texMiss, 0, `frame 2 creates no texture ${JSON.stringify(t2)}`);
  assert.equal(t2.texLevels, 0, `frame 2 uploads no texture level ${JSON.stringify(t2)}`);
  assert.equal(pixel(), GREEN, 'the last draw shows its texture');
  ok('IDirect3DDevice9_SetTexture', device, 0, 0);
  for (const t of textures) assert.equal(com('IDirect3DTexture9_Release', t), 0, 'texture released');
  console.log(`PASS 600 textures stay cached across frames: ${JSON.stringify({ t1, t2 })}`);

  // 3. Fixed-function T&L: XYZ | DIFFUSE (stride 16) through the identity
  // transforms, 40 distinct stage-0 colour/alpha ops on DIFFUSE.
  ok('IDirect3DDevice9_CreateVertexBuffer', device, 48, 0, 0x42, 1, out, 0);
  const xvb = r(out);
  ok('IDirect3DBuffer9_Lock', xvb, 0, 0, out, 0);
  const xdata = r(out);
  [[-1, 1], [1, 1], [-1, -1]].forEach(([x, y], i) => {
    [x, y, .5].forEach((n, j) => w(xdata + i * 16 + j * 4, bits(n)));
    w(xdata + i * 16 + 12, GREEN);
  });
  ok('IDirect3DBuffer9_Unlock', xvb);
  ok('IDirect3DDevice9_SetFVF', device, 0x42);
  ok('IDirect3DDevice9_SetStreamSource', device, 0, xvb, 0, 16);
  // COLORARG1/2 and ALPHAARG1/2 = DIFFUSE.
  for (const tss of [2, 3, 5, 6]) ok('IDirect3DDevice9_SetTextureStageState', device, 0, tss, 0);
  const states = [];
  for (const colorop of [2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
    for (const alphaop of [2, 3, 4, 7]) states.push([colorop, alphaop]);
  const tlFrame = () => {
    const before = snap();
    ok('IDirect3DDevice9_Clear', device, 0, 0, 1, BLUE, bits(1), 0);
    for (const [colorop, alphaop] of states) {
      ok('IDirect3DDevice9_SetTextureStageState', device, 0, 1, colorop);
      ok('IDirect3DDevice9_SetTextureStageState', device, 0, 4, alphaop);
      ok('IDirect3DDevice9_DrawPrimitive', device, 4, 0, 1);
    }
    present();
    return delta(before, snap());
  };
  const l1 = tlFrame(), l2 = tlFrame();
  assert.deepEqual(failed(), []);
  assert.equal(l1.declines, 0, JSON.stringify(l1));
  assert.equal(l1.draws, states.length, `every T&L draw went out from the buffer ${JSON.stringify(l1)}`);
  assert(l1.tlMiss > 16, `frame 1 compiles more T&L programs than the old 16-entry cache held ${JSON.stringify(l1)}`);
  assert.equal(l2.tlMiss, 0, `frame 2 compiles no T&L program ${JSON.stringify(l2)}`);
  console.log(`PASS ${l1.tlMiss} fixed-function T&L programs stay cached across frames: ${JSON.stringify({ l1, l2 })}`);
  assert.equal(stat(15), 0, 'the executor survived');
  console.error = consoleError;
}

main().catch(error => { console.error(error); process.exitCode = 1; });
