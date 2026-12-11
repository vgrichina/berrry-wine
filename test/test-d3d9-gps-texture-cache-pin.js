#!/usr/bin/env node
'use strict';
// The D3D9 GPU-stream texture cache (src/09akg-d3d9-gps.wat $d9g_texture,
// 2048 slots hashed by texture object, 8-slot probe window, a full window
// evicts one of its slots in rotation) must not evict a texture an earlier stage of the
// same draw has just looked up: the BIND that follows names both ids.
//
// GTA III (RenderWare on D3D8) crashed ~450k batches into "Give Me Liberty"
// with "software executor: BIND seq N: slot 0 texture M was never created or
// was released": a two-stage draw (car body + environment map) found stage
// 0's texture in the home slot of stage 1's texture, whose probe window was
// full, so stage 1's miss RELEASEd stage 0's id ahead of the BIND.
//
// The frame below builds that state from a fresh device: U is the stage-1
// texture; F0..F7 are textures whose home slots are U's home .. home+7,
// each drawn once alone so it lands in its home slot; then one draw binds
// F0 at stage 0 (a hit in U's home slot) and U at stage 1 (a miss on a full
// window). Before the fix the software executor fails that BIND. The pool
// is created after U and grows until it holds all eight homes (the hash
// wraps at 2048 x 64 bytes of heap).
//
// Self-contained: a synthetic PE (tools/kernel32-native-fixture.js) in the
// render harness, real x86 CALLs into d3d9.dll's exports and the published
// COM thunks, the software executor. No game or system binary is read.
// Usage: node test/test-d3d9-gps-texture-cache-pin.js [module.wasm]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const apis = require('../src/api_table.json');

const POOL_MAX = 8192;  // textures to pick the colliding homes from, at most
const RED = 0xffff0000, BLUE = 0xff0000ff, GREEN = 0xff00ff00;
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
  const SLOT = { IDirect3D9_CreateDevice: 16, IDirect3DDevice9_Present: 17,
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
  const hwnd = call(proc(user, 'CreateWindowExA'), [0, string('STATIC'), string('d3d9 texture cache pin'),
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
  // 1x1 A8R8G8B8 MANAGED textures, each one texel of colour.
  const texture = colour => {
    ok('IDirect3DDevice9_CreateTexture', device, 1, 1, 1, 0, 21, 1, out, 0);
    const t = r(out); assert(t);
    const lr = alloc(8);
    ok('IDirect3DTexture9_LockRect', t, 0, lr, 0, 0);
    w(r(lr + 4), colour);
    ok('IDirect3DTexture9_UnlockRect', t, 0);
    return t;
  };
  const home = t => (e.guest_to_wasm(t) >>> 6) & 2047;
  const u = texture(GREEN), hu = home(u);
  const fills = new Array(8).fill(0);
  for (let n = 0; fills.includes(0); n++) {
    assert(n < POOL_MAX, `the pool holds a texture homed at each of U's home .. home + 7 (${fills})`);
    const t = texture(RED), k = (home(t) - hu) & 2047;
    if (k < 8 && !fills[k]) fills[k] = t;
  }

  ok('IDirect3DDevice9_SetRenderState', device, 137, 0);
  ok('IDirect3DDevice9_SetRenderState', device, 22, 1);
  ok('IDirect3DDevice9_SetFVF', device, 0x144);
  ok('IDirect3DDevice9_SetStreamSource', device, 0, vb, 0, 28);
  // Stage 0: SELECTARG1 TEXTURE. Stage 1 (when bound): SELECTARG1 TEXTURE
  // from texcoord set 0, so the pixel names the texture the last stage read.
  ok('IDirect3DDevice9_SetTextureStageState', device, 0, 1, 2);
  ok('IDirect3DDevice9_SetTextureStageState', device, 0, 4, 2);
  ok('IDirect3DDevice9_SetTextureStageState', device, 1, 11, 0);
  ok('IDirect3DDevice9_Clear', device, 0, 0, 1, BLUE, bits(1), 0);
  for (const f of fills) {
    ok('IDirect3DDevice9_SetTexture', device, 0, f);
    ok('IDirect3DDevice9_DrawPrimitive', device, 4, 0, 1);
  }
  ok('IDirect3DDevice9_SetTexture', device, 0, fills[0]);
  ok('IDirect3DDevice9_SetTexture', device, 1, u);
  ok('IDirect3DDevice9_SetTextureStageState', device, 1, 1, 2);
  ok('IDirect3DDevice9_SetTextureStageState', device, 1, 4, 2);
  ok('IDirect3DDevice9_DrawPrimitive', device, 4, 0, 1);
  const presented = com('IDirect3DDevice9_Present', device, 0, 0, 0, 0);

  const stat = i => e.d3d9_gps_stat(i) >>> 0;
  // gps_stat 15 executor dead, 12 declines, 4 GPU frames.
  const st = { dead: stat(15), declines: stat(12), gpuFrames: stat(4) };
  const failures = errors.filter(m => /D3D9-GPS|never created or was released/.test(m));
  assert.deepEqual(failures, [], `the executor ran every BIND ${JSON.stringify(st)}`);
  assert.equal(st.dead, 0, `the executor survived ${JSON.stringify(st)}`);
  assert.equal(presented, 0, 'Present');
  assert.equal(st.declines, 0, JSON.stringify(st));
  assert.equal(st.gpuFrames, 1, JSON.stringify(st));

  ok('IDirect3DDevice9_GetBackBuffer', device, 0, 0, 0, out);
  const bb = r(out); assert(bb);
  const lr = alloc(8);
  ok('IDirect3DSurface9_LockRect', bb, lr, 0, 1 << 4);
  const pitch = r(lr), data = r(lr + 4); assert(data);
  const at = (x, y) => r(data + y * pitch + x * 4);
  const px = { tl: at(1, 1), br: at(7, 7) };
  ok('IDirect3DSurface9_UnlockRect', bb);
  assert.equal(px.tl, GREEN, `the two-stage draw shows stage 1's texture ${px.tl.toString(16)}`);
  assert.equal(px.br, BLUE, `cleared outside ${px.br.toString(16)}`);
  console.error = consoleError;
  console.log(`PASS a stage-1 texture miss keeps stage 0's texture across an eviction (U home ${hu}): ${JSON.stringify(st)}`);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
