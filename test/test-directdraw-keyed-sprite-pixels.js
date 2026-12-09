#!/usr/bin/env node
'use strict';

// One allocated RGB565 sprite copy through the shipped x86 COM boundary.
// Literal native bytes cover transparency, opaque pixels, perimeter and padding.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createHostImports } = require('../lib/host-imports');
const regions = require('../lib/region-map.generated');
const apis = require('../src/api_table.json');

(async () => {
  const modulePath = process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm');
  const wasm = fs.readFileSync(modulePath);
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const imports = createHostImports({ getMemory: () => memory.buffer, renderer: null, resourceJson: {} });
  Object.assign(imports.host, { memory, create_thread: () => 0, exit_thread: () => 0,
    terminate_thread: () => 0, create_event: () => 0, set_event: () => 0,
    reset_event: () => 0, wait_single: () => 0, wait_multiple: () => 0,
    com_create_instance: () => 0x80004002 });
  const { instance: { exports: e } } = await WebAssembly.instantiate(wasm, imports);
  const pe = fs.readFileSync(path.join(__dirname, 'binaries/calc.exe'));
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));
  e.init_dx_com_thunks();
  const read = p => e.guest_read32(p) >>> 0;
  const write = (p, n) => e.guest_write32(p, n >>> 0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
  const snapshot = (p, n) => Array.from({ length: n }, (_, i) => e.guest_read8(p + i));
  const fill = (p, n, value) => { for (let i = 0; i < n; i++) e.guest_write8(p + i, value); };
  const stack = alloc(8192) + 4096;
  let calls = 0;
  function invoke(args, object, slot, target) {
    const code = [], word = n => code.push(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24);
    for (const arg of args.slice().reverse()) { code.push(0x68); word(arg); }
    if (object) {
      const method = read(read(object) + slot * 4);
      assert(method, 'published COM method');
      const wa = (method - e.get_image_base() + e.get_guest_base()) >>> 0;
      const view = new DataView(memory.buffer);
      assert.equal(view.getUint32(wa, true), 0xcaca0010, 'public COM dispatch thunk');
      const names = {0:'QueryInterface', 2:'Release', 5:'Blt', 6:'CreateSurface',
        16:'GetColorKey', 20:'SetCooperativeLevel', 25:'Lock', 29:'SetColorKey', 32:'Unlock'};
      assert.equal(apis[view.getUint32(wa + 4, true)].name.split('_').pop(), names[slot], 'published slot identity');
      code.push(0xb8); word(object);
      code.push(0x8b, 0x00, 0xff, 0x90); word(slot * 4);
    } else { code.push(0xb8); word(target); code.push(0xff, 0xd0); }
    const result = alloc(8);
    code.push(0xa3); word(result);
    code.push(0x89, 0x25); word(result + 4); code.push(0xc3);
    const pc = alloc(code.length);
    code.forEach((b, i) => e.guest_write8(pc + i, b));
    e.set_esp(stack); e.call_func(pc, 0, 0, 0, 0);
    for (let n = 0; n < 100 && e.get_eip(); n++) e.run(10000);
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(read(result + 4), stack - 20, 'exact COM stdcall cleanup');
    assert.equal(e.get_esp() >>> 0, stack - 16, 'caller RET');
    calls++;
    return read(result);
  }
  const com = (obj, slot, ...args) => invoke([obj, ...args], obj, slot);
  const ok = hr => assert.equal(hr, 0);
  const guid = words => { const p = alloc(16); words.forEach((n, i) => write(p + i * 4, n)); return p; };
  const iid7 = guid([0x15e65ec0, 0x11d23b9c, 0x60002fb9, 0x5bea9797]);
  const out = alloc(4), dv = new DataView(memory.buffer);
  const thunkWa = regions.BASE.THUNK_BASE;
  const thunk = (thunkWa - e.get_guest_base() + e.get_image_base()) >>> 0;
  const saved = dv.getUint32(thunkWa + 4, true);
  try {
    dv.setUint32(thunkWa + 4, apis.find(a => a.name === 'DirectDrawCreateEx').id, true);
    ok(invoke([0, out, iid7, 0], 0, 0, thunk));
  } finally { dv.setUint32(thunkWa + 4, saved, true); }
  const dd = read(out); assert(dd); ok(com(dd, 20, 0, 8));
  function surface(width, height, pitch) {
    const desc = alloc(124); fill(desc, 124, 0);
    // DDSD_CAPS | HEIGHT | WIDTH | PIXELFORMAT; no caller pixels or pitch.
    for (const [o,v] of [[0,124],[4,0x1007],[8,height],[12,width],
      [72,32],[76,0x40],[84,16],[88,0xf800],[92,0x7e0],[96,0x1f],
      [104,0x840]]) write(desc+o,v);
    ok(com(dd,6,desc,out,0)); const obj=read(out); assert(obj);
    return {obj,width,height,pitch,desc};
  }
  function lock(s) {
    fill(s.desc,124,0); write(s.desc,124);
    ok(com(s.obj,25,0,s.desc,1,0));
    const p=read(s.desc+36); assert(p);
    assert.equal(read(s.desc+16),s.pitch,'allocated DWORD stride');
    assert.equal(read(s.desc+12),s.width); assert.equal(read(s.desc+8),s.height);
    assert.equal(read(s.desc+84),16);
    assert.deepEqual([88,92,96].map(o=>read(s.desc+o)),[0xf800,0x7e0,0x1f]);
    if (s.pixels) assert.equal(p,s.pixels,'allocation stable');
    s.pixels=p; return p;
  }
  const src=surface(3,2,8), dst=surface(5,4,12);
  assert.notEqual(src.obj,dst.obj);
  const sourceBytes=[
    0x1f,0xf8, 0x00,0xf8, 0xe0,0x07, 0xa5,0x5a,
    0x1f,0x00, 0x1f,0xf8, 0xe0,0xff, 0xc3,0x3c,
  ];
  const destinationBefore=[
    0x01,0x11, 0x02,0x11, 0x03,0x11, 0x04,0x11, 0x05,0x11, 0x91,0x92,
    0x01,0x22, 0x02,0x22, 0x03,0x22, 0x04,0x22, 0x05,0x22, 0x93,0x94,
    0x01,0x33, 0x02,0x33, 0x03,0x33, 0x04,0x33, 0x05,0x33, 0x95,0x96,
    0x01,0x44, 0x02,0x44, 0x03,0x44, 0x04,0x44, 0x05,0x44, 0x97,0x98,
  ];
  // Frozen independent oracle: [1,1,4,3] receives the 3x2 source.
  // Magenta at source (0,0)/(1,1) leaves 0x2202/0x3303 unchanged.
  const destinationAfter=[
    0x01,0x11, 0x02,0x11, 0x03,0x11, 0x04,0x11, 0x05,0x11, 0x91,0x92,
    0x01,0x22, 0x02,0x22, 0x00,0xf8, 0xe0,0x07, 0x05,0x22, 0x93,0x94,
    0x01,0x33, 0x1f,0x00, 0x03,0x33, 0xe0,0xff, 0x05,0x33, 0x95,0x96,
    0x01,0x44, 0x02,0x44, 0x03,0x44, 0x04,0x44, 0x05,0x44, 0x97,0x98,
  ];
  for(const [s,bytes] of [[src,sourceBytes],[dst,destinationBefore]]) {
    const p=lock(s); assert.equal(bytes.length,s.pitch*s.height);
    bytes.forEach((v,i)=>e.guest_write8(p+i,v));
    ok(com(s.obj,32,0));
  }
  assert(src.pixels+16<=dst.pixels || dst.pixels+48<=src.pixels,'independent allocations');
  const key=alloc(8); write(key,0xf81f); write(key+4,0xf81f);
  ok(com(src.obj,29,8,key)); // DDCKEY_SRCBLT, one ordinary exact key
  const dr=alloc(16); [1,1,4,3].forEach((v,i)=>write(dr+4*i,v));
  ok(com(dst.obj,5,dr,src.obj,0,0x01008000,0)); // WAIT | KEYSRC, no stretch/clipper
  const destinationActual=snapshot(lock(dst),48);
  assert.deepEqual(destinationActual,destinationAfter,'all destination pixels and padding');
  ok(com(dst.obj,32,0));
  const sourceActual=snapshot(lock(src),16);
  assert.deepEqual(sourceActual,sourceBytes,'all source pixels and padding preserved');
  ok(com(src.obj,32,0));
  assert.equal(com(src.obj,2),0); assert.equal(com(dst.obj,2),0); assert.equal(com(dd,2),0);
  assert.equal(calls,17,'bounded public x86 calls including release');
  console.log(JSON.stringify({calls,blits:1,sourceSize:[3,2],destinationSize:[5,4],
    pitches:[8,12],destinationRect:[1,1,4,3],key:0xf81f,
    copiedPixels:4,transparentPixels:2,perimeterPixels:14,sourceActual,destinationActual},null,2));
  console.log('PASS ordinary allocated RGB565 source-key sprite Blt: literal full bytes');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
