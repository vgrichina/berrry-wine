'use strict';
const assert=require('assert');
const {bootRenderHarness}=require('./render-helper');
(async()=>{
 const {exports:e,memory}=await bootRenderHarness({fonts:'none',extraWat:`
 (func (export "vol_alloc") (param $n i32) (result i32) (call $g2w (call $heap_alloc (local.get $n))))
 (func (export "vol_create_pool") (param $d i32) (param $pool i32) (param $out i32) (param $fmt i32) (result i32)
   (call $d3d9_volume_create (local.get $d) (i32.const 4) (i32.const 4) (i32.const 0) (i32.const 0) (local.get $fmt) (local.get $pool) (local.get $out) (i32.const 4)) (i32.load (global.get $reg_base)))
 (func (export "vol_update") (param $d i32) (param $s i32) (param $t i32) (result i32)
   (call $d3d9_texture_update (local.get $d) (local.get $s) (local.get $t) (i32.const 0)) (i32.load (global.get $reg_base)))
 (func (export "vol_release") (param $t i32) (result i32)
   (call $handle_IDirect3DVolumeTexture9_Release (local.get $t) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
 (func (export "vol_view_release") (param $t i32) (result i32) (call $d3d9_texture_surface_release (local.get $t)))
 (func (export "vol_query") (param $t i32) (param $iid i32) (param $out i32) (param $view i32) (result i32)
   (call $d3d9_volume_query (local.get $t) (local.get $iid) (local.get $out) (local.get $view)) (i32.load (global.get $reg_base)))
 (func (export "vol_device") (param $out i32) (result i32) (local $d i32)
   (call $d3dim_create_device (i32.const 0) (i32.const 0) (local.get $out) (global.get $DX_VTBL_D3DDEV9))
   (local.set $d (call $gl32 (local.get $out)))
   (store.field DxObject misc1 (call $dx_from_this (local.get $d)) (call $d3d9_program_alloc)) (local.get $d))
 (func (export "vol_create") (param $d i32) (param $w i32) (param $h i32) (param $depth i32) (param $levels i32) (param $out i32) (result i32)
   (call $d3d9_volume_create (local.get $d) (local.get $w) (local.get $h) (local.get $levels) (i32.const 0) (i32.const 21) (i32.const 1) (local.get $out) (local.get $depth)) (i32.load (global.get $reg_base)))
 (func (export "vol_lock") (param $t i32) (param $l i32) (param $out i32) (param $box i32) (result i32)
   (call $d3d9_volume_lock (local.get $t) (local.get $l) (local.get $out) (local.get $box) (i32.const 0)) (i32.load (global.get $reg_base)))
 (func (export "vol_unlock") (param $t i32) (param $l i32) (result i32)
   (call $handle_IDirect3DVolumeTexture9_UnlockBox (local.get $t) (local.get $l) (i32.const 0) (i32.const 0) (i32.const 0) (i32.const 0)) (i32.load (global.get $reg_base)))
 (func (export "vol_desc") (param $t i32) (param $l i32) (param $out i32) (result i32)
   (call $d3d9_volume_desc (local.get $t) (local.get $l) (local.get $out)) (i32.load (global.get $reg_base)))
 (func (export "vol_level") (param $t i32) (param $l i32) (param $out i32) (result i32)
   (call $d3d9_volume_level (local.get $t) (local.get $l) (local.get $out)) (i32.load (global.get $reg_base)))
 `});
 const out=0x07400000,rd=p=>e.guest_read32(p)>>>0,wr=(p,v)=>e.guest_write32(p,v);
 const d=e.vol_device(out),bad=0x8876086c;
 assert.strictEqual(e.vol_create(d,8,4,2,0,out),0);const t=rd(out);
 assert.strictEqual(rd(t+48),0,'default LOD remains zero');
 assert.strictEqual(rd(t+60),2,'depth has independent header storage');
 for(let l=0;l<4;l++){
  assert.strictEqual(e.vol_desc(t,l,out),0);
  assert.deepStrictEqual([rd(out+16),rd(out+20),rd(out+24)],[Math.max(1,8>>l),Math.max(1,4>>l),Math.max(1,2>>l)]);
  assert.strictEqual(e.vol_lock(t,l,out,0),0);
  assert.strictEqual(rd(out),Math.max(1,8>>l)*4);
  assert.strictEqual(rd(out+4),Math.max(1,8>>l)*Math.max(1,4>>l)*4);
  assert.strictEqual(e.vol_lock(t,l,out,0)>>>0,bad);
  assert.strictEqual(e.vol_unlock(t,l),0);
  assert.strictEqual(e.vol_unlock(t,l)>>>0,bad);
 }
 assert.strictEqual(e.vol_lock(t,0,out,0),0);const base=rd(out+8);e.vol_unlock(t,0);
 const box=out+64;[1,1,4,3,1,2].forEach((v,i)=>wr(box+i*4,v));
 assert.strictEqual(e.vol_lock(t,0,out,box),0);assert.strictEqual(rd(out+8),base+128+32+4);e.vol_unlock(t,0);
 assert.strictEqual(e.vol_level(t,1,out),0);const v=rd(out);
 assert.strictEqual(e.vol_level(t,1,out),0);assert.strictEqual(rd(out),v);
 assert.strictEqual(e.vol_desc(t,4,out)>>>0,bad);
 const iid=out+128;
 [0x2518526c,0x4111e789,0xef47b9a7,0xe6138d32].forEach((v,i)=>wr(iid+i*4,v));
 assert.strictEqual(e.vol_query(t,iid,out,0),0);assert.strictEqual(rd(out),t);assert.strictEqual(e.vol_release(t),2);
 [0x24f416e6,0x4aa71f67,0x3fd38eb8,0xa128316f].forEach((v,i)=>wr(iid+i*4,v));
 assert.strictEqual(e.vol_query(v,iid,out,1),0);assert.strictEqual(rd(out),v);assert.strictEqual(e.vol_view_release(v),2);
 assert.strictEqual(e.vol_view_release(v),1);assert.strictEqual(e.vol_release(t),1);assert.strictEqual(e.vol_view_release(v),0);
 for(const [format,block] of [[21,0],[51,0],[0x31545844,8],[0x35545844,16]]){
  assert.strictEqual(e.vol_create_pool(d,2,out,format),0);const source=rd(out);
  assert.strictEqual(e.vol_create_pool(d,0,out,format),0);const dest=rd(out);
  for(let l=0;l<3;l++){
   assert.strictEqual(e.vol_lock(source,l,out,0),0);
   const bytes=rd(out+4)*Math.max(1,4>>l),bits=rd(out+8);
   for(let j=0;j<bytes;j++)e.guest_write8(bits+j,(j+l)&255);
   if(block)assert.strictEqual(rd(out+4),block);
   assert.strictEqual(e.vol_unlock(source,l),0);
  }
  assert.strictEqual(e.vol_update(d,source,dest),0);
  for(let l=0;l<3;l++){
   assert.strictEqual(e.vol_lock(dest,l,out,0),0);
   const bytes=rd(out+4)*Math.max(1,4>>l),bits=rd(out+8);
   for(let j=0;j<bytes;j++)assert.strictEqual(e.guest_read8(bits+j),(j+l)&255);
   assert.strictEqual(e.vol_unlock(dest,l),0);
  }
  assert.strictEqual(e.vol_release(source),0);assert.strictEqual(e.vol_release(dest),0);
 }
 const mem=memory||e.memory,u32=new Uint32Array(mem.buffer);
 const program=e.vol_alloc(16);u32.set([0x4453564d,2,0,16],program/4);
 const ctx=e.d3d_shader_vm_context(program,15);assert.ok(ctx);
 const desc=e.vol_alloc(64),table=e.vol_alloc(32),pixels=e.vol_alloc(36);
 // 2x2x2: R=x, G=y, B=z; eight independently identifiable texels.
 for(let z=0;z<2;z++)for(let y=0;y<2;y++)for(let x=0;x<2;x++)
  new Uint8Array(mem.buffer,pixels+(z*4+y*2+x)*4,4).set([x*255,y*255,z*255,255]);
 u32.set([pixels,2,2,8],table/4);
 for(const mode of [1,2,3])for(const filter of [1,2]){
  u32.set([1,1,table,0,mode,mode,0,filter,filter,0,0,0,0,2,2,2|(mode<<4)|(2<<8)],desc/4);
  assert.strictEqual(e.d3d_shader_vm_bind_texture_mips(ctx,0,desc),1);
  const sample=(x,y,z,c)=>e.d3d_shader_vm_sample_volume_lod(ctx,0,x,y,z,0,c);
  for(let z=0;z<2;z++)for(let y=0;y<2;y++)for(let x=0;x<2;x++)
   assert.deepStrictEqual([0,1,2,3].map(c=>sample((x+.5)/2,(y+.5)/2,(z+.5)/2,c)),[x,y,z,1]);
  if(filter===2)for(let c=0;c<3;c++)assert.ok(Math.abs(sample(.5,.5,.5,c)-.5)<1e-6);
  // Independent address expectations at texel centers outside each axis.
  const expected=mode===1?0:mode===2?1:1;
  for(let axis=0;axis<3;axis++){const coord=[.25,.25,.25];coord[axis]=1.25;assert.strictEqual(sample(...coord,axis),expected);}
 }
 new Uint8Array(mem.buffer,pixels+32,4).set([255,255,255,255]);
 u32.set([pixels+32,1,1,4],table/4+4);
 u32.set([1,2,table,0,3,3,0,1,1,2,0,0,0,2,2,2|(3<<4)|(2<<8)],desc/4);
 assert.strictEqual(e.d3d_shader_vm_bind_texture_mips(ctx,0,desc),1);
 for(const lod of [0,.5,1])for(let c=0;c<3;c++)assert.ok(Math.abs(e.d3d_shader_vm_sample_volume_lod(ctx,0,.25,.25,.25,lod,c)-lod)<1e-6);
 console.log('PASS volume mip dimensions, pitches, sub-box pointers, lock state and level identity');
 console.log('PASS volume point/trilinear pixels and wrap/mirror/clamp on U, V and W');
 const {Executor}=require('../lib/gpu-stream-software');
 require('./d3d9-volume-scenario')(new Executor({getExports:()=>e,getMemory:()=>mem.buffer}));
 const al=e.vol_alloc(16),rgba=e.vol_alloc(32),ab=new Uint8Array(mem.buffer,al,16);
 for(let z=0;z<2;z++)for(let y=0;y<2;y++)for(let x=0;x<2;x++)ab.set([32+28*x+56*y+112*z,128],(z*4+y*2+x)*2);
 assert.strictEqual(e.d3d9_tex_decode(al,4,51,2,4,0,4,rgba),1);
 const decoded=new Uint8Array(mem.buffer,rgba,32).slice();
 assert.deepStrictEqual(Array.from(decoded.slice(0,4)),[32,32,32,128]);
 require('./d3d9-volume-scenario')(new Executor({getExports:()=>e,getMemory:()=>mem.buffer}),decoded);
 console.log('PASS volume sampled pixels through software GPU stream executor');
 console.log('PASS A8L8 decode, upload and sampled luminance/alpha pixels');
 if(process.argv.includes('--webgl')){
  const hgl=require('../lib/headless-gl');
  if(!hgl.available())throw new Error(hgl.unavailableReason());
  const {createCanvas}=require('../lib/canvas-compat');
  const {WebGLBackend}=require('../lib/gpu-backend');
  const {Executor:WebGLExecutor}=require('../lib/gpu-stream-webgl');
  const canvas=createCanvas(4,4),backend=new WebGLBackend(canvas);
  require('./d3d9-volume-scenario')(new WebGLExecutor({canvas,backend}));
  require('./d3d9-volume-scenario')(new WebGLExecutor({canvas,backend}),decoded);
  console.log('PASS same known-answer volume stream pixels through WebGL executor');
 }
})().catch(error=>{console.error(error);process.exitCode=1;});
