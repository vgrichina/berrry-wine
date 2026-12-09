#!/usr/bin/env node
'use strict';

const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture, iat } = require('../tools/kernel32-native-fixture');

// Emulator guest graphics initialization compatibility; public compiled-x86 COM.
// D3DCAPS9 has 62 four-byte scalar slots, VS20Caps (16), PS20Caps (20),
// and five trailing DWORDs: 248 + 16 + 20 + 20 = 304 bytes.
// https://learn.microsoft.com/en-us/windows/win32/api/d3d9caps/ns-d3d9caps-d3dcaps9
async function main() {
  const wasm = fs.readFileSync(process.argv[2] || require('node:path').join(__dirname, '../build/wine-assembly.wasm'));
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const { exports: e, memory } = await bootRenderHarness({
    fonts: 'none', width: 16, height: 16, prebuiltModule: new WebAssembly.Module(wasm),
    beforeInstantiate(ctx) {
      ctx.d3d9GpsBackend = 'software'; ctx.d3d9Programmable = true;
      ctx.createCanvas = (w, h) => require('../lib/canvas-compat').createCanvas(w, h);
    },
  });
  const pe = makeFixture();
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length))); e.set_api_log(0); e.init_dx_com_thunks();
  const allocations = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const w = (p, v) => e.guest_write32(p, v), r = p => e.guest_read32(p) >>> 0;
  const string = s => {
    const b = Buffer.from(s + '\0', 'latin1'), p = alloc(b.length);
    b.forEach((v, i) => e.guest_write8(p + i, v)); return p;
  };
  const stack = alloc(4096) + 2048, entries = {};
  let calls = 0;
  function call(entry, args, object = 0, slot = 0) {
    const body = [], dword = v => {
      const b = Buffer.alloc(4); b.writeUInt32LE(v >>> 0); body.push(...b);
    };
    for (const arg of args.slice().reverse()) { body.push(0x68); dword(arg); }
    if (object) {
      assert.equal(r(entry), 0xcaca0010, 'published COM thunk');
      body.push(0xb8); dword(object);
      body.push(0x8b, 0x00, 0xff, 0x90); dword(slot * 4);
    } else { body.push(0xb8); dword(entry); body.push(0xff, 0xd0); }
    body.push(0xc3);
    const code = alloc(body.length);
    body.forEach((v, i) => e.guest_write8(code + i, v));
    const argBase = stack - args.length * 4, lowGuard = argBase - 8;
    w(lowGuard, 0x1234abcd); w(stack, 0); w(stack + 4, 0xabcd1234);
    const saved = { ebx: 0x12345678, esi: 0x23456789, edi: 0x3456789a, ebp: 0x456789ab };
    for (const [reg, value] of Object.entries(saved)) e[`set_${reg}`](value);
    e.set_esp(stack); e.clear_yield(); e.set_eip(code);
    for (let i = 0; i < 64 && e.get_eip(); i++) {
      e.run(64);
      if (e.get_yield_reason()) {
        assert.equal(e.get_yield_reason(), 5, 'only expected DLL unload yield');
        const outcome = require('../lib/dll-loader').serviceDllUnload({ exports: e, memoryBuffer: memory.buffer });
        assert(outcome && !outcome.terminal, 'public DLL unload completed');
      }
    }
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(e.get_esp() >>> 0, stack + 4, 'stdcall stack cleanup');
    assert.equal(r(lowGuard), 0x1234abcd); assert.equal(r(stack + 4), 0xabcd1234);
    assert.deepEqual(args.map((_, i) => r(argBase + i * 4)), args.map(v => v >>> 0));
    for (const [reg, value] of Object.entries(saved)) assert.equal(e[`get_${reg}`]() >>> 0, value, reg);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'every public return releases spans');
    calls++; return e.get_eax() >>> 0;
  }
  const dll = call(r(iat('LoadLibraryA')), [string('d3d9.dll')]); assert(dll);
  const user = call(r(iat('LoadLibraryA')), [string('user32.dll')]); assert(user);
  const kernel = call(r(iat('GetModuleHandleA')), [string('kernel32.dll')]); assert(kernel);
  function api(name, ...args) {
    if (!entries[name]) {
      const module = /^Heap/.test(name) ? kernel : /Window/.test(name) ? user : dll;
      entries[name] = call(r(iat('GetProcAddress')), [module, string(name)]); assert(entries[name], name);
    }
    return call(entries[name], args);
  }
  const com = (object, slot, ...args) => call(r(r(object) + slot * 4), [object, ...args], object, slot);
  let hwnd = 0, parent = 0, device = 0, heap = 0, shared = 0, linear = 0, caps;
  const size = 304, capacity = size + 32;
  // Literal configured core fields, independent of the control's output.
  const core = [
    ['DeviceType',0,1], ['AdapterOrdinal',4,0], ['PresentationIntervals',20,0x80000001],
    ['MaxTextureWidth',88,2048], ['MaxTextureHeight',92,2048], ['MaxAnisotropy',108,1],
    ['MaxTextureBlendStages',148,6], ['MaxSimultaneousTextures',152,4],
    ['MaxVertexBlendMatrices',168,4], ['MaxVertexBlendMatrixIndex',172,21],
    ['MaxStreams',188,16], ['VertexShaderVersion',196,0xfffe0101],
    ['MaxVertexShaderConst',200,96], ['PixelShaderVersion',204,0xffff0104],
    ['NumberOfAdaptersInGroup',232,1], ['NumSimultaneousRTs',240,1],
  ];
  try {
    hwnd = api('CreateWindowExA',0,string('STATIC'),string('D3D9 caps'),0x10000000,0,0,16,16,0,0,0,0); assert(hwnd);
    parent = api('Direct3DCreate9',32); assert(parent);
    const pp = alloc(56), out = alloc(4);
    for (let i=0;i<56;i+=4) w(pp+i,0);
    [16,16,22,1,0,0,1,hwnd,1].forEach((v,i)=>w(pp+i*4,v));
    assert.equal(com(parent,16,0,1,hwnd,0x40,pp,out),0,'ordinary HAL device, hardware vertex processing');
    device = r(out); assert(device);
    heap = api('HeapCreate',0x04000000,4096,0); assert(heap);
    shared = api('HeapAlloc',heap,8,capacity); assert(shared);
    assert(shared >= 0x80000000 && shared < 0x81000000,'allocated HEAP_SHARED authority');
    assert.equal(api('HeapSize',heap,0,shared),capacity);
    assert.equal(api('HeapValidate',heap,0,shared),1);
    linear = alloc(capacity); assert(linear < 0x80000000,'independent linear allocation');
    const bytes = p => Buffer.from(Array.from({length:capacity},(_,i)=>e.guest_read8(p+i)));
    const snapshots = [];
    for (const [index,p] of [linear,shared].entries()) {
      const label = index ? 'allocated HEAP_SHARED' : 'linear control';
      for (let i=0;i<capacity;i++) e.guest_write8(p+i,(i*17+0x53+index*71)&255);
      const before = bytes(p);
      assert.equal(com(device,7,p+16),0,label+' GetDeviceCaps D3D_OK');
      const after = bytes(p), output = after.subarray(16,16+size);
      assert.deepEqual(after.subarray(0,16),before.subarray(0,16),label+' prefix guard');
      assert.deepEqual(after.subarray(16+size),before.subarray(16+size),label+' suffix guard');
      for (const [name,offset,value] of core) assert.equal(output.readUInt32LE(offset),value,label+' '+name);
      if (caps) assert.deepEqual(output,caps,'all 304 bytes agree, including shader substructures and final DWORD');
      else caps = Buffer.from(output);
      snapshots.push(after);
      console.log(label+' PASS 304-byte D3DCAPS9, literals, guards, HRESULT, stdcall, nonvolatiles');
    }
    assert.deepEqual(bytes(linear),snapshots[0],'shared query leaves independent control unchanged');
    assert.equal(api('HeapValidate',heap,0,shared),1,'output remains owned allocation');
  } finally {
    if (device) assert.equal(com(device,2),0,'device final Release');
    if (parent) assert.equal(com(parent,2),0,'parent final Release');
    if (hwnd) assert.equal(api('DestroyWindow',hwnd),1);
    if (shared) assert.equal(api('HeapFree',heap,0,shared),1);
    if (heap) assert.equal(api('HeapDestroy',heap),1);
    assert.equal(call(r(iat('FreeLibrary')),[user]),1);
    assert.equal(call(r(iat('FreeLibrary')),[dll]),1);
    for (const p of allocations.reverse()) e.guest_free(p);
    console.log('cleanup PASS device/parent/window/shared allocation/heap/DLLs/guest allocations');
  }
  console.log(JSON.stringify({passed:true,calls,readbacks:2,shared,linear,size,
    capsHex:caps.toString('hex'),core,guards:true,stdcall:true,
    nonvolatileRegisters:true,resourcesClosed:true}));
}
main().catch(error => { console.error(error.stack || error); process.exitCode = 1; });
