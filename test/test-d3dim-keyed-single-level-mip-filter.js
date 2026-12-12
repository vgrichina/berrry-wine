'use strict';
// A mip filter on a one-image texture has no between-level interpolation.
// Compare it with MIP NONE through real surface/state/draw handlers, sharing
// actual process storage across TIDs 1..16. Multi-image FALSE-mode remains held.
const assert = require('node:assert/strict');
const { bootRenderHarness } = require('./render-helper');
const { makeFixture } = require('../tools/kernel32-native-fixture');
const { checkLoadPeEntry } = require('../lib/process-boot');
const GS = require('../lib/gpu-stream');
const { Executor } = require('../lib/gpu-stream-software');
const wat = String.raw`
(func (export "one_surface") (param $desc i32) (param $out i32) (result i32)
 (local $dd i32)
 (local.set $dd (call $dx_create_com_obj (i32.const 1) (global.get $DX_VTBL_DDRAW)))
 (call $handle_IDirectDraw_CreateSurface (local.get $dd) (local.get $desc) (local.get $out) (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.load (global.get $reg_base)))
(func (export "one_device") (param $rt i32) (param $out i32) (result i32)
 (call $d3dim_create_device (i32.const 0) (local.get $rt) (local.get $out) (global.get $DX_VTBL_D3DDEV7))
 (i32.load (global.get $reg_base)))
(export "one_bind" (func $d3dim_set_texture))
(export "one_rs" (func $d3dim_set_render_state))
(export "one_tss" (func $d3dim_set_tss))
(func (export "one_key") (param $s i32) (param $p i32) (result i32)
 (call $handle_IDirectDrawSurface_SetColorKey (local.get $s) (i32.const 8) (local.get $p) (i32.const 0) (i32.const 0) (i32.const 0))
 (i32.load (global.get $reg_base)))
(func (export "one_draw") (param $d i32) (param $v i32)
 (call $d3dim_draw_primitive (local.get $d) (i32.const 4) (i32.const 3) (local.get $v) (i32.const 3)))
(export "one_entry" (func $dx_from_this))
(func (export "one_fence") (result i32) (call $d3dim_gpu_call (i32.const 0x20001) (i32.const 0) (i32.const 0)))
`;
(async () => {
 let main, memory, sw, ring; const rings = new Map();
 const h = await bootRenderHarness({ fonts: 'none', extraWat: wat, extraHostOverrides: {
  gpu_stream_kick(addr, mode) {
   if (!sw) sw = new Executor({ getExports: () => main, getMemory: () => memory.buffer });
   if (!rings.has(addr)) rings.set(addr, new GS.Ring(() => memory.buffer, addr));
   ring = rings.get(addr); GS.drain([ring], sw); return 1;
  },
 } });
 main = h.exports; memory = h.memory; console.error("fixture instantiated");
 const pe = makeFixture(); new Uint8Array(memory.buffer).set(pe, main.get_staging());
 checkLoadPeEntry(main.load_pe(pe.length)); console.error("fixture PE loaded"); main.init_dx_com_thunks(); console.error("fixture COM initialized"); main.set_api_log(0);
 const m = new DataView(memory.buffer), guards = [], failures = [], observations = [];
 const alloc = n => { const p = main.guest_alloc(n + 32) >>> 0; assert(p); new Uint8Array(memory.buffer, main.guest_to_wasm(p), n + 32).fill(0xa5); guards.push([p, n]); return p + 16; };
 const wr = (a,v) => main.guest_write32(a,v >>> 0), rd = a => main.guest_read32(a) >>> 0;
 const checkGuards = () => { for (const [p,n] of guards) for (let i=0;i<16;i++) { assert.equal(main.guest_read8(p+i),0xa5); assert.equal(main.guest_read8(p+16+n+i),0xa5); } };
 const f = new DataView(new ArrayBuffer(4)), fl = (a,v) => { f.setFloat32(0,v,true); wr(a,f.getUint32(0,true)); };
 const descriptor=alloc(108), out=alloc(4), key=alloc(8), vertices=alloc(96);
 wr(key,0xff00ff);wr(key+4,0xff00ff);
 let e;
 function surface(w,h,caps=0x1000) {
  for(let i=0;i<108;i+=4)wr(descriptor+i,0);
  for(const [o,v] of [[0,108],[4,0x1007],[8,h],[12,w],[72,32],[76,0x40],[84,32],[88,0xff0000],[92,0xff00],[96,255],[104,caps]])wr(descriptor+o,v);
  assert.equal(e.one_surface(descriptor,out)>>>0,0);checkGuards();return rd(out);
 }
 const entry = s => e.one_entry(s) >>> 0, dib = s => m.getUint32(entry(s)+20,true), pitch = s => m.getUint16(entry(s)+18,true);
 function fill(s,c,w,h) { for(let y=0;y<h;y++)for(let x=0;x<w;x++)m.setUint32(dib(s)+y*pitch(s)+x*4,c,true);e.page_watch_write(dib(s),pitch(s)*h); }
 for(let tid=1;tid<=16;tid++) {
  if(tid===1)e=main;
  else { e=(await WebAssembly.instantiate(h.module,{host:h.host})).exports;
   e.init_thread(tid-1,main.get_image_base(),main.get_code_start(),main.get_code_end(),main.get_thunk_base(),main.get_thunk_end(),main.get_num_thunks(),main.get_rsrc_rva());e.init_dx_com_thunks();e.set_api_log(0); }
  assert.equal(e.get_current_thread_id(),tid);console.error("fixture TID",tid);
  const rt=surface(16,16,0x40),tex=surface(4,4);assert.equal(m.getUint32(entry(tex)+8,true),0,'one actual image');
  assert.equal(e.one_device(rt,out)>>>0,0);const dev=rd(out);assert.equal(e.one_key(tex,key)>>>0,0);
  e.one_bind(dev,0,tex);e.one_rs(dev,22,1);e.one_rs(dev,7,0);e.one_rs(dev,27,0);e.one_rs(dev,15,0);e.one_rs(dev,41,1);e.one_rs(dev,144,0);
  for(const [t,v] of [[1,2],[2,2],[4,2],[5,2],[13,1],[14,1],[16,1],[17,1]])e.one_tss(dev,0,t,v);
  [[0,0],[16,0],[0,16]].forEach(([x,y],i)=>{const a=vertices+i*32;fl(a,x);fl(a+4,y);fl(a+8,.5);fl(a+12,1);wr(a+16,0xffffffff);wr(a+20,0);fl(a+24,i===1?8:0);fl(a+28,i===2?8:0);});
  for(const color of [0xffff00ff,0xff00ff00]) {
   fill(tex,color,4,4); let reference;
   for(const mip of [1,2,3]) {
    e.one_fence();fill(rt,0xff112233,16,16);e.one_tss(dev,0,18,mip);
    try { console.error("fixture draw",tid,color,mip);e.one_draw(dev,vertices);e.one_fence();const got=m.getUint32(dib(rt)+4*pitch(rt)+16,true)>>>0;
     if(mip===1){reference=got;assert.equal(got,color===0xffff00ff?0xff112233:color,'key/no-key independent oracle');}
     else assert.equal(got,reference,'one image matches MIP NONE');
     observations.push({tid,color,mip,pixel:got});
    } catch(error) { failures.push({tid,color,mip,error:String(error)});console.log(JSON.stringify({observations,failures,guards:guards.length,tidsCompleted:tid-1}));throw error; }
    checkGuards();
   }
  }
 }
 if(sw)sw.close();
 console.log(JSON.stringify({observations,failures,guards:guards.length,tids:16}));
 assert.equal(failures.length,0,'single-level mip selection must not reject an otherwise accepted keyed texture');
})().catch(error=>{console.error(error.stack||error);process.exitCode=1;});
