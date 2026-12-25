#!/usr/bin/env node
'use strict';

// Configured desktops through real Win32/DirectDraw x86 dispatch and packed storage.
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
        11:'Flip', 12:object===dd?'GetDisplayMode':'GetAttachedSurface', 19:'RestoreDisplayMode', 20:'SetCooperativeLevel',
        21:object===dd?'SetDisplayMode':'GetPixelFormat', 22:'GetSurfaceDesc', 25:'Lock', 32:'Unlock'};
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

  const desc=alloc(124), pf=alloc(32), fx=alloc(100), query=alloc(124);
  const masks=depth=>depth===16?[0xf800,0x7e0,0x1f]:depth===32?[0xff0000,0xff00,0xff]:[0,0,0];
  const setDesc=(p,w=7,h=3,primary=false)=>{
    fill(p,124,0);[[0,124],[4,primary?1:7],[8,h],[12,w],[104,primary?0x200:0x840]].forEach(([o,v])=>write(p+o,v));
  };
  const format=(p,depth,pitch)=>{
    assert.equal(read(p+16),pitch,'real row pitch');
    assert.equal(read(p+84),depth,'real depth');
    assert.equal(read(p+76),depth===8?0x60:0x40,'RGB/indexed flags');
    assert.deepEqual([88,92,96].map(n=>read(p+n)),masks(depth),'literal masks');
  };
  // Before the setter the zero-initialized shared state must remain 32bpp.
  const mode=depth=>{fill(query,124,0);write(query,124);ok(com(dd,12,query));format(query,depth,640*depth/8);};
  mode(32);
  for(const requested of [16,8,32,0,15,24,-1,16]){
    const depth=[8,16].includes(requested)?requested:32;
    e.set_desktop_color_depth(requested);
    assert.equal(api('GetDeviceCaps',[0,12]),depth,'BITSPIXEL agrees with configured desktop');
    mode(depth);
    for(const primary of [false,true]){
      setDesc(desc,7,3,primary);ok(com(dd,6,desc,out,0));const surface=read(out);assert(surface);
      fill(query,124,0);write(query,124);ok(com(surface,22,query));
      const width=read(query+12),height=read(query+8),pitch=(width*depth/8+3)&~3;
      format(query,depth,pitch);
      fill(pf,32,0xcc);write(pf,32);ok(com(surface,21,pf));
      assert.deepEqual([read(pf+4),read(pf+12),read(pf+16),read(pf+20),read(pf+24)],
        [depth===8?0x60:0x40,depth,...masks(depth)],'public GetPixelFormat');
      if(!primary){
        fill(fx,100,0);write(fx,100);write(fx+80,0x1262);
        const input=Buffer.from(new Uint8Array(memory.buffer,e.guest_to_wasm(fx)>>>0,100));
        ok(com(surface,5,0,0,0,0x01000400,fx));
        assert.deepEqual(Buffer.from(new Uint8Array(memory.buffer,e.guest_to_wasm(fx)>>>0,100)),input,'Blt preserves full DDBLTFX');
        fill(query,124,0);write(query,124);ok(com(surface,25,0,query,1,0));format(query,depth,pitch);
        const pixels=read(query+36),packed=Buffer.from(new Uint8Array(memory.buffer,e.guest_to_wasm(pixels)>>>0,pitch*height));
        for(let y=0;y<height;y++)for(let x=0;x<width;x++){
          const at=y*pitch+x*depth/8;
          if(depth===16)assert.equal(packed.readUInt16LE(at),0x1262,'actual two-byte RGB565 storage');
          else if(depth===32)assert.equal(packed.readUInt32LE(at),0x1262,'unchanged RGB888 navy payload');
          else assert.equal(packed[at],0x62,'unchanged indexed byte fill');
        }
        ok(com(surface,32,0));
      }
      assert.equal(com(surface,2),0);
    }
  }
  assert.equal(com(dd,2),0);
  console.log('PASS desktop depths 16/8/32, zero/invalid defaults, public Win32 and COM formats, pitch, masks, real COLORFILL 0x1262 packed bytes');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
