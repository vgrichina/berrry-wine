#!/usr/bin/env node
'use strict';
// Analytic real-Chromium fragment tests complement the public COM regression
// in test-d3d9-gps-table-fog.js. No native GL dependency or game fixture.
const assert = require('assert'), fs = require('fs'), path = require('path');
const puppeteer = require('puppeteer');
const GS = require('../lib/gpu-stream');
const {makeProducer} = require('./gpu-stream-fixture');
// Every new mode keeps malformed state fail-fast. Old reserved words stay
// reserved, and irrelevant new words must still be zero.
for (const fields of [
  {fog_mode:4,fog_start:1,fog_end:1}, {fog_mode:4,fog_end:Infinity},
  {fog_mode:5,fog_density:Infinity}, {fog_mode:6,fog_density:Infinity},
  {fog_mode:4,fog_end:1,fog_density:1}, {fog_mode:5,fog_end:1},
  {fog_mode:0,fog_end:1}, {fog_mode:4,fog_end:1,fog_flags:1},
  {fog_mode:4,fog_end:1,fog_table:1}, {reserved:[0,0,1]},
]) {
  const p=makeProducer();p.emit('RASTER',{zfunc:8,cull:1,alpha_func:8,fill:3,colormask:15,...fields});
  assert.throws(()=>GS.drain([p.ring()],new GS.NullExecutor()), /fog|reserved/);
}
(async () => {
  const args = ['--no-first-run', '--no-default-browser-check'];
  if (process.argv.includes('--no-sandbox')) args.push('--no-sandbox');
  if (process.argv.includes('--swiftshader')) args.push('--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader');
  const browser = await puppeteer.launch({ headless: true, executablePath: process.env.CHROME || undefined, args });
  try {
    const page = await browser.newPage(), errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    for (const f of ['gpu-backend.js','gpu-stream.generated.js','gpu-stream.js','d3d-shader-ir.js','d3d9-shader.js','gpu-stream-webgl.js'])
      await page.addScriptTag({path:path.join(__dirname,'../lib',f)});
    await page.addScriptTag({content:`(()=>{const module={exports:{}},require=()=>GpuStream;
      ${fs.readFileSync(path.join(__dirname,'gpu-stream-fixture.js'),'utf8')}
      globalThis.GpsFixture=module.exports;})()`});
    await page.addScriptTag({path:path.join(__dirname,'gpu-stream-webgl-scenario.js')});
    const result = await page.evaluate(() => {
      const out = [];
      for (const version of [1,2]) {
        const canvas = document.createElement('canvas');canvas.width=canvas.height=8;
        const backend = new GpuBackend.WebGLBackend(canvas,{apiVersion:version});
        const ex = new GpuStreamWebGL.Executor({canvas,backend});
        const p = GpsFixture.makeProducer({buffer:new ArrayBuffer(1<<20),ringBytes:1<<16,arenaBytes:1<<17});
        const C=GpuStream.CONST, emit=(...a)=>p.emit(...a), put=b=>{const a=p.arenaAlloc(b.length);p.arenaView(a,b.length).set(b);return a;};
        const ir = GpuStreamWebGLScenario.irShader([[1,0x800f0000,0x90e40000]]);
        const elems=new Uint8Array(16),ev=new DataView(elems.buffer);
        ev.setUint8(1,C.VTYPE_FLOAT4);ev.setUint8(2,C.USAGE_POSITIONT);
        ev.setUint8(9,C.VTYPE_D3DCOLOR);ev.setUint8(10,C.USAGE_COLOR);ev.setUint16(12,16,true);
        emit('CREATE',{id:1,kind:C.KIND_RT,fmt:C.FMT_A8B8G8R8,levels:1,width:8,height:8});
        emit('LAYOUT',{id:2,count:2,stride:20},elems);
        emit('SHADER',{id:3,stage:1,ir_bytes:ir.length},ir);
        emit('TARGETS',{color:1,depth:0});
        let checks=0,frames=0;
        const failures=[];
        const draw=(mode,z,start=0,end=1,density=1,ramp=false,alpha=8,blend=0)=>{
          emit('RASTER',{zfunc:8,cull:1,colormask:15,fill:3,linear:1,
            alpha_func:alpha,alpha_ref:200,blend,src_rgb:5,dst_rgb:6,src_alpha:5,dst_alpha:6,blend_op:1,blend_op_alpha:1,
            fog_mode:mode,fog_color:0xff804020,fog_start:mode===4?start:0,fog_end:mode===4?end:0,fog_density:mode>=5?density:0,scissor_right:8,scissor_bottom:8});
          emit('CLEAR',{mask:1,colormask:15,rgba:0xff000000,z:1,right:8,bottom:8});
          const verts=new Uint8Array(120),v=new DataView(verts.buffer);
          [[-.5,-.5],[7.5,-.5],[-.5,7.5],[-.5,7.5],[7.5,-.5],[7.5,7.5]].forEach(([x,y],i)=>{
            const a=i*20;[x,y,ramp?.25+(x+.5)/16:z,1].forEach((f,j)=>v.setFloat32(a+j*4,f,true));v.setUint32(a+16,0xc0c06020,true);
          });
          emit('DRAW_UP',{prim:4,ps:3,layout:2,voff:put(verts),stride:20,count:6,vcount:6});
          const dst=p.arenaAlloc(256);
          emit('READBACK',{rt:1,fmt:C.FMT_A8B8G8R8,w:8,h:8,pitch:32,dst});
          GpuStream.drain([p.ring()],ex);
          const px=p.arenaView(dst,256);
          for(let y=1;y<7;y++)for(let x=1;x<7;x++){
            const d=ramp?.25+(x+.5)/16:z;
            const f=mode===0?1:mode===4?Math.max(0,Math.min(1,(end-d)/(end-start))):Math.max(0,Math.min(1,Math.exp(mode===5?-density*d:-((density*d)**2))));
            const expected=alpha===5?[0,0,0,255]:[192*f+32*(1-f),96*f+64*(1-f),32*f+128*(1-f),192].map((c,i)=>blend?(i===3?192*192/255+63:c*192/255):c);
            const got=[...px.slice((y*8+x)*4,(y*8+x+1)*4)];checks++;
            if(!got.every((v,i)=>Math.abs(v-expected[i])<=1.1))failures.push({mode,z,ramp,x,y,got,expected});
          }
          p.store('arena_tail',p.load('arena_head'));frames++;
        };
        try {
          const start=1-1/65536;
          for(const z of [start-1/65536,start,(start+1)/2,1])draw(4,z,start,1,0);
          for(const mode of [5,6]){draw(mode,.5,0,0,1);draw(mode,.5,0,0,1,true);draw(mode,.5,0,0,-1);}
          draw(4,.5);draw(4,.5,.25,.75); // same shader variant, changed parameters
          draw(4,.5,0,1,0,false,5);draw(4,.5,0,1,0,false,8,1);draw(0,.5);
          out.push({version,actualVersion:backend.version,checks,frames,failures:failures.slice(0,6),glError:backend.gl.getError()});
        } finally {ex.close();backend.destroy();}
      }
      return out;
    });
    assert.deepStrictEqual(errors,[]);
    for(const r of result){assert.strictEqual(r.actualVersion,r.version);assert.strictEqual(r.glError,0);assert.deepStrictEqual(r.failures,[],JSON.stringify(r));console.log(`PASS Chromium WebGL${r.version}: ${r.frames} table-fog frames, ${r.checks} analytic RGBA pixel checks`);}
  } finally {await browser.close();}
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
