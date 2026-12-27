#!/usr/bin/env node
'use strict';

// Full production module, public x86 COM calls. The pixel oracle evaluates
// each original rectangle with BigInt division and immutable source bytes;
// it does not share the kernel's stepping, traversal or pointer arithmetic.
const assert = require('assert/strict');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { checkLoadPeEntry } = require('../lib/process-boot');
const { createHostImports } = require('../lib/host-imports');
const apis = require('../src/api_table.json');

(async () => {
  const wasm = fs.readFileSync(process.argv[2] || path.join(__dirname, '../build/wine-assembly.wasm'));
  const memory = new WebAssembly.Memory({ initial: 8192, maximum: 8192, shared: true });
  const imports = createHostImports({ getMemory: () => memory.buffer, renderer: null, resourceJson: {},
    guestNowMs: () => 1234, realNowMs: () => 1234, wallNowMs: () => 1798077600000, pitNowMs: () => 1234 });
  imports.host.memory = memory;
  const { instance: { exports: e } } = await WebAssembly.instantiate(wasm, imports);
  const pe = fs.readFileSync(path.join(__dirname, 'binaries/calc.exe'));
  new Uint8Array(memory.buffer).set(pe, e.get_staging());
  assert(checkLoadPeEntry(e.load_pe(pe.length)));
  e.init_dx_com_thunks();
  const read = p => e.guest_read32(p) >>> 0, write = (p, n) => e.guest_write32(p, n >>> 0);
  const bytes = (p, n) => Array.from({ length: n }, (_, i) => e.guest_read8(p + i));
  const fill = (p, n, v) => { for (let i = 0; i < n; i++) e.guest_write8(p + i, v); };
  const allocations = [], surfaces = [];
  const alloc = n => { const p = e.guest_alloc(n) >>> 0; assert(p); allocations.push(p); return p; };
  const stack = alloc(8192) + 4096, result = alloc(8), out = alloc(4);
  const codeAt = alloc(128), rectAt = alloc(16), sourceRectAt = alloc(16), desc = alloc(124), key = alloc(8);
  let calls = 0, cases = 0, dd = 0, clipper = 0;
  function invoke(args, object, slot, target) {
    const code = [], word = n => code.push(n & 255, n >>> 8 & 255, n >>> 16 & 255, n >>> 24);
    for (const arg of args.slice().reverse()) { code.push(0x68); word(arg); }
    if (object) {
      const method = read(read(object) + slot * 4);
      assert.equal(read(method), 0xcaca0010, 'public dispatch thunk');
      const name = apis[read(method + 4)].name.split('_').pop();
      const expected = { 2:'Release',4:'CreateClipper',5:'Blt',6:'CreateSurface',
        7:args.length === 6 ? 'BltFast' : 'SetClipList',20:'SetCooperativeLevel',
        25:'Lock',28:'SetClipper',29:'SetColorKey',32:'Unlock' };
      assert.equal(name, expected[slot], 'published COM slot');
      code.push(0xb8); word(object); code.push(0x8b, 0x00, 0xff, 0x90); word(slot * 4);
    } else { code.push(0xb8); word(target); code.push(0xff, 0xd0); }
    code.push(0xa3); word(result); code.push(0x89, 0x25); word(result + 4); code.push(0xc3);
    assert(code.length < 128);
    code.forEach((v, i) => e.guest_write8(codeAt + i, v));
    const nonvol = { ebx:0x13572468, ebp:0x24681357, esi:0x35792468, edi:0x46813579 };
    for (const [r, v] of Object.entries(nonvol)) e['set_' + r](v);
    e.set_esp(stack); e.call_func(codeAt, 0, 0, 0, 0);
    for (let n = 0; n < 100 && e.get_eip(); n++) e.run(10000);
    assert.equal(e.get_eip(), 0, 'bounded guest return');
    assert.equal(read(result + 4), stack - 20, 'stdcall cleanup');
    assert.equal(e.get_esp() >>> 0, stack - 16, 'caller RET');
    for (const [r, v] of Object.entries(nonvol)) assert.equal(e['get_' + r]() >>> 0, v, r);
    assert.equal(e.guest_span_cursor_bytes(), 0, 'guest span cleanup');
    assert.deepEqual(bytes(codeAt, code.length), code, 'caller code unchanged');
    calls++;
    return read(result);
  }
  const com = (obj, slot, ...args) => invoke([obj, ...args], obj, slot);
  const ok = (obj, slot, ...args) => assert.equal(com(obj, slot, ...args), 0, 'DD_OK slot ' + slot);
  const W = 7, H = 6, guard = 16;
  const rect = (p, r) => r.forEach((v, i) => write(p + i * 4, v));
  function lock(s) {
    fill(desc, 124, 0); write(desc, 124); ok(s.obj, 25, 0, desc, 1, 0); s.locked = true;
    assert.equal(read(desc + 12), W); assert.equal(read(desc + 8), H);
    assert.equal(read(desc + 84), s.bpp);
    if (s.storage) { assert.equal(read(desc + 36), s.storage); assert.equal(read(desc + 16), s.pitch); }
    s.storage = read(desc + 36); s.pitch = read(desc + 16); s.size = s.pitch * H;
    return s.storage;
  }
  const unlock = s => { ok(s.obj, 32, 0); s.locked = false; };
  function surface(bpp, system) {
    const bps = bpp / 8, pitch = W * bps + 5;
    const s = { bpp, bps, pitch:system ? pitch : 0, storage:0, base:0 };
    if (system) { s.base = alloc(pitch * H + 2 * guard); s.storage = s.base + guard; fill(s.base, pitch * H + 2 * guard, 0xa7); }
    fill(desc, 124, 0);
    for (const [o,v] of [[0,124],[4,system ? 0x180f : 0x1007],[8,H],[12,W],
      [72,32],[76,bpp === 8 ? 0x60 : 0x40],[84,bpp],
      [88,bpp === 16 ? 0xf800 : bpp === 8 ? 0 : 0xff0000],
      [92,bpp === 16 ? 0x7e0 : bpp === 8 ? 0 : 0xff00],
      [96,bpp === 16 ? 0x1f : bpp === 8 ? 0 : 0xff],[104,0x840]]) write(desc + o,v);
    if (system) { write(desc + 16, pitch); write(desc + 36, s.storage); }
    const before = bytes(desc,124); ok(dd,6,desc,out,0); assert.deepEqual(bytes(desc,124),before);
    s.obj = read(out); assert(s.obj); surfaces.push(s); lock(s); unlock(s); return s;
  }
  function value(n, bps) { let v = 0; for (let b = 0; b < bps; b++) v += n * 2 ** (8 * b); return v >>> 0; }
  function seed(s, dest) {
    lock(s); fill(s.storage,s.size,0xa7);
    const values = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const n = y === 0 ? (dest ? [79,80,95,110,111,0,240] : [39,40,55,70,71,0,240])[x]
        : (x * 29 + y * 17 + (dest ? 80 : 10)) % 241;
      values.push(value(n,s.bps));
      for (let b = 0; b < s.bps; b++) e.guest_write8(s.storage + y*s.pitch + x*s.bps+b,n);
    }
    unlock(s); return values;
  }
  function oracle(c, source, dest, bps) {
    const result = dest.slice(), [dx,dy,dr,db] = c.dr, [sx,sy,sr,sb] = c.sr;
    const dw = (dr-dx)|0, dh = (db-dy)|0, sw = (sr-sx)|0, sh = (sb-sy)|0;
    if (Math.min(dw,dh,sw,sh) <= 0) return result;
    for (let y=0;y<H;y++) for (let x=0;x<W;x++) {
      if (x<dx || y<dy || x>=dx+dw || y>=dy+dh) continue;
      if (c.clip && !((x<2 && y>=1 && y<5) || (x>=4 && y<4))) continue;
      const sourceX = (sx + Number(BigInt(x-dx)*BigInt(sw)/BigInt(dw))) >>> 0;
      const sourceY = (sy + Number(BigInt(y-dy)*BigInt(sh)/BigInt(dh))) >>> 0;
      if (sourceX>=W || sourceY>=H) continue;
      const col = source[sourceY*W+sourceX], old = dest[y*W+x];
      if (c.sk !== false && col>=value(40,bps) && col<=value(70,bps)) continue;
      if (c.dk && !(old>=value(80,bps) && old<=value(110,bps))) continue;
      result[y*W+x] = col;
    }
    return result;
  }
  const vectors = [
    {name:'equal',dr:[0,0,7,6],sr:[0,0,7,6]},
    {name:'enlarge-3-to-7',dr:[0,0,7,6],sr:[1,1,4,4]},
    {name:'reduce-7-to-3',dr:[1,1,4,4],sr:[0,0,7,6]},
    {name:'coprime-clipped',dr:[-3,-2,8,7],sr:[-1,-1,6,5]},
    {name:'one-pixel-destination',dr:[2,2,3,3],sr:[0,0,7,6]},
    {name:'one-pixel-source',dr:[-2,-1,8,8],sr:[3,2,4,3]},
    {name:'equal-negative-source',dr:[-1,-1,7,6],sr:[-2,-2,6,5]},
    {name:'holes-stretched',dr:[-2,0,8,6],sr:[-1,0,6,6],clip:true},
    {name:'both-keys',dr:[0,0,7,6],sr:[0,0,7,6],dk:true},
    {name:'destination-key-only',dr:[-2,0,8,6],sr:[-1,0,6,6],dk:true,sk:false},
    {name:'snapshot-enlarge',dr:[1,1,7,6],sr:[0,0,3,3],alias:true,dk:true},
    {name:'snapshot-reduce-holes',dr:[0,0,4,3],sr:[1,0,7,6],alias:true,clip:true},
    {name:'reverse-right',dr:[1,0,7,6],sr:[0,0,6,6],alias:true},
    {name:'reverse-down-right-holes',dr:[1,1,8,7],sr:[0,0,7,6],alias:true,clip:true,dk:true},
    {name:'forward-up-left',dr:[0,0,6,5],sr:[1,1,7,6],alias:true},
    {name:'reverse-clipped-negative-source',dr:[0,1,8,7],sr:[-1,0,7,6],alias:true},
    {name:'equal-int-max',dr:[-2147483640,0,7,6],sr:[-2147483639,0,8,6]},
    {name:'unsigned-remainder-carry',dr:[-2147483639,0,8,6],sr:[-2147483638,0,8,6]},
    {name:'huge-reduction',dr:[0,0,7,6],sr:[-2147483640,0,7,6]},
    {name:'source-add-wrap',dr:[0,0,7,6],sr:[2147483645,0,-2147483644,6]},
    {name:'huge-y-ratio',dr:[0,-2147483639,7,8],sr:[0,-2147483638,7,8]},
    {name:'wrapped-negative-width',dr:[-2147483648,0,7,6],sr:[0,0,7,6]},
    {name:'empty-width',dr:[2,0,2,6],sr:[0,0,7,6]},
    {name:'outside',dr:[8,8,10,10],sr:[0,0,7,6]},
    {name:'fast-range',dr:[1,1,7,6],sr:[0,0,6,5],fast:true},
    {name:'fast-overlap-destination-key',dr:[1,1,7,6],sr:[0,0,6,5],fast:true,alias:true,dk:true},
  ];
  // Repeatable, bounded ratios and source clipping combinations. Expectations
  // still use direct division of each original coordinate, including aliases.
  let state=0x5eeda123;
  const random=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state%n;};
  for(let i=0;i<128;i++){
    const dx=random(9)-4,dy=random(7)-3,sx=random(11)-5,sy=random(9)-4;
    vectors.push({name:'ratio-'+i,dr:[dx,dy,dx+1+random(19),dy+1+random(15)],
      sr:[sx,sy,sx+1+random(19),sy+1+random(15)],alias:i%3===0,clip:i%4===0,
      dk:i%5===0,sk:i%7!==0});
  }
  try {
    const iid = alloc(16);
    [0x15e65ec0,0x11d23b9c,0x60002fb9,0x5bea9797].forEach((v,i)=>write(iid+i*4,v));
    const thunk = e.get_thunk_base() >>> 0, saved = read(thunk+4);
    try { write(thunk+4,apis.find(a=>a.name==='DirectDrawCreateEx').id); assert.equal(invoke([0,out,iid,0],0,0,thunk),0); }
    finally { write(thunk+4,saved); }
    dd=read(out); assert(dd); ok(dd,20,0,8);
    ok(dd,4,0,out,0); clipper=read(out); assert(clipper);
    const region=alloc(64); fill(region,64,0);
    [32,1,2,32,0,0,7,5,0,1,2,5,4,0,7,4].forEach((v,i)=>write(region+i*4,v));
    ok(clipper,7,region,0);
    for(const bpp of [8,16,24,32]) for(const system of [true,false]) {
      const src=surface(bpp,system), dst=surface(bpp,system);
      for(const s of [src,dst]) {
        write(key,value(40,s.bps));write(key+4,value(70,s.bps));ok(s.obj,29,9,key);
        write(key,value(80,s.bps));write(key+4,value(110,s.bps));ok(s.obj,29,3,key);
      }
      for(const c of vectors) {
        const source=seed(src,false), originalDest=c.alias ? source.slice() : seed(dst,true), target=c.alias?src:dst;
        if(c.clip || target.clipped)ok(target.obj,28,c.clip?clipper:0);
        target.clipped=!!c.clip;
        const sourceBytes=bytes(src.storage,src.size), before=bytes(target.storage,target.size);
        const want=oracle(c,source,originalDest,src.bps), expected=before.slice();
        for(let y=0;y<H;y++)for(let x=0;x<W;x++)for(let b=0;b<src.bps;b++)
          expected[y*target.pitch+x*src.bps+b]=(want[y*W+x] >>> (b*8))&255;
        rect(rectAt,c.dr);rect(sourceRectAt,c.sr);
        const drBytes=bytes(rectAt,16),srBytes=bytes(sourceRectAt,16);
        if(c.fast) ok(target.obj,7,c.dr[0],c.dr[1],src.obj,sourceRectAt,(c.sk===false?0:1)|(c.dk?2:0));
        else ok(target.obj,5,rectAt,src.obj,sourceRectAt,0x01000000|(c.sk===false?0:0x8000)|(c.dk?0x2000:0),0);
        lock(target);
        assert.deepEqual(bytes(target.storage,target.size),expected,JSON.stringify({name:c.name,bpp,system}));
        unlock(target);
        if(!c.alias)assert.deepEqual(bytes(src.storage,src.size),sourceBytes,'source immutable');
        assert.deepEqual(bytes(rectAt,16),drBytes);assert.deepEqual(bytes(sourceRectAt,16),srBytes);
        for(const s of [src,dst])if(s.base)for(const p of [s.base,s.storage+s.size])
          assert.deepEqual(bytes(p,guard),Array(guard).fill(0xa7),'external storage guard');
        cases++;
      }
    }
  } finally {
    for(const s of surfaces.slice().reverse()){
      if(s.locked)unlock(s);
      if(s.clipped)ok(s.obj,28,0);
      assert.equal(com(s.obj,2),0,'surface Release');
    }
    if(clipper)assert.equal(com(clipper,2),0,'clipper Release');
    if(dd)assert.equal(com(dd,2),0,'DirectDraw Release');
    for(const p of allocations.reverse())e.guest_free(p);
  }
  assert.equal(cases,vectors.length*8);
  console.log('PASS public COM range-copy independent pixel oracle '+JSON.stringify({cases,calls,
    formats:[8,16,24,32],storage:['system','created'],moduleSHA256:crypto.createHash('sha256').update(wasm).digest('hex')}));
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
