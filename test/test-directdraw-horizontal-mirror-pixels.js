#!/usr/bin/env node
'use strict';

// One public compiled-x86 COM horizontal mirror, with literal pixel expectations.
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
      const target=read(read(object)+slot*4);
      assert(target,'published COM method');
      const wa=(target-e.get_image_base()+e.get_guest_base())>>>0;
      const view=new DataView(memory.buffer);
      assert.equal(view.getUint32(wa,true),0xcaca0010,'public COM dispatch thunk');
      const names={0:'QueryInterface',2:'Release',4:'CreateClipper',5:'Blt',6:'CreateSurface',7:args.length===6?'BltFast':'SetClipList',16:'GetColorKey',20:'SetCooperativeLevel',25:'Lock',28:'SetClipper',29:'SetColorKey',32:'Unlock'};
      assert.equal(apis[view.getUint32(wa+4,true)].name.split('_').pop(),names[slot],'published slot identity');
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
  const width = 5, height = 4, pitch = 28, guard = 16, size = pitch * height;
  const rect = values => { const p = alloc(16); values.forEach((v,i) => write(p+4*i,v)); return p; };
  function surface(pixels) {
    const base = alloc(size + guard*2), storage = base + guard, desc = alloc(124);
    fill(base,size+guard*2,0xa7); fill(desc,124,0);
    for(const [o,v] of [[0,124],[4,0x180f],[8,height],[12,width],[16,pitch],[36,storage],
      [72,32],[76,0x40],[84,32],[88,0xff0000],[92,0xff00],[96,0xff],[104,0x840]])
      write(desc+o,v);
    ok(com(dd,6,desc,out,0)); const obj = read(out); assert(obj);
    ok(com(obj,25,0,desc,1,0));
    assert.equal(read(desc+36),storage); assert.equal(read(desc+16),pitch);
    ok(com(obj,32,0));
    pixels.forEach((value,i) => write(storage+Math.floor(i/width)*pitch+(i%width)*4,value));
    return {obj,base,storage};
  }
  const src = surface([
    0x00010203,0x00040506,0x00070809,0x000a0b0c,0x000d0e0f,
    0x00102030,0x00ff0000,0x0000ff00,0x000000ff,0x00405060,
    0x00708090,0x00ffff00,0x00ff00ff,0x0000ffff,0x00a0b0c0,
    0x00112233,0x00445566,0x00778899,0x00aabbcc,0x00ddeeff,
  ]);
  const dst = surface([
    0x00123456,0x00123456,0x00123456,0x00123456,0x00123456,
    0x00123456,0x00123456,0x00123456,0x00123456,0x00123456,
    0x00123456,0x00123456,0x00123456,0x00123456,0x00123456,
    0x00123456,0x00123456,0x00123456,0x00123456,0x00123456,
  ]);
  // Complete destination oracle: no sampler, source reads or reversal in expectations.
  const expected = [
    0x00123456,0x00123456,0x00123456,0x00123456,0x00123456,
    0x00123456,0x000000ff,0x0000ff00,0x00ff0000,0x00123456,
    0x00123456,0x0000ffff,0x00ff00ff,0x00ffff00,0x00123456,
    0x00123456,0x00123456,0x00123456,0x00123456,0x00123456,
  ];
  const sourceBefore = snapshot(src.base,size+guard*2);
  const destBefore = snapshot(dst.base,size+guard*2);
  const dr = rect([1,1,4,3]), sr = rect([1,1,4,3]), fx = alloc(100);
  fill(fx,100,0); write(fx,100); write(fx+4,2);
  const fxBefore = snapshot(fx,100);
  // DDBLT_WAIT | DDBLT_DDFX; DDBLTFX_MIRRORLEFTRIGHT.
  const hr = com(dst.obj,5,dr,src.obj,sr,0x01000800,fx);
  ok(hr);
  const actual = Array.from({length:20},(_,i) =>
    read(dst.storage+Math.floor(i/width)*pitch+(i%width)*4));
  assert.deepEqual(snapshot(src.base,size+guard*2),sourceBefore,'all source bytes unchanged');
  const after = snapshot(dst.base,size+guard*2);
  for(let i=0;i<after.length;i++) {
    const relative=i-guard, row=Math.floor(relative/pitch), col=relative%pitch;
    if(relative<0 || row>=height || col>=width*4)
      assert.equal(after[i],destBefore[i],'destination guards and row padding unchanged');
  }
  assert.deepEqual(snapshot(fx,100),fxBefore,'DDBLTFX is input only');
  console.log(JSON.stringify({hr,calls,actual,expected,sourceGuardsPadding:'PASS'}));
  assert.deepEqual(actual,expected,'literal full destination: horizontal mirror and untouched exterior');
  // One unsupported-effect admission control, not a rotation/vertical matrix.
  // Policy is E_NOTIMPL with no writes, never successful ordinary copy.
  write(fx+4,0x80000002);
  assert.equal(com(dst.obj,5,dr,src.obj,sr,0x01000800,fx),0x80004001);
  assert.deepEqual(snapshot(dst.base,size+guard*2),after,'unsupported effect leaves destination unchanged');
  assert.deepEqual(snapshot(src.base,size+guard*2),sourceBefore,'unsupported effect leaves source unchanged');
  com(src.obj,2); com(dst.obj,2); com(dd,2);
  console.log(JSON.stringify({cases:1,calls,unsupportedEffect:'E_NOTIMPL'}));
  console.log('PASS public COM 32bpp horizontal mirror: literal full pixels, source, padding, guards, HRESULT and stdcall');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
