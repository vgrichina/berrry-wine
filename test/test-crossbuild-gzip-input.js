'use strict';
// Authored protocol captures; no game bytes or retained runs.
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const Q=require('../tools/perf-crossbuild-qualify.cjs'),W=require('../lib/snapshot/wasm-state.js');
const {compile}=require('../tools/watx.js'),R=require('../tools/wasm-replay/record.js');
const {createGzipReader}=require('../tools/wasm-replay/gzip-reader.cjs'),S=require('../tools/wasm-replay/wasm-sigs.js');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'crossbuild-gzip-'));
try {
 const base=Buffer.from(compile(`
 (import "host" "memory" (memory 32 32 shared))
 (global $clock (mut i32) (i32.const 0))
 (global $present (mut i32) (i32.const 0))
 (func (export "get_tick_count") (result i32) (global.get $clock))
 (func (export "get_present_frame_ends") (result i32) (global.get $present))
 (func (export "run") (effects)
   (global.set $clock (i32.add (global.get $clock) (i32.const 100)))
   (global.set $present (i32.add (global.get $present) (i32.const 1)))
   (i32.store (i32.const 0) (global.get $clock)))`,new Map(),{mode:'production'}).wasmBinary);
 const wasm=W.prepareModuleBytes(base),file=path.join(dir,'window.warp.gz'),moduleFile=path.join(dir,'module.wasm');fs.writeFileSync(moduleFile,wasm);
 const memory=new WebAssembly.Memory({initial:32,maximum:32,shared:true});
 const rec=R.create({file,wasmBytes:wasm,memory,from:2,to:4,maxPages:32,compression:'gzip',outputBudget:8*1024*1024,segmentBytes:1024,scanThreads:0,sync:'all'});
 const inst=rec.instantiate(new WebAssembly.Module(wasm),{host:{memory}});
 const initialMemory=Q.sha(Buffer.from(memory.buffer)),initialGlobals=S.parse(base).globals.filter(g=>g.mutable).map(g=>inst.exports["__wrg"+g.index].value);
 rec.mark(1,2);
 const bytes=new Uint8Array(memory.buffer);let seed=17;for(let i=65536;i<1400000;i++){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;bytes[i]=seed&255;}
 inst.exports.run();rec.mark(1,3);inst.exports.run();rec.mark(1,4);rec.finish();assert(!rec.report().error);
 const reader=createGzipReader(file),manifest=JSON.parse(fs.readFileSync(file+'.transport.json'));assert(reader.segments>1,'exercise segment chain');
 const compressed=manifest.segments.slice(1).map((_,i)=>Q.pin(file+'.s'+(i+1))),raw=path.join(dir,'raw.warp');
 for(let i=0;i<reader.segments;i++){const w=reader.segment(i);fs.writeFileSync(i?raw+'.s'+i:raw,Buffer.from(w.buffer,w.byteOffset,w.byteLength));}
 const rawPins=compressed.map((_,i)=>Q.pin(raw+'.s'+(i+1)));
 assert.deepEqual(Q.audit(file,wasm,compressed),Q.audit(raw,wasm,rawPins),'audit decoded original events exactly');
 const globals=S.parse(base).globals.filter(g=>g.mutable).map(g=>g.index),snapshotState={sourceWasm:moduleFile,memorySha256:initialMemory,globals:[initialGlobals],globalIndices:globals,boundaryMode:'all-crossings-full-state'};
 const encoded=Q.observe({wasm:moduleFile,log:file,segments:compressed,snapshotState}),plain=Q.observe({wasm:moduleFile,log:raw,segments:rawPins,snapshotState});
 assert.deepEqual(encoded,plain,'all memory/global/crossing checks identical after authenticated decoding');assert(encoded.result.ok&&encoded.result.hash.ok);
 // Retain original gzip identities in the maintained snapshot-backed store.
 // No decoded WARP file is needed by either audit or full-state observation.
 const F=require('../lib/snapshot/format.js'),P=require('../lib/snapshot/phase-storage.js');
 const Store=require('../tools/wasm-replay/snapshot-gzip-store.cjs'),z=require('node:zlib');
 const dictionaryFile=path.join(dir,'dictionary.wasnap');
 F.writeSnapshot(dictionaryFile,[{tag:'MEMM',id:'',data:W.saveMemory(memory).data,compress:true}]);
 const dictionary=Store.dictionary(P.identity(dictionaryFile)),stored=path.join(dir,'stored.warp.gz');
 const again=createGzipReader(file),chunk=require('../tools/wasm-replay/gzip-transport.cjs').CHUNK;
 for(let i=0;i<again.segments;i++){
  const words=again.segment(i),bytes=Buffer.from(words.buffer,words.byteOffset,words.byteLength);
  const writer=new Store.Writer(i?stored+'.s'+i:stored,dictionary),members=[];
  for(let at=0;at<bytes.length;at+=chunk){const raw=bytes.subarray(at,at+chunk),gzip=z.gzipSync(raw,{level:9});writer.member(raw,gzip);members.push(gzip);}
  writer.close();
  assert(Buffer.concat(members).equals(fs.readFileSync(i?file+'.s'+i:file)),'every original gzip byte');
 }
 fs.writeFileSync(stored+'.transport.json',fs.readFileSync(file+'.transport.json'));
 const storedPins=compressed.map((_,i)=>Q.pin(stored+'.s'+(i+1)));
 assert.deepEqual(Q.audit(stored,wasm,storedPins),Q.audit(raw,wasm,rawPins),'stored/raw exact original audit');
 assert.deepEqual(Q.observe({wasm:moduleFile,log:stored,segments:storedPins,snapshotState}),plain,'stored/raw complete crossing state equality');
 const storedBytes=fs.readFileSync(stored);fs.writeFileSync(stored,storedBytes.subarray(0,-1));
 assert.throws(()=>Q.audit(stored,wasm,storedPins),/bounded store read|complete original transport/);
 fs.writeFileSync(stored,storedBytes);
 assert.throws(()=>Q.audit(file,wasm,compressed.slice(1)),/noncontiguous|pin count/);
 assert.throws(()=>Q.audit(file,wasm,compressed.map((p,i)=>i? p:{...p,sha256:'0'.repeat(64)})),/artifact hash drift/);
 const mf=file+'.transport.json',saved=fs.readFileSync(mf),bad=JSON.parse(saved);bad.segments[0].sha256='0'.repeat(64);fs.writeFileSync(mf,JSON.stringify(bad));assert.throws(()=>Q.audit(file,wasm,compressed),/decoded digest/);fs.writeFileSync(mf,saved);
 const p=compressed[0].path,b=fs.readFileSync(p);fs.writeFileSync(p,b.subarray(0,b.length-1));assert.throws(()=>Q.audit(file,wasm,compressed),/artifact hash drift/);
 console.log('PASS gzip/snapshot-backed/raw exact audit and all-crossing full state; missing/drifted/truncated segments, stored truncation and corrupt decoded hash rejected');
} finally {fs.rmSync(dir,{recursive:true,force:true});}
