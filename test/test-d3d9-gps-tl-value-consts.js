#!/usr/bin/env node
'use strict';
// Fixed-function T&L values that are not part of the shader
// (src/09akg-d3d9-gps.wat $d9g_tl_values / $d9g_tl_ps_c0).
//
// GTA III's driving frames re-emitted ~50 T&L shader pairs per 10k batches
// with the 128-entry cache full: the key held TEXTUREFACTOR (a per-material
// grey, baked as the fixed PS's c0 DEF) and the vertex fog start (an ulp of
// camera jitter, baked as the VS's c44 DEF), so every new value was a new
// program (scratch/runs/20261211T1900Z-gta3-tnl). Both now go out per draw
// as CONSTS. Here, untransformed XYZ | DIFFUSE draws through the identity
// transforms (eye z = 0.5):
//
//   1. stage 0 SELECTARG1 TFACTOR under five TEXTUREFACTOR values: one T&L
//      program, and each frame's pixel is exactly its TEXTUREFACTOR;
//   2. linear vertex fog under three start / end pairs, then the first pair
//      again: one more program, the fog factor follows the values, and the
//      repeat frame equals the first;
//   3. the same under LIGHTING (the fog c44 rides in the lit c40..c95 block)
//      with TEXTUREFACTOR modulating: one more program, pixels track both.
//
// Self-contained like test-d3d9-gps-resource-cache.js: synthetic PE, render
// harness, real x86 CALLs into d3d9.dll and its COM thunks, software executor.
// Usage: node test/test-d3d9-gps-tl-value-consts.js [module.wasm]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const apis = require('../src/api_table.json');

