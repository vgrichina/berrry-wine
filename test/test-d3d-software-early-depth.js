#!/usr/bin/env node
'use strict';
// The software rasterizer tests coverage for a whole 2x2 quad before any
// per-lane setup, and skips the pixel program for a covered quad whose every
// covered lane already fails the depth test. Neither may change a pixel, a
// depth value, a stencil byte or the sample count.
//
// Early depth reject is off whenever stencil is enabled, so a no-op stencil
// (ALWAYS / KEEP everywhere) draws the same scene through the late-test-only
// path: that is the reference. The VM's cumulative step counter (vm+20) shows
// whether the early path actually skipped shader runs. Both arms go through
// the coverage-first SIMD quad setup; its lane-exactness against the scalar
// expressions is held by the golden pixels in test-d3d-software-pipeline.js.
const assert=require('assert');
const fs=require('fs');
const path=require('path');
const {bootRenderHarness}=require('./render-helper');
(async()=>{
  const manifest=fs.readFileSync(path.join(__dirname,'../src/main.watx'),'utf8');
  const extraWat=['09af-d3d-shader-ir.wat','09ag-d3d-shader-vm.wat','09ah-d3d-software.wat']
    .map(file=>manifest.includes(file)?'':fs.readFileSync(path.join(__dirname,'../src',file),'utf8')).join('\n')+`
      (func (export "test_scan14") (param $p i32) (param $n i32) (param $out i32) (result i32)
        (call $d3d_ir_scan14 (local.get $p) (local.get $n) (local.get $out)))`;
  const {exports:e,memory}=await bootRenderHarness({fonts:'none',extraWat});
  const u8=()=>new Uint8Array(memory.buffer),u32=()=>new Uint32Array(memory.buffer),f32=()=>new Float32Array(memory.buffer);
  const alloc=n=>e.guest_to_wasm(e.guest_alloc(n))>>>0;
  function program(tokens){
    const p=alloc(tokens.length*4);u32().set(tokens,p/4);
    let ir;
    if(tokens[0]===0xffff0104){
      const count=e.test_scan14(p,tokens.length,0);assert(count>=0,'PS1.4 validation');
      ir=alloc(32+count*128);u8().fill(0,ir,ir+32+count*128);
      u32().set([0x44534952,1,1,0xffff0104,count,tokens.length,32+count*128,0],ir/4);
      assert.strictEqual(e.test_scan14(p,tokens.length,ir),count);
    }else ir=e.d3d_shader_ir_compile(p,tokens.length);
    assert.ok(ir,`IR error ${e.d3d_shader_ir_error()}`);
    const vm=e.d3d_shader_vm_compile(ir);e.d3d_shader_ir_free(ir);assert.ok(vm,'VM compilation');return vm;
  }
  const vs=program([0xfffe0101,1,0xc00f0000,0x90e40000,1,0xd00f0000,0x90e40001,0xffff]);
  // mul r0, v0, c0
  const ps=program([0xffff0101,5,0x800f0000,0x90e40000,0xa0e40000,0xffff]);
  // ps_1_4: mov r5, c0 ; phase ; texdepth r5 ; mov r0, v0 -- writes depth
  // c0.r / c0.g, so it is never skipped.
  const psDepth=program([0xffff0104,1,0x800f0005,0xa0e40000,0xfffd,87,0x800f0005,1,0x800f0000,0x90e40000,0xffff]);
  const W=24,H=24,pitch=W*4+8;
  let seed=0x2468ace1;
  const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  function scene(count){
    const out=[];
    for(let t=0;t<count;t++){
      const color=[rnd(),rnd(),rnd(),rnd()];
      for(let k=0;k<3;k++){
        const w=.5+rnd()*2,x=rnd()*2.4-1.2,y=rnd()*2.4-1.2,z=rnd();
        out.push([x*w,y*w,z*w,w,...color,0,0,0,1]);
      }
    }
    return out;
  }
  function draw(vertices,options){
    const colorBase=alloc(pitch*H+32),color=colorBase+16,depthBase=alloc(pitch*H+32),depth=depthBase+16;
    u8().fill(0x5a,colorBase,colorBase+pitch*H+32);u8().fill(0x6b,depthBase,depthBase+pitch*H+32);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){u32()[(color+y*pitch+x*4)/4]=0xff000000;f32()[(depth+y*pitch+x*4)/4]=options.initialDepth;}
    const stride=48,input=alloc(vertices.length*stride);vertices.forEach((v,i)=>f32().set(v,input/4+i*stride/4));
    const constants=alloc(16);f32().set(options.constant||[1,1,1,1],constants/4);
    const desc=alloc(128);u32().fill(0,desc/4,desc/4+32);
    u32().set([0x44535031,1,W,H,color,pitch,depth,pitch,input,vertices.length,stride,0,vertices.length,vs,options.ps,0,0,constants,1,0,0,W,H],desc/4);
    f32()[desc/4+23]=0;f32()[desc/4+24]=1;
    u32().set([options.flags,options.depthFunc,options.mask,1,0,0,0],desc/4+25);
    const ctx=e.d3d_software_create(desc);assert.ok(ctx,'context');
    assert(e.d3d_software_bind_depth_format(ctx,75));
    const plane=alloc(W*H+16);u8().fill(0xa6,plane,plane+W*H+16);
    assert.strictEqual(e.d3d_software_clear_stencil(plane+8,W,H,W,0x3c),0);
    if(options.stencil){
      const sd=alloc(64);
      // enabled, one-sided, ref 0x3c, masks ff, fail/zfail/pass KEEP, func ALWAYS
      u32().set([1,1,plane+8,W,0x3c,255,255,1,1,1,8,1,1,1,8,0],sd/4);
      assert(e.d3d_software_bind_stencil(ctx,sd));
    }
    if(options.alpha){const ad=alloc(16);u32().set(options.alpha,ad/4);assert(e.d3d_software_bind_alpha(ctx,ad));}
    const vm=u32()[(ctx+148)/4],steps0=u32()[(vm+20)/4];
    let status=1,n=0;while(status===1){status=e.d3d_software_step(ctx,options.budget);assert.ok(++n<100000,'bounded');}
    assert.strictEqual(status,0,'pipeline status');
    const result={
      color:u8().slice(colorBase,colorBase+pitch*H+32),depth:u8().slice(depthBase,depthBase+pitch*H+32),
      stencil:u8().slice(plane,plane+W*H+16),samples:e.d3d_software_samples(ctx),steps:(u32()[(vm+20)/4]-steps0)>>>0,
    };
    e.d3d_software_free(ctx);
    return result;
  }
  let cases=0,skippedCases=0;
  const configs=[];
  for(let depthFunc=1;depthFunc<=8;depthFunc++)for(const flags of [3,1])configs.push({depthFunc,flags});
  configs.push({depthFunc:4,flags:3,mask:7},{depthFunc:2,flags:3,alpha:[1,1,5,128]},{depthFunc:4,flags:3,budget:1},
    {depthFunc:4,flags:3,budget:7},{depthFunc:2,flags:3,ps:psDepth,constant:[.05,1,0,1]},
    {depthFunc:4,flags:3,ps:psDepth,constant:[.05,1,0,1],budget:3});
  for(const config of configs)for(const initialDepth of [1,.6,0]){
    const vertices=scene(12);
    const options={mask:15,budget:256,ps,initialDepth,...config};
    const fast=draw(vertices,options),reference=draw(vertices,{...options,stencil:true});
    const label=JSON.stringify({...config,ps:config.ps===psDepth?'texdepth':'mul',initialDepth});
    assert.deepStrictEqual(fast.color,reference.color,`pixels ${label}`);
    assert.deepStrictEqual(fast.depth,reference.depth,`depth ${label}`);
    assert.deepStrictEqual(fast.stencil,reference.stencil,`stencil ${label}`);
    assert.strictEqual(fast.samples,reference.samples,`samples ${label}`);
    assert(fast.steps<=reference.steps,`early path never runs more shader steps ${label}`);
    if(fast.steps<reference.steps)skippedCases++;
    if(config.ps===psDepth)assert.strictEqual(fast.steps,reference.steps,`depth-writing program is never skipped ${label}`);
    cases++;
  }
  assert(skippedCases>=16,`early depth reject engaged in ${skippedCases} cases`);
  // A program writing a nearer depth must still draw over a nearer buffer:
  // interpolated z fails, shader depth passes.
  {
    const quad=[[-1,1],[1,1],[-1,-1],[1,1],[1,-1],[-1,-1]].map(([x,y])=>[x,y,.9,1,1,0,0,1,0,0,0,1]);
    const r=draw(quad,{depthFunc:2,flags:3,mask:15,budget:256,ps:psDepth,constant:[.05,1,0,1],initialDepth:.5});
    assert.strictEqual(r.samples,BigInt(W*H),'shader depth replaces interpolated z before the depth test');cases++;
  }
  console.log(`PASS early depth reject / coverage-first: ${cases} scenes identical to the late-test path, ${skippedCases} with skipped shader runs`);
})().catch(err=>{console.error(err);process.exit(1);});
