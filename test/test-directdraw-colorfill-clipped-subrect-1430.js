#!/usr/bin/env node
'use strict';

// Public DirectDraw two-fill clip-list replacement, with whole literal images.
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
    for (const [op,value] of [[0xbb,0x13579bdf],[0xbe,0x2468ace0],[0xbf,0x31415926],[0xbd,0x27182818]]) {
      code.push(op); word(value);
    }
    for (const arg of args.slice().reverse()) { code.push(0x68); word(arg); }
    if (object) {
      const target=read(read(object)+slot*4);
      assert(target,'published COM method');
      const wa=(target-e.get_image_base()+e.get_guest_base())>>>0;
      const view=new DataView(memory.buffer);
      assert.equal(view.getUint32(wa,true),0xcaca0010,'public COM dispatch thunk');
      const names={2:'Release',4:'CreateClipper',5:'Blt',6:'CreateSurface',7:'SetClipList',20:'SetCooperativeLevel',25:'Lock',28:'SetClipper',32:'Unlock'};
      assert.equal(apis[view.getUint32(wa+4,true)].name.split('_').pop(),names[slot],'published slot identity');
      code.push(0xb8); word(object);
      code.push(0x8b, 0x00, 0xff, 0x90); word(slot * 4);
    } else { code.push(0xb8); word(target); code.push(0xff, 0xd0); }
    const resultBase = alloc(40), result = resultBase + 16;
    fill(resultBase,40,0x93);
    code.push(0xa3); word(result);
    code.push(0x89, 0x25); word(result + 4); code.push(0xc3);
    const pc = alloc(code.length);
    code.forEach((b, i) => e.guest_write8(pc + i, b));
    e.set_esp(stack); e.call_func(pc, 0, 0, 0, 0);
    for (let n = 0; n < 100 && e.get_eip(); n++) e.run(10000);
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(read(result + 4), stack - 20, 'exact COM stdcall cleanup');
    assert.equal(e.get_esp() >>> 0, stack - 16, 'caller RET');
    assert.deepEqual(snapshot(resultBase,16),Array(16).fill(0x93),'result leading guard');
    assert.deepEqual(snapshot(result+8,16),Array(16).fill(0x93),'result trailing guard');
    for (const [name,value] of [['ebx',0x13579bdf],['esi',0x2468ace0],['edi',0x31415926],['ebp',0x27182818]])
      assert.equal(e['get_'+name]()>>>0,value,'nonvolatile '+name);
    calls++;
    return read(result);
  }
  const com = (obj, slot, ...args) => invoke([obj, ...args], obj, slot);
  const ok = hr => assert.equal(hr, 0);
  const blocks = [];
  function block(n, value=0) {
    const base=alloc(n+32), p=base+16;
    fill(base,n+32,0xa7); fill(p,n,value);
    const b={base,p,n}; blocks.push(b); return b;
  }
  function guards() {
    for(const b of blocks) {
      assert.deepEqual(snapshot(b.base,16),Array(16).fill(0xa7),'leading allocation guard');
      assert.deepEqual(snapshot(b.p+b.n,16),Array(16).fill(0xa7),'trailing allocation guard');
    }
  }
  const words=(b,values)=>values.forEach((v,i)=>write(b.p+4*i,v));
  const immutable=new Map();
  const seal=b=>immutable.set(b,snapshot(b.p,b.n));
  function inputs() {
    guards();
    for(const [b,bytes] of immutable) assert.deepEqual(snapshot(b.p,b.n),bytes,'entire input preserved');
  }
  const out=block(4,0xcc), iid=block(16);
  words(iid,[0x15e65ec0,0x11d23b9c,0x60002fb9,0x5bea9797]); seal(iid);
  const dv=new DataView(memory.buffer), thunkWa=regions.BASE.THUNK_BASE;
  const thunk=(thunkWa-e.get_guest_base()+e.get_image_base())>>>0;
  const saved=dv.getUint32(thunkWa+4,true);
  try {
    dv.setUint32(thunkWa+4,apis.find(a=>a.name==='DirectDrawCreateEx').id,true);
    ok(invoke([0,out.p,iid.p,0],0,0,thunk));
  } finally { dv.setUint32(thunkWa+4,saved,true); }
  const dd=read(out.p); assert(dd); inputs();
  let surface=0, clipper=0, locked=false, attached=false;
  const width=7, height=6, pitch=36, pixels=block(pitch*height,0xa7);
  const desc=block(124), lock=block(124,0xcc);
  for(const [o,v] of [[0,124],[4,0x180f],[8,height],[12,width],[16,pitch],[36,pixels.p],
    [72,32],[76,0x40],[84,32],[88,0xff0000],[92,0xff00],[96,0xff],[104,0x840]]) write(desc.p+o,v);
  seal(desc);
  const requested=block(16), region=block(64), fx=block(100);
  words(requested,[1,1,6,5]); seal(requested); write(fx.p,100);
  const S=0x00192735, A=0x00b4512d, B=0x002e83c7;
  function image(expected,label) {
    write(lock.p,124); ok(com(surface,25,0,lock.p,1,0)); locked=true;
    // Entire DDSURFACEDESC2, including reserved fields and caps extension.
    const want=Array(31).fill(0);
    for(const [o,v] of [[0,124],[4,0x100f],[8,6],[12,7],[16,36],[36,pixels.p],
      [72,32],[76,0x40],[84,32],[88,0xff0000],[92,0xff00],[96,0xff],[104,0x840]]) want[o/4]=v;
    assert.deepEqual(Array.from({length:31},(_,i)=>read(lock.p+i*4)),want,'whole Lock output');
    const got=[];
    for(let y=0;y<height;y++) {
      for(let x=0;x<width;x++) got.push(read(pixels.p+y*pitch+x*4));
      assert.deepEqual(snapshot(pixels.p+y*pitch+width*4,pitch-width*4),Array(8).fill(0xa7),'row padding');
    }
    assert.deepEqual(got,expected,label);
    const lockBefore=snapshot(lock.p,124);
    ok(com(surface,32,0)); locked=false;
    assert.deepEqual(snapshot(lock.p,124),lockBefore,'Unlock preserves output'); inputs();
  }
  function setList(values) {
    words(region,values); seal(region);
    ok(com(clipper,7,region.p,0)); inputs();
  }
  try {
    ok(com(dd,20,0,8));
    fill(out.p,4,0xcc); ok(com(dd,6,desc.p,out.p,0)); surface=read(out.p); assert(surface); inputs();
    const surfaceOut=read(out.p);
    for(let y=0;y<height;y++)for(let x=0;x<width;x++)write(pixels.p+y*pitch+x*4,S);
    image([
      S,S,S,S,S,S,S, S,S,S,S,S,S,S, S,S,S,S,S,S,S,
      S,S,S,S,S,S,S, S,S,S,S,S,S,S, S,S,S,S,S,S,S,
    ],'initial whole image');
    fill(out.p,4,0xcc); ok(com(dd,4,0,out.p,0)); clipper=read(out.p); assert(clipper); assert.notEqual(clipper,surfaceOut); inputs();
    // Sorted, disjoint bands. Both rectangles extend outside the request.
    setList([32,1,2,32,0,0,7,6, 0,0,4,3, 3,4,7,6]);
    ok(com(surface,28,clipper)); attached=true;
    write(fx.p+80,A); seal(fx);
    ok(com(surface,5,requested.p,0,0,0x01000400,fx.p)); inputs();
    image([
      S,S,S,S,S,S,S,
      S,A,A,A,S,S,S,
      S,A,A,A,S,S,S,
      S,S,S,S,S,S,S,
      S,S,S,A,A,A,S,
      S,S,S,S,S,S,S,
    ],'first fill = request intersect first disjoint list');
    // Replace the same clipper's list. No surface reset: old-only A pixels survive.
    setList([32,1,2,32,2,0,7,6, 4,0,7,2, 2,3,5,6]);
    write(fx.p+80,B); seal(fx);
    ok(com(surface,5,requested.p,0,0,0x01000400,fx.p)); inputs();
    image([
      S,S,S,S,S,S,S,
      S,A,A,A,B,B,S,
      S,A,A,A,S,S,S,
      S,S,B,B,B,S,S,
      S,S,B,B,B,A,S,
      S,S,S,S,S,S,S,
    ],'second fill replaces list and preserves old-only pixels');
  } finally {
    if(locked) { ok(com(surface,32,0)); locked=false; }
    if(attached) { ok(com(surface,28,0)); attached=false; }
    if(surface) assert.equal(com(surface,2),0,'surface final release');
    if(clipper) assert.equal(com(clipper,2),0,'clipper final release after detach');
    assert.equal(com(dd,2),0,'DirectDraw final release');
  }
  inputs();
  console.log(JSON.stringify({calls,images:3,fills:2,guards:true,abi:true,cleanup:true}));
  console.log('PASS public DirectDraw temporal clipped subrectangle colorfills');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
