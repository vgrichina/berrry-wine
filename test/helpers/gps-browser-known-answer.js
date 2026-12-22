'use strict';
const assert=require('assert'),fs=require('fs'),path=require('path'),puppeteer=require('puppeteer');
module.exports=async function browserKnownAnswer({bytes,scenario,modes,expected}){
 const root=path.resolve(__dirname,'../..');
 const lock='/tmp/wa-browser-lock';
 for(;;){
  try{fs.mkdirSync(lock);break;}
  catch(e){if(e.code!=='EEXIST')throw e;console.log('Waiting for browser lock');await new Promise(resolve=>setTimeout(resolve,15000));}
 }
 let browser;
 try{
  fs.writeFileSync(path.join(lock,'owner'),`codex mrt ${process.pid}\n`);
  browser=await puppeteer.launch({headless:true,executablePath:process.env.CHROME||undefined,
   args:['--mute-audio','--no-first-run','--no-default-browser-check']});
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  for(const file of ['surface.js','renderer.js','gpu-backend.js','gpu-stream.generated.js','gpu-stream.js','d3d-shader-ir.js','d3d9-shader.js','gpu-stream-webgl.js'])
   await page.addScriptTag({path:path.join(root,'lib',file)});
  const fixture=fs.readFileSync(path.join(root,'test/gpu-stream-fixture.js'),'utf8');
  await page.addScriptTag({content:`(function(){var module={exports:{}};var require=function(){return globalThis.GpuStream;};\n${fixture}\nglobalThis.GpsFixture=module.exports;})();`});
  assert.deepStrictEqual(errors,[],'browser libraries load');
  const results=await page.evaluate(({nativeBytes,source,modes,expected})=>{
   const GS=GpuStream,bytes=Uint8Array.from(nativeBytes);
   const packLayout=GpsFixture.packLayout;
   const makeProducer=opts=>GpsFixture.makeProducer({...opts,buffer:new ArrayBuffer(opts.memBytes)});
   const assert={deepStrictEqual:(got,want,message)=>{if(JSON.stringify(got)!==JSON.stringify(want))throw Error((message||'pixel mismatch')+': '+JSON.stringify({got,want}));}};
   const run=eval('('+source+')');
   return modes.map(mode=>{
    const canvas=document.createElement('canvas');canvas.width=canvas.height=4;
    const backend=new GpuBackend.WebGLBackend(canvas,{apiVersion:2});
    if(backend.version!==2)throw Error('WebGL2 required');
    const ex=new GpuStreamWebGL.Executor({canvas,backend});
    try{const pixels=run(ex,...mode);const error=backend.gl.getError();if(error)throw Error('GL error '+error);return pixels;}
    finally{ex.close();backend.destroy();}
   });
  },{nativeBytes:Array.from(bytes),source:scenario.toString(),modes,expected});
  assert.deepStrictEqual(errors,[],'no browser exceptions');
  return results;
 }finally{
  try{if(browser)await browser.close();}
  finally{fs.rmSync(lock,{recursive:true,force:true});}
 }
};
