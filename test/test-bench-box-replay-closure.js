'use strict';
// Exercise the real isolated replay package, with authored planning metadata.
// This grants no game or CPU acceptance and never contacts the network.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const assert=require('node:assert/strict'),vm=require('node:vm'),crypto=require('node:crypto');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'wine-replay-package-'));
const tools=path.resolve(__dirname,'../tools'),filename=tools+'/bench-box.js';
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
(async()=>{
 const fixture=root+'/fixture';fs.mkdirSync(fixture);
 const pin=n=>({path:n,sha256:sha(fixture+'/'+n)});
 for(const n of ['module.wasm','game.wasnap','window.warp.gz','window.warp.gz.transport.json'])fs.writeFileSync(fixture+'/'+n,'authored distribution fixture '+n);
 const L=require('../tools/wasm-replay/log-format.js'),G=require('../tools/wasm-replay/gzip-transport.cjs');
 const words=new Uint32Array([L.MAGIC,L.VERSION,0,0,0,0,0,1234,L.T_END]);
 const raw=Buffer.from(words.buffer),packed=require('node:zlib').gzipSync(raw);
 fs.writeFileSync(fixture+'/window.warp.gz',packed);
 fs.writeFileSync(fixture+'/window.warp.gz.transport.json',JSON.stringify({version:1,codec:'gzip',chunkBytes:G.CHUNK,segments:[{index:0,bytes:raw.length,gzipBytes:packed.length,sha256:crypto.createHash('sha256').update(raw).digest('hex'),gzipSha256:sha(fixture+'/window.warp.gz')}]}));
 const recipe={app:'authored_package',commit:'a'.repeat(40),wasm:pin('module.wasm'),snapshot:pin('game.wasnap'),replay:pin('window.warp.gz'),work:{startBatch:1,endBatch:201,replayCalls:200},replayTransport:{cpuScope:'engine-process',manifest:pin('window.warp.gz.transport.json'),maxSegmentBytes:134217728}};
 const suite={...require('../tools/perf-suite.js'),loadRecipe(){return {directory:fixture,recipe,recipeSha256:'b'.repeat(64),artifacts:{wasm:fixture+'/module.wasm',snapshot:fixture+'/game.wasnap',replay:fixture+'/window.warp.gz'}};},projectCapture(){return {expected:{hash:[1,2],firstMark:1,lastMark:201,runCalls:200,counts:{xcalls:1,icalls:1,mem:1,memBytes:1,insts:1}},segments:[],presentationDenominator:{authored:true}};}};
 const mod={exports:{}},scope={module:mod,exports:mod.exports,__dirname:tools,__filename:filename,Buffer,Date,console,process,setTimeout,clearTimeout,fetch(){assert.fail('network forbidden');},require(n){if(n==='./perf-suite.js')return suite;if(n==='./perf-compressed-measurement.cjs')return {load(){return {plan:{memoryReader:null}};}};return n.startsWith('.')?require(path.resolve(tools,n)):require(n);}};
 vm.runInNewContext(fs.readFileSync(filename,'utf8'),scope,{filename});
 const batch=await mod.exports.plan({task:'authored-package',recipes:[fixture],repeats:5});
 const isolated=root+'/isolated';fs.mkdirSync(isolated);
 for(const f of batch.files){const rel=path.posix.relative('/home/user/bench',f.remote);assert(!rel.startsWith('../'));const p=isolated+'/'+rel;fs.mkdirSync(path.dirname(p),{recursive:true});fs.copyFileSync(f.local,p);assert.equal(sha(p),f.sha256);}
 // Node resolves this copied module and all of its literal dependencies using
 // only the planned, uploaded files. The real repo is outside this tree.
 assert.equal(typeof require(isolated+'/tools/wasm-replay/gzip-native.cjs').runNative,'function');
 assert(fs.existsSync(isolated+'/tools/wasm-replay/native-reference-pipe.cjs'));
 // Exercise lazy decoding dependencies as well as top-level module loading.
 const reader=require(isolated+'/tools/wasm-replay/gzip-reader.cjs').createGzipReader(isolated+'/authored_package/window.warp');
 reader.verifyAll();assert.deepEqual([...reader.segment(0)],[...words]);
 // Gzip support admits the linked transport manifest, not arbitrary JSON.
 fs.writeFileSync(fixture+'/unrelated.json','authored unrelated file');
 recipe.replayTransport.manifest=pin('unrelated.json');
 await assert.rejects(mod.exports.plan({task:'authored-package',recipes:[fixture],repeats:5}),/non replay input rejected/);
 console.log('PASS compressed replay package loads all dependencies in isolated disk tree; no network or engine');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(root,{recursive:true,force:true}));
