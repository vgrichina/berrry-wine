'use strict';
// Execute the maintained producer's actual tool-list body against the
// projection's real validator. Authored metadata only; no game acceptance.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),crypto=require('node:crypto'),{createRequire}=require('node:module');
const observer=require.resolve('../tools/perf-original-observer.cjs'),projection=require.resolve('../tools/perf-compressed-projection.cjs'),code=fs.readFileSync(observer,'utf8'),from=code.indexOf('  const toolFiles=['),to=code.indexOf('  const toolSha256=',from);assert(from>0&&to>from);
const producerTools=new Function('require','__filename','display','optimized','costFile','check',code.slice(from,to)+'return toolFiles;');
const mod={exports:{}},scope={module:mod,exports:mod.exports,__dirname:path.dirname(projection),__filename:projection,Buffer,process,console,setTimeout,clearTimeout,require:createRequire(projection)};
vm.runInNewContext(fs.readFileSync(projection,'utf8')+'\nmodule.exports.authoredCheck=checkOriginalToolIdentity;',scope,{filename:projection});
const hash=b=>crypto.createHash('sha256').update(b).digest('hex'),check=(v,m)=>assert(v,m);
for(const kind of ['gdi','directdraw','d3dim','opengl'])for(const cost of [false,true]){
 const files=producerTools(createRequire(observer),observer,{kind},true,cost?'AUTHORED_COST_FILE':null,check),pins=Object.fromEntries(files.map(f=>[f,hash(fs.readFileSync(f))])),flags={isGdi:kind==='gdi',isDD:kind==='directdraw',isD3dim:kind==='d3dim',isOpenGL:kind==='opengl'},validate=p=>mod.exports.authoredCheck({toolSha256:p},flags);
 validate(pins);
 const missing={...pins};delete missing[require.resolve('../lib/renderer-input.js')];assert.throws(()=>validate(missing),/original observer tool identity/);
 const changed={...pins,[observer]:'0'.repeat(64)};assert.throws(()=>validate(changed),/original observer tool identity/);
 const extra={...pins,[path.resolve(__dirname,'AUTHORED_UNKNOWN_TOOL')]:'0'.repeat(64)};assert.throws(()=>validate(extra),/original observer tool identity/);
 if(cost){const wrong={...pins,[require.resolve('../tools/perf-observer-cost.cjs')]:'0'.repeat(64)};assert.throws(()=>validate(wrong),/original observer tool identity/);}
}
console.log('PASS actual producer/projection tool identity for GDI, DirectDraw, D3DIM and OpenGL, with/without diagnostics; missing/changed/unexpected pins rejected; authored contract only');
