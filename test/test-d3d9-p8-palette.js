#!/usr/bin/env node
'use strict';
// D3DFMT_P8 textures and the device texture palettes they sample through
// (SetPaletteEntries / SetCurrentTexturePalette and their getters), end to
// end: CheckDeviceFormat says yes, CreateTexture stores one index byte per
// texel, and a draw decodes the texel through the palette current at draw
// time -- so switching palettes, or changing a palette's entries, changes
// the pixel without touching the texture (the GPU-stream texture cache keys
// a P8 upload on the palette's version). Without ALPHAPALETTE in the caps,
// a P8 texel samples opaque whatever the entry's flags byte holds.
//
// GTA III (RenderWare D3D8) is why: with P8 refused it expanded all 6,578 of
// its 8-bit TXD textures to 32 bits on the "Converting textures" screen.
//
// Self-contained: a synthetic PE (tools/kernel32-native-fixture.js) in the
// render harness, real x86 CALLs into d3d9.dll's exports and the published
// COM thunks, the software executor. No game or system binary is read.
// Usage: node test/test-d3d9-p8-palette.js [module.wasm]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const apis = require('../src/api_table.json');

const RED = 0xffff0000, BLUE = 0xff0000ff, GREEN = 0xff00ff00, GREY = 0xff808080;
const INVALIDCALL = 0x8876086c;
const bits = n => new Uint32Array(new Float32Array([n]).buffer)[0];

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
  const SLOT = { IDirect3D9_CheckDeviceFormat: 10, IDirect3D9_CreateDevice: 16,
    IDirect3DDevice9_SetPaletteEntries: 71, IDirect3DDevice9_GetPaletteEntries: 72,
    IDirect3DDevice9_SetCurrentTexturePalette: 73, IDirect3DDevice9_GetCurrentTexturePalette: 74, IDirect3DDevice9_Present: 17,
    IDirect3DDevice9_GetBackBuffer: 18, IDirect3DDevice9_CreateVertexBuffer: 26,
    IDirect3DDevice9_CreateIndexBuffer: 27, IDirect3DDevice9_Clear: 43,
    IDirect3DDevice9_SetRenderState: 57, IDirect3DDevice9_SetTextureStageState: 67,
    IDirect3DDevice9_DrawPrimitive: 81, IDirect3DDevice9_DrawIndexedPrimitive: 82,
    IDirect3DDevice9_SetFVF: 89, IDirect3DDevice9_SetStreamSource: 100,
    IDirect3DDevice9_SetIndices: 104, IDirect3DBuffer9_Lock: 11, IDirect3DBuffer9_Unlock: 12,
    IDirect3DSurface9_LockRect: 13, IDirect3DSurface9_UnlockRect: 14,
    IDirect3DDevice9_CreateTexture: 23, IDirect3DDevice9_SetTexture: 65,
    IDirect3DTexture9_LockRect: 19, IDirect3DTexture9_UnlockRect: 20 };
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
  const hwnd = call(proc(user, 'CreateWindowExA'), [0, string('STATIC'), string('d3d9 p8 palette'),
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

  // XYZRHW | DIFFUSE | TEX1 (stride 28): a triangle over the upper-left half.
  const vb = (() => {
    ok('IDirect3DDevice9_CreateVertexBuffer', device, 84, 0, 0x144, 1, out, 0);
    const b = r(out); assert(b);
    ok('IDirect3DBuffer9_Lock', b, 0, 0, out, 0);
    const data = r(out); assert(data);
    [[0, 0], [8, 0], [0, 8]].forEach(([x, y], i) => {
      [x, y, .5, 1].forEach((n, j) => w(data + i * 28 + j * 4, bits(n)));
      w(data + i * 28 + 16, 0xffffffff);
      w(data + i * 28 + 20, bits(.5)); w(data + i * 28 + 24, bits(.5));
    });
    ok('IDirect3DBuffer9_Unlock', b);
    return b;
  })();

  // CheckDeviceFormat(adapter 0, HAL, X8R8G8B8, usage 0, TEXTURE, P8).
  assert.equal(com('IDirect3D9_CheckDeviceFormat', d3d, 0, 1, 22, 0, 3, 41), 0, 'P8 textures are supported');
  // A 2x2 P8 texture: index 7 everywhere; the pitch is one byte per texel.
  ok('IDirect3DDevice9_CreateTexture', device, 2, 2, 1, 0, 41, 1, out, 0);
  const texture = r(out); assert(texture);
  const lr = alloc(8);
  ok('IDirect3DTexture9_LockRect', texture, 0, lr, 0, 0);
  assert.equal(r(lr), 2, 'P8 pitch is one byte per texel');
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) e.guest_write8(r(lr + 4) + y * 2 + x, 7);
  ok('IDirect3DTexture9_UnlockRect', texture, 0);

  // PALETTEENTRY is bytes R, G, B, flags. Flags 0 would be alpha 0 if it
  // were alpha; it is not (no ALPHAPALETTE cap).
  const palette = (index7) => {
    const p = alloc(1024);
    for (let i = 0; i < 256; i++) w(p + i * 4, 0);
    w(p + 7 * 4, index7);
    return p;
  };
  const entry = argb => ((argb >>> 16) & 255) | (argb & 0xff00) | ((argb & 255) << 16);  // R,G,B,flags=0
  const current = alloc(4);
  ok('IDirect3DDevice9_GetCurrentTexturePalette', device, current);
  assert.equal(r(current), 0xffff, 'initial current palette is D3DCURRENTPALETTE_NONE');
  assert.equal(com('IDirect3DDevice9_GetPaletteEntries', device, 3, alloc(1024)), INVALIDCALL, 'a palette never set');
  assert.equal(com('IDirect3DDevice9_SetPaletteEntries', device, 0, 0), INVALIDCALL, 'NULL entries');
  assert.equal(com('IDirect3DDevice9_SetPaletteEntries', device, 0x10000, palette(0)), INVALIDCALL, 'palette number above 0xFFFF');
  ok('IDirect3DDevice9_SetPaletteEntries', device, 3, palette(entry(RED)));
  ok('IDirect3DDevice9_SetPaletteEntries', device, 1000, palette(entry(GREEN)));
  const back = alloc(1024);
  ok('IDirect3DDevice9_GetPaletteEntries', device, 1000, back);
  assert.equal(r(back + 28), entry(GREEN), 'GetPaletteEntries returns what was set');

  ok('IDirect3DDevice9_SetRenderState', device, 137, 0);
  ok('IDirect3DDevice9_SetRenderState', device, 22, 1);
  ok('IDirect3DDevice9_SetFVF', device, 0x144);
  ok('IDirect3DDevice9_SetStreamSource', device, 0, vb, 0, 28);
  ok('IDirect3DDevice9_SetTextureStageState', device, 0, 1, 2);   // COLOROP SELECTARG1
  ok('IDirect3DDevice9_SetTextureStageState', device, 0, 4, 2);   // ALPHAOP SELECTARG1
  ok('IDirect3DDevice9_SetTexture', device, 0, texture);
  const frame = () => {
    ok('IDirect3DDevice9_Clear', device, 0, 0, 1, BLUE, bits(1), 0);
    ok('IDirect3DDevice9_DrawPrimitive', device, 4, 0, 1);
    ok('IDirect3DDevice9_Present', device, 0, 0, 0, 0);
    ok('IDirect3DDevice9_GetBackBuffer', device, 0, 0, 0, out);
    const bb = r(out); assert(bb);
    const blr = alloc(8);
    ok('IDirect3DSurface9_LockRect', bb, blr, 0, 1 << 4);
    const px = { tl: r(r(blr + 4) + r(blr) + 4), br: r(r(blr + 4) + 7 * r(blr) + 28) };
    ok('IDirect3DSurface9_UnlockRect', bb);
    return px;
  };
  ok('IDirect3DDevice9_SetCurrentTexturePalette', device, 3);
  ok('IDirect3DDevice9_GetCurrentTexturePalette', device, current);
  assert.equal(r(current), 3);
  const shown = [];
  let px = frame(); shown.push(px.tl);
  assert.equal(px.tl, RED, 'palette 3 index 7 (opaque despite flags 0) ' + px.tl.toString(16));
  assert.equal(px.br, BLUE, 'cleared outside');
  ok('IDirect3DDevice9_SetCurrentTexturePalette', device, 1000);
  px = frame(); shown.push(px.tl);
  assert.equal(px.tl, GREEN, 'the same texture through palette 1000 ' + px.tl.toString(16));
  ok('IDirect3DDevice9_SetPaletteEntries', device, 1000, palette(entry(GREY)));
  px = frame(); shown.push(px.tl);
  assert.equal(px.tl, GREY, 'new entries in the current palette re-decode ' + px.tl.toString(16));

  const stat = i => e.d3d9_gps_stat(i) >>> 0;
  const st = { dead: stat(15), declines: stat(12), gpuFrames: stat(4) };
  const failures = errors.filter(m => /D3D9-GPS/.test(m));
  assert.deepEqual(failures, [], JSON.stringify(st));
  assert.equal(st.dead, 0, JSON.stringify(st));
  assert.equal(st.declines, 0, JSON.stringify(st));
  console.error = consoleError;
  console.log(`PASS P8 texture samples through the current palette: ${shown.map(v => v.toString(16)).join(' ')} ${JSON.stringify(st)}`);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
