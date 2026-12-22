'use strict';
const assert=require('assert'),{bootRenderHarness}=require('./render-helper');
const IR=require('../lib/d3d-shader-ir'),SH=require('../lib/d3d9-shader');
const dst=(bank,index=0,mask=15,sat=0)=>(0x80000000|((bank&7)<<28)|((bank&24)<<8)|index|(mask<<16)|(sat<<20))>>>0;
const src=(bank,index=0,swizzle=228,neg=0)=>(0x80000000|((bank&7)<<28)|((bank&24)<<8)|index|(swizzle<<16)|(neg<<24))>>>0;
const ins=(op,...args)=>[(args.length<<24)|op,...args];
const bits=n=>new Uint32Array(new Float32Array([n]).buffer)[0];
(async()=>{
 const {exports:e,memory}=await bootRenderHarness({fonts:'none',extraWat:`
 (func (export "p2_test_alloc") (param $n i32) (result i32) (call $g2w (call $heap_alloc (local.get $n))))
 `});
 const mem=memory||e.memory,u32=new Uint32Array(mem.buffer),f32=new Float32Array(mem.buffer);
 const alloc=n=>e.p2_test_alloc(n)>>>0;
 const compile=code=>{const p=alloc(code.length*4);u32.set(code,p/4);return e.d3d_shader_ir_compile(p,code.length)>>>0;};
 const def=(i,v)=>ins(81,dst(2,i),...v.map(bits));
 const code=[0xffff0200,...def(0,[2,-1,.25,4]),...def(1,[.5,.25,1,2]),
  ...ins(1,dst(0,0),src(2,0)),...ins(4,dst(0,1,15,1),src(0,0),src(2,1),src(2,1)),
  ...ins(90,dst(0,2),src(0,0),src(2,1),src(2,1,0)),...ins(7,dst(0,3),src(2,0,255)),
  ...ins(1,dst(8,0,1),src(0,1,0)),...ins(1,dst(8,0,2),src(0,2,0)),
  ...ins(1,dst(8,0,4),src(0,3,0)),...ins(1,dst(8,0,8),src(0,1,85)),65535];
 const ir=compile(code);assert.ok(ir,`validation ${e.d3d_shader_ir_error()} at ${e.d3d_shader_ir_error_offset()}`);
 const projected=IR.read(mem.buffer,ir);assert.strictEqual(projected.version,0xffff0200);
 SH.compileNativeIR(projected);
 const program=e.d3d_shader_vm_compile(ir);assert.ok(program);
 const ctx=e.d3d_shader_vm_context(program,15);assert.ok(ctx);
 assert.strictEqual(e.d3d_shader_vm_run(ctx,4096),0);
 for(let c=0;c<4;c++)for(let lane=0;lane<4;lane++)assert.ok(Math.abs(f32[(ctx+32)/4+c*4+lane]-[1,1.25,.5,0][c])<1e-6);
 // Real dcl_volume bytecode, not only an authored core-IR selector.
 const volume=[0xffff0200,...ins(31,0x80000000,dst(3,0,7)),...ins(31,0xa0000000,dst(10)),
  ...ins(66,dst(0),src(3),src(10)),...ins(1,dst(8),src(0)),65535];
 const vi=compile(volume);assert.ok(vi,`volume validation ${e.d3d_shader_ir_error()} at ${e.d3d_shader_ir_error_offset()}`);
 assert.match(SH.compileNativeIR(IR.read(mem.buffer,vi),{volumeStages:[0]}).source,/sampler3D/);
 const vp=e.d3d_shader_vm_compile(vi),vc=e.d3d_shader_vm_context(vp,15);assert.ok(vc);
 const pixels=alloc(32),table=alloc(16),desc=alloc(64);
 for(let z=0;z<2;z++)for(let y=0;y<2;y++)for(let x=0;x<2;x++)new Uint8Array(mem.buffer,pixels+(z*4+y*2+x)*4,4).set([x*255,y*255,z*255,255]);
 u32.set([pixels,2,2,8],table/4);u32.set([1,1,table,0,3,3,0,1,1,0,0,0,0,2,2,2|(3<<4)|(2<<8)],desc/4);
 assert.strictEqual(e.d3d_shader_vm_bind_texture_mips(vc,0,desc),1);
 for(let c=0;c<4;c++)f32.fill([.75,.25,.75,1][c],(vc+32+(3*128)*64)/4+c*4,(vc+32+(3*128)*64)/4+c*4+4);
 assert.strictEqual(e.d3d_shader_vm_run(vc,4096),0);
 for(let c=0;c<4;c++)for(let lane=0;lane<4;lane++)assert.strictEqual(f32[(vc+32)/4+c*4+lane],[1,0,1,1][c]);
 for(const bad of [code.slice(0,-1),[0xffff0200,...ins(1,dst(8),src(0)),65535],
   [0xffff0200,...ins(1,dst(0,30),src(2)),...ins(1,dst(8),src(2)),65535],
   [0xffff0200,...ins(27,src(2)),65535]])assert.strictEqual(compile(bad),0,'unsupported/malformed ps_2_0 must fail');
 assert.ok(compile([0xffff0200,...def(8,[1,0,0,1]),...ins(1,dst(8),src(2,8)),65535]),'local high constant');
 assert.ok(compile([0xffff0200,...ins(1,dst(8),src(2,8)),65535]),'uniform high constant');
 assert.ok(compile([0xffff0200,...ins(1,dst(8,3),src(2)),65535]),'shader may write a secondary color output alone');
 const nativeVolume=IR.read(mem.buffer,vi).nativeBytes;
 const {Executor}=require('../lib/gpu-stream-software');
 require('./d3d9-volume-scenario')(new Executor({getExports:()=>e,getMemory:()=>mem.buffer}),null,nativeVolume);
 if(process.argv.includes('--webgl')){
  const hgl=require('../lib/headless-gl');assert.ok(hgl.available(),hgl.unavailableReason());
  const {createCanvas}=require('../lib/canvas-compat'),{WebGLBackend}=require('../lib/gpu-backend');
  const {Executor:GLExecutor}=require('../lib/gpu-stream-webgl');
  const canvas=createCanvas(4,4),backend=new WebGLBackend(canvas);
  require('./d3d9-volume-scenario')(new GLExecutor({canvas,backend}),null,nativeVolume);
 }
 console.log('PASS straight-line ps_2_0 arithmetic, saturation, dp2add, rsq, output masks, real dcl_volume sampling and refusals');
})().catch(error=>{console.error(error);process.exitCode=1;});
