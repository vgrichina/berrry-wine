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
  const ok = (object, slot, ...args) => assert.equal(com(object,slot,...args),0,`COM slot ${slot}`);
  const bytes = (p,n) => Buffer.from(Array.from({length:n},(_,i)=>e.guest_read8(p+i)));
  function guarded(size, run) {
    const p=alloc(size+32);
    for(let i=0;i<size+32;i++)e.guest_write8(p+i,(0x53+i*17)&255);
    const before=bytes(p,size+32);run(p+16);
    const after=bytes(p,size+32);
    assert.deepEqual(after.subarray(0,16),before.subarray(0,16),'full prefix guard');
    assert.deepEqual(after.subarray(16+size),before.subarray(16+size),'full suffix guard');
    return p+16;
  }
  let hwnd=0,parent=0,device=0,back=0,target=0,sys=0,locked=false,scene=false;
  let parentCaps,deviceCaps,stats;const images=[];
  try {
    hwnd=api('CreateWindowExA',0,string('STATIC'),string('D3D9 channel contract'),0x10000000,0,0,16,16,0,0,0,0);assert(hwnd);
    parent=api('Direct3DCreate9',32);assert(parent);
    const pp=alloc(56);for(let i=0;i<56;i+=4)w(pp+i,0);
    [5,3,22,1,0,0,1,hwnd,1].forEach((v,i)=>w(pp+i*4,v));
    const ppBefore=bytes(pp,56);
    device=r(guarded(4,p=>ok(parent,16,0,1,hwnd,0x40,pp,p)));assert(device);
    assert.deepEqual(bytes(pp,56),ppBefore,'presentation parameters unchanged');
    // Both public caps paths, complete output and neighboring bytes. No
    // duplicated shared-memory matrix: test-d3d9-shared-devicecaps owns that.
    parentCaps=bytes(guarded(304,p=>ok(parent,14,0,1,p)),304);
    deviceCaps=bytes(guarded(304,p=>ok(device,7,p)),304);
    assert.deepEqual(deviceCaps,parentCaps,'all 304 caps bytes agree');
    assert.equal(com(parent,14,0,1,0),0x8876086c,'null parent caps');
    assert.equal(com(device,7,0),0x8876086c,'null device caps');
    const state=()=>r(guarded(4,p=>ok(device,58,168,p)));
    assert.equal(state(),15,'documented initial COLORWRITEENABLE');
    back=r(guarded(4,p=>ok(device,18,0,0,0,p)));assert(back);
    target=r(guarded(4,p=>ok(device,28,5,3,21,0,0,0,p,0)));assert(target);
    assert.equal(new DataView(deviceCaps.buffer,deviceCaps.byteOffset).getUint32(240,true),4,'four simultaneous RTs');
    const out=alloc(4);
    for(let stage=6;stage<16;stage++) {
      ok(device,69,stage,6,2);
      ok(device,68,stage,6,out);assert.equal(r(out),2,'upper sampler state roundtrip');
      ok(device,65,stage,0);ok(device,64,stage,out);assert.equal(r(out),0,'upper texture NULL roundtrip');
    }
    const constants=alloc(32),constantRead=alloc(32);
    const constantWords=[0x3f000000,0x3f800000,0,0x3e800000,0x3f800000,0,0x3f000000,0];
    constantWords.forEach((v,i)=>w(constants+4*i,v));
    ok(device,109,8,constants,2);ok(device,110,8,constantRead,2);
    assert.deepEqual(bytes(constantRead,32),bytes(constants,32),'upper uniform constants roundtrip');
    ok(device,59,1,out);const block=r(out);assert(block);
    ok(device,69,15,6,1);w(constants,0);ok(device,109,8,constants,2);
    ok(block,5);ok(device,68,15,6,out);assert.equal(r(out),2,'upper sampler restored by state block');
    ok(device,110,8,constantRead,2);assert.equal(r(constantRead),constantWords[0],'upper constants restored by state block');
    com(block,2);
    for(let index=1;index<4;index++) {
      ok(device,37,index,target);
      const returned=r(guarded(4,p=>ok(device,38,index,p)));
      assert.equal(returned,target,`GetRenderTarget(${index}) identity`);
      com(returned,2);
      ok(device,37,index,0);
      assert.equal(com(device,38,index,out),0x88760866,'unbound slot is NOTFOUND');
      assert.equal(r(out),0,'unbound slot returns NULL');
    }
    assert.equal(com(device,37,4,target),0x8876086c,'index four refused');
    assert.equal(com(device,37,0,0),0x8876086c,'RT0 NULL refused');
    sys=r(guarded(4,p=>ok(device,36,5,3,21,2,p,0)));assert(sys);
    const desc=guarded(32,p=>ok(sys,12,p));
    assert.deepEqual(Array.from({length:8},(_,i)=>r(desc+i*4)),[21,1,0,2,0,0,5,3]);
    ok(device,37,0,target);ok(device,39,0);
    const bits=n=>new Uint32Array(new Float32Array([n]).buffer)[0],matrix=alloc(64);
    [1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1].forEach((n,i)=>w(matrix+i*4,bits(n)));
    for(const t of [256,2,3])ok(device,44,t,matrix);
    ok(device,89,0x42);
    for(const [k,v]of [[7,0],[14,0],[15,0],[22,1],[27,0],[28,0],[29,0],[137,0]])ok(device,57,k,v);
    for(const [k,v]of [[1,2],[2,0],[4,2],[5,0]])ok(device,67,0,k,v);
    ok(device,67,1,1,1);
    const vertices=alloc(96),corners=[[-.8,2/3],[.4,2/3],[.4,-2/3],[-.8,-2/3]];
    [0,1,2,0,2,3].forEach((c,i)=>{
      const [x,y]=corners[c];[x,y,.5].forEach((n,j)=>w(vertices+i*16+j*4,bits(n)));
    });
    const geometry=bytes(vertices,96),matrixBefore=bytes(matrix,64);
    function draw(color) {
      for(let i=0;i<6;i++)w(vertices+i*16+12,color);
      const before=bytes(vertices,96);
      ok(device,41);scene=true;ok(device,83,4,2,vertices,16);ok(device,42);scene=false;
      assert.deepEqual(bytes(vertices,96),before,'draw input unchanged');
    }
    function pixels(label,expected) {
      ok(device,32,target,sys);
      const lr=guarded(8,p=>{ok(sys,13,p,0,16);locked=true;});
      const pitch=r(lr),data=r(lr+4);assert(data);assert(pitch>=20);assert.equal(pitch%4,0);
      const got=[];for(let y=0;y<3;y++)for(let x=0;x<5;x++)got.push(r(data+y*pitch+x*4));
      ok(sys,14);locked=false;
      assert.deepEqual(got,expected.map(n=>n>>>0),label+' complete literal 5x3 ARGB image');images.push({label,pixels:got});
    }
    // The existing public all-mask blend suite covers the matrix. This single
    // oracle checks accumulated writes WITHOUT Clear between channel changes.
    // Integer sample centers cover x=1..3,y=1..2, nine exterior pixels stay put.
    const image=(outer,inner)=>[outer,outer,outer,outer,outer,outer,inner,inner,inner,outer,outer,inner,inner,inner,outer];
    ok(device,43,0,0,1,0x11223344,bits(1),0);
    for(const [mask,color,want]of [
      [1,0x99667788,0x11663344],[2,0x99667788,0x11667744],
      [4,0x99667788,0x11667788],[8,0x99667788,0x99667788],
      [0,0xaabbccdd,0x99667788],[15,0xaabbccdd,0xaabbccdd],
    ]) {
      ok(device,57,168,mask);assert.equal(state(),mask);draw(color);
      pixels('successive mask '+mask,image(0x11223344,want));
    }
    ok(device,57,168,0);
    ok(device,43,0,0,1,0x12345678,bits(1),0);
    pixels('Clear ignores zero mask',Array(15).fill(0x12345678));
    draw(0xaabbccdd);pixels('zero survives Clear',Array(15).fill(0x12345678));
    ok(device,57,168,15);assert.equal(state(),15);draw(0xaabbccdd);
    pixels('full mask restored after zero',image(0x12345678,0xaabbccdd));
    for(let i=0;i<6;i++)assert.deepEqual(bytes(vertices+i*16,12),geometry.subarray(i*16,i*16+12));
    assert.deepEqual(bytes(matrix,64),matrixBefore);
    stats={draws:e.d3d9_gps_stat(0)>>>0,clears:e.d3d9_gps_stat(2)>>>0,declines:e.d3d9_gps_stat(12)>>>0};
    assert.deepEqual(stats,{draws:8,clears:2,declines:0});
    console.log('PASS literal transitions/default/Clear/guards/ABI',JSON.stringify({calls,stats,images}));
    // Assert after rendering so the unmodified baseline proves this is an
    // advertisement-only defect rather than an assumed implementation.
    assert.equal(deviceCaps.readUInt32LE(32),0x900,'software PrimitiveMiscCaps: existing BLENDOP plus COLORWRITEENABLE');
  } finally {
    if(scene)ok(device,42);
    if(locked)ok(sys,14);
    if(device&&back)ok(device,37,0,back);
    if(sys)assert.equal(com(sys,2),0);
    if(target)assert.equal(com(target,2),0);
    if(back)com(back,2);
    if(device)assert.equal(com(device,2),0);
    if(parent)assert.equal(com(parent,2),0);
    if(hwnd)assert.equal(api('DestroyWindow',hwnd),1);
    assert.equal(call(r(iat('FreeLibrary')),[user]),1);
    assert.equal(call(r(iat('FreeLibrary')),[dll]),1);
    for(const p of allocations.reverse())e.guest_free(p);
    console.log('cleanup PASS surfaces/device/parent/window/DLLs/guest allocations');
  }
  console.log('PASS D3D9 colorwrite capability contract',JSON.stringify({calls,stats,primitiveMiscCaps:deviceCaps.readUInt32LE(32)}));
}
main().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
