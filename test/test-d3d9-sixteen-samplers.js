'use strict';
const assert=require('assert'),GS=require('../lib/gpu-stream');
const {bootRenderHarness}=require('./render-helper'),{makeProducer,packLayout}=require('./gpu-stream-fixture');
async function main(){
 const {exports:e,memory}=await bootRenderHarness({fonts:'none',extraWat:'(func (export "s16_alloc") (param $n i32) (result i32) (call $g2w (call $heap_alloc (local.get $n))))'});
 const mem=memory||e.memory;
 const dst=(bank,i=0)=>(0x800f0000|((bank&7)<<28)|((bank&24)<<8)|i)>>>0;
 const src=(bank,i=0)=>(0x80e40000|((bank&7)<<28)|((bank&24)<<8)|i)>>>0;
 const code=[0xffff0200,0x0200001f,0x80000000,dst(3)];
 for(let i=0;i<16;i++)code.push(0x0200001f,i===15?0xa0000000:0x90000000,dst(10,i));
 for(const [i,value] of [[0,0],[1,1/16]])code.push(0x05000051,dst(2,i),...Array(4).fill(new Uint32Array(new Float32Array([value]).buffer)[0]));
 code.push(0x02000001,dst(0),src(2));
 for(let i=0;i<16;i++)code.push(0x03000042,dst(0,1),src(3),src(10,i),0x03000002,dst(0),src(0),src(0,1));
 code.push(0x03000005,dst(0),src(0),src(2,1),0x02000001,dst(8),src(0),65535);
 const ptr=e.s16_alloc(code.length*4);new Uint32Array(mem.buffer,ptr,code.length).set(code);
 const raw=e.d3d_shader_ir_compile(ptr,code.length);assert.ok(raw,`IR ${e.d3d_shader_ir_error()} @${e.d3d_shader_ir_error_offset()}`);
 const ir=e.d3d_shader_ir_canonicalize(raw);assert.ok(ir,'producer canonicalizer accepts all sixteen samplers');
 assert.ok(e.d3d_shader_vm_compile(ir),'VM compiles all sixteen sampler operands');
 const bytes=new Uint8Array(mem.buffer,ir,new DataView(mem.buffer).getUint32(ir+24,true)).slice();
 function scenario(ex){
  const p=makeProducer({ringBytes:32768,arenaBytes:65536,memBytes:1<<20}),ring=p.ring();
  const arena=bytes=>{const at=p.arenaAlloc(bytes.length);p.arenaView(at,bytes.length).set(bytes);return at;};
  p.emit('CREATE',{id:1,kind:GS.KIND.RT,fmt:GS.FMT.A8B8G8R8,levels:1,width:4,height:4});
  p.emit('TARGETS',{color:1,depth:0});
  const layout=new Uint8Array(16);layout.set(packLayout('GpsLayoutElem',{slot:0,type:3,usage:9,index:0,offset:0}));layout.set(packLayout('GpsLayoutElem',{slot:0,type:3,usage:5,index:0,offset:16}),8);
  p.emit('LAYOUT',{id:2,count:2,stride:32},layout);
  p.emit('SHADER',{id:3,stage:1,ir_bytes:bytes.length},bytes);
  p.emit('SAMPLER',{id:4,address_u:3,address_v:3,address_w:3,min:1,mag:1,mip:0,max_level:0,max_aniso:0,lod_bias:0,border:0});
  const binds=new Uint8Array(16*12);
  for(let i=0;i<16;i++){
   p.emit('CREATE',{id:10+i,kind:i===15?GS.KIND.VOLUME:GS.KIND.TEX2D,fmt:GS.FMT.A8B8G8R8,levels:1,width:1,height:1,size:i===15?1:0});
   p.emit('UPLOAD',{id:10+i,level:0,x:0,y:0,w:1,h:1,pitch:4,src:arena(new Uint8Array([i*16,0,0,255])),bytes:4});
   binds.set(packLayout('GpsBindEntry',{slot:i,texture:10+i,sampler:4}),i*12);
  }
  p.emit('BIND',{count:16},binds);
  p.emit('RASTER',{depth_mode:0,zfunc:8,zwrite:0,cull:1,blend:0,src_rgb:2,dst_rgb:1,src_alpha:2,dst_alpha:1,blend_op:1,blend_op_alpha:1,linear:0,alpha_func:8,colormask:15,fill:3,scissor_left:0,scissor_top:0,scissor_right:4,scissor_bottom:4});
  p.emit('DRAW_UP',{prim:1,vs:0,ps:3,layout:2,vbuf:0,voff:arena(new Uint8Array(new Float32Array([1,1,.5,1,.5,.5,0,1]).buffer)),stride:32,ibuf:0,ioff:0,count:1,vcount:1});
  const dst=p.arenaAlloc(4);p.emit('READBACK',{rt:1,fmt:GS.FMT.A8B8G8R8,x:1,y:1,w:1,h:1,pitch:4,dst});
  GS.drain([ring],ex);const got=Array.from(p.arenaView(dst,4));assert.deepStrictEqual(got,[120,0,0,255]);return got;
 }
 const sw=scenario(new (require('../lib/gpu-stream-software').Executor)({getExports:()=>e,getMemory:()=>mem.buffer}));
 if(process.argv.includes('--browser'))
  assert.deepStrictEqual(await require('./helpers/gps-browser-known-answer')({bytes,scenario,modes:[[]],expected:null}),[sw],'WebGL2 browser agrees with software');
 if(process.argv.includes('--webgl')){
  const {createCanvas}=require('../lib/canvas-compat'),{WebGLBackend}=require('../lib/gpu-backend');
  const canvas=createCanvas(4,4),backend=new WebGLBackend(canvas);
  assert.deepStrictEqual(scenario(new (require('../lib/gpu-stream-webgl').Executor)({canvas,backend})),sw);
 }
 console.log('PASS sixteen simultaneously sampled textures, s15 volume, and raw ps_2_0 declarations'+(process.argv.includes('--webgl')?' software = WebGL':''));
}
main().catch(e=>{console.error(e);process.exitCode=1;});
