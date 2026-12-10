#!/usr/bin/env node
'use strict';
// Op-major batches ($d3d_shader_vm_run_batch, driven from $d3d_software_step)
// must draw exactly what one-quad-at-a-time execution draws. A batch size
// below 2 disables them, so each scene is drawn with batching off (the
// reference) and at batch sizes 3, 16 and 32; colour, depth and sample count
// must be identical. The programs
// cover the ops the batch admits (MOV ADD SUB MAD MUL DP3, DEF, and MIN/MAX
// through Quake II's fixed-function fade program, which ps_1_x tokens cannot
// spell) with replicate, negate / complement / bias / x2 source modifiers,
// saturate and _x2 result modifiers and partial write masks, plus budgets that
// end a step mid-triangle and alpha test.
const assert=require('assert');
const fs=require('fs');
const path=require('path');
const {bootRenderHarness}=require('./render-helper');
(async()=>{
  const manifest=fs.readFileSync(path.join(__dirname,'../src/main.watx'),'utf8');
  const extraWat=['09af-d3d-shader-ir.wat','09ag-d3d-shader-vm.wat','09ah-d3d-software.wat']
    .map(file=>manifest.includes(file)?'':fs.readFileSync(path.join(__dirname,'../src',file),'utf8')).join('\n');
  const {exports:e,memory}=await bootRenderHarness({fonts:'none',extraWat});
  const u8=()=>new Uint8Array(memory.buffer),u32=()=>new Uint32Array(memory.buffer),f32=()=>new Float32Array(memory.buffer);
  const alloc=n=>e.guest_to_wasm(e.guest_alloc(n))>>>0;
  const bits=x=>{const b=new Float32Array([x]);return new Uint32Array(b.buffer)[0];};
  function program(tokens,name='vs'){
    const p=alloc(tokens.length*4);u32().set(tokens,p/4);
    const ir=e.d3d_shader_ir_compile(p,tokens.length);
    assert.ok(ir,`${name}: IR error ${e.d3d_shader_ir_error()}`);
    const vm=e.d3d_shader_vm_compile(ir);e.d3d_shader_ir_free(ir);assert.ok(vm,'VM compilation');return vm;
  }
  const vs=program([0xfffe0101,1,0xc00f0000,0x90e40000,1,0xd00f0000,0x90e40001,0xffff]);
  const def=(reg,v)=>[0x51,0xa00f0000|reg,...v.map(bits)];
  // Quake II's colour/fade program as 09aj's fixed-function cascade emits it
  // (the IR bench-raster's q2fade arm draws): DEF, MAX, MIN, ADD, saturate.
  function irProgram(base64){
    const bytes=Buffer.from(base64,'base64'),p=alloc(bytes.length);u8().set(bytes,p);
    const vm=e.d3d_shader_vm_compile(p);assert.ok(vm,'VM compilation of fixed-function IR');return vm;
  }
  const Q2_COLOR='UklTRAEAAAABAAAABAH//wgAAAADAAAAIAQAAAgAAABRAAAAAQAAAAUAAAAAAAAAAgAAAAgAAAAPAAAAAAAAAP8AAAAAAAAAAAAAAAAAAAD/AAAAAAAAPwAAAAAAAAAA/wAAAAAAgD8AAAAAAAAAAP8AAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAFEAAAABAAAABQAAAAAAAAACAAAACQAAAA8AAAAAAAAA/wAAAAAAgEAAAAAAAAAAAP8AAAAAAABBAAAAAAAAAAD/AAAAAACAPgAAAAAAAAAA/wAAAAAAAD4AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACwAAAAEAAAADAAAAAAAAAAAAAAATAAAADwAAAAAAAAACAAAAAwAAAOQAAAAAAAAAAgAAAAgAAACqAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKAAAAAQAAAAMAAAAAAAAAAAAAABMAAAAPAAAAAAAAAAAAAAATAAAA5AAAAAAAAAACAAAACAAAAKoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAAABAAAAAwAAAAAAAAAAAAAAHgAAAA8AAAAAAAAAAQAAAAAAAADkAAAAAAAAAAAAAAATAAAA5AAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAACwAAAAEAAAADAAAAAAAAAAAAAAAeAAAADwAAAAAAAAAAAAAAHgAAAOQAAAAAAAAAAgAAAAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAKAAAAAQAAAAMAAAAAAAAAAAAAAB4AAAAPAAAAAAAAAAAAAAAeAAAA5AAAAAAAAAACAAAACAAAAKoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAABAAAAAgAAAAAAAAAAAAAAAAAAAA8AAAAAAAAAAAAAAB4AAADkAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
  const programs={
    mad:[0xffff0101,
      5,0x800f0001,0x90e40000,0xa0e40000,         // mul r1, v0, c0
      4,0x801f0000,0x80e40001,0xa0e40001,0x90e40000,0xffff], // mad_sat r0, r1, c1, v0
    negate:[0xffff0101,...def(2,[.1,.2,.3,.45]),
      2,0x800f0001,0x90e40000,0xa0ff0002,         // add r1, v0, c2.a
      2,0x801f0000,0x80e40001,0xa1e40001,0xffff], // add_sat r0, r1, -c1
    partial:[0xffff0101,
      1,0x800f0000,0xa0e40000,                    // mov r0, c0
      3,0x80070000,0x90e40000,0xa0e40001,         // sub r0.rgb, v0, c1
      2,0x80080000,0x96e40000,0x80ff0000,0xffff], // add r0.a, 1-v0, r0.a
    modifiers:[0xffff0101,...def(3,[.5,-.25,2,.75]),
      5,0x810f0001,0x92e40000,0xa0e40003,         // mul_x2 r1, v0_bias, c3
      8,0x800f0000,0x80e40001,0xa0e40000,0xffff], // dp3 r0, r1, c0
  };
  const W=40,H=36,pitch=W*4+8;
  let seed=0x13579bdf;
  const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  function scene(count){
    const out=[];
    for(let t=0;t<count;t++)for(let k=0;k<3;k++){
      const w=.5+rnd()*2,x=rnd()*2.6-1.3,y=rnd()*2.6-1.3,z=rnd();
      out.push([x*w,y*w,z*w,w,rnd()*1.4-.2,rnd(),rnd(),rnd(),0,0,0,1]);
    }
    return out;
  }
  function draw(vertices,options,batch){
    e.d3d_software_set_batch_quads(batch);
    const colorBase=alloc(pitch*H+32),color=colorBase+16,depthBase=alloc(pitch*H+32),depth=depthBase+16;
    u8().fill(0x5a,colorBase,colorBase+pitch*H+32);u8().fill(0x6b,depthBase,depthBase+pitch*H+32);
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){u32()[(color+y*pitch+x*4)/4]=0xff102030;f32()[(depth+y*pitch+x*4)/4]=.7;}
    const stride=48,input=alloc(vertices.length*stride);vertices.forEach((v,i)=>f32().set(v,input/4+i*stride/4));
    const constants=alloc(32);f32().set([.8,.3,-.4,.6, .9,.7,.2,.5],constants/4);
    const desc=alloc(128);u32().fill(0,desc/4,desc/4+32);
    u32().set([0x44535031,1,W,H,color,pitch,depth,pitch,input,vertices.length,stride,0,vertices.length,vs,options.ps,0,0,constants,2,0,0,W,H],desc/4);
    f32()[desc/4+23]=0;f32()[desc/4+24]=1;
    u32().set([3,options.depthFunc,15,1,0,0,0],desc/4+25);
    const ctx=e.d3d_software_create(desc);assert.ok(ctx,'context');
    assert(e.d3d_software_bind_depth_format(ctx,75));
    if(options.alpha){const ad=alloc(16);u32().set(options.alpha,ad/4);assert(e.d3d_software_bind_alpha(ctx,ad));}
    const vm=u32()[(ctx+148)/4],steps0=u32()[(vm+20)/4];
    // Every program here is one the batch admits: prove the batch path ran.
    if(batch>=2)assert(e.d3d_shader_vm_batch_plan(vm,batch)>=2,'program admitted to op-major batches');
    let status=1,n=0;while(status===1){status=e.d3d_software_step(ctx,options.budget);assert.ok(++n<100000,'bounded');}
    assert.strictEqual(status,0,'pipeline status');
    const result={color:u8().slice(colorBase,colorBase+pitch*H+32),depth:u8().slice(depthBase,depthBase+pitch*H+32),
      samples:e.d3d_software_samples(ctx),steps:(u32()[(vm+20)/4]-steps0)>>>0};
    e.d3d_software_free(ctx);
    return result;
  }
  let cases=0;
  const shaders=Object.entries(programs).map(([name,tokens])=>[name,program(tokens,name)]);
  shaders.unshift(['q2color',irProgram(Q2_COLOR)]);
  for(const [name,ps] of shaders){
    for(const config of [{depthFunc:8,budget:256},{depthFunc:4,budget:256},{depthFunc:2,budget:1},
      {depthFunc:4,budget:7},{depthFunc:8,budget:256,alpha:[1,1,5,128]}]){
      const vertices=scene(10),options={ps,...config};
      const reference=draw(vertices,options,0);
      for(const batch of [3,16,32]){
        const got=draw(vertices,options,batch),label=JSON.stringify({name,...config,batch});
        assert.deepStrictEqual(got.color,reference.color,`pixels ${label}`);
        assert.deepStrictEqual(got.depth,reference.depth,`depth ${label}`);
        assert.strictEqual(got.samples,reference.samples,`samples ${label}`);
        // A batched step may retire fewer VM steps, never more: the plan has
        // already proved the program writes no depth, so early depth reject is
        // armed from the first quad instead of after the first shader run.
        assert(got.steps<=reference.steps,`retired VM steps ${got.steps} > ${reference.steps} ${label}`);
        cases++;
      }
    }
  }
  e.d3d_software_set_batch_quads(16);
  console.log(`PASS op-major batches: ${cases} scenes identical to per-quad execution`);
})().catch(err=>{console.error(err);process.exit(1);});
