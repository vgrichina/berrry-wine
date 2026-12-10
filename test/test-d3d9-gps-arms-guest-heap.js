#!/usr/bin/env node
'use strict';
// Opening the D3D9 GPU-stream ring arms coalesce-on-miss on the guest's own
// instance ($heap_miss_coalesce, src/09ai-d3d-render-lifetime.wat), whatever
// executor drains the ring.
//
// GTA III in the browser (WebKit and Chromium, Threads, WebGL executor) died
// ~2 minutes into gameplay with "[heap] OOM ... sparse arena: reserved range
// could not be committed" and a trap after DrawIndexedPrimitive (0x5bb117).
// Headless, the software executor's Device armed the policy on main's
// instance -- the instance the game allocates from -- and the boot peaked at
// ~194 MB. In the page the Device lives on the render worker's instance and
// the WebGL executor has none, so the game's own heap churn grew the heap
// instead of reusing freed runs until the 288 MB sparse pool was spent.
//
// This boots a synthetic PE in the render harness, makes the software
// Device's own arm a no-op (as it is for the guest heap in the browser),
// creates a D3D9 device through real x86 calls, then fragments the guest
// heap and asks for a block no free block fits: the instance must merge and
// reuse the freed run rather than grow. Before the fix it grows (0 merges).
// Usage: node test/test-d3d9-gps-arms-guest-heap.js [module.wasm]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');
const apis = require('../src/api_table.json');
const { Device } = require('../lib/d3d9-software-backend');

async function main() {
  // The browser case: no executor arms the guest's instance.
  Device.prototype.armHeap = function () { this.heapArmed = true; };
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', width: 8, height: 8, prebuiltModule: new WebAssembly.Module(wasm),
    beforeInstantiate(ctx) {
      ctx.d3d9GpsBackend = 'software';
      ctx.createCanvas = (w, h) => require('../lib/canvas-compat').createCanvas(w, h);
    },
  });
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
      assert.equal(e.get_yield_reason(), 0, 'no yield inside the call');
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    return e.get_eax() >>> 0;
  }
  const proc = (module, name) => { const p = call(r(iat('GetProcAddress')), [module, string(name)]); assert(p, name); return p; };
  const merges = () => Number(e.heap_stat(7));

  // Fragment the guest heap and miss: 64 x 1000-byte blocks freed, then 8000.
  const missGrows = () => {
    const ps = Array.from({ length: 64 }, () => alloc(1000));
    alloc(16); // keep the run off the heap's tail
    for (const p of ps) assert(e.guest_free(p));
    const heap = e.get_heap_ptr() >>> 0, m0 = merges();
    const big = alloc(8000);
    return { grew: (e.get_heap_ptr() >>> 0) > heap, merged: merges() - m0,
      reused: big >= Math.min(...ps) && big < Math.max(...ps) + 1000 };
  };

  // Before any device: the plain allocator (D3D-less apps are unchanged).
  const before = missGrows();
  assert.equal(before.merged, 0, 'no device: no merge');
  assert.equal(before.grew, true, 'no device: the miss grows the heap');

  const d3d9 = call(r(iat('LoadLibraryA')), [string('d3d9.dll')]); assert(d3d9);
  const user = call(r(iat('LoadLibraryA')), [string('user32.dll')]); assert(user);
  const hwnd = call(proc(user, 'CreateWindowExA'), [0, string('STATIC'), string('d3d9 arms heap'),
    0x10000000, 0, 0, 8, 8, 0, 0, 0, 0]);
  assert(hwnd, 'window');
  const d3d = call(proc(d3d9, 'Direct3DCreate9'), [32]); assert(d3d, 'Direct3DCreate9');
  const out = alloc(16), pp = alloc(64);
  for (let i = 0; i < 64; i += 4) w(pp + i, 0);
  [8, 8, 21, 1, 0, 0, 1, hwnd, 1, 0, 0, 1].forEach((n, i) => w(pp + i * 4, n));
  const api = apis.find(a => a.name === 'IDirect3D9_CreateDevice');
  const entry = r(r(d3d) + 16 * 4);
  assert.equal(r(entry + 4), api.id, 'IDirect3D9_CreateDevice vtable slot');
  assert.equal(call(entry, [d3d, 0, 1, hwnd, 0x20, pp, out]), 0, 'CreateDevice');
  assert(r(out), 'device');
  assert.equal(e.d3d9_gps_active(), 1, 'the GPU-stream ring is open');

  const after = missGrows();
  assert.equal(after.merged, 1, 'device open: the miss merges once');
  assert.equal(after.grew, false, 'device open: no heap growth');
  assert.equal(after.reused, true, 'device open: served from the freed run');
  console.log('PASS  D3D9 ring open arms coalesce-on-miss on the guest instance (executor-independent)');
}
main().catch(err => { console.error(err); process.exit(1); });
