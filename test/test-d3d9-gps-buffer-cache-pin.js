#!/usr/bin/env node
'use strict';
// The D3D9 GPU-stream buffer cache (src/09akg-d3d9-gps.wat $d9g_buffer,
// 1024 slots hashed by buffer object, 8-slot probe window, a full window
// evicts one of its slots in rotation) must not evict the index buffer an
// indexed draw has just looked up when the same draw then looks up its
// vertex buffer.
//
// GTA III (RenderWare on D3D8) crashed in its first controllable frame with
// "software executor: DRAW ...: ibuf N was never created or was released":
// DrawIndexedPrimitive looked up the bound index buffer first, a cache hit on
// the very slot the round-robin pointer named; the vertex buffer then missed
// and evicted that slot, releasing the index buffer's executor id ahead of
// the DRAW that names it.
//
// The frame below reproduces that order on the hashed cache: the vertex
// buffers are picked so that each has the index buffer's home slot, so all
// share its probe window. One DIP puts the index buffer and the first
// vertex buffer in the window, six DrawPrimitive calls fill it, and eight
// more DIPs each hit the index buffer and miss a fresh vertex buffer on the
// full window -- the eviction rotation passes every slot of the window, the
// index buffer's included. Without the pin the software executor fails a
// DRAW ("ibuf N was never created or was released") and the stream dies.
//
// Self-contained: a synthetic PE (tools/kernel32-native-fixture.js) in the
// render harness, real x86 CALLs into d3d9.dll's exports and the published
// COM thunks, the software executor. No game or system binary is read.
// Usage: node test/test-d3d9-gps-buffer-cache-pin.js [module.wasm]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const apis = require('../src/api_table.json');

// The first DIP's buffer, six DrawPrimitive buffers, eight more DIPs'.
const VBUFS = 15;
const CANDIDATES_MAX = 60000;  // vertex buffers to pick the colliding homes from, at most
const RED = 0xffff0000, BLUE = 0xff0000ff;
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
  const hwnd = call(proc(user, 'CreateWindowExA'), [0, string('STATIC'), string('d3d9 buffer cache pin'),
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

  // POSITIONT | DIFFUSE (stride 20): a red triangle over the upper-left half.
  const vertices = alloc(64);
  [[0, 0], [8, 0], [0, 8]].forEach(([x, y], i) => {
    [x, y, .5, 1].forEach((n, j) => w(vertices + i * 20 + j * 4, bits(n)));
    w(vertices + i * 20 + 16, RED);
  });
  const create = index => {
    ok(index ? 'IDirect3DDevice9_CreateIndexBuffer' : 'IDirect3DDevice9_CreateVertexBuffer',
      device, index ? 6 : 60, 0, index ? 101 : 0x44, 1, out, 0);
    const b = r(out); assert(b);
    return b;
  };
  const fill = (b, index) => {
    ok('IDirect3DBuffer9_Lock', b, 0, 0, out, 0);
    const data = r(out); assert(data);
    if (index) [0, 0, 1, 0, 2, 0].forEach((v, i) => e.guest_write8(data + i, v));
    else for (let i = 0; i < 60; i++) e.guest_write8(data + i, e.guest_read8(vertices + i));
    ok('IDirect3DBuffer9_Unlock', b);
    return b;
  };
  // $d9g_buf_slot's home: the top 10 bits of guest address * 0x9E3779B1.
  const home = b => (Math.imul(b, 0x9E3779B1) >>> 22) & 1023;
  const ib = fill(create(true), true), h = home(ib);
  const vbs = [];
  for (let n = 0; vbs.length < VBUFS; n++) {
    assert(n < CANDIDATES_MAX, `${VBUFS} vertex buffers homed at the index buffer's slot ${h} (found ${vbs.length})`);
    const b = create(false);
    if (home(b) === h) vbs.push(fill(b, false));
  }

  ok('IDirect3DDevice9_SetRenderState', device, 137, 0);
  ok('IDirect3DDevice9_SetRenderState', device, 22, 1);
  ok('IDirect3DDevice9_SetFVF', device, 0x44);
  // Stage 0 passes the diffuse colour through (COLOROP / ALPHAOP =
  // SELECTARG2, ARG2 = CURRENT): no stage reads a texture the FVF lacks, so
  // every draw goes out as a DRAW from the cached buffers.
  ok('IDirect3DDevice9_SetTextureStageState', device, 0, 1, 3);
  ok('IDirect3DDevice9_SetTextureStageState', device, 0, 4, 3);
  ok('IDirect3DDevice9_Clear', device, 0, 0, 1, BLUE, bits(1), 0);
  ok('IDirect3DDevice9_SetIndices', device, ib);
  const dip = vb => {
    ok('IDirect3DDevice9_SetStreamSource', device, 0, vb, 0, 20);
    ok('IDirect3DDevice9_DrawIndexedPrimitive', device, 4, 0, 0, 3, 0, 1);
  };
  dip(vbs[0]);
  for (let i = 1; i < 7; i++) {
    ok('IDirect3DDevice9_SetStreamSource', device, 0, vbs[i], 0, 20);
    ok('IDirect3DDevice9_DrawPrimitive', device, 4, 0, 1);
  }
  for (let i = 7; i < VBUFS; i++) dip(vbs[i]);
  const presented = com('IDirect3DDevice9_Present', device, 0, 0, 0, 0);

  const stat = i => e.d3d9_gps_stat(i) >>> 0;
  // gps_stat 15 executor dead, 12 declines, 4 GPU frames; 74 DRAWs from
  // cached buffers, 72 buffer uploads, 73 cache hits.
  const st = { dead: stat(15), declines: stat(12), gpuFrames: stat(4),
    bufferDraws: stat(74), bufferUploads: stat(72), bufferHits: stat(73) };
  const failures = errors.filter(m => /D3D9-GPS|never created or was released/.test(m));
  assert.deepEqual(failures, [], `the executor ran every DRAW ${JSON.stringify(st)}`);
  assert.equal(st.dead, 0, `the executor survived ${JSON.stringify(st)}`);
  assert.equal(presented, 0, 'Present');
  assert.equal(st.declines, 0, JSON.stringify(st));
  assert.equal(st.bufferDraws, VBUFS, `every draw went out from the buffer cache ${JSON.stringify(st)}`);
  assert.equal(st.bufferHits, VBUFS - 7, `each later DIP's index buffer hit ${JSON.stringify(st)}`);
  assert.equal(st.gpuFrames, 1, JSON.stringify(st));

  ok('IDirect3DDevice9_GetBackBuffer', device, 0, 0, 0, out);
  const bb = r(out); assert(bb);
  const lr = alloc(8);
  ok('IDirect3DSurface9_LockRect', bb, lr, 0, 1 << 4);
  const pitch = r(lr), data = r(lr + 4); assert(data);
  const at = (x, y) => r(data + y * pitch + x * 4);
  const px = { tl: at(1, 1), br: at(7, 7) };
  ok('IDirect3DSurface9_UnlockRect', bb);
  assert.equal(px.tl, RED, `inside the triangle ${px.tl.toString(16)}`);
  assert.equal(px.br, BLUE, `cleared outside ${px.br.toString(16)}`);
  console.error = consoleError;
  console.log(`PASS indexed draw keeps its index buffer across a vertex-buffer eviction: ${JSON.stringify(st)}`);
}

main().catch(error => { console.error(error); process.exitCode = 1; });
