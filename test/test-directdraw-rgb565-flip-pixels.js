#!/usr/bin/env node
'use strict';

// One ordinary allocated flip chain through the shipped x86 COM boundary.
// RGB565 packed bytes and literal RGBA must survive one allocated Flip.
const { checkLoadPeEntry } = require('../lib/process-boot');
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { bootRenderHarness } = require('./render-helper');
const regions = require('../lib/region-map.generated');
const apis = require('../src/api_table.json');

(async () => {
  const modulePath = process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm');
  const wasm = fs.readFileSync(modulePath);
  console.log('module sha256', crypto.createHash('sha256').update(wasm).digest('hex'));
  let now=1000;
  const {exports:e,memory,renderer,gdi}=await bootRenderHarness({
    prebuiltModule:new WebAssembly.Module(wasm),fonts:'none',
    extraHostOverrides:{get_ticks:()=>now}});
  renderer.scheduleRepaint=()=>{}; // Explicit adapter flush below, no display claim.
  const pe = fs.readFileSync(path.join(__dirname, 'binaries/calc.exe'));
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));
  e.init_dx_com_thunks();
  const read = p => e.guest_read32(p) >>> 0;
  const write = (p, n) => e.guest_write32(p, n >>> 0);
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); return p; };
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
      const names = {0:'QueryInterface', 2:'Release', 6:'CreateSurface',
        11:'Flip', 12:'GetAttachedSurface', 19:'RestoreDisplayMode', 20:'SetCooperativeLevel',
        21:'SetDisplayMode', 22:'GetSurfaceDesc', 25:'Lock', 32:'Unlock'};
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
  const dd=read(out); assert(dd);
  const api=(name,args)=>{const saved=dv.getUint32(thunkWa+4,true);
    try{dv.setUint32(thunkWa+4,apis.find(a=>a.name===name).id,true);
      return invoke(args,0,0,thunk);
    }finally{dv.setUint32(thunkWa+4,saved,true);}};
  const str=s=>{const p=alloc(s.length+1);Buffer.from(s+'\0').forEach((v,i)=>e.guest_write8(p+i,v));return p;};
  // Ordinary advertised mode, real guest-created top-level cooperative window.
  const hwnd=api('CreateWindowExA',[0,str('STATIC'),str('DirectDraw RGB565 flip pixels'),
    0x90000000,0,0,640,480,0,0,0,0]);assert(hwnd);
  ok(com(dd,20,hwnd,0x11)); // EXCLUSIVE | FULLSCREEN
  ok(com(dd,21,640,480,16,0,0));
  const desc=alloc(124);fill(desc,124,0);
  [[0,124],[4,0x21],[20,1],[104,0x218]].forEach(([o,v])=>write(desc+o,v));
  ok(com(dd,6,desc,out,0));const front=read(out);assert(front);
  const caps=alloc(16);fill(caps,16,0);write(caps,4);
  const attached=()=>{ok(com(front,12,caps,out));return read(out);};
  const back=attached();assert(back);assert.notEqual(front,back);
  const vtables=[read(front),read(back)];
  const describe=obj=>{fill(desc,124,0);write(desc,124);ok(com(obj,22,desc));
    assert.deepEqual([read(desc+12),read(desc+8),read(desc+16),read(desc+84)],
      [640,480,1280,16]);assert.equal(read(desc+76),0x40,'public RGB format');
    assert.deepEqual([read(desc+88),read(desc+92),read(desc+96)],[0xf800,0x07e0,0x001f],'public RGB565 masks');
    return read(desc+104);};
  const roles=[describe(front),describe(back)];
  assert.equal(roles[0]&0x224,0x220);assert.equal(roles[1]&0x224,4);
  const lock=obj=>{fill(desc,124,0);write(desc,124);ok(com(obj,25,0,desc,1,0));
    assert.deepEqual([read(desc+12),read(desc+8),read(desc+16),read(desc+84)],
      [640,480,1280,16]);return read(desc+36);};
  const unlock=obj=>ok(com(obj,32,0));
  const bytes=p=>new Uint8Array(memory.buffer,e.guest_to_wasm(p)>>>0,640*480*2);
  // Independent literal little-endian RGB565 and RGBA tiles. Only zero or
  // full-intensity channels: no intermediate-bit rounding model is assumed.
  // Asymmetric rows expose channel swaps, byte order and vertical inversion.
  const packedTile=[
    0x00,0xf8, 0xe0,0x07, 0x1f,0x00, 0xff,0xff, 0x00,0x00,
    0xff,0x07, 0x1f,0xf8, 0xe0,0xff, 0x00,0xf8, 0xe0,0x07,
    0x1f,0x00, 0x00,0x00, 0xff,0xff, 0xe0,0xff, 0x1f,0xf8];
  const rgbaTile=[
    255,0,0,255, 0,255,0,255, 0,0,255,255, 255,255,255,255, 0,0,0,255,
    0,255,255,255, 255,0,255,255, 255,255,0,255, 255,0,0,255, 0,255,0,255,
    0,0,255,255, 0,0,0,255, 255,255,255,255, 255,255,0,255, 255,0,255,255];
  const frame=Buffer.alloc(640*480*2),expected=Buffer.alloc(640*480*4);
  for(let y=0;y<480;y++)for(let x=0;x<640;x++){
    const t=(y%3)*5+x%5;
    frame.set(packedTile.slice(t*2,t*2+2),(y*640+x)*2);
    expected.set(rgbaTile.slice(t*4,t*4+4),(y*640+x)*4);
  }
  const firstFront=lock(front);bytes(firstFront).fill(0);
  const initial=Buffer.from(bytes(firstFront));unlock(front);
  const firstBack=lock(back);assert.notEqual(firstFront,firstBack);
  bytes(firstBack).set(frame);unlock(back);
  ok(com(front,11,0,1));
  const presentation=[...gdi.surfacePresentations.values()].find(p=>p.directDraw&&p.targetHwnd===hwnd);
  assert(presentation,'production DirectDraw adapter attached to cooperative window');
  assert.equal(renderer.windows[hwnd]._dxOwnerCanvas,presentation.canvas,'renderer owns actual adapter payload');
  const canvas=presentation.canvas,context=canvas.getContext('2d');
  assert.deepEqual([canvas.width,canvas.height],[640,480]);
  const put=context.putImageData.bind(context);let conversions=0;
  context.putImageData=(image,...args)=>{
    conversions++;
    assert.deepEqual([image.width,image.height],[640,480]);
    assert.deepEqual(args,[0,0],'whole-frame upload at the canvas origin');
    assert.deepEqual(Buffer.from(image.data),expected,'complete literal RGBA at production upload boundary');
    return put(image,...args);
  };
  assert.equal(canvas._waFlushCanonicalSurface(),1,'production lazy upload');
  assert.equal(conversions,1,'one complete conversion observed');
  assert.deepEqual(Buffer.from(context.getImageData(0,0,640,480).data),expected,
    'complete literal RGBA in renderer-owned presentation canvas');
  context.putImageData=put;
  // Preserve ordinary Flip pacing; advance the guest clock before public Lock.
  now+=100;
  const checkPublic=(obj,pointer,packed)=>{
    const p=lock(obj);assert.equal(p,pointer,'Flip exchanges allocated storage');
    assert.deepEqual(Buffer.from(bytes(p)),packed,'every public locked packed byte');
    unlock(obj);
  };
  checkPublic(front,firstBack,frame);checkPublic(back,firstFront,initial);
  assert.equal(attached(),back,'attached COM identity survives Flip');com(back,2);
  assert.deepEqual([read(front),read(back)],vtables,'vtable identities stable');
  assert.deepEqual([describe(front),describe(back)],roles,'front/back role caps stable');
  com(back,2);assert.equal(com(front,2),0);
  ok(com(dd,19));ok(com(dd,20,hwnd,8));assert.equal(com(dd,2),0);
  assert.equal(api('DestroyWindow',[hwnd]),1);
  assert.equal(calls,27,'bounded public setup, one flip, checks and teardown');
  console.log(JSON.stringify({calls,flips:1,mode:[640,480,16],pixels:307200,conversions,
    packedSHA256:crypto.createHash('sha256').update(frame).digest('hex'),
    presentedSHA256:crypto.createHash('sha256').update(expected).digest('hex'),
    storage:[firstFront,firstBack],front,back,roles}));
  console.log('PASS ordinary public RGB565 DirectDraw Flip: literal full-frame upload and public packed bytes');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
