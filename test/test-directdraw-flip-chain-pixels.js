#!/usr/bin/env node
'use strict';

// One ordinary allocated flip chain through the shipped x86 COM boundary.
// Production adapter canvas payload and public locks must contain both frames.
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
      const names = {0:'QueryInterface', 2:'Release', 5:'Blt', 6:'CreateSurface',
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
  const hwnd=api('CreateWindowExA',[0,str('STATIC'),str('DirectDraw flip pixels'),
    0x90000000,0,0,640,480,0,0,0,0]);assert(hwnd);
  ok(com(dd,20,hwnd,0x11)); // EXCLUSIVE | FULLSCREEN
  ok(com(dd,21,640,480,32,0,0));
  const desc=alloc(124);fill(desc,124,0);
  [[0,124],[4,0x21],[20,1],[104,0x218]].forEach(([o,v])=>write(desc+o,v));
  ok(com(dd,6,desc,out,0));const front=read(out);assert(front);
  const caps=alloc(16);fill(caps,16,0);write(caps,4);
  const attached=()=>{ok(com(front,12,caps,out));return read(out);};
  const back=attached();assert(back);assert.notEqual(front,back);
  const vtables=[read(front),read(back)];
  const describe=obj=>{fill(desc,124,0);write(desc,124);ok(com(obj,22,desc));
    assert.deepEqual([read(desc+12),read(desc+8),read(desc+16),read(desc+84)],
      [640,480,2560,32]);return read(desc+104);};
  const roles=[describe(front),describe(back)];
  assert.equal(roles[0]&0x224,0x220);assert.equal(roles[1]&0x224,4);
  const lock=obj=>{fill(desc,124,0);write(desc,124);ok(com(obj,25,0,desc,1,0));
    assert.deepEqual([read(desc+12),read(desc+8),read(desc+16),read(desc+84)],
      [640,480,2560,32]);return read(desc+36);};
  const unlock=obj=>ok(com(obj,32,0));
  const bytes=p=>new Uint8Array(memory.buffer,e.guest_to_wasm(p)>>>0,640*480*4);
  // Literal 4x3 tiles repeated over the complete 640x480 frame. Native BGRX
  // and expected RGBA are independently written, with no decoder/copy model.
  const native1=[
    3,2,1,0, 6,5,4,0, 9,8,7,0, 12,11,10,0,
    15,14,13,0, 18,17,16,0, 21,20,19,0, 24,23,22,0,
    27,26,25,0, 30,29,28,0, 33,32,31,0, 36,35,34,0];
  const rgba1=[
    1,2,3,255, 4,5,6,255, 7,8,9,255, 10,11,12,255,
    13,14,15,255, 16,17,18,255, 19,20,21,255, 22,23,24,255,
    25,26,27,255, 28,29,30,255, 31,32,33,255, 34,35,36,255];
  const native2=[
    153,102,51,0, 170,119,68,0, 187,136,85,0, 204,153,102,0,
    221,170,119,0, 238,187,136,0, 255,204,153,0, 17,221,170,0,
    34,238,187,0, 51,255,204,0, 68,17,221,0, 85,34,238,0];
  const rgba2=[
    51,102,153,255, 68,119,170,255, 85,136,187,255, 102,153,204,255,
    119,170,221,255, 136,187,238,255, 153,204,255,255, 170,221,17,255,
    187,238,34,255, 204,255,51,255, 221,17,68,255, 238,34,85,255];
  const full=tile=>{const a=Buffer.alloc(640*480*4);
    for(let y=0;y<480;y++)for(let x=0;x<640;x+=4)
      a.set(tile.slice((y%3)*16,(y%3+1)*16),(y*640+x)*4);
    return a;};
  const frame1=full(native1),frame2=full(native2),expected1=full(rgba1),expected2=full(rgba2);
  const firstFront=lock(front);const initial=Buffer.from(bytes(firstFront));unlock(front);
  const firstBack=lock(back);assert.notEqual(firstFront,firstBack);
  bytes(firstBack).set(frame1);unlock(back);
  // Keep default flip pacing. Advance the ordinary guest clock between
  // completed calls so subsequent Lock/Flip sees the vblank as elapsed.
  const settle=()=>{now+=100;};
  const checkPublic=(obj,pointer,expected)=>{const p=lock(obj);assert.equal(p,pointer);
    assert.deepEqual(Buffer.from(bytes(p)),expected,'complete public locked frame');unlock(obj);};
  const presented=expected=>{
    const p=[...gdi.surfacePresentations.values()].find(p=>p.directDraw&&p.targetHwnd===hwnd);
    assert(p,'production DirectDraw adapter attached to cooperative window');
    assert.equal(renderer.windows[hwnd]._dxOwnerCanvas,p.canvas,'renderer owns actual adapter payload');
    assert.equal(p.canvas._waFlushCanonicalSurface(),1,'production lazy upload');
    assert.deepEqual(Buffer.from(p.canvas.getContext('2d').getImageData(0,0,640,480).data),
      expected,'literal full-frame production presentation payload');
    return p;
  };
  ok(com(front,11,0,1));const presentation=presented(expected1);settle();
  checkPublic(front,firstBack,frame1);checkPublic(back,firstFront,initial);
  assert.equal(attached(),back,'attached COM identity survives first Flip');com(back,2);
  const secondBack=lock(back);bytes(secondBack).set(frame2);unlock(back);
  ok(com(front,11,0,1));assert.equal(presented(expected2),presentation,'adapter cache reused');settle();
  checkPublic(front,firstFront,frame2);checkPublic(back,firstBack,frame1);
  assert.equal(attached(),back,'attached COM identity survives second Flip');com(back,2);
  assert.deepEqual([read(front),read(back)],vtables,'vtable identities stable');
  assert.deepEqual([describe(front),describe(back)],roles,'front/back role caps stable');
  com(back,2);assert.equal(com(front,2),0);
  ok(com(dd,19));ok(com(dd,20,hwnd,8));assert.equal(com(dd,2),0);
  assert.equal(api('DestroyWindow',[hwnd]),1);
  assert.equal(calls,36,'bounded ordinary public setup, flips, checks and teardown');
  console.log(JSON.stringify({calls,flips:2,mode:[640,480,32],pixelsPerFrame:307200,
    nativeFrames:[frame1,frame2].map(b=>crypto.createHash('sha256').update(b).digest('hex')),
    presentedFrames:[expected1,expected2].map(b=>crypto.createHash('sha256').update(b).digest('hex')),
    storage:[firstFront,firstBack],front,back,roles}));
  console.log('PASS ordinary public DirectDraw flip chain: two literal full-frame adapter payloads and public pixels');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
