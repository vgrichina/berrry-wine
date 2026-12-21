'use strict';
const assert=require('assert'),GS=require('../lib/gpu-stream');
const {makeProducer,packLayout}=require('./gpu-stream-fixture');
module.exports=function volumeScenario(ex, decodedA8L8, pixelIR){
 const p=makeProducer({ringBytes:16384,arenaBytes:65536,memBytes:1<<20}),ring=p.ring();
 const arena=bytes=>{const pos=p.arenaAlloc(bytes.length);p.arenaView(pos,bytes.length).set(bytes);return pos;};
 p.emit('CREATE',{id:1,kind:GS.KIND.RT,fmt:GS.FMT.A8B8G8R8,levels:1,width:4,height:4});
 p.emit('TARGETS',{color:1,depth:0});
 const layout=new Uint8Array(24);[[9,0,0],[10,0,16],[5,0,32]].forEach(([usage,index,offset],i)=>layout.set(packLayout('GpsLayoutElem',{slot:0,type:3,usage,index,offset}),i*8));
 p.emit('LAYOUT',{id:2,count:3,stride:48},layout);
 const ir=new Uint8Array(160),u=new Uint32Array(ir.buffer);
 u.set([0x44534952,1,1,0xffff0200,1,3,160,8]);u.set([66,1,3,0,0,0,15,0,3,0,228,0,10,0,4,0],8);
 const shader=pixelIR||ir;
 p.emit('SHADER',{id:3,stage:1,ir_bytes:shader.length},shader);
 p.emit('CREATE',{id:4,kind:GS.KIND.VOLUME,fmt:GS.FMT.A8B8G8R8,levels:1,width:2,height:2,size:2});
 for(let z=0;z<2;z++){
  const bytes=new Uint8Array(16);for(let y=0;y<2;y++)for(let x=0;x<2;x++)bytes.set(decodedA8L8?decodedA8L8.subarray((z*4+y*2+x)*4,(z*4+y*2+x+1)*4):[255*x,255*y,255*z,255],(y*2+x)*4);
  p.emit('UPLOAD',{id:4,level:0,face:z,x:0,y:0,w:2,h:2,pitch:8,src:arena(bytes),bytes:16});
 }
 p.emit('RASTER',{depth_mode:0,zfunc:8,zwrite:0,cull:1,blend:0,src_rgb:2,dst_rgb:1,src_alpha:2,dst_alpha:1,blend_op:1,blend_op_alpha:1,linear:0,alpha_func:8,colormask:15,fill:3,scissor_left:0,scissor_top:0,scissor_right:4,scissor_bottom:4});
 const results=[];let id=10;
 for(const mode of [1,2,3])for(const filter of [1,2]){
  const sampler=id++;
  p.emit('SAMPLER',{id:sampler,address_u:mode,address_v:mode,address_w:mode,min:filter,mag:filter,mip:0,max_level:0,lod_bias:0,max_aniso:0,border:0});
  p.emit('BIND',{count:1},packLayout('GpsBindEntry',{slot:0,texture:4,sampler}));
  const cases=decodedA8L8?
   [[[.75,.25,.75],[172,172,172,128]],[[.5,.5,.5],filter===2?[130,130,130,128]:[228,228,228,128]],[[1.25,.25,.25],mode===1?[32,32,32,128]:[60,60,60,128]]]:
   [[[.75,.25,.75],[255,0,255,255]],[[.5,.5,.5],filter===2?[128,128,128,255]:[255,255,255,255]],[[1.25,.25,.25],mode===1?[0,0,0,255]:[255,0,0,255]]];
  for(const [coord,expected] of cases){
   const verts=new Float32Array([1,1,.5,1,1,1,1,1,...coord,1]);
   p.emit('DRAW_UP',{prim:1,vs:0,ps:3,layout:2,vbuf:0,voff:arena(new Uint8Array(verts.buffer)),stride:48,ibuf:0,ioff:0,count:1,vcount:1});
   const dst=p.arenaAlloc(4);
   p.emit('READBACK',{rt:1,fmt:GS.FMT.A8B8G8R8,x:1,y:1,w:1,h:1,pitch:4,dst});
   GS.drain([ring],ex);
   const got=Array.from(p.arenaView(dst,4));
   assert.deepStrictEqual(got,expected,`volume stream mode${mode} filter${filter} xyz${coord}`);results.push(got);
  }
 }
 // One volume in two simultaneous sampler slots with conflicting filters.
 // The linear slot supplies R; point supplies G/B/A.
 const aliasIR=new Uint8Array(416),au=new Uint32Array(aliasIR.buffer);
 au.set([0x44534952,1,1,0xffff0200,3,10,416,8]);
 au.set([66,1,3,0,0,0,15,0,3,0,228,0,10,0,4,0],8);
 au.set([66,2,3,0,0,1,15,0,3,0,228,0,10,1,4,0],40);
 au.set([1,3,2,0,0,0,1,0,0,1,228,0],72);
 p.emit('SHADER',{id:50,stage:1,ir_bytes:aliasIR.length},aliasIR);
 for(const [id,filter] of [[51,1],[52,2]])p.emit('SAMPLER',{id,address_u:3,address_v:3,address_w:3,min:filter,mag:filter,mip:0,max_level:0,lod_bias:0,max_aniso:0,border:0});
 const bind0=packLayout('GpsBindEntry',{slot:0,texture:4,sampler:51}),bind1=packLayout('GpsBindEntry',{slot:1,texture:4,sampler:52}),binds=new Uint8Array(bind0.length+bind1.length);binds.set(bind0);binds.set(bind1,bind0.length);
 p.emit('BIND',{count:2},binds);
 const verts=new Float32Array([1,1,.5,1,1,1,1,1,.5,.5,.5,1]);
 p.emit('DRAW_UP',{prim:1,vs:0,ps:50,layout:2,vbuf:0,voff:arena(new Uint8Array(verts.buffer)),stride:48,ibuf:0,ioff:0,count:1,vcount:1});
 const dst=p.arenaAlloc(4);p.emit('READBACK',{rt:1,fmt:GS.FMT.A8B8G8R8,x:1,y:1,w:1,h:1,pitch:4,dst});GS.drain([ring],ex);
 const aliased=Array.from(p.arenaView(dst,4));assert.deepStrictEqual(aliased,decodedA8L8?[130,228,228,128]:[128,255,255,255],'independent simultaneous volume samplers');results.push(aliased);
 return results;
};
