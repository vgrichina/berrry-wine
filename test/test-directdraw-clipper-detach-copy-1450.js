#!/usr/bin/env node
'use strict';

// One unchanged source copied with clipper A, NULL detach, and the same A reattached.
// Public contracts and literal pixel derivation: docs/re-notes/directdraw-clipper-detach-copy-1450-20261204.md.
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
  const allocations=[], guards=[], inputs=[];
  const alloc=n=>{const base=e.guest_alloc(n+32)>>>0;assert(base);allocations.push(base);
    for(let i=0;i<n+32;i++)e.guest_write8(base+i,0xa7);
    guards.push({base,n});return base+16;};
  const snapshot = (p, n) => Array.from({ length: n }, (_, i) => e.guest_read8(p + i));
  const fill = (p, n, value) => { for (let i = 0; i < n; i++) e.guest_write8(p + i, value); };
  const stack = alloc(8192) + 4096;
  let calls = 0;
  const freeze=(p,n)=>inputs.push({p,n,before:snapshot(p,n)});
  // Only the bounded call frame below ESP is writable; protect unused stack.
  freeze(stack-4096,3840); freeze(stack,4096);
  function checkGuards(){
    for(const {base,n} of guards)for(const p of [base,base+16+n])
      assert.deepEqual(snapshot(p,16),Array(16).fill(0xa7),'allocation guards');
    for(const {p,n,before} of inputs)assert.deepEqual(snapshot(p,n),before,'whole input/code unchanged');
  }
  function invoke(args, object, slot, target) {
    const code = [], word = n => code.push(n & 255, (n >>> 8) & 255, (n >>> 16) & 255, n >>> 24);
    for (const arg of args.slice().reverse()) { code.push(0x68); word(arg); }
    if (object) {
      const target=read(read(object)+slot*4);
      assert(target,'published COM method');
      const wa=(target-e.get_image_base()+e.get_guest_base())>>>0;
      const view=new DataView(memory.buffer);
      assert.equal(view.getUint32(wa,true),0xcaca0010,'public COM dispatch thunk');
      const names={0:'QueryInterface',1:'AddRef',2:'Release',4:'CreateClipper',5:'Blt',6:'CreateSurface',7:args.length===6?'BltFast':'SetClipList',15:'GetClipper',16:'GetColorKey',20:'SetCooperativeLevel',25:'Lock',28:'SetClipper',29:'SetColorKey',32:'Unlock'};
      assert.equal(apis[view.getUint32(wa+4,true)].name.split('_').pop(),names[slot],'published slot identity');
      code.push(0xb8); word(object);
      code.push(0x8b, 0x00, 0xff, 0x90); word(slot * 4);
    } else { code.push(0xb8); word(target); code.push(0xff, 0xd0); }
    const result = alloc(8);
    code.push(0xa3); word(result);
    code.push(0x89, 0x25); word(result + 4); code.push(0xc3);
    const pc = alloc(code.length);
    code.forEach((b, i) => e.guest_write8(pc + i, b));
    freeze(pc,code.length);
    const nonvol={ebx:0x12345678,esi:0x23456789,edi:0x3456789a,ebp:0x456789ab};
    for(const [reg,v] of Object.entries(nonvol))e['set_'+reg](v);
    e.set_esp(stack); e.call_func(pc, 0, 0, 0, 0);
    for (let n = 0; n < 100 && e.get_eip(); n++) e.run(10000);
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(read(result + 4), stack - 20, 'exact COM stdcall cleanup');
    assert.equal(e.get_esp() >>> 0, stack - 16, 'caller RET');
    for(const [reg,v] of Object.entries(nonvol))assert.equal(e['get_'+reg]()>>>0,v,reg);
    assert.equal(e.guest_span_cursor_bytes(),0);checkGuards();calls++;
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
  const dd = read(out); assert(dd);
  let src, dst, a=0, attached=false, locked=0, getterRef=0;
  const S=0x00192735;
  // Distinct colors in every source cell make a shifted sampling anchor visible.
  const source=[
    0x00010203,0x00040506,0x00070809,0x000a0b0c,
    0x00102030,0x00405060,0x00708090,0x00a0b0c0,
    0x00112233,0x00445566,0x00778899,0x00aabbcc,
    0x00de0102,0x0003ad04,0x000506be,0x00ef0708,
  ];
  const expectedA=[
    S,S,S,S,S,S,S,
    S,0x00010203,0x00040506,S,S,S,S,
    S,0x00102030,0x00405060,S,S,S,S,
    S,S,S,S,0x00aabbcc,S,S,
    S,S,S,S,0x00ef0708,S,S,
    S,S,S,S,S,S,S,
  ];
  const expectedDetached=[
    S,S,S,S,S,S,S,
    S,0x00010203,0x00040506,0x00070809,0x000a0b0c,S,S,
    S,0x00102030,0x00405060,0x00708090,0x00a0b0c0,S,S,
    S,0x00112233,0x00445566,0x00778899,0x00aabbcc,S,S,
    S,0x00de0102,0x0003ad04,0x000506be,0x00ef0708,S,S,
    S,S,S,S,S,S,S,
  ];
  const lock=alloc(124);
  function surface(width,height,pitch,pixels) {
    const storage=alloc(pitch*height), desc=alloc(124);
    fill(storage,pitch*height,0xa7); fill(desc,124,0);
    for(const [o,v] of [[0,124],[4,0x180f],[8,height],[12,width],[16,pitch],[36,storage],
      [72,32],[76,0x40],[84,32],[88,0xff0000],[92,0xff00],[96,0xff],[104,0x840]])
      write(desc+o,v);
    freeze(desc,124); fill(out,4,0xcc);
    ok(com(dd,6,desc,out,0)); const obj=read(out); assert(obj);
    pixels.forEach((v,i)=>write(storage+Math.floor(i/width)*pitch+(i%width)*4,v));
    return {obj,storage,width,height,pitch};
  }
  function withLock(s,fn) {
    fill(lock,124,0xcc); write(lock,124);
    ok(com(s.obj,25,0,lock,1,0)); locked=s.obj;
    const want=Array(31).fill(0);
    for(const [o,v] of [[0,124],[4,0x100f],[8,s.height],[12,s.width],[16,s.pitch],[36,s.storage],
      [72,32],[76,0x40],[84,32],[88,0xff0000],[92,0xff00],[96,0xff],[104,0x840]]) want[o/4]=v;
    assert.deepEqual(Array.from({length:31},(_,i)=>read(lock+i*4)),want,'whole DDSURFACEDESC2 Lock output');
    const before=snapshot(lock,124);
    try { fn(); } finally { ok(com(s.obj,32,0)); locked=0; }
    assert.deepEqual(snapshot(lock,124),before,'Unlock preserves whole output');
  }
  function image(s,expected,label) {
    withLock(s,()=>{
      const actual=[];
      for(let y=0;y<s.height;y++) {
        for(let x=0;x<s.width;x++) actual.push(read(s.storage+y*s.pitch+x*4));
        assert.deepEqual(snapshot(s.storage+y*s.pitch+s.width*4,s.pitch-s.width*4),
          Array(s.pitch-s.width*4).fill(0xa7),'all row padding preserved');
      }
      assert.deepEqual(actual,expected,label);
      console.log(JSON.stringify({image:label,actual}));
    });
  }
  function region(values) {
    const p=alloc(64); values.forEach((v,i)=>write(p+4*i,v)); freeze(p,64); return p;
  }
  function rect(values) {
    const p=alloc(16); values.forEach((v,i)=>write(p+4*i,v)); freeze(p,16); return p;
  }
  try {
    freeze(iid7,16); ok(com(dd,20,0,8));
    src=surface(4,4,24,source); dst=surface(7,6,36,Array(42).fill(S));
    assert.notEqual(src.obj,dst.obj);
    freeze(src.storage,src.pitch*src.height);
    image(src,source,'unchanged asymmetric source before');
    ok(com(dd,4,0,out,0)); a=read(out); assert(a);
    // A sorted disjoint list whose bounding box includes holes.
    const ra=region([32,1,2,32,0,0,7,6, 0,0,3,3, 4,3,7,6]);
    ok(com(a,7,ra,0));
    const dr=rect([1,1,5,5]), sr=rect([0,0,4,4]);
    // A intersects dr at [1,1,3,3] U [4,3,5,5]; NULL admits all of dr.
    // Reset only destination pixels so a stale A or stale NULL cannot hide.
    for(const [clipper,expected,label] of [[a,expectedA,'A'],[0,expectedDetached,'NULL detached'],[a,expectedA,'reattached A']]) {
      const beforeAttach=snapshot(dst.storage,dst.pitch*dst.height);
      ok(com(dst.obj,28,clipper)); attached=!!clipper;
      assert.deepEqual(snapshot(dst.storage,dst.pitch*dst.height),beforeAttach,'SetClipper preserves destination');
      fill(out,4,0xcc);
      const hr=com(dst.obj,15,out);
      if(clipper) {
        ok(hr); getterRef=read(out);
        assert.equal(getterRef,a,'GetClipper returns same original clipper');
        assert.equal(com(getterRef,2),2,'release independent getter reference'); getterRef=0;
      } else {
        assert.equal(hr,0x88760238,'detached GetClipper reports DDERR_NOCLIPPERATTACHED');
        assert.equal(read(out),0,'whole failed GetClipper output cleared');
      }
      assert.equal(com(a,1),clipper?3:2,'only application and optional attachment references');
      assert.equal(com(a,2),clipper?2:1,'reference probe balanced');
      withLock(dst,()=>{
        for(let y=0;y<6;y++)for(let x=0;x<7;x++)write(dst.storage+y*36+x*4,S);
      });
      ok(com(dst.obj,5,dr,src.obj,sr,0x01000000,0)); // DDBLT_WAIT, plain equal-size copy
      image(dst,expected,label);
    }
    image(src,source,'unchanged asymmetric source after');
    freeze(dst.storage,dst.pitch*dst.height);
  } finally {
    const errors=[], close=fn=>{try{fn();}catch(err){errors.push(err);}};
    if(locked)close(()=>ok(com(locked,32,0)));
    if(getterRef)close(()=>com(getterRef,2));
    if(dst&&attached)close(()=>ok(com(dst.obj,28,0)));
    for(const c of [a])if(c)close(()=>assert.equal(com(c,2),0,'clipper final Release after detach'));
    for(const s of [src,dst])if(s)close(()=>assert.equal(com(s.obj,2),0,'surface final Release'));
    close(()=>assert.equal(com(dd,2),0,'DirectDraw final Release'));
    close(checkGuards); close(()=>assert.equal(e.guest_span_overflow_count(),0));
    for(const base of allocations.reverse())close(()=>e.guest_free(base));
    if(errors.length)throw new AggregateError(errors,'public cleanup');
    console.log(JSON.stringify({calls,resourcesClosed:true,guards:true,stdcall:true,nonvolatileRegisters:true}));
  }
  console.log('PASS public DirectDraw clipper A-NULL-A detach/reattach, unchanged source, whole literal images');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
