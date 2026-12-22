'use strict';
const assert=require('assert'),GS=require('../lib/gpu-stream');
const {bootRenderHarness}=require('./render-helper');
const {makeProducer,packLayout}=require('./gpu-stream-fixture');
async function main(){
 const {exports:e,memory}=await bootRenderHarness({fonts:'none',extraWat:'(func (export "mrt_alloc") (param $n i32) (result i32) (call $g2w (call $heap_alloc (local.get $n))))'});
 const mem=memory||e.memory;
 const dst=(bank,i=0)=>(0x800f0000|((bank&7)<<28)|((bank&24)<<8)|i)>>>0;
 const src=(bank,i=0)=>(0x80e40000|((bank&7)<<28)|((bank&24)<<8)|i)>>>0;
 const code=[0xffff0200];
 const expected=[[255,0,0,255],[0,255,0,255],[0,0,255,255],[255,255,0,255]];
 expected.forEach((rgba,i)=>{
  code.push(0x05000051,dst(2,i),...rgba.map(n=>new Uint32Array(new Float32Array([n/255]).buffer)[0]));
  code.push(0x02000001,dst(8,i),src(2,i));
 });code.push(65535);
 const pcode=e.mrt_alloc(code.length*4);new Uint32Array(mem.buffer,pcode,code.length).set(code);
 const raw=e.d3d_shader_ir_compile(pcode,code.length);assert.ok(raw,`IR error ${e.d3d_shader_ir_error()} @${e.d3d_shader_ir_error_offset()}`);
 const ir=e.d3d_shader_ir_canonicalize(raw);assert.ok(ir,'producer canonicalizer preserves all four color outputs');
 const bytes=new Uint8Array(mem.buffer,ir,new DataView(mem.buffer).getUint32(ir+24,true)).slice();
 assert.ok(e.d3d_shader_vm_compile(ir),'VM accepts all color outputs');
 function scenario(ex,blend=false,depth=false){
  const p=makeProducer({ringBytes:16384,arenaBytes:65536,memBytes:1<<20}),ring=p.ring();
  for(let i=1;i<=4;i++)p.emit('CREATE',{id:i,kind:GS.KIND.RT,fmt:GS.FMT.A8B8G8R8,levels:1,width:4,height:4});
  if(depth)p.emit('CREATE',{id:7,kind:GS.KIND.DS,fmt:GS.FMT.D16,levels:1,width:4,height:4});
  p.emit('TARGETS',{color:1,depth:depth?7:0,color1:2,color2:3,color3:4});
  p.emit('CLEAR',{mask:depth?3:1,rgba:0xff402010,z:1,left:0,top:0,right:4,bottom:4,colormask:15});
  p.emit('LAYOUT',{id:5,count:1,stride:16},packLayout('GpsLayoutElem',{slot:0,type:3,usage:9,index:0,offset:0}));
  p.emit('SHADER',{id:6,stage:1,ir_bytes:bytes.length},bytes);
  p.emit('RASTER',{depth_mode:depth?1:0,zfunc:depth?2:8,zwrite:depth?1:0,cull:1,blend:blend?1:0,src_rgb:2,dst_rgb:blend?2:1,src_alpha:2,dst_alpha:blend?2:1,blend_op:1,blend_op_alpha:1,linear:0,alpha_func:8,colormask:15,fill:3,scissor_left:0,scissor_top:0,scissor_right:4,scissor_bottom:4});
  const pos=p.arenaAlloc(16);p.arenaView(pos,16).set(new Uint8Array(new Float32Array([1,1,.5,1]).buffer));
  p.emit('DRAW_UP',{prim:1,vs:0,ps:6,layout:5,vbuf:0,voff:pos,stride:16,ibuf:0,ioff:0,count:1,vcount:1});
  if(depth){
   const white=bytes.slice(),view=new DataView(white.buffer);
   for(let at=32;at<white.length;at+=128)if(view.getUint32(at,true)===81&&view.getUint32(at+20,true)<4)
    for(let j=1;j<=4;j++)view.setUint32(at+20+j*16,0x3f800000,true);
   p.emit('SHADER',{id:8,stage:1,ir_bytes:white.length},white);
   const farther=p.arenaAlloc(16);p.arenaView(farther,16).set(new Uint8Array(new Float32Array([1,1,.75,1]).buffer));
   p.emit('DRAW_UP',{prim:1,vs:0,ps:8,layout:5,vbuf:0,voff:farther,stride:16,ibuf:0,ioff:0,count:1,vcount:1});
  }
  const reads=[];
  for(let i=1;i<=4;i++)for(const xy of [[1,1],[0,0]]){
   const value=blend?expected[i-1].map((v,c)=>Math.min(255,v+[16,32,64,255][c])):expected[i-1];
   const dst=p.arenaAlloc(4);p.emit('READBACK',{rt:i,fmt:GS.FMT.A8B8G8R8,x:xy[0],y:xy[1],w:1,h:1,pitch:4,dst});reads.push({dst,expected:xy[0]?value:[16,32,64,255]});
  }
  GS.drain([ring],ex);
  return reads.map(r=>{const got=Array.from(p.arenaView(r.dst,4));assert.deepStrictEqual(got,r.expected);return got;});
 }
 const makeSoftware=()=>new (require('../lib/gpu-stream-software').Executor)({getExports:()=>e,getMemory:()=>mem.buffer});
 const modes=[[false,false],[true,false],[false,true]];
 const known=modes.map(mode=>scenario(makeSoftware(),...mode));
 if(process.argv.includes('--browser'))
  assert.deepStrictEqual(await require('./helpers/gps-browser-known-answer')({bytes,scenario,modes,expected}),known,'WebGL2 browser agrees with software');
 if(process.argv.includes('--webgl')){
  const {createCanvas}=require('../lib/canvas-compat'),{WebGLBackend}=require('../lib/gpu-backend');
  const canvas=createCanvas(4,4),backend=new WebGLBackend(canvas);
  modes.forEach((mode,i)=>assert.deepStrictEqual(scenario(new (require('../lib/gpu-stream-webgl').Executor)({canvas,backend}),...mode),known[i]));
 }
 console.log('PASS four MRT known-answer colors and clears'+(process.argv.includes('--webgl')?' software = WebGL':''));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
