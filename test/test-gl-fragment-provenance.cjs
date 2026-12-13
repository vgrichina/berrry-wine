'use strict';
// Authored RGB555 public-API triangle. Inspect only this fixture's owned buffers.
const a=require('node:assert/strict'),fs=require('node:fs');
const {bootRenderHarness}=require('./render-helper');
const {checkLoadPeEntry}=require('../lib/process-boot');
const makeFixture=require('./helpers/gl-bitmap-fallback-fixture.cjs');
async function main(){
 const bytes=process.env.GL_FRAGMENT_MODULE?fs.readFileSync(process.env.GL_FRAGMENT_MODULE):require('./compile-src').compileSrcWasm();
 const module=new WebAssembly.Module(bytes),results=[];
 for(const enabled of [false,true]){
  const rows=[];let current='';
  const h=await bootRenderHarness({fonts:'none',width:800,height:600,prebuiltModule:module,beforeInstantiate(ctx,host){
   const log=host.log,exit=host.log_api_exit;
   host.log=function(ptr,len){current=new TextDecoder().decode(new Uint8Array(ctx.getMemory(),ptr,len).slice()).replace(/\0.*$/,'');return Reflect.apply(log,this,arguments);};
   host.log_api_exit=function(){if(['glEnd','glFlush','StretchBlt','BitBlt'].includes(current))rows.push({name:current,bank:Array.from({length:42},(_,i)=>ctx.exports.render_observe_field(i)>>>0)});return Reflect.apply(exit,this,arguments);};
  }});
  const e=h.exports,f=makeFixture();a.equal(e.render_observe_field(0),0);
  if(enabled){e.render_observe_configure(7);e.render_observe_roi(100,400,200,500);}
  new Uint8Array(h.memory.buffer).set(f.bytes,e.get_staging());a(checkLoadPeEntry(e.load_pe(f.bytes.length)));a.equal(e.get_current_thread_id(),1);e.set_api_log(1);
  for(let batch=0;batch<100&&!e.guest_read32(f.data.done);batch++){e.clear_yield();e.run(10000);}
  a.equal(e.guest_read32(f.data.done),1);a.equal(e.guest_read32(f.data.error0),0);
  const bits=e.guest_to_wasm(e.guest_read32(f.data.bits0)),u=new Uint16Array(h.memory.buffer,bits,800*600);
  let green=0;for(const value of u)if(value===0x03e0)green++;
  a(green>200000,'literal triangle stored in owned DIB');
  h.gdi.presentBestDxOffscreen(true);h.renderer.repaint();
  const rgba=Array.from(h.canvas.getContext('2d').getImageData(200,450,1,1).data);a.deepEqual(rgba,[0,255,0,255]);
  const bank=Array.from({length:42},(_,i)=>e.render_observe_field(i)>>>0);
  if(enabled){
   const draw=rows.find(x=>x.name==='glEnd');a(draw,'actual public draw exit');
   a.equal(draw.bank[0],7);a.equal(draw.bank[5],green);a.equal(draw.bank[6],green);a.equal(draw.bank[9],bits);a.equal(draw.bank[10],16);a.equal(draw.bank[11],1600);a.equal(draw.bank[12],0x03e0);
   a(draw.bank[7]!==0,'computed packed-store hash');a.equal(draw.bank[29],10000);a.equal(draw.bank[30],10000);a.equal(draw.bank[2],0);a.equal(draw.bank[4],0);
   const stretches=rows.filter(x=>x.name==='StretchBlt');a.equal(stretches.length,3);
   for(const [row,dst,src]of stretches.map((row,i)=>[row,...[[1,0],[0,1],[2,0]][i]])){
    a.equal(row.bank[21],e.guest_to_wasm(e.guest_read32(f.data['bits'+dst])));a.equal(row.bank[22],e.guest_to_wasm(e.guest_read32(f.data['bits'+src])));a.equal(row.bank[18],0,'same-format bulk copies compute no scalar colors');a.equal(row.bank[25],0);a.equal(row.bank[39],960000);a.deepEqual(row.bank.slice(35,39),[0,0,800,600]);
   }
   const final=rows.find(x=>x.name==='BitBlt');a.equal(final.bank[18],800*600);a.equal(final.bank[19],green);a.equal(final.bank[40],10000);a.equal(final.bank[41],10000);a.equal(h.exports.test_gdi_fast_count(2),3);a.equal(bank[17],4);const stopped=bank.slice();e.render_observe_configure(0);e.clear_yield();e.run(10);a.equal(e.render_observe_field(5),0);a.equal(e.render_observe_field(17),0);a.equal(stopped[5],green);
  }else a(bank.every(x=>x===0),'default-off leaves diagnostic globals untouched');
  results.push({enabled,green,rgba,bank,rows});
 }
 a.equal(results[0].green,results[1].green);a.deepEqual(results[0].rgba,results[1].rgba);
 console.log(JSON.stringify(results));console.log('PASS default-off / computed RGB555 stores / literal owned pixels / selected blit provenance / clips / disable');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