const bits = n => new Uint32Array(new Float32Array([n]).buffer)[0];
const BLUE = 0xff0000ff, RED = 0xffff0000;
const channels = v => [v >>> 16 & 255, v >>> 8 & 255, v & 255];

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
  const consoleError = console.error;
  console.error = (...args) => { errors.push(args.join(' ')); consoleError(...args); };
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0); e.init_dx_com_thunks();

  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
  const r = p => e.guest_read32(p) >>> 0, w = (p, v) => e.guest_write32(p, v >>> 0);
  const string = s => { const p = alloc(s.length + 1); [...Buffer.from(s + '\0', 'latin1')].forEach((v, i) => e.guest_write8(p + i, v)); return p; };
  const stack = alloc(8192) + 4096, code = alloc(256);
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
  const SLOT = { IDirect3D9_CreateDevice: 16, IDirect3DDevice9_Present: 17,
    IDirect3DDevice9_GetBackBuffer: 18, IDirect3DDevice9_CreateVertexBuffer: 26, IDirect3DDevice9_Clear: 43,
    IDirect3DDevice9_SetMaterial: 49, IDirect3DDevice9_SetRenderState: 57, IDirect3DDevice9_SetTextureStageState: 67,
    IDirect3DDevice9_DrawPrimitive: 81, IDirect3DDevice9_SetFVF: 89, IDirect3DDevice9_SetStreamSource: 100,
    IDirect3DBuffer9_Lock: 11, IDirect3DBuffer9_Unlock: 12,
    IDirect3DSurface9_LockRect: 13, IDirect3DSurface9_UnlockRect: 14 };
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
  const hwnd = call(proc(user, 'CreateWindowExA'), [0, string('STATIC'), string('d3d9 T&L values'),
    0x10000000, 0, 0, 8, 8, 0, 0, 0, 0]);
  assert(hwnd, 'window');
  const d3d = call(proc(d3d9, 'Direct3DCreate9'), [32]); assert(d3d, 'Direct3DCreate9');
  const out = alloc(16), pp = alloc(64);
  for (let i = 0; i < 64; i += 4) w(pp + i, 0);
  [8, 8, 21, 1, 0, 0, 1, hwnd, 1, 0, 0, 1].forEach((n, i) => w(pp + i * 4, n));
  ok('IDirect3D9_CreateDevice', d3d, 0, 1, hwnd, 0x20, pp, out);
  const device = r(out); assert(device, 'device');

  const stat = i => e.d3d9_gps_stat(i) >>> 0;
  const rs = (state, value) => ok('IDirect3DDevice9_SetRenderState', device, state, value);
  const tss = (type, value) => ok('IDirect3DDevice9_SetTextureStageState', device, 0, type, value);
  const failed = () => errors.filter(m => /D3D9-GPS|never created or was released/.test(m));
  const pixel = () => {
    ok('IDirect3DDevice9_GetBackBuffer', device, 0, 0, 0, out);
    const bb = r(out); assert(bb);
    const lr = alloc(8);
    ok('IDirect3DSurface9_LockRect', bb, lr, 0, 1 << 4);
    const v = r(r(lr + 4) + r(lr) + 4);
    ok('IDirect3DSurface9_UnlockRect', bb);
    return v;
  };
  // XYZ | NORMAL | DIFFUSE (stride 28) in clip space at z 0.5, facing -z.
  ok('IDirect3DDevice9_CreateVertexBuffer', device, 84, 0, 0x52, 1, out, 0);
  const vb = r(out);
  ok('IDirect3DBuffer9_Lock', vb, 0, 0, out, 0);
  const data = r(out);
  [[-1, 1], [1, 1], [-1, -1]].forEach(([x, y], i) => {
    [x, y, .5, 0, 0, -1].forEach((n, j) => w(data + i * 28 + j * 4, bits(n)));
    w(data + i * 28 + 24, RED);
  });
  ok('IDirect3DBuffer9_Unlock', vb);
  ok('IDirect3DDevice9_SetFVF', device, 0x52);
  ok('IDirect3DDevice9_SetStreamSource', device, 0, vb, 0, 28);
  rs(137, 0); rs(22, 1);
  const frame = () => {
    ok('IDirect3DDevice9_Clear', device, 0, 0, 1, BLUE, bits(1), 0);
    ok('IDirect3DDevice9_DrawPrimitive', device, 4, 0, 1);
    assert.equal(com('IDirect3DDevice9_Present', device, 0, 0, 0, 0), 0, 'Present');
    return pixel();
  };
  const near = (got, want, what) => {
    const g = channels(got), d = g.map((v, i) => Math.abs(v - want[i]));
    assert(Math.max(...d) <= 1, `${what}: got ${got.toString(16)} want ~${want.join(',')}`);
  };

  // 1. TEXTUREFACTOR.
  tss(1, 2); tss(2, 3); tss(4, 2); tss(5, 3);   // COLOR/ALPHA SELECTARG1 TFACTOR
  const tl0 = stat(92);
  const factors = [0xff323232, 0xff656565, 0xff3f3f3f, 0xff102030, 0xffc0ff80];
  for (const tf of factors) {
    rs(60, tf);
    assert.equal(frame(), tf, `TEXTUREFACTOR ${tf.toString(16)} draws exactly`);
  }
  assert.equal(stat(92) - tl0, 1, 'one T&L program for every TEXTUREFACTOR');
  console.log(`PASS ${factors.length} TEXTUREFACTOR values, one T&L program, exact pixels`);

  // 2. Linear vertex fog (FOGENABLE, FOGCOLOR blue, FOGVERTEXMODE LINEAR,
  // no table fog): f = (end - 0.5) / (end - start).
  tss(1, 2); tss(2, 0); tss(4, 2); tss(5, 0);   // SELECTARG1 DIFFUSE
  rs(28, 1); rs(34, BLUE); rs(140, 3); rs(35, 0);
  const tl1 = stat(92);
  const pairs = [[0, 1], [0, 2], [-1, 0.6], [0, 1]];
  const fogged = [];
  for (const [start, end] of pairs) {
    rs(36, bits(start)); rs(37, bits(end));
    const f = Math.min(1, Math.max(0, (end - 0.5) / (end - start)));
    const got = frame();
    near(got, [255 * f, 0, 255 * (1 - f)], `fog ${start}..${end}`);
    fogged.push(got);
  }
  assert.equal(fogged[3], fogged[0], 'the repeated fog values draw the same pixel');
  assert.notEqual(fogged[1], fogged[0], 'a new fog end changes the pixel');
  assert.equal(stat(92) - tl1, 1, 'one T&L program for every fog start / end');
  console.log(`PASS ${pairs.length} vertex fog ranges, one T&L program: ${fogged.map(v => v.toString(16)).join(' ')}`);

  // 3. Lit: emissive white material, no lights; MODULATE DIFFUSE x TFACTOR,
  // so lighting's c40..c95 block and fog c44 and PS c0 all go out per draw.
  w(out, 0);
  const mat = alloc(68);
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 0].forEach((n, i) => w(mat + i * 4, bits(n)));
  ok('IDirect3DDevice9_SetMaterial', device, mat);
  rs(137, 1); rs(139, 0); rs(145, 0); rs(147, 0); rs(148, 0);
  tss(1, 4); tss(2, 0); tss(3, 3);              // MODULATE DIFFUSE, TFACTOR
  const tl2 = stat(92);
  const lit = [[0xff808080, 0, 1], [0xffffffff, 0, 2], [0xff808080, 0, 1]].map(([tf, start, end]) => {
    rs(60, tf); rs(36, bits(start)); rs(37, bits(end));
    const f = (end - 0.5) / (end - start), c = (tf & 255) / 255;
    const got = frame();
    near(got, [255 * c * f, 255 * c * f, 255 * c * f + 255 * (1 - f)], `lit fog ${tf.toString(16)} ${start}..${end}`);
    return got;
  });
  assert.equal(lit[2], lit[0], 'lit: the repeated values draw the same pixel');
  assert.equal(stat(92) - tl2, 1, 'lit: one T&L program across the values');
  console.log(`PASS lit + fog + TEXTUREFACTOR, one T&L program: ${lit.map(v => v.toString(16)).join(' ')}`);
  assert.deepEqual(failed(), []);
  assert.equal(stat(12), 0, 'no declines');
  assert.equal(stat(15), 0, 'the executor survived');
  console.error = consoleError;
}

main().catch(error => { console.error(error); process.exitCode = 1; });
