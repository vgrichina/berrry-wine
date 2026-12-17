'use strict';
// Authored transport/schema control only. No retained runs or game evidence.
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),c=require('node:crypto');
const perf=require('../tools/perf-suite.js'),F=require('../lib/snapshot/format'),P=require('../lib/snapshot/phase-storage');
const R=require('../tools/wasm-replay/record.js'),S=require('../tools/wasm-replay/snapshot-gzip-store.cjs');
const {compile}=require('../tools/watx.js'),{gexport}=require('../tools/wasm-replay/gexport.js');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'perf-suite-compact-'));
const sha=b=>c.createHash('sha256').update(b).digest('hex');
async function main(){
 const data=c.randomBytes(65536),base=root+'/dictionary.wasnap';F.writeSnapshot(base,[{tag:'MEMM',id:'',data,compress:true}]);const dictionary=P.identity(base);
 const wasm=gexport(Buffer.from(compile('(import "host" "memory" (memory 1 1 shared)) (global $n (mut i32) (i32.const 0)) (func (export "run") (param i32) (global.set $n (local.get 0)) (i32.store (i32.const 12) (local.get 0)))',new Map(),{mode:'production'}).wasmBinary)).bytes;
 async function record(file,stored){const memory=new WebAssembly.Memory({initial:1,maximum:1,shared:true});new Uint8Array(memory.buffer).set(data);
  const r=R.create({file,memory,wasmBytes:wasm,compression:'gzip',from:1,to:2,sync:'all',scanThreads:0,segmentBytes:512,outputBudget:1048576,...(stored?{snapshotGzipDictionary:dictionary}:{})});
  const ex=r.instantiate(new WebAssembly.Module(wasm),{host:{memory}}).exports;r.mark(1,1);ex.run(27);r.mark(1,2);r.finish();await r.close();a(!r.report().error,r.report().error);}
 const ordinary=root+'/ordinary.warp.gz',stored=root+'/stored.warp.gz';await record(ordinary,false);await record(stored,true);
 const pin=file=>({path:path.basename(file),sha256:sha(fs.readFileSync(file))}),manifest=JSON.parse(fs.readFileSync(stored+'.transport.json'));
 a(manifest.segments.length>1);a(fs.readFileSync(stored+'.transport.json').equals(fs.readFileSync(ordinary+'.transport.json')),'mandatory sidecar unchanged');
 for(const row of manifest.segments){const suffix=row.index?'.s'+row.index:'';a(Buffer.concat([...S.members(stored+suffix)]).equals(fs.readFileSync(ordinary+suffix)),'EVERY original gzip byte');}
 const placeholder=pin(base),recipe={schemaVersion:1,kind:'game-measurement',app:'fixture',commit:'a'.repeat(40),sourcePatch:null,batch:{requested:1,slide:0,actual:1},input:placeholder,snapshot:placeholder,wasm:placeholder,evidence:placeholder,replay:pin(stored),work:{startBatch:1,endBatch:2,replayCalls:1,guestMilliseconds:8000,presentedFrames:1,guestClock:'virtual',presentSource:'presentation-events'},replayTransport:{compression:'gzip',manifest:pin(stored+'.transport.json'),maxSegmentBytes:1048576,cpuScope:'transport-host-and-native-shell',physicalStorage:{kind:'exact-snapshot-gzip-members',gzipSha256:manifest.segments[0].gzipSha256}}};
 a.notEqual(recipe.replay.sha256,manifest.segments[0].gzipSha256);a.equal(perf.replayTransport(root,recipe).manifest.segments.length,manifest.segments.length);
 const mutate=(fn,re)=>{const copy=structuredClone(recipe);fn(copy);a.throws(()=>perf.replayTransport(root,copy),re);};
 mutate(r=>delete r.replayTransport.physicalStorage,/physicalStorage/);
 mutate(r=>r.replayTransport.physicalStorage.gzipSha256='0'.repeat(64),/recovered gzip.*identity/);
 mutate(r=>r.replay.sha256='0'.repeat(64),/SHA-256/);
 mutate(r=>r.replay.sha256=manifest.segments[0].gzipSha256,/SHA-256/);
 mutate(r=>r.replayTransport.cpuScope='engine-process',/no engine-process/);
 mutate(r=>r.replayTransport.physicalStorage.kind='unknown',/expected exact-snapshot/);
 mutate(r=>r.replayTransport.physicalStorage.gzipSha256='bad',/invalid format/);
 const normal=structuredClone(recipe);normal.replay=pin(ordinary);normal.replayTransport.manifest=pin(ordinary+'.transport.json');delete normal.replayTransport.physicalStorage;
 a.equal(perf.replayTransport(root,normal).manifest.segments.length,manifest.segments.length);
 const impostor=structuredClone(normal);impostor.replayTransport.physicalStorage=recipe.replayTransport.physicalStorage;a.throws(()=>perf.replayTransport(root,impostor),/physicalStorage/);
 const last=stored+'.s'+(manifest.segments.length-1),original=fs.readFileSync(last);
 try{fs.writeFileSync(last,fs.readFileSync(ordinary+'.s'+(manifest.segments.length-1)));a.throws(()=>perf.replayTransport(root,recipe),/every segment/);}finally{fs.writeFileSync(last,original);}
 try{fs.writeFileSync(last,original.subarray(0,-1));a.throws(()=>perf.replayTransport(root,recipe),/bounded store read/);}finally{fs.writeFileSync(last,original);}
 const baseBytes=fs.readFileSync(base);try{const changed=Buffer.from(baseBytes);changed[changed.length-1]^=1;fs.writeFileSync(base,changed);a.throws(()=>perf.replayTransport(root,recipe),/input drift/);const changedData=Buffer.from(data);changedData[0]^=1;F.writeSnapshot(base,[{tag:'MEMM',id:'',data:changedData,compress:true}]);a.throws(()=>perf.replayTransport(root,recipe),/input drift/);}finally{fs.writeFileSync(base,baseBytes);}
 a.equal(perf.replayTransport(root,recipe).manifest.segments.length,manifest.segments.length);
 console.log('PASS compact gzip suite: actual multi-segment recorder, unchanged mandatory sidecar and EVERY original gzip byte, separate physical/logical pins, ordinary control, forged/missing/mixed/truncated/drift/CPU refusal. Authored storage control only.');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>fs.rmSync(root,{recursive:true,force:true}));
